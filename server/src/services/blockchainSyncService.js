import { config } from "../config/env.js";

export const MAX_SQLITE_INT = 9223372036854775807n;

export function toSafeSqliteInt(value, { allowZero = true } = {}) {
  let big;
  if (typeof value === "bigint") {
    big = value;
  } else if (typeof value === "number") {
    if (!Number.isInteger(value) || !Number.isSafeInteger(value)) {
      throw new Error(`Unsafe numeric value for SQLite INTEGER: ${value}`);
    }
    big = BigInt(value);
  } else if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    big = BigInt(value.trim());
  } else {
    throw new Error(`Invalid integer value for SQLite INTEGER: ${String(value)}`);
  }

  if (big < 0n || (!allowZero && big === 0n)) {
    throw new Error(`Negative or zero value not permitted for unsigned SQLite INTEGER: ${big}`);
  }
  if (big > MAX_SQLITE_INT) {
    throw new Error(`Value exceeds SQLite signed 64-bit INTEGER max: ${big}`);
  }

  return big <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(big) : big;
}

export function serializeWithBigInt(value) {
  return JSON.stringify(value, (_key, v) => (typeof v === "bigint" ? v.toString() : v));
}

export function getTupleField(obj, name, index) {
  if (obj == null) {
    throw new TypeError(`Cannot read tuple field "${name}" (index ${index}) from null/undefined`);
  }
  if (name && obj[name] !== undefined) {
    return obj[name];
  }
  const len = typeof obj.length === "number" ? obj.length : 0;
  if (Number.isInteger(index) && index >= 0 && index < len && obj[index] !== undefined) {
    return obj[index];
  }
  throw new RangeError(
    `Missing tuple field "${name}" at index ${index} (tuple length=${len})`
  );
}

export function createBlockchainSyncService({
  dbAdapter,
  pgAdapter = null,
  blockchain,
  chainId = config.chainId,
  contractAddress = config.contractAddress,
  pollIntervalMs = 3000,
  chunkSize = 500,
  logger = console,
}) {
  const { db, withTransaction } = dbAdapter;
  const { provider, contract } = blockchain;
  const normalizedChainId = toSafeSqliteInt(chainId, { allowZero: false });
  const normalizedContract = String(contractAddress).toLowerCase();

  let pollTimer = null;
  let isSyncing = false;
  let activeCyclePromise = null;
  let recoveryRequired = false;

  const selectCheckpointStmt = db.prepare(
    `SELECT chain_id, contract_address, last_synced_block, last_block_hash
     FROM sync_checkpoints
     WHERE chain_id = ? AND contract_address = ?`
  );

  const upsertCheckpointStmt = db.prepare(
    `INSERT INTO sync_checkpoints (chain_id, contract_address, last_synced_block, last_block_hash, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT (chain_id, contract_address) DO UPDATE SET
       last_synced_block = excluded.last_synced_block,
       last_block_hash = excluded.last_block_hash,
       updated_at = datetime('now')`
  );

  const insertEventStmt = db.prepare(
    `INSERT OR IGNORE INTO blockchain_events (
       chain_id, contract_address, transaction_hash, log_index,
       block_number, event_name, payload_json, processed_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
  );

  const selectParticipantStmt = db.prepare(
    `SELECT role, registered_by FROM participants
     WHERE chain_id = ? AND contract_address = ? AND wallet_address = ?`
  );

  const upsertParticipantStmt = db.prepare(
    `INSERT INTO participants (
       chain_id, contract_address, wallet_address, role, registered_by, is_active, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT (chain_id, contract_address, wallet_address) DO UPDATE SET
       role = excluded.role,
       registered_by = COALESCE(excluded.registered_by, participants.registered_by),
       is_active = excluded.is_active,
       updated_at = datetime('now')`
  );

  const selectHistoryByEventStmt = db.prepare(
    `SELECT id FROM participant_history
     WHERE chain_id = ? AND contract_address = ? AND transaction_hash = ? AND log_index = ?`
  );

  const insertParticipantHistoryStmt = db.prepare(
    `INSERT OR IGNORE INTO participant_history (
       chain_id, contract_address, wallet_address, previous_role, new_role,
       changed_by, transaction_hash, log_index, block_number
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const upsertBatchStmt = db.prepare(
    `INSERT INTO batches (
       chain_id, contract_address, batch_id, drug_name, manufacturer_address,
       mfg_date, expiry_date, total_quantity, remaining_quantity, shipped_quantity,
       ipfs_hash, is_active, created_at_chain, transaction_hash
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (chain_id, contract_address, batch_id) DO UPDATE SET
       drug_name = excluded.drug_name,
       manufacturer_address = excluded.manufacturer_address,
       mfg_date = excluded.mfg_date,
       expiry_date = excluded.expiry_date,
       total_quantity = excluded.total_quantity,
       remaining_quantity = excluded.remaining_quantity,
       shipped_quantity = excluded.shipped_quantity,
       ipfs_hash = excluded.ipfs_hash,
       is_active = excluded.is_active,
       created_at_chain = excluded.created_at_chain,
       transaction_hash = COALESCE(batches.transaction_hash, excluded.transaction_hash)`
  );

  const upsertRequestStmt = db.prepare(
    `INSERT INTO medicine_requests (
       chain_id, contract_address, request_scope, request_id, requester_address,
       target_address, drug_name, quantity, preferred_batch_id, status,
       timestamp_chain, transaction_hash
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (chain_id, contract_address, request_scope, request_id) DO UPDATE SET
       requester_address = excluded.requester_address,
       target_address = excluded.target_address,
       drug_name = excluded.drug_name,
       quantity = excluded.quantity,
       preferred_batch_id = excluded.preferred_batch_id,
       status = CASE
         WHEN excluded.status >= medicine_requests.status THEN excluded.status
         ELSE medicine_requests.status
       END,
       timestamp_chain = excluded.timestamp_chain,
       transaction_hash = COALESCE(medicine_requests.transaction_hash, excluded.transaction_hash)`
  );

  const REQUEST_SELECTOR_SCOPE = {
    requestFromManufacturer: "DISTRIBUTOR",
    approveDistributorRequest: "DISTRIBUTOR",
    shipToDistributor: "DISTRIBUTOR",
    requestFromDistributor: "PHARMACY",
    approvePharmacyRequest: "PHARMACY",
    shipToPharmacy: "PHARMACY",
  };

  const upsertShipmentStmt = db.prepare(
    `INSERT INTO shipments (
       chain_id, contract_address, shipment_id, shipment_ref, source_batch_id,
       drug_name, quantity, from_address, to_address, status,
       current_location, timestamp_chain, transaction_hash
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (chain_id, contract_address, shipment_id) DO UPDATE SET
       shipment_ref = excluded.shipment_ref,
       source_batch_id = excluded.source_batch_id,
       drug_name = excluded.drug_name,
       quantity = excluded.quantity,
       from_address = excluded.from_address,
       to_address = excluded.to_address,
       status = CASE
         WHEN excluded.status >= shipments.status THEN excluded.status
         ELSE shipments.status
       END,
       current_location = COALESCE(excluded.current_location, shipments.current_location),
       timestamp_chain = excluded.timestamp_chain,
       transaction_hash = COALESCE(shipments.transaction_hash, excluded.transaction_hash)`
  );

  const selectBatchExistsStmt = db.prepare(
    `SELECT batch_id FROM batches WHERE chain_id = ? AND contract_address = ? AND batch_id = ?`
  );

  const updateRequestStatusIfExistsStmt = db.prepare(
    `UPDATE medicine_requests
     SET status = CASE WHEN ? > status THEN ? ELSE status END
     WHERE chain_id = ? AND contract_address = ? AND request_scope = ? AND request_id = ?`
  );

  const upsertInventoryStmt = db.prepare(
    `INSERT INTO participant_inventory (
       chain_id, contract_address, owner_address, role, batch_id, quantity, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT (chain_id, contract_address, owner_address, batch_id) DO UPDATE SET
       role = excluded.role,
       quantity = excluded.quantity,
       updated_at = datetime('now')`
  );

  async function fetchInventoryBalance(ownerAddress, role, batchId, blockNumber) {
    if (role !== 2 && role !== 3) {
      throw new Error(`Invalid inventory role: ${role}`);
    }
    const normalizedOwner = String(ownerAddress || "").toLowerCase();
    const normalizedBatch = String(batchId || "");
    if (!normalizedOwner || !normalizedBatch) {
      throw new Error("Owner address and batchId are required for inventory reconciliation");
    }
    const getterName = role === 2 ? "getDistributorInventory" : "getPharmacyInventory";
    if (typeof contract[getterName] !== "function") {
      throw new Error(`contract.${getterName} is not available`);
    }

    let rawQty;
    try {
      rawQty = await contract[getterName](ownerAddress, normalizedBatch, { blockTag: blockNumber });
    } catch (histErr) {
      if (!isHistoricalStateError(histErr)) {
        throw histErr;
      }
      logger.error(
        `[sync] Historical ${getterName}(${normalizedOwner}, ${normalizedBatch}) unavailable at block ${blockNumber}; falling back to latest state`
      );
      rawQty = await contract[getterName](ownerAddress, normalizedBatch);
    }

    return {
      ownerAddress: normalizedOwner,
      role,
      batchId: normalizedBatch,
      quantity: toSafeSqliteInt(rawQty),
    };
  }

  function isHistoricalStateError(err) {
    const msg = String(err?.message || "").toLowerCase();
    return (
      msg.includes("missing trie node") ||
      msg.includes("header not found") ||
      msg.includes("historical") ||
      msg.includes("pruned") ||
      msg.includes("block not found") ||
      msg.includes("unsupported")
    );
  }

  async function verifyStartupState() {
    const network = await provider.getNetwork();
    if (BigInt(network.chainId) !== BigInt(normalizedChainId)) {
      throw new Error(`Chain ID mismatch: expected ${normalizedChainId}, got ${network.chainId}`);
    }

    const code = await provider.getCode(contractAddress);
    if (!code || code === "0x") {
      throw new Error(`No deployed contract code found at ${contractAddress}`);
    }

    const checkpoint = selectCheckpointStmt.get(normalizedChainId, normalizedContract);
    if (checkpoint) {
      const block = await provider.getBlock(checkpoint.last_synced_block);
      if (!block) {
        recoveryRequired = true;
        throw new Error(
          `Checkpoint block ${checkpoint.last_synced_block} is missing (possible Ganache reset); recovery required.`
        );
      }
      if (checkpoint.last_block_hash && block.hash !== checkpoint.last_block_hash) {
        recoveryRequired = true;
        throw new Error(
          `Checkpoint hash mismatch at block ${checkpoint.last_synced_block} (possible reorg/reset); recovery required.`
        );
      }
      logger.log(
        `[sync] Resuming from checkpoint block ${checkpoint.last_synced_block} (chainId=${normalizedChainId}, contract=${normalizedContract})`
      );
      return { startBlock: checkpoint.last_synced_block + 1, checkpoint };
    }

    logger.log(
      `[sync] No existing checkpoint; starting from block 0 (chainId=${normalizedChainId}, contract=${normalizedContract})`
    );
    return { startBlock: 0, checkpoint: null };
  }

  async function processBlockLogs(blockNumber, blockLogs) {
    const block = await provider.getBlock(blockNumber);
    if (!block) {
      throw new Error(`Block ${blockNumber} not found during sync`);
    }

    const sortedLogs = [...blockLogs].sort((a, b) => Number(a.index) - Number(b.index));
    const parsedEntries = [];
    for (const log of sortedLogs) {
      const parsed = contract.interface.parseLog({
        topics: log.topics,
        data: log.data,
      });
      if (!parsed) {
        throw new Error(
          `Unparseable log at block=${blockNumber}, tx=${log.transactionHash}, index=${log.index}`
        );
      }
      const payload = {};
      parsed.fragment.inputs.forEach((input, idx) => {
        const key = input.name || `arg${idx}`;
        payload[key] = parsed.args[idx];
      });

      let roleMeta = null;
      if (parsed.name === "RoleAssigned" || parsed.name === "RoleRevoked") {
        const walletAddress = String(parsed.args[0]).toLowerCase();
        let changedBy = null;
        if (typeof provider.getTransaction === "function") {
          try {
            const tx = await provider.getTransaction(log.transactionHash);
            if (tx?.from) {
              changedBy = String(tx.from).toLowerCase();
            }
          } catch {
            // Best-effort tx sender lookup
          }
        }

        let registeredBy = null;
        if (parsed.name === "RoleAssigned" && typeof contract.registeredBy === "function") {
          try {
            const reg = await contract.registeredBy(parsed.args[0], { blockTag: blockNumber });
            if (reg && String(reg) !== "0x0000000000000000000000000000000000000000") {
              registeredBy = String(reg).toLowerCase();
            }
          } catch {
            try {
              const reg = await contract.registeredBy(parsed.args[0]);
              if (reg && String(reg) !== "0x0000000000000000000000000000000000000000") {
                registeredBy = String(reg).toLowerCase();
              }
            } catch {
              // Preserve existing registered_by if getter fails
            }
          }
        }

        roleMeta = {
          walletAddress,
          eventRoleValue: toSafeSqliteInt(parsed.args[1]),
          changedBy,
          registeredBy,
        };
      }

      let batchMeta = null;
      if (parsed.name === "BatchRegistered") {
        const eventBatchId = String(parsed.args[0]);
        const eventDrugName = String(parsed.args[1]);
        const eventQty = toSafeSqliteInt(parsed.args[2]);
        const eventManufacturer = String(parsed.args[3]).toLowerCase();

        if (typeof contract.getBatchDetails !== "function") {
          throw new Error("contract.getBatchDetails is not available for BatchRegistered reconciliation");
        }

        let details;
        try {
          details = await contract.getBatchDetails(eventBatchId, { blockTag: blockNumber });
        } catch (histErr) {
          const msg = String(histErr?.message || "").toLowerCase();
          const isHistoricalUnavailable =
            msg.includes("missing trie node") ||
            msg.includes("header not found") ||
            msg.includes("historical") ||
            msg.includes("pruned") ||
            msg.includes("block not found") ||
            msg.includes("unsupported");
          if (!isHistoricalUnavailable) {
            throw histErr;
          }
          logger.error(
            `[sync] Historical getBatchDetails(${eventBatchId}) unavailable at block ${blockNumber}; falling back to latest state`
          );
          details = await contract.getBatchDetails(eventBatchId);
        }

        const batchId = String(getTupleField(details, "batchId", 0));
        if (!batchId) {
          throw new Error(`getBatchDetails returned empty batchId for ${eventBatchId}`);
        }

        const rawIpfs = getTupleField(details, "ipfsHash", 8);
        batchMeta = {
          batchId,
          drugName: String(getTupleField(details, "drugName", 1)),
          manufacturerAddress: String(getTupleField(details, "manufacturer", 2)).toLowerCase(),
          mfgDate: String(getTupleField(details, "mfgDate", 3)),
          expiryDate: String(getTupleField(details, "expiryDate", 4)),
          totalQuantity: toSafeSqliteInt(getTupleField(details, "totalQuantity", 5)),
          remainingQuantity: toSafeSqliteInt(getTupleField(details, "remainingQuantity", 6)),
          shippedQuantity: toSafeSqliteInt(getTupleField(details, "shippedQuantity", 7)),
          ipfsHash: rawIpfs ? String(rawIpfs) : null,
          isActive: Boolean(getTupleField(details, "isActive", 9)) ? 1 : 0,
          createdAtChain: toSafeSqliteInt(getTupleField(details, "createdAt", 10)),
        };
      }

      let requestMeta = null;
      if (parsed.name === "RequestCreated" || parsed.name === "RequestApproved") {
        const eventRequestId = toSafeSqliteInt(parsed.args[0], { allowZero: false });
        if (typeof provider.getTransaction !== "function") {
          throw new Error("provider.getTransaction is required for request scope resolution");
        }
        const tx = await provider.getTransaction(log.transactionHash);
        if (!tx || !tx.data) {
          throw new Error(`Missing transaction data for ${parsed.name} tx=${log.transactionHash}`);
        }
        const parsedTx = contract.interface.parseTransaction({ data: tx.data });
        if (!parsedTx || !REQUEST_SELECTOR_SCOPE[parsedTx.name]) {
          throw new Error(
            `Unknown or unsupported request scope selector: ${parsedTx?.name || "unparseable"}`
          );
        }
        const requestScope = REQUEST_SELECTOR_SCOPE[parsedTx.name];
        const getterName =
          requestScope === "DISTRIBUTOR" ? "getDistributorRequest" : "getPharmacyRequest";
        if (typeof contract[getterName] !== "function") {
          throw new Error(`contract.${getterName} is not available`);
        }

        let reqData;
        try {
          reqData = await contract[getterName](BigInt(eventRequestId), { blockTag: blockNumber });
        } catch (histErr) {
          if (!isHistoricalStateError(histErr)) {
            throw histErr;
          }
          logger.error(
            `[sync] Historical ${getterName}(${eventRequestId}) unavailable at block ${blockNumber}; falling back to latest state`
          );
          reqData = await contract[getterName](BigInt(eventRequestId));
        }

        const getterRequestId = toSafeSqliteInt(getTupleField(reqData, "requestId", 0), { allowZero: false });
        if (getterRequestId !== eventRequestId) {
          throw new Error(
            `Request ID mismatch: event=${eventRequestId}, ${getterName}=${getterRequestId}`
          );
        }

        const requester = String(getTupleField(reqData, "requester", 1)).toLowerCase();
        const hasTargetDistributor =
          reqData.targetDistributor !== undefined ||
          (typeof reqData.length === "number" && reqData.length > 7);
        const rawTarget = hasTargetDistributor
          ? String(getTupleField(reqData, "targetDistributor", 7))
          : "0x0000000000000000000000000000000000000000";
        const targetAddress =
          rawTarget === "0x0000000000000000000000000000000000000000"
            ? null
            : rawTarget.toLowerCase();
        const drugName = String(getTupleField(reqData, "drugName", 2));
        const quantity = toSafeSqliteInt(getTupleField(reqData, "quantity", 3));
        const rawPreferred = getTupleField(reqData, "preferredBatchId", 4);
        const preferredBatchId = rawPreferred ? String(rawPreferred) : null;
        const status = toSafeSqliteInt(getTupleField(reqData, "status", 5));
        if (status < 0 || status > 4) {
          throw new Error(`Invalid MedicineRequest status: ${status}`);
        }
        const timestampChain = toSafeSqliteInt(getTupleField(reqData, "timestamp", 6));

        requestMeta = {
          requestScope,
          requestId: getterRequestId,
          requesterAddress: requester,
          targetAddress,
          drugName,
          quantity,
          preferredBatchId,
          status,
          timestampChain,
        };
      }

      let shipmentMeta = null;
      if (parsed.name === "ShipmentCreated" || parsed.name === "ShipmentReceived") {
        if (typeof provider.getTransaction !== "function") {
          throw new Error(`provider.getTransaction is required for ${parsed.name}`);
        }
        const tx = await provider.getTransaction(log.transactionHash);
        if (!tx || !tx.data) {
          throw new Error(`Missing transaction data for ${parsed.name} tx=${log.transactionHash}`);
        }
        const parsedTx = contract.interface.parseTransaction({ data: tx.data });
        if (!parsedTx) {
          throw new Error(`Unparseable transaction data for ${parsed.name} tx=${log.transactionHash}`);
        }

        const eventShipmentId = toSafeSqliteInt(parsed.args[0], { allowZero: false });
        if (typeof contract.getShipmentDetails !== "function") {
          throw new Error("contract.getShipmentDetails is not available");
        }

        let shipData;
        try {
          shipData = await contract.getShipmentDetails(BigInt(eventShipmentId), { blockTag: blockNumber });
        } catch (histErr) {
          if (!isHistoricalStateError(histErr)) {
            throw histErr;
          }
          logger.error(
            `[sync] Historical getShipmentDetails(${eventShipmentId}) unavailable at block ${blockNumber}; falling back to latest state`
          );
          shipData = await contract.getShipmentDetails(BigInt(eventShipmentId));
        }

        const getterShipmentId = toSafeSqliteInt(getTupleField(shipData, "shipmentId", 0), { allowZero: false });
        if (getterShipmentId !== eventShipmentId) {
          throw new Error(`Shipment ID mismatch: event=${eventShipmentId}, getter=${getterShipmentId}`);
        }

        const shipmentRef = String(getTupleField(shipData, "shipmentRef", 1));
        const sourceBatchId = String(getTupleField(shipData, "sourceBatchId", 2));
        const drugName = String(getTupleField(shipData, "drugName", 3));
        const quantity = toSafeSqliteInt(getTupleField(shipData, "quantity", 4), { allowZero: false });
        const fromAddress = String(getTupleField(shipData, "from", 5)).toLowerCase();
        const toAddress = String(getTupleField(shipData, "to", 6)).toLowerCase();
        const status = toSafeSqliteInt(getTupleField(shipData, "status", 7));
        if (status < 0 || status > 2) {
          throw new Error(`Invalid ShipmentStatus: ${status}`);
        }
        const rawLocation = getTupleField(shipData, "currentLocation", 8);
        const currentLocation = rawLocation ? String(rawLocation) : null;
        const timestampChain = toSafeSqliteInt(getTupleField(shipData, "timestamp", 9));

        if (parsed.name === "ShipmentCreated") {
          if (parsedTx.name !== "shipToDistributor" && parsedTx.name !== "shipToPharmacy") {
            throw new Error(`Invalid selector for ShipmentCreated: ${parsedTx.name}`);
          }
          const linkedRequestScope = parsedTx.name === "shipToDistributor" ? "DISTRIBUTOR" : "PHARMACY";
          const linkedRequestId = toSafeSqliteInt(parsedTx.args[0], { allowZero: false });

          const eventRef = String(parsed.args[1]);
          const eventBatchId = String(parsed.args[2]);
          const eventQty = toSafeSqliteInt(parsed.args[3], { allowZero: false });
          const eventFrom = String(parsed.args[4]).toLowerCase();
          const eventTo = String(parsed.args[5]).toLowerCase();

          if (
            shipmentRef !== eventRef ||
            sourceBatchId !== eventBatchId ||
            quantity !== eventQty ||
            fromAddress !== eventFrom ||
            toAddress !== eventTo
          ) {
            throw new Error(`ShipmentCreated event/getter mismatch for shipmentId=${eventShipmentId}`);
          }

          if (typeof contract.getBatchDetails !== "function") {
            throw new Error("contract.getBatchDetails is required for ShipmentCreated reconciliation");
          }
          let batchDetails;
          try {
            batchDetails = await contract.getBatchDetails(sourceBatchId, { blockTag: blockNumber });
          } catch (histErr) {
            if (!isHistoricalStateError(histErr)) {
              throw histErr;
            }
            logger.error(
              `[sync] Historical getBatchDetails(${sourceBatchId}) unavailable at block ${blockNumber}; falling back to latest state`
            );
            batchDetails = await contract.getBatchDetails(sourceBatchId);
          }

          const reconciledBatch = {
            batchId: String(batchDetails.batchId ?? batchDetails[0] ?? sourceBatchId),
            drugName: String(batchDetails.drugName ?? batchDetails[1] ?? drugName),
            manufacturerAddress: String(batchDetails.manufacturer ?? batchDetails[2] ?? "").toLowerCase(),
            mfgDate: String(batchDetails.mfgDate ?? batchDetails[3] ?? ""),
            expiryDate: String(batchDetails.expiryDate ?? batchDetails[4] ?? ""),
            totalQuantity: toSafeSqliteInt(batchDetails.totalQuantity ?? batchDetails[5] ?? 0),
            remainingQuantity: toSafeSqliteInt(batchDetails.remainingQuantity ?? batchDetails[6] ?? 0),
            shippedQuantity: toSafeSqliteInt(batchDetails.shippedQuantity ?? batchDetails[7] ?? 0),
            ipfsHash: (batchDetails.ipfsHash ?? batchDetails[8]) ? String(batchDetails.ipfsHash ?? batchDetails[8]) : null,
            isActive: Boolean(batchDetails.isActive ?? batchDetails[9] ?? true) ? 1 : 0,
            createdAtChain: toSafeSqliteInt(batchDetails.createdAt ?? batchDetails[10] ?? 0),
          };

          let inventoryMeta = null;
          if (parsedTx.name === "shipToPharmacy") {
            if (tx.from && String(tx.from).toLowerCase() !== fromAddress) {
              throw new Error(`shipToPharmacy sender mismatch for shipmentId=${eventShipmentId}`);
            }
            inventoryMeta = await fetchInventoryBalance(fromAddress, 2, sourceBatchId, blockNumber);
          }

          shipmentMeta = {
            type: "ShipmentCreated",
            shipmentId: getterShipmentId,
            shipmentRef,
            sourceBatchId,
            drugName,
            quantity,
            fromAddress,
            toAddress,
            status,
            currentLocation,
            timestampChain,
            linkedRequestScope,
            linkedRequestId,
            reconciledBatch,
            inventoryMeta,
          };
        } else {
          if (parsedTx.name !== "receiveShipment" && parsedTx.name !== "receiveFromDistributor") {
            throw new Error(`Invalid selector for ShipmentReceived: ${parsedTx.name}`);
          }
          const eventReceiver = String(parsed.args[1]).toLowerCase();
          if (toAddress !== eventReceiver || (tx.from && String(tx.from).toLowerCase() !== eventReceiver)) {
            throw new Error(`ShipmentReceived receiver mismatch for shipmentId=${eventShipmentId}`);
          }
          const receiverRole = parsedTx.name === "receiveShipment" ? 2 : 3;
          const inventoryMeta = await fetchInventoryBalance(
            eventReceiver,
            receiverRole,
            sourceBatchId,
            blockNumber
          );
          shipmentMeta = {
            type: "ShipmentReceived",
            shipmentId: getterShipmentId,
            shipmentRef,
            sourceBatchId,
            drugName,
            quantity,
            fromAddress,
            toAddress,
            status,
            currentLocation,
            timestampChain,
            inventoryMeta,
          };
        }
      }

      let drugSoldInventoryMeta = null;
      if (parsed.name === "DrugSold") {
        toSafeSqliteInt(parsed.args[0], { allowZero: false });
        const soldBatchId = String(parsed.args[1] || "");
        const pharmacyAddress = String(parsed.args[2] || "").toLowerCase();
        toSafeSqliteInt(parsed.args[4], { allowZero: false });
        if (!soldBatchId || !pharmacyAddress) {
          throw new Error("Invalid DrugSold event arguments");
        }
        if (typeof provider.getTransaction === "function") {
          const tx = await provider.getTransaction(log.transactionHash);
          if (tx?.from && String(tx.from).toLowerCase() !== pharmacyAddress) {
            throw new Error(`DrugSold sender mismatch for batch=${soldBatchId}`);
          }
        }
        drugSoldInventoryMeta = await fetchInventoryBalance(
          pharmacyAddress,
          3,
          soldBatchId,
          blockNumber
        );
      }

      parsedEntries.push({
        transactionHash: log.transactionHash,
        logIndex: toSafeSqliteInt(log.index),
        blockNumber: toSafeSqliteInt(blockNumber),
        eventName: parsed.name,
        payloadJson: serializeWithBigInt(payload),
        roleMeta,
        batchMeta,
        requestMeta,
        shipmentMeta,
        drugSoldInventoryMeta,
      });
    }

    let insertedCount = 0;
    let duplicateCount = 0;

    if (pgAdapter) {
      await pgAdapter.withTransaction(async (client) => {
        for (const entry of parsedEntries) {
          if (entry.roleMeta) {
            const { walletAddress, eventRoleValue, registeredBy } = entry.roleMeta;
            if (entry.eventName === "RoleAssigned") {
              const newRole = eventRoleValue;
              if (newRole < 0 || newRole > 3) {
                throw new Error(`Invalid RoleAssigned role value: ${newRole}`);
              }
              await client.query(
                `INSERT INTO participants (chain_id, contract_address, wallet_address, role, registered_by, is_active, updated_at)
                 VALUES ($1, $2, $3, $4, $5, $6, now())
                 ON CONFLICT (chain_id, contract_address, wallet_address) DO UPDATE SET
                   role = EXCLUDED.role,
                   registered_by = COALESCE(EXCLUDED.registered_by, participants.registered_by),
                   is_active = EXCLUDED.is_active,
                   updated_at = now()`,
                [normalizedChainId, normalizedContract, walletAddress, newRole, registeredBy, newRole !== 0 ? 1 : 0]
              );
            } else if (entry.eventName === "RoleRevoked") {
              await client.query(
                `INSERT INTO participants (chain_id, contract_address, wallet_address, role, registered_by, is_active, updated_at)
                 VALUES ($1, $2, $3, 0, NULL, 0, now())
                 ON CONFLICT (chain_id, contract_address, wallet_address) DO UPDATE SET
                   role = 0,
                   is_active = 0,
                   updated_at = now()`,
                [normalizedChainId, normalizedContract, walletAddress]
              );
            }
          }

          if (entry.batchMeta) {
            const b = entry.batchMeta;
            await client.query(
              `INSERT INTO batches (
                 chain_id, contract_address, batch_id, drug_name, manufacturer_address,
                 mfg_date, expiry_date, total_quantity, remaining_quantity, shipped_quantity,
                 ipfs_hash, is_active, created_at_chain, transaction_hash
               ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
               ON CONFLICT (chain_id, contract_address, batch_id) DO UPDATE SET
                 drug_name = EXCLUDED.drug_name,
                 manufacturer_address = EXCLUDED.manufacturer_address,
                 mfg_date = EXCLUDED.mfg_date,
                 expiry_date = EXCLUDED.expiry_date,
                 total_quantity = EXCLUDED.total_quantity,
                 remaining_quantity = EXCLUDED.remaining_quantity,
                 shipped_quantity = EXCLUDED.shipped_quantity,
                 ipfs_hash = EXCLUDED.ipfs_hash,
                 is_active = EXCLUDED.is_active,
                 created_at_chain = EXCLUDED.created_at_chain,
                 transaction_hash = COALESCE(batches.transaction_hash, EXCLUDED.transaction_hash)`,
              [
                normalizedChainId, normalizedContract, b.batchId, b.drugName, b.manufacturerAddress,
                b.mfgDate, b.expiryDate, b.totalQuantity, b.remainingQuantity, b.shippedQuantity,
                b.ipfsHash, b.isActive, b.createdAtChain, entry.transactionHash,
              ]
            );
          }

          if (entry.requestMeta) {
            const r = entry.requestMeta;
            await client.query(
              `INSERT INTO medicine_requests (
                 chain_id, contract_address, request_scope, request_id, requester_address,
                 target_address, drug_name, quantity, preferred_batch_id, status,
                 timestamp_chain, transaction_hash
               ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
               ON CONFLICT (chain_id, contract_address, request_scope, request_id) DO UPDATE SET
                 requester_address = EXCLUDED.requester_address,
                 target_address = EXCLUDED.target_address,
                 drug_name = EXCLUDED.drug_name,
                 quantity = EXCLUDED.quantity,
                 preferred_batch_id = EXCLUDED.preferred_batch_id,
                 status = GREATEST(medicine_requests.status, EXCLUDED.status),
                 timestamp_chain = EXCLUDED.timestamp_chain,
                 transaction_hash = COALESCE(medicine_requests.transaction_hash, EXCLUDED.transaction_hash)`,
              [
                normalizedChainId, normalizedContract, r.requestScope, r.requestId, r.requesterAddress,
                r.targetAddress, r.drugName, r.quantity, r.preferredBatchId, r.status,
                r.timestampChain, entry.transactionHash,
              ]
            );
          }

          if (entry.shipmentMeta) {
            const s = entry.shipmentMeta;
            if (s.type === "ShipmentCreated") {
              const b = s.reconciledBatch;
              await client.query(
                `INSERT INTO batches (
                   chain_id, contract_address, batch_id, drug_name, manufacturer_address,
                   mfg_date, expiry_date, total_quantity, remaining_quantity, shipped_quantity,
                   ipfs_hash, is_active, created_at_chain, transaction_hash
                 ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
                 ON CONFLICT (chain_id, contract_address, batch_id) DO UPDATE SET
                   remaining_quantity = EXCLUDED.remaining_quantity,
                   shipped_quantity = EXCLUDED.shipped_quantity`,
                [
                  normalizedChainId, normalizedContract, b.batchId, b.drugName, b.manufacturerAddress,
                  b.mfgDate, b.expiryDate, b.totalQuantity, b.remainingQuantity, b.shippedQuantity,
                  b.ipfsHash, b.isActive, b.createdAtChain, null,
                ]
              );
              await client.query(
                `UPDATE medicine_requests
                 SET status = GREATEST(status, 2)
                 WHERE chain_id = $1 AND contract_address = $2 AND request_scope = $3 AND request_id = $4`,
                [normalizedChainId, normalizedContract, s.linkedRequestScope, s.linkedRequestId]
              );
            }
            await client.query(
              `INSERT INTO shipments (
                 chain_id, contract_address, shipment_id, shipment_ref, source_batch_id,
                 drug_name, quantity, from_address, to_address, status,
                 current_location, timestamp_chain, transaction_hash
               ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
               ON CONFLICT (chain_id, contract_address, shipment_id) DO UPDATE SET
                 status = GREATEST(shipments.status, EXCLUDED.status),
                 current_location = COALESCE(EXCLUDED.current_location, shipments.current_location),
                 timestamp_chain = EXCLUDED.timestamp_chain`,
              [
                normalizedChainId, normalizedContract, s.shipmentId, s.shipmentRef, s.sourceBatchId,
                s.drugName, s.quantity, s.fromAddress, s.toAddress, s.status,
                s.currentLocation, s.timestampChain, entry.transactionHash,
              ]
            );
            if (s.inventoryMeta) {
              const inv = s.inventoryMeta;
              await client.query(
                `INSERT INTO participant_inventory (chain_id, contract_address, owner_address, role, batch_id, quantity, updated_at)
                 VALUES ($1,$2,$3,$4,$5,$6,now())
                 ON CONFLICT (chain_id, contract_address, owner_address, batch_id) DO UPDATE SET
                   role = EXCLUDED.role, quantity = EXCLUDED.quantity, updated_at = now()`,
                [normalizedChainId, normalizedContract, inv.ownerAddress, inv.role, inv.batchId, inv.quantity]
              );
            }
          }

          if (entry.drugSoldInventoryMeta) {
            const inv = entry.drugSoldInventoryMeta;
            await client.query(
              `INSERT INTO participant_inventory (chain_id, contract_address, owner_address, role, batch_id, quantity, updated_at)
               VALUES ($1,$2,$3,$4,$5,$6,now())
               ON CONFLICT (chain_id, contract_address, owner_address, batch_id) DO UPDATE SET
                 role = EXCLUDED.role, quantity = EXCLUDED.quantity, updated_at = now()`,
              [normalizedChainId, normalizedContract, inv.ownerAddress, inv.role, inv.batchId, inv.quantity]
            );
          }
        }
      });
    }

    withTransaction(() => {
      for (const entry of parsedEntries) {
        const res = insertEventStmt.run(
          normalizedChainId,
          normalizedContract,
          entry.transactionHash,
          entry.logIndex,
          entry.blockNumber,
          entry.eventName,
          entry.payloadJson
        );
        if (res.changes > 0) {
          insertedCount += 1;
        } else {
          duplicateCount += 1;
        }

        if (entry.roleMeta) {
          const alreadyInHistory = selectHistoryByEventStmt.get(
            normalizedChainId,
            normalizedContract,
            entry.transactionHash,
            entry.logIndex
          );
          if (!alreadyInHistory) {
            const { walletAddress, eventRoleValue, changedBy, registeredBy } = entry.roleMeta;
            const existingParticipant = selectParticipantStmt.get(
              normalizedChainId,
              normalizedContract,
              walletAddress
            );

            if (entry.eventName === "RoleAssigned") {
              const previousRole = existingParticipant ? existingParticipant.role : 0;
              const newRole = eventRoleValue;
              if (newRole < 0 || newRole > 3) {
                throw new Error(`Invalid RoleAssigned role value: ${newRole}`);
              }
              upsertParticipantStmt.run(
                normalizedChainId,
                normalizedContract,
                walletAddress,
                newRole,
                registeredBy,
                newRole !== 0 ? 1 : 0
              );
              insertParticipantHistoryStmt.run(
                normalizedChainId,
                normalizedContract,
                walletAddress,
                previousRole,
                newRole,
                changedBy,
                entry.transactionHash,
                entry.logIndex,
                entry.blockNumber
              );
            } else if (entry.eventName === "RoleRevoked") {
              const previousRole = eventRoleValue;
              upsertParticipantStmt.run(
                normalizedChainId,
                normalizedContract,
                walletAddress,
                0,
                null,
                0
              );
              insertParticipantHistoryStmt.run(
                normalizedChainId,
                normalizedContract,
                walletAddress,
                previousRole,
                0,
                changedBy,
                entry.transactionHash,
                entry.logIndex,
                entry.blockNumber
              );
            }
          }
        }

        if (entry.batchMeta) {
          const b = entry.batchMeta;
          upsertBatchStmt.run(
            normalizedChainId,
            normalizedContract,
            b.batchId,
            b.drugName,
            b.manufacturerAddress,
            b.mfgDate,
            b.expiryDate,
            b.totalQuantity,
            b.remainingQuantity,
            b.shippedQuantity,
            b.ipfsHash,
            b.isActive,
            b.createdAtChain,
            entry.transactionHash
          );
        }

        if (entry.requestMeta) {
          const r = entry.requestMeta;
          upsertRequestStmt.run(
            normalizedChainId,
            normalizedContract,
            r.requestScope,
            r.requestId,
            r.requesterAddress,
            r.targetAddress,
            r.drugName,
            r.quantity,
            r.preferredBatchId,
            r.status,
            r.timestampChain,
            entry.transactionHash
          );
        }

        if (entry.shipmentMeta) {
          const s = entry.shipmentMeta;
          if (s.type === "ShipmentCreated") {
            const existingBatch = selectBatchExistsStmt.get(
              normalizedChainId,
              normalizedContract,
              s.sourceBatchId
            );
            if (!existingBatch) {
              throw new Error(`Source batch ${s.sourceBatchId} missing from batches read model`);
            }
            const b = s.reconciledBatch;
            upsertBatchStmt.run(
              normalizedChainId,
              normalizedContract,
              b.batchId,
              b.drugName,
              b.manufacturerAddress,
              b.mfgDate,
              b.expiryDate,
              b.totalQuantity,
              b.remainingQuantity,
              b.shippedQuantity,
              b.ipfsHash,
              b.isActive,
              b.createdAtChain,
              null
            );
            updateRequestStatusIfExistsStmt.run(
              2,
              2,
              normalizedChainId,
              normalizedContract,
              s.linkedRequestScope,
              s.linkedRequestId
            );
          }

          upsertShipmentStmt.run(
            normalizedChainId,
            normalizedContract,
            s.shipmentId,
            s.shipmentRef,
            s.sourceBatchId,
            s.drugName,
            s.quantity,
            s.fromAddress,
            s.toAddress,
            s.status,
            s.currentLocation,
            s.timestampChain,
            entry.transactionHash
          );

          if (s.inventoryMeta) {
            const inv = s.inventoryMeta;
            upsertInventoryStmt.run(
              normalizedChainId,
              normalizedContract,
              inv.ownerAddress,
              inv.role,
              inv.batchId,
              inv.quantity
            );
          }
        }

        if (entry.drugSoldInventoryMeta) {
          const inv = entry.drugSoldInventoryMeta;
          upsertInventoryStmt.run(
            normalizedChainId,
            normalizedContract,
            inv.ownerAddress,
            inv.role,
            inv.batchId,
            inv.quantity
          );
        }
      }
      upsertCheckpointStmt.run(
        normalizedChainId,
        normalizedContract,
        toSafeSqliteInt(blockNumber),
        block.hash
      );
    });

    return { insertedCount, duplicateCount };
  }

  async function syncOnce() {
    if (isSyncing) {
      return { skipped: true, reason: "already_syncing" };
    }
    if (recoveryRequired) {
      return { skipped: true, reason: "recovery_required" };
    }

    isSyncing = true;
    const cycle = (async () => {
      try {
        const { startBlock } = await verifyStartupState();
        const latestBlock = Number(await provider.getBlockNumber());
        if (startBlock > latestBlock) {
          return { synced: true, fromBlock: startBlock, toBlock: latestBlock, inserted: 0, duplicates: 0 };
        }

        let totalInserted = 0;
        let totalDuplicates = 0;
        let cursor = startBlock;

        while (cursor <= latestBlock) {
          const toBlock = Math.min(cursor + chunkSize - 1, latestBlock);
          const logs = await provider.getLogs({
            address: contractAddress,
            fromBlock: cursor,
            toBlock,
          });

          const logsByBlock = new Map();
          for (const log of logs) {
            const bn = Number(log.blockNumber);
            if (!logsByBlock.has(bn)) {
              logsByBlock.set(bn, []);
            }
            logsByBlock.get(bn).push(log);
          }

          for (let bn = cursor; bn <= toBlock; bn += 1) {
            const blockLogs = logsByBlock.get(bn) || [];
            const { insertedCount, duplicateCount } = await processBlockLogs(bn, blockLogs);
            totalInserted += insertedCount;
            totalDuplicates += duplicateCount;
          }

          cursor = toBlock + 1;
        }

        logger.log(
          `[sync] Synced blocks ${startBlock}..${latestBlock} (inserted=${totalInserted}, duplicates=${totalDuplicates})`
        );
        return {
          synced: true,
          fromBlock: startBlock,
          toBlock: latestBlock,
          inserted: totalInserted,
          duplicates: totalDuplicates,
        };
      } catch (err) {
        logger.error(`[sync] Cycle failed (${err?.name || "Error"}): ${err?.message || err}`, err?.stack || "");
        return { synced: false, error: err?.message || String(err) };
      } finally {
        isSyncing = false;
        activeCyclePromise = null;
      }
    })();

    activeCyclePromise = cycle;
    return cycle;
  }

  function startBlockchainSync() {
    if (pollTimer) {
      return false;
    }
    logger.log(`[sync] Starting blockchain sync (interval=${pollIntervalMs}ms, chunkSize=${chunkSize})`);
    void syncOnce();
    pollTimer = setInterval(() => {
      void syncOnce();
    }, pollIntervalMs);
    return true;
  }

  async function stopBlockchainSync() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (activeCyclePromise) {
      await activeCyclePromise;
    }
    logger.log("[sync] Blockchain sync stopped.");
  }

  return {
    verifyStartupState,
    processBlockLogs,
    syncOnce,
    startBlockchainSync,
    stopBlockchainSync,
    isRunning: () => Boolean(pollTimer),
    isRecoveryRequired: () => recoveryRequired,
  };
}
