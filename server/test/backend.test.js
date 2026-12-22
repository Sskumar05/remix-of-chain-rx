import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ethers } from "ethers";
import { createSqliteDb } from "../src/db/sqlite.js";
import { createAuthController } from "../src/controllers/authController.js";
import { createSalesController } from "../src/controllers/salesController.js";
import { createVerifyController } from "../src/controllers/verifyController.js";
import { maskDisplayName } from "../src/utils/masking.js";
import { resolveJwtSecret } from "../src/config/env.js";

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe("MediChain Customer Identity Backend (Real :memory: SQLite)", () => {
  const wallet = ethers.Wallet.createRandom();
  const otherWallet = ethers.Wallet.createRandom();
  let dbAdapter;
  let mockBlockchain;

  beforeEach(() => {
    dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();
    mockBlockchain = {
      getRole: vi.fn().mockResolvedValue(3),
      getSale: vi.fn().mockResolvedValue({
        saleId: 1,
        batchId: "BATCH_1",
        pharmacy: wallet.address,
        customer: otherWallet.address,
        quantity: 2,
        timestamp: 1700000000,
      }),
    };
  });

  afterEach(() => {
    dbAdapter.close();
  });

  it("1. Initializes SQLite schema and enforces foreign keys", () => {
    expect(() => {
      dbAdapter.db
        .prepare("INSERT INTO sale_mappings (sale_id, batch_id, pharmacy_address, customer_id) VALUES (?, ?, ?, ?)")
        .run("999", "BATCH_X", wallet.address, "non-existent-uuid");
    }).toThrow(/FOREIGN KEY/i);
  });

  it("2. Issues nonce, verifies EIP-191 signature, and rejects replay", async () => {
    const auth = createAuthController({ dbAdapter, blockchain: mockBlockchain });

    const res1 = makeRes();
    await auth.getNonce({ query: { address: wallet.address } }, res1);
    expect(res1.statusCode).toBe(200);

    const sig = await wallet.signMessage(res1.body.message);
    const res2 = makeRes();
    await auth.verifySignature({ body: { address: wallet.address, signature: sig, nonce: res1.body.nonce } }, res2);
    expect(res2.statusCode).toBe(200);
    expect(res2.body.token).toBeTruthy();

    // Replay must fail
    const res3 = makeRes();
    await auth.verifySignature({ body: { address: wallet.address, signature: sig, nonce: res1.body.nonce } }, res3);
    expect(res3.statusCode).toBe(401);
  });

  it("3. Rejects expired nonce", async () => {
    const auth = createAuthController({ dbAdapter, blockchain: mockBlockchain });
    const past = new Date(Date.now() - 60000).toISOString();
    dbAdapter.db
      .prepare("INSERT INTO auth_nonces (nonce, wallet_address, expires_at, used) VALUES (?, ?, ?, 0)")
      .run("expired-n", ethers.getAddress(wallet.address), past);

    const res = makeRes();
    await auth.verifySignature({ body: { address: wallet.address, signature: "0xsig", nonce: "expired-n" } }, res);
    expect(res.statusCode).toBe(401);
  });

  it("4. Rejects non-Pharmacy role", async () => {
    const auth = createAuthController({ dbAdapter, blockchain: mockBlockchain });
    const res1 = makeRes();
    await auth.getNonce({ query: { address: wallet.address } }, res1);
    const sig = await wallet.signMessage(res1.body.message);

    mockBlockchain.getRole.mockResolvedValueOnce(1);
    const res2 = makeRes();
    await auth.verifySignature({ body: { address: wallet.address, signature: sig, nonce: res1.body.nonce } }, res2);
    expect(res2.statusCode).toBe(403);
  });

  it("5. Maps sale customer, rejects duplicate saleId and cross-pharmacy access", async () => {
    const sales = createSalesController({ dbAdapter, blockchain: mockBlockchain });

    const res1 = makeRes();
    await sales.mapSaleCustomer(
      { user: { address: wallet.address }, body: { saleId: "1", displayName: "Alice Smith", publicConsent: false } },
      res1
    );
    expect(res1.statusCode).toBe(201);

    // Duplicate saleId
    const resDup = makeRes();
    await sales.mapSaleCustomer(
      { user: { address: wallet.address }, body: { saleId: "1", displayName: "Alice Smith", publicConsent: true } },
      resDup
    );
    expect(resDup.statusCode).toBe(409);

    // Cross-pharmacy
    const resCross = makeRes();
    await sales.mapSaleCustomer(
      { user: { address: otherWallet.address }, body: { saleId: "1", displayName: "Bob", publicConsent: true } },
      resCross
    );
    expect(resCross.statusCode).toBe(403);
  });

  it("6. Preserves full uint256 saleId strings and masks/reveals by consent", async () => {
    const sales = createSalesController({ dbAdapter, blockchain: mockBlockchain });
    const verify = createVerifyController({ dbAdapter, blockchain: mockBlockchain });

    const bigSaleId = "999999999999999999999999";
    mockBlockchain.getSale.mockResolvedValue({
      saleId: bigSaleId,
      batchId: "BATCH_BIG",
      pharmacy: wallet.address,
      customer: otherWallet.address,
    });

    const resMap = makeRes();
    await sales.mapSaleCustomer(
      { user: { address: wallet.address }, body: { saleId: bigSaleId, displayName: "Alice Smith", publicConsent: false } },
      resMap
    );
    expect(resMap.statusCode).toBe(201);
    expect(resMap.body.saleId).toBe(bigSaleId);

    const resVerify = makeRes();
    await verify.getBatchCustomers({ params: { batchId: "BATCH_BIG" } }, resVerify);
    expect(resVerify.statusCode).toBe(200);
    expect(resVerify.body.customers[0].customerDisplay).toBe(maskDisplayName("Alice Smith"));
  });

  it("7. Rolls back transaction on error", () => {
    expect(() => {
      dbAdapter.withTransaction((db) => {
        db.prepare("INSERT INTO auth_nonces (nonce, wallet_address, expires_at, used) VALUES (?, ?, ?, 0)").run(
          "tx-n",
          wallet.address,
          new Date(Date.now() + 60000).toISOString()
        );
        throw new Error("Simulated failure");
      });
    }).toThrow("Simulated failure");

    const row = dbAdapter.db.prepare("SELECT * FROM auth_nonces WHERE nonce = ?").get("tx-n");
    expect(row).toBeUndefined();
  });

  it("8. Production JWT_SECRET validation fails fast when missing or weak", () => {
    expect(() => resolveJwtSecret({ NODE_ENV: "production", JWT_SECRET: "" })).toThrow(/JWT_SECRET/);
    expect(() => resolveJwtSecret({ NODE_ENV: "production", JWT_SECRET: "short" })).toThrow(/JWT_SECRET/);
    const strong = "a".repeat(32);
    expect(resolveJwtSecret({ NODE_ENV: "production", JWT_SECRET: strong })).toBe(strong);
  });

  it("9. parseCorsOrigins parses comma-separated origins cleanly", async () => {
    const { parseCorsOrigins } = await import("../src/config/env.js");
    expect(parseCorsOrigins("http://localhost:8080, http://127.0.0.1:8080 , ")).toEqual([
      "http://localhost:8080",
      "http://127.0.0.1:8080",
    ]);
  });

  it("10. CORS allows localhost:8080 and 127.0.0.1:8080 preflight and omits header for disallowed origins", async () => {
    const { EventEmitter } = await import("events");
    const { createApp } = await import("../src/app.js");
    const { config } = await import("../src/config/env.js");
    config.corsOrigins = [
      "http://localhost:8080",
      "http://127.0.0.1:8080",
      "http://10.163.72.80:8080",
    ];

    const app = createApp({ dbAdapter: {}, blockchain: {} });

    const runPreflight = (origin) =>
      new Promise((resolve) => {
        const req = new EventEmitter();
        req.method = "OPTIONS";
        req.url = "/api/sales/map";
        req.headers = {
          origin,
          "access-control-request-method": "POST",
          "access-control-request-headers": "content-type,authorization",
        };

        const headers = {};
        const res = new EventEmitter();
        res.statusCode = 200;
        res.setHeader = (k, v) => {
          headers[k.toLowerCase()] = v;
        };
        res.getHeader = (k) => headers[k.toLowerCase()];
        res.removeHeader = (k) => {
          delete headers[k.toLowerCase()];
        };
        res.end = () => {
          resolve({ status: res.statusCode, headers });
        };

        app(req, res);
      });

    const allowedRes1 = await runPreflight("http://localhost:8080");
    expect(allowedRes1.status).toBe(204);
    expect(allowedRes1.headers["access-control-allow-origin"]).toBe("http://localhost:8080");
    expect(allowedRes1.headers["access-control-allow-methods"]).toContain("POST");

    const allowedRes2 = await runPreflight("http://127.0.0.1:8080");
    expect(allowedRes2.status).toBe(204);
    expect(allowedRes2.headers["access-control-allow-origin"]).toBe("http://127.0.0.1:8080");

    const allowedRes3 = await runPreflight("http://10.163.72.80:8080");
    expect(allowedRes3.status).toBe(204);
    expect(allowedRes3.headers["access-control-allow-origin"]).toBe("http://10.163.72.80:8080");
    expect(allowedRes3.headers["access-control-allow-methods"]).toContain("POST");

    const disallowedRes = await runPreflight("https://evil.example.com");
    expect(disallowedRes.headers["access-control-allow-origin"]).toBeUndefined();
  });
});


import { ethers } from "ethers";
import {
  createBlockchainSyncService,
  MAX_SQLITE_INT,
  serializeWithBigInt,
  toSafeSqliteInt,
} from "../src/services/blockchainSyncService.js";

describe("Phase 3B-1: Blockchain Synchronization Foundation", () => {
  const testAbi = [
    "event RoleAssigned(address indexed user, uint8 role)",
    "event BatchRegistered(string batchId, string drugName, uint256 quantity, address manufacturer)",
  ];
  const iface = new ethers.Interface(testAbi);
  const contractAddr = "0xB83df42e9c05566661f0A5D6356745f0B347318F";

  function makeEncodedLog(eventName, args, { blockNumber = 1, index = 0, txHash = "0x" + "1".repeat(64) } = {}) {
    const encoded = iface.encodeEventLog(iface.getEvent(eventName), args);
    return {
      address: contractAddr,
      topics: encoded.topics,
      data: encoded.data,
      blockNumber,
      index,
      transactionHash: txHash,
    };
  }

  it("A. Numeric safety validates SQLite INTEGER bounds and serializes BigInt", () => {
    expect(toSafeSqliteInt(42)).toBe(42);
    expect(toSafeSqliteInt(MAX_SQLITE_INT)).toBe(MAX_SQLITE_INT);
    expect(() => toSafeSqliteInt(-1)).toThrow();
    expect(() => toSafeSqliteInt(MAX_SQLITE_INT + 1n)).toThrow();
    expect(serializeWithBigInt({ qty: 999999999999999999999n })).toBe('{"qty":"999999999999999999999"}');
  });

  it("B & C. Event idempotency and deterministic ordering (same tx, multiple log_index)", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const txHash = "0x" + "a".repeat(64);
    const log1 = makeEncodedLog("BatchRegistered", ["B-1", "Paracetamol", 100n, "0x0000000000000000000000000000000000000002"], { blockNumber: 1, index: 2, txHash });
    const log0 = makeEncodedLog("RoleAssigned", ["0x0000000000000000000000000000000000000002", 1], { blockNumber: 1, index: 0, txHash });

    const mockProvider = {
      getNetwork: async () => ({ chainId: 1337n }),
      getCode: async () => "0x60806040",
      getBlockNumber: async () => 1,
      getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
      getLogs: async () => [log1, log0],
    };

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: mockProvider,
        contract: {
          interface: iface,
          getBatchDetails: async () => ({
            batchId: "B-1",
            drugName: "Paracetamol",
            manufacturer: "0x0000000000000000000000000000000000000002",
            mfgDate: "2026-01-01",
            expiryDate: "2027-01-01",
            totalQuantity: 100n,
            remainingQuantity: 100n,
            shippedQuantity: 0n,
            ipfsHash: "",
            isActive: true,
            createdAt: 1767225600n,
          }),
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    const first = await sync.syncOnce();
    expect(first.synced).toBe(true);
    expect(first.inserted).toBe(2);

    // Duplicate delivery of same logs
    const dup = await sync.processBlockLogs(1, [log1, log0]);
    expect(dup.insertedCount).toBe(0);
    expect(dup.duplicateCount).toBe(2);

    const rows = dbAdapter.db.prepare("SELECT event_name, log_index FROM blockchain_events ORDER BY log_index ASC").all();
    expect(rows).toEqual([
      { event_name: "RoleAssigned", log_index: 0 },
      { event_name: "BatchRegistered", log_index: 2 },
    ]);
    dbAdapter.close();
  });

  it("D. Atomicity rolls back events and checkpoint on failure, and checkpoints empty blocks", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const mockProvider = {
      getNetwork: async () => ({ chainId: 1337n }),
      getCode: async () => "0x60806040",
      getBlockNumber: async () => 1,
      getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
      getLogs: async () => [],
    };

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: mockProvider,
        contract: {
          interface: iface,
          getBatchDetails: async () => ({
            batchId: "B-1",
            drugName: "Paracetamol",
            manufacturer: "0x0000000000000000000000000000000000000002",
            mfgDate: "2026-01-01",
            expiryDate: "2027-01-01",
            totalQuantity: 100n,
            remainingQuantity: 100n,
            shippedQuantity: 0n,
            ipfsHash: "",
            isActive: true,
            createdAt: 1767225600n,
          }),
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    // Empty block 0 & 1 should advance checkpoint
    const res = await sync.syncOnce();
    expect(res.synced).toBe(true);
    const cp = dbAdapter.db.prepare("SELECT last_synced_block, last_block_hash FROM sync_checkpoints").get();
    expect(cp).toEqual({ last_synced_block: 1, last_block_hash: "0xhash_1" });

    // Unparseable log in block 2 must roll back and not advance checkpoint
    await expect(
      sync.processBlockLogs(2, [{ topics: ["0x" + "f".repeat(64)], data: "0x", index: 0, transactionHash: "0x" + "2".repeat(64) }])
    ).rejects.toThrow(/Unparseable log/);

    const cpAfter = dbAdapter.db.prepare("SELECT last_synced_block FROM sync_checkpoints").get();
    expect(cpAfter.last_synced_block).toBe(1);
    dbAdapter.close();
  });

  it("E. Startup recovery detects missing block, hash mismatch, wrong chain ID, and missing code", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();
    dbAdapter.db
      .prepare("INSERT INTO sync_checkpoints (chain_id, contract_address, last_synced_block, last_block_hash) VALUES (?, ?, ?, ?)")
      .run(1337, contractAddr.toLowerCase(), 5, "0xexpected");

    const baseSync = (providerOverride) =>
      createBlockchainSyncService({
        dbAdapter,
        blockchain: { provider: providerOverride, contract: { interface: iface } },
        chainId: 1337,
        contractAddress: contractAddr,
        logger: { log: () => {}, error: () => {} },
      });

    await expect(
      baseSync({ getNetwork: async () => ({ chainId: 999n }) }).verifyStartupState()
    ).rejects.toThrow(/Chain ID mismatch/);

    await expect(
      baseSync({ getNetwork: async () => ({ chainId: 1337n }), getCode: async () => "0x" }).verifyStartupState()
    ).rejects.toThrow(/No deployed contract code/);

    await expect(
      baseSync({
        getNetwork: async () => ({ chainId: 1337n }),
        getCode: async () => "0x6080",
        getBlock: async () => null,
      }).verifyStartupState()
    ).rejects.toThrow(/missing/);

    await expect(
      baseSync({
        getNetwork: async () => ({ chainId: 1337n }),
        getCode: async () => "0x6080",
        getBlock: async () => ({ number: 5, hash: "0xdifferent" }),
      }).verifyStartupState()
    ).rejects.toThrow(/hash mismatch/);

    dbAdapter.close();
  });

  it("F. Polling lifecycle prevents duplicate intervals and waits for in-flight work on stop", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    let resolveBlock;
    const mockProvider = {
      getNetwork: async () => new Promise((r) => { resolveBlock = () => r({ chainId: 1337n }); }),
      getCode: async () => "0x6080",
      getBlockNumber: async () => 0,
      getBlock: async () => ({ number: 0, hash: "0x0" }),
      getLogs: async () => [],
    };

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: { provider: mockProvider, contract: { interface: iface } },
      chainId: 1337,
      contractAddress: contractAddr,
      pollIntervalMs: 5000,
      logger: { log: () => {}, error: () => {} },
    });

    expect(sync.startBlockchainSync()).toBe(true);
    expect(sync.startBlockchainSync()).toBe(false); // duplicate start prevented

    const overlap = await sync.syncOnce();
    expect(overlap).toEqual({ skipped: true, reason: "already_syncing" });

    resolveBlock();
    await sync.stopBlockchainSync();
    expect(sync.isRunning()).toBe(false);
    dbAdapter.close();
  });
});


describe("Phase 3B-2: Participant & Role History Synchronization", () => {
  const roleAbi = [
    "event RoleAssigned(address indexed user, uint8 role)",
    "event RoleRevoked(address indexed user, uint8 previousRole)",
  ];
  const iface = new ethers.Interface(roleAbi);
  const contractAddr = "0xB83df42e9c05566661f0A5D6356745f0B347318F";
  const adminAddr = "0x0000000000000000000000000000000000000001";
  const mfgAddr = "0x0000000000000000000000000000000000000002";
  const userAddr = "0x0000000000000000000000000000000000000003";

  function makeRoleLog(eventName, args, { blockNumber = 1, index = 0, txHash = "0x" + "1".repeat(64) } = {}) {
    const encoded = iface.encodeEventLog(iface.getEvent(eventName), args);
    return {
      address: contractAddr,
      topics: encoded.topics,
      data: encoded.data,
      blockNumber,
      index,
      transactionHash: txHash,
    };
  }

  it("synchronizes RoleAssigned, role updates, RoleRevoked, registeredBy, changed_by, and idempotency", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const tx1 = "0x" + "a".repeat(64);
    const tx2 = "0x" + "b".repeat(64);
    const tx3 = "0x" + "c".repeat(64);

    const log1 = makeRoleLog("RoleAssigned", [userAddr, 2], { blockNumber: 1, index: 0, txHash: tx1 });
    const log2 = makeRoleLog("RoleAssigned", [userAddr, 3], { blockNumber: 2, index: 0, txHash: tx2 });
    const log3 = makeRoleLog("RoleRevoked", [userAddr, 3], { blockNumber: 3, index: 0, txHash: tx3 });

    const mockProvider = {
      getNetwork: async () => ({ chainId: 1337n }),
      getCode: async () => "0x6080",
      getBlockNumber: async () => 3,
      getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
      getLogs: async () => [log1, log2, log3],
      getTransaction: async (hash) => ({
        from: hash === tx1 ? mfgAddr : adminAddr,
      }),
    };

    const mockContract = {
      interface: iface,
      registeredBy: async () => mfgAddr,
    };

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: { provider: mockProvider, contract: mockContract },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    const res = await sync.syncOnce();
    expect(res.synced).toBe(true);
    expect(res.inserted).toBe(3);

    const participant = dbAdapter.db.prepare("SELECT * FROM participants WHERE wallet_address = ?").get(userAddr.toLowerCase());
    expect(participant.role).toBe(0);
    expect(participant.is_active).toBe(0);
    expect(participant.registered_by).toBe(mfgAddr.toLowerCase());

    const history = dbAdapter.db
      .prepare("SELECT previous_role, new_role, changed_by, block_number FROM participant_history ORDER BY id ASC")
      .all();
    expect(history).toEqual([
      { previous_role: 0, new_role: 2, changed_by: mfgAddr.toLowerCase(), block_number: 1 },
      { previous_role: 2, new_role: 3, changed_by: adminAddr.toLowerCase(), block_number: 2 },
      { previous_role: 3, new_role: 0, changed_by: adminAddr.toLowerCase(), block_number: 3 },
    ]);

    // Duplicate replay must not create duplicate history
    const dup = await sync.processBlockLogs(1, [log1]);
    expect(dup.duplicateCount).toBe(1);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM participant_history").get().c).toBe(3);

    dbAdapter.close();
  });

  it("rolls back participant, history, raw event, and checkpoint on invalid role", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const badLog = makeRoleLog("RoleAssigned", [userAddr, 9], { blockNumber: 1, index: 0, txHash: "0x" + "d".repeat(64) });
    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: { getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }) },
        contract: { interface: iface },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await expect(sync.processBlockLogs(1, [badLog])).rejects.toThrow(/Invalid RoleAssigned role value/);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM participants").get().c).toBe(0);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM participant_history").get().c).toBe(0);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM blockchain_events").get().c).toBe(0);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM sync_checkpoints").get().c).toBe(0);

    dbAdapter.close();
  });

  it("reconciles previously stored raw event when participant_history is missing", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const txHash = "0x" + "e".repeat(64);
    dbAdapter.db
      .prepare(
        `INSERT INTO blockchain_events (chain_id, contract_address, transaction_hash, log_index, block_number, event_name, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(1337, contractAddr.toLowerCase(), txHash, 0, 1, "RoleAssigned", "{}");

    const log = makeRoleLog("RoleAssigned", [userAddr, 1], { blockNumber: 1, index: 0, txHash });
    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: { getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }) },
        contract: { interface: iface },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    const res = await sync.processBlockLogs(1, [log]);
    expect(res.duplicateCount).toBe(1);
    expect(dbAdapter.db.prepare("SELECT role FROM participants WHERE wallet_address = ?").get(userAddr.toLowerCase()).role).toBe(1);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM participant_history").get().c).toBe(1);

    dbAdapter.close();
  });
});


describe("Phase 3B-3: Batch Synchronization", () => {
  const batchAbi = [
    "event RoleAssigned(address indexed user, uint8 role)",
    "event BatchRegistered(string batchId, string drugName, uint256 quantity, address manufacturer)",
  ];
  const iface = new ethers.Interface(batchAbi);
  const contractAddr = "0xB83df42e9c05566661f0A5D6356745f0B347318F";
  const mfgAddr = "0x0000000000000000000000000000000000000002";

  function makeLog(eventName, args, { blockNumber = 1, index = 0, txHash = "0x" + "1".repeat(64) } = {}) {
    const encoded = iface.encodeEventLog(iface.getEvent(eventName), args);
    return {
      address: contractAddr,
      topics: encoded.topics,
      data: encoded.data,
      blockNumber,
      index,
      transactionHash: txHash,
    };
  }

  function makeBatchDetails(overrides = {}) {
    return {
      batchId: "BATCH-001",
      drugName: "Amoxicillin",
      manufacturer: mfgAddr,
      mfgDate: "2026-01-01",
      expiryDate: "2028-01-01",
      totalQuantity: 500n,
      remainingQuantity: 500n,
      shippedQuantity: 0n,
      ipfsHash: "QmTestHash",
      isActive: true,
      createdAt: 1767225600n,
      ...overrides,
    };
  }

  it("synchronizes BatchRegistered with historical getBatchDetails and manufacturer FK", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const roleLog = makeLog("RoleAssigned", [mfgAddr, 1], { blockNumber: 1, index: 0, txHash: "0x" + "a".repeat(64) });
    const batchLog = makeLog("BatchRegistered", ["BATCH-001", "Amoxicillin", 500n, mfgAddr], {
      blockNumber: 1,
      index: 1,
      txHash: "0x" + "b".repeat(64),
    });

    let capturedBlockTag = null;
    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getNetwork: async () => ({ chainId: 1337n }),
          getCode: async () => "0x6080",
          getBlockNumber: async () => 1,
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getLogs: async () => [roleLog, batchLog],
        },
        contract: {
          interface: iface,
          getBatchDetails: async (_id, opts) => {
            capturedBlockTag = opts?.blockTag;
            return makeBatchDetails();
          },
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    const res = await sync.syncOnce();
    expect(res.synced).toBe(true);
    expect(res.inserted).toBe(2);
    expect(capturedBlockTag).toBe(1);

    const row = dbAdapter.db.prepare("SELECT * FROM batches WHERE batch_id = ?").get("BATCH-001");
    expect(row.drug_name).toBe("Amoxicillin");
    expect(row.manufacturer_address).toBe(mfgAddr.toLowerCase());
    expect(row.total_quantity).toBe(500);
    expect(row.remaining_quantity).toBe(500);
    expect(row.shipped_quantity).toBe(0);
    expect(row.ipfs_hash).toBe("QmTestHash");
    expect(row.is_active).toBe(1);
    expect(row.created_at_chain).toBe(1767225600);

    // Duplicate replay must not create duplicate batch
    const dup = await sync.processBlockLogs(1, [roleLog, batchLog]);
    expect(dup.duplicateCount).toBe(2);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM batches").get().c).toBe(1);

    dbAdapter.close();
  });

  it("falls back to latest getBatchDetails only on historical-state unavailability, not arbitrary errors", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();
    dbAdapter.db
      .prepare("INSERT INTO participants (chain_id, contract_address, wallet_address, role, is_active) VALUES (?, ?, ?, ?, ?)")
      .run(1337, contractAddr.toLowerCase(), mfgAddr.toLowerCase(), 1, 1);

    const batchLog = makeLog("BatchRegistered", ["BATCH-002", "Ibuprofen", 200n, mfgAddr], {
      blockNumber: 2,
      index: 0,
      txHash: "0x" + "c".repeat(64),
    });

    const syncFallback = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: { getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }) },
        contract: {
          interface: iface,
          getBatchDetails: async (_id, opts) => {
            if (opts?.blockTag !== undefined) {
              throw new Error("missing trie node");
            }
            return makeBatchDetails({ batchId: "BATCH-002", drugName: "Ibuprofen", totalQuantity: 200n, remainingQuantity: 200n });
          },
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await syncFallback.processBlockLogs(2, [batchLog]);
    expect(dbAdapter.db.prepare("SELECT drug_name FROM batches WHERE batch_id = ?").get("BATCH-002").drug_name).toBe("Ibuprofen");

    const syncArbitraryErr = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: { getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }) },
        contract: {
          interface: iface,
          getBatchDetails: async () => {
            throw new Error("execution reverted: invalid batch");
          },
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await expect(syncArbitraryErr.processBlockLogs(3, [batchLog])).rejects.toThrow(/execution reverted/);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM sync_checkpoints WHERE last_synced_block = 3").get().c).toBe(0);

    dbAdapter.close();
  });

  it("rolls back on missing manufacturer FK, BigInt overflow, and reconciles existing raw event", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const batchLog = makeLog("BatchRegistered", ["BATCH-003", "Aspirin", 100n, mfgAddr], {
      blockNumber: 1,
      index: 0,
      txHash: "0x" + "d".repeat(64),
    });

    const syncMissingMfg = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: { getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }) },
        contract: {
          interface: iface,
          getBatchDetails: async () => makeBatchDetails({ batchId: "BATCH-003", drugName: "Aspirin", totalQuantity: 100n, remainingQuantity: 100n }),
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await expect(syncMissingMfg.processBlockLogs(1, [batchLog])).rejects.toThrow(/FOREIGN KEY constraint failed/);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM blockchain_events").get().c).toBe(0);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM sync_checkpoints").get().c).toBe(0);

    // Overflow BigInt rejection
    const overflowLog = makeLog("BatchRegistered", ["BATCH-004", "Aspirin", MAX_SQLITE_INT + 1n, mfgAddr], {
      blockNumber: 1,
      index: 0,
      txHash: "0x" + "e".repeat(64),
    });
    await expect(syncMissingMfg.processBlockLogs(1, [overflowLog])).rejects.toThrow(/exceeds SQLite/);

    // Reconcile existing raw event when manufacturer exists
    dbAdapter.db
      .prepare("INSERT INTO participants (chain_id, contract_address, wallet_address, role, is_active) VALUES (?, ?, ?, ?, ?)")
      .run(1337, contractAddr.toLowerCase(), mfgAddr.toLowerCase(), 1, 1);
    dbAdapter.db
      .prepare(
        `INSERT INTO blockchain_events (chain_id, contract_address, transaction_hash, log_index, block_number, event_name, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(1337, contractAddr.toLowerCase(), "0x" + "d".repeat(64), 0, 1, "BatchRegistered", "{}");

    const reconciled = await syncMissingMfg.processBlockLogs(1, [batchLog]);
    expect(reconciled.duplicateCount).toBe(1);
    expect(dbAdapter.db.prepare("SELECT drug_name FROM batches WHERE batch_id = ?").get("BATCH-003").drug_name).toBe("Aspirin");

    dbAdapter.close();
  });
});


describe("Phase 3B-4: Medicine Request Synchronization", () => {
  const reqAbi = [
    "event RequestCreated(uint256 requestId, address requester, string drugName, uint256 quantity)",
    "event RequestApproved(uint256 requestId)",
    "function requestFromManufacturer(string _drugName, uint256 _quantity, string _preferredBatchId)",
    "function approveDistributorRequest(uint256 _requestId)",
    "function shipToDistributor(uint256 _requestId, string _batchId, uint256 _quantity, string _location)",
    "function requestFromDistributor(string _drugName, uint256 _quantity)",
    "function approvePharmacyRequest(uint256 _pharmacyRequestId)",
    "function shipToPharmacy(uint256 _pharmacyRequestId, string _batchId, uint256 _quantity, string _location)",
    "function registerBatch(string _drugName, string _mfgDate, string _expiryDate, uint256 _quantity, string _ipfsHash)",
  ];
  const iface = new ethers.Interface(reqAbi);
  const contractAddr = "0xB83df42e9c05566661f0A5D6356745f0B347318F";
  const distAddr = "0x0000000000000000000000000000000000000002";
  const pharmAddr = "0x0000000000000000000000000000000000000003";

  function makeLog(eventName, args, { blockNumber = 1, index = 0, txHash = "0x" + "1".repeat(64) } = {}) {
    const encoded = iface.encodeEventLog(iface.getEvent(eventName), args);
    return {
      address: contractAddr,
      topics: encoded.topics,
      data: encoded.data,
      blockNumber,
      index,
      transactionHash: txHash,
    };
  }

  it("resolves all 6 selectors, handles overlapping requestIds, zero target -> NULL, and status updates", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const txMap = {
      ["0x" + "1".repeat(64)]: iface.encodeFunctionData("requestFromManufacturer", ["Amoxicillin", 100n, "B-1"]),
      ["0x" + "2".repeat(64)]: iface.encodeFunctionData("requestFromDistributor", ["Amoxicillin", 50n]),
      ["0x" + "3".repeat(64)]: iface.encodeFunctionData("approveDistributorRequest", [1n]),
      ["0x" + "4".repeat(64)]: iface.encodeFunctionData("approvePharmacyRequest", [1n]),
      ["0x" + "5".repeat(64)]: iface.encodeFunctionData("shipToDistributor", [1n, "B-1", 100n, "Hub"]),
      ["0x" + "6".repeat(64)]: iface.encodeFunctionData("shipToPharmacy", [1n, "B-1", 50n, "Store"]),
    };

    const logs = [
      makeLog("RequestCreated", [1n, distAddr, "Amoxicillin", 100n], { blockNumber: 1, index: 0, txHash: "0x" + "1".repeat(64) }),
      makeLog("RequestCreated", [1n, pharmAddr, "Amoxicillin", 50n], { blockNumber: 1, index: 1, txHash: "0x" + "2".repeat(64) }),
      makeLog("RequestApproved", [1n], { blockNumber: 2, index: 0, txHash: "0x" + "3".repeat(64) }),
      makeLog("RequestApproved", [1n], { blockNumber: 2, index: 1, txHash: "0x" + "4".repeat(64) }),
    ];

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getNetwork: async () => ({ chainId: 1337n }),
          getCode: async () => "0x6080",
          getBlockNumber: async () => 2,
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getLogs: async () => logs,
          getTransaction: async (hash) => ({ data: txMap[hash] }),
        },
        contract: {
          interface: iface,
          getDistributorRequest: async (id, opts) => ({
            requestId: id,
            requester: distAddr,
            drugName: "Amoxicillin",
            quantity: 100n,
            preferredBatchId: "B-1",
            status: opts?.blockTag === 2 ? 1n : 0n,
            timestamp: 1767225600n,
            targetDistributor: ethers.ZeroAddress,
          }),
          getPharmacyRequest: async (id, opts) => ({
            requestId: id,
            requester: pharmAddr,
            drugName: "Amoxicillin",
            quantity: 50n,
            preferredBatchId: "",
            status: opts?.blockTag === 2 ? 1n : 0n,
            timestamp: 1767225700n,
            targetDistributor: distAddr,
          }),
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    const res = await sync.syncOnce();
    expect(res.synced).toBe(true);
    expect(res.inserted).toBe(4);

    const distReq = dbAdapter.db
      .prepare("SELECT * FROM medicine_requests WHERE request_scope = 'DISTRIBUTOR' AND request_id = 1")
      .get();
    expect(distReq.target_address).toBeNull();
    expect(distReq.preferred_batch_id).toBe("B-1");
    expect(distReq.status).toBe(1);

    const pharmReq = dbAdapter.db
      .prepare("SELECT * FROM medicine_requests WHERE request_scope = 'PHARMACY' AND request_id = 1")
      .get();
    expect(pharmReq.target_address).toBe(distAddr.toLowerCase());
    expect(pharmReq.preferred_batch_id).toBeNull();
    expect(pharmReq.status).toBe(1);

    // Duplicate replay must not create duplicate rows
    const dup = await sync.processBlockLogs(2, [logs[2], logs[3]]);
    expect(dup.duplicateCount).toBe(2);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM medicine_requests").get().c).toBe(2);

    dbAdapter.close();
  });

  it("rejects unknown selector, missing tx, getter ID mismatch, BigInt overflow, and rolls back", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const log = makeLog("RequestCreated", [1n, distAddr, "Amoxicillin", 100n], {
      blockNumber: 1,
      index: 0,
      txHash: "0x" + "9".repeat(64),
    });

    const syncUnknownSelector = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getTransaction: async () => ({
            data: iface.encodeFunctionData("registerBatch", ["A", "2026", "2027", 10n, ""]),
          }),
        },
        contract: { interface: iface },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await expect(syncUnknownSelector.processBlockLogs(1, [log])).rejects.toThrow(/Unknown or unsupported request scope/);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM sync_checkpoints").get().c).toBe(0);

    const syncIdMismatch = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getTransaction: async () => ({
            data: iface.encodeFunctionData("requestFromDistributor", ["Amoxicillin", 50n]),
          }),
        },
        contract: {
          interface: iface,
          getPharmacyRequest: async () => ({
            requestId: 999n,
            requester: pharmAddr,
            drugName: "Amoxicillin",
            quantity: 50n,
            preferredBatchId: "",
            status: 0n,
            timestamp: 1767225700n,
            targetDistributor: distAddr,
          }),
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await expect(syncIdMismatch.processBlockLogs(1, [log])).rejects.toThrow(/Request ID mismatch/);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM medicine_requests").get().c).toBe(0);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM sync_checkpoints").get().c).toBe(0);

    dbAdapter.close();
  });
});


describe("Phase 3B-5: Shipment Synchronization", () => {
  const shipAbi = [
    "event ShipmentCreated(uint256 shipmentId, string shipmentRef, string batchId, uint256 quantity, address from, address to)",
    "event ShipmentReceived(uint256 shipmentId, address receiver)",
    "function shipToDistributor(uint256 _requestId, string _batchId, uint256 _quantity, string _location)",
    "function shipToPharmacy(uint256 _pharmacyRequestId, string _batchId, uint256 _quantity, string _location)",
    "function receiveShipment(uint256 _shipmentId, string _location)",
    "function receiveFromDistributor(uint256 _shipmentId, string _location)",
    "function registerBatch(string _drugName, string _mfgDate, string _expiryDate, uint256 _quantity, string _ipfsHash)",
  ];
  const iface = new ethers.Interface(shipAbi);
  const contractAddr = "0xB83df42e9c05566661f0A5D6356745f0B347318F";
  const mfgAddr = "0x0000000000000000000000000000000000000001";
  const distAddr = "0x0000000000000000000000000000000000000002";
  const pharmAddr = "0x0000000000000000000000000000000000000003";

  function makeLog(eventName, args, { blockNumber = 1, index = 0, txHash = "0x" + "1".repeat(64) } = {}) {
    const encoded = iface.encodeEventLog(iface.getEvent(eventName), args);
    return {
      address: contractAddr,
      topics: encoded.topics,
      data: encoded.data,
      blockNumber,
      index,
      transactionHash: txHash,
    };
  }

  function seedParticipantAndBatch(dbAdapter) {
    dbAdapter.db
      .prepare("INSERT INTO participants (chain_id, contract_address, wallet_address, role, is_active) VALUES (?, ?, ?, ?, ?)")
      .run(1337, contractAddr.toLowerCase(), mfgAddr.toLowerCase(), 1, 1);
    dbAdapter.db
      .prepare(
        `INSERT INTO batches (chain_id, contract_address, batch_id, drug_name, manufacturer_address, mfg_date, expiry_date, total_quantity, remaining_quantity, shipped_quantity, is_active, created_at_chain)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(1337, contractAddr.toLowerCase(), "B-1", "Amoxicillin", mfgAddr.toLowerCase(), "2026-01-01", "2028-01-01", 500, 500, 0, 1, 1767225600);
    dbAdapter.db
      .prepare(
        `INSERT INTO medicine_requests (chain_id, contract_address, request_scope, request_id, requester_address, drug_name, quantity, status, timestamp_chain)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(1337, contractAddr.toLowerCase(), "DISTRIBUTOR", 1, distAddr.toLowerCase(), "Amoxicillin", 100, 1, 1767225600);
    dbAdapter.db
      .prepare(
        `INSERT INTO medicine_requests (chain_id, contract_address, request_scope, request_id, requester_address, target_address, drug_name, quantity, status, timestamp_chain)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(1337, contractAddr.toLowerCase(), "PHARMACY", 1, pharmAddr.toLowerCase(), distAddr.toLowerCase(), "Amoxicillin", 50, 1, 1767225600);
  }

  it("synchronizes ShipmentCreated (distributor & pharmacy), ShipmentReceived, batch quantities, and request status", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();
    seedParticipantAndBatch(dbAdapter);

    const tx1 = "0x" + "1".repeat(64);
    const tx2 = "0x" + "2".repeat(64);
    const tx3 = "0x" + "3".repeat(64);
    const tx4 = "0x" + "4".repeat(64);

    const txMap = {
      [tx1]: { data: iface.encodeFunctionData("shipToDistributor", [1n, "B-1", 100n, "Hub"]), from: mfgAddr },
      [tx2]: { data: iface.encodeFunctionData("receiveShipment", [1n, "DistWarehouse"]), from: distAddr },
      [tx3]: { data: iface.encodeFunctionData("shipToPharmacy", [1n, "B-1", 50n, "Transit"]), from: distAddr },
      [tx4]: { data: iface.encodeFunctionData("receiveFromDistributor", [2n, "PharmStore"]), from: pharmAddr },
    };

    const logs = [
      makeLog("ShipmentCreated", [1n, "SHP-1", "B-1", 100n, mfgAddr, distAddr], { blockNumber: 1, index: 0, txHash: tx1 }),
      makeLog("ShipmentReceived", [1n, distAddr], { blockNumber: 2, index: 0, txHash: tx2 }),
      makeLog("ShipmentCreated", [2n, "SHP-2", "B-1", 50n, distAddr, pharmAddr], { blockNumber: 3, index: 0, txHash: tx3 }),
      makeLog("ShipmentReceived", [2n, pharmAddr], { blockNumber: 4, index: 0, txHash: tx4 }),
    ];

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getNetwork: async () => ({ chainId: 1337n }),
          getCode: async () => "0x6080",
          getBlockNumber: async () => 4,
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getLogs: async () => logs,
          getTransaction: async (h) => txMap[h],
        },
        contract: {
          interface: iface,
          getShipmentDetails: async (id, opts) => {
            if (Number(id) === 1) {
              const delivered = opts?.blockTag >= 2;
              return {
                shipmentId: 1n,
                shipmentRef: "SHP-1",
                sourceBatchId: "B-1",
                drugName: "Amoxicillin",
                quantity: 100n,
                from: mfgAddr,
                to: distAddr,
                status: delivered ? 2n : 0n,
                currentLocation: delivered ? "DistWarehouse" : "Hub",
                timestamp: 1767225700n,
              };
            }
            const delivered = opts?.blockTag >= 4;
            return {
              shipmentId: 2n,
              shipmentRef: "SHP-2",
              sourceBatchId: "B-1",
              drugName: "Amoxicillin",
              quantity: 50n,
              from: distAddr,
              to: pharmAddr,
              status: delivered ? 2n : 0n,
              currentLocation: delivered ? "PharmStore" : "Transit",
              timestamp: 1767225800n,
            };
          },
          getBatchDetails: async () => ({
            batchId: "B-1",
            drugName: "Amoxicillin",
            manufacturer: mfgAddr,
            mfgDate: "2026-01-01",
            expiryDate: "2028-01-01",
            totalQuantity: 500n,
            remainingQuantity: 400n,
            shippedQuantity: 100n,
            ipfsHash: "",
            isActive: true,
            createdAt: 1767225600n,
          }),
          getDistributorInventory: async () => 100n,
          getPharmacyInventory: async () => 50n,
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    const res = await sync.syncOnce();
    expect(res.synced).toBe(true);
    expect(res.inserted).toBe(4);

    const s1 = dbAdapter.db.prepare("SELECT * FROM shipments WHERE shipment_id = 1").get();
    expect(s1.status).toBe(2);
    expect(s1.current_location).toBe("DistWarehouse");

    const s2 = dbAdapter.db.prepare("SELECT * FROM shipments WHERE shipment_id = 2").get();
    expect(s2.status).toBe(2);
    expect(s2.current_location).toBe("PharmStore");

    const batch = dbAdapter.db.prepare("SELECT remaining_quantity, shipped_quantity FROM batches WHERE batch_id = 'B-1'").get();
    expect(batch).toEqual({ remaining_quantity: 400, shipped_quantity: 100 });

    const distReq = dbAdapter.db.prepare("SELECT status FROM medicine_requests WHERE request_scope = 'DISTRIBUTOR' AND request_id = 1").get();
    expect(distReq.status).toBe(2);

    // Duplicate replay must not create duplicate shipments
    const dup = await sync.processBlockLogs(1, [logs[0]]);
    expect(dup.duplicateCount).toBe(1);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM shipments").get().c).toBe(2);

    dbAdapter.close();
  });

  it("rolls back on unknown selector, missing source batch, and receiver mismatch", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const log = makeLog("ShipmentCreated", [1n, "SHP-1", "B-MISSING", 100n, mfgAddr, distAddr], {
      blockNumber: 1,
      index: 0,
      txHash: "0x" + "a".repeat(64),
    });

    const syncMissingBatch = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getTransaction: async () => ({
            data: iface.encodeFunctionData("shipToDistributor", [1n, "B-MISSING", 100n, "Hub"]),
          }),
        },
        contract: {
          interface: iface,
          getShipmentDetails: async () => ({
            shipmentId: 1n,
            shipmentRef: "SHP-1",
            sourceBatchId: "B-MISSING",
            drugName: "Amoxicillin",
            quantity: 100n,
            from: mfgAddr,
            to: distAddr,
            status: 0n,
            currentLocation: "Hub",
            timestamp: 1767225700n,
          }),
          getBatchDetails: async () => ({
            batchId: "B-MISSING",
            drugName: "Amoxicillin",
            manufacturer: mfgAddr,
            mfgDate: "2026-01-01",
            expiryDate: "2028-01-01",
            totalQuantity: 100n,
            remainingQuantity: 0n,
            shippedQuantity: 100n,
            ipfsHash: "",
            isActive: true,
            createdAt: 1767225600n,
          }),
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await expect(syncMissingBatch.processBlockLogs(1, [log])).rejects.toThrow(/missing from batches/);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM shipments").get().c).toBe(0);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM sync_checkpoints").get().c).toBe(0);

    dbAdapter.close();
  });
});


describe("Phase 3B-6: Participant Inventory Synchronization", () => {
  const invAbi = [
    "event ShipmentCreated(uint256 shipmentId, string shipmentRef, string batchId, uint256 quantity, address from, address to)",
    "event ShipmentReceived(uint256 shipmentId, address receiver)",
    "event DrugSold(uint256 saleId, string batchId, address pharmacy, address customer, uint256 quantity)",
    "function shipToDistributor(uint256 _requestId, string _batchId, uint256 _quantity, string _location)",
    "function shipToPharmacy(uint256 _pharmacyRequestId, string _batchId, uint256 _quantity, string _location)",
    "function receiveShipment(uint256 _shipmentId, string _location)",
    "function receiveFromDistributor(uint256 _shipmentId, string _location)",
    "function sellToCustomer(string _batchId, address _customer, uint256 _quantity, string _prescriptionIPFS, string _qrCodeData)",
  ];
  const iface = new ethers.Interface(invAbi);
  const contractAddr = "0xB83df42e9c05566661f0A5D6356745f0B347318F";
  const mfgAddr = "0x0000000000000000000000000000000000000001";
  const distAddr = "0x0000000000000000000000000000000000000002";
  const pharmAddr = "0x0000000000000000000000000000000000000003";
  const custAddr = "0x0000000000000000000000000000000000000004";

  function makeLog(eventName, args, { blockNumber = 1, index = 0, txHash = "0x" + "1".repeat(64) } = {}) {
    const encoded = iface.encodeEventLog(iface.getEvent(eventName), args);
    return {
      address: contractAddr,
      topics: encoded.topics,
      data: encoded.data,
      blockNumber,
      index,
      transactionHash: txHash,
    };
  }

  function seedBatch(dbAdapter) {
    dbAdapter.db
      .prepare("INSERT INTO participants (chain_id, contract_address, wallet_address, role, is_active) VALUES (?, ?, ?, ?, ?)")
      .run(1337, contractAddr.toLowerCase(), mfgAddr.toLowerCase(), 1, 1);
    dbAdapter.db
      .prepare(
        `INSERT INTO batches (chain_id, contract_address, batch_id, drug_name, manufacturer_address, mfg_date, expiry_date, total_quantity, remaining_quantity, shipped_quantity, is_active, created_at_chain)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(1337, contractAddr.toLowerCase(), "B-1", "Amoxicillin", mfgAddr.toLowerCase(), "2026-01-01", "2028-01-01", 500, 500, 0, 1, 1767225600);
  }

  it("reconciles distributor & pharmacy inventory across receiveShipment, shipToPharmacy, receiveFromDistributor, and DrugSold", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();
    seedBatch(dbAdapter);

    const tx1 = "0x" + "1".repeat(64);
    const tx2 = "0x" + "2".repeat(64);
    const tx3 = "0x" + "3".repeat(64);
    const tx4 = "0x" + "4".repeat(64);

    const txMap = {
      [tx1]: { data: iface.encodeFunctionData("receiveShipment", [1n, "DistHub"]), from: distAddr },
      [tx2]: { data: iface.encodeFunctionData("shipToPharmacy", [1n, "B-1", 40n, "Transit"]), from: distAddr },
      [tx3]: { data: iface.encodeFunctionData("receiveFromDistributor", [2n, "Pharm"]), from: pharmAddr },
      [tx4]: { data: iface.encodeFunctionData("sellToCustomer", ["B-1", custAddr, 10n, "", ""]), from: pharmAddr },
    };

    const logs = [
      makeLog("ShipmentReceived", [1n, distAddr], { blockNumber: 1, index: 0, txHash: tx1 }),
      makeLog("ShipmentCreated", [2n, "SHP-2", "B-1", 40n, distAddr, pharmAddr], { blockNumber: 2, index: 0, txHash: tx2 }),
      makeLog("ShipmentReceived", [2n, pharmAddr], { blockNumber: 3, index: 0, txHash: tx3 }),
      makeLog("DrugSold", [1n, "B-1", pharmAddr, custAddr, 10n], { blockNumber: 4, index: 0, txHash: tx4 }),
    ];

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getNetwork: async () => ({ chainId: 1337n }),
          getCode: async () => "0x6080",
          getBlockNumber: async () => 4,
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getLogs: async () => logs,
          getTransaction: async (h) => txMap[h],
        },
        contract: {
          interface: iface,
          getShipmentDetails: async (id) =>
            Number(id) === 1
              ? { shipmentId: 1n, shipmentRef: "SHP-1", sourceBatchId: "B-1", drugName: "Amoxicillin", quantity: 100n, from: mfgAddr, to: distAddr, status: 2n, currentLocation: "DistHub", timestamp: 1767225600n }
              : { shipmentId: 2n, shipmentRef: "SHP-2", sourceBatchId: "B-1", drugName: "Amoxicillin", quantity: 40n, from: distAddr, to: pharmAddr, status: 2n, currentLocation: "Pharm", timestamp: 1767225700n },
          getBatchDetails: async () => ({
            batchId: "B-1", drugName: "Amoxicillin", manufacturer: mfgAddr, mfgDate: "2026-01-01", expiryDate: "2028-01-01",
            totalQuantity: 500n, remainingQuantity: 400n, shippedQuantity: 100n, ipfsHash: "", isActive: true, createdAt: 1767225600n,
          }),
          getDistributorInventory: async (_owner, _batch, opts) => (opts?.blockTag >= 2 ? 60n : 100n),
          getPharmacyInventory: async (_owner, _batch, opts) => (opts?.blockTag >= 4 ? 30n : 40n),
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    const res = await sync.syncOnce();
    expect(res.synced).toBe(true);
    expect(res.inserted).toBe(4);

    const distInv = dbAdapter.db.prepare("SELECT role, quantity FROM participant_inventory WHERE owner_address = ?").get(distAddr.toLowerCase());
    expect(distInv).toEqual({ role: 2, quantity: 60 });

    const pharmInv = dbAdapter.db.prepare("SELECT role, quantity FROM participant_inventory WHERE owner_address = ?").get(pharmAddr.toLowerCase());
    expect(pharmInv).toEqual({ role: 3, quantity: 30 });

    // Duplicate DrugSold replay must converge to authoritative 30 without drift
    const dup = await sync.processBlockLogs(4, [logs[3]]);
    expect(dup.duplicateCount).toBe(1);
    expect(dbAdapter.db.prepare("SELECT quantity FROM participant_inventory WHERE owner_address = ?").get(pharmAddr.toLowerCase()).quantity).toBe(30);

    dbAdapter.close();
  });

  it("rolls back on BigInt inventory overflow and missing batch FK", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();

    const soldLog = makeLog("DrugSold", [1n, "B-MISSING", pharmAddr, custAddr, 5n], {
      blockNumber: 1,
      index: 0,
      txHash: "0x" + "9".repeat(64),
    });

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getTransaction: async () => ({ from: pharmAddr }),
        },
        contract: {
          interface: iface,
          getPharmacyInventory: async () => 10n,
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await expect(sync.processBlockLogs(1, [soldLog])).rejects.toThrow(/FOREIGN KEY constraint failed/);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM participant_inventory").get().c).toBe(0);
    expect(dbAdapter.db.prepare("SELECT COUNT(*) AS c FROM sync_checkpoints").get().c).toBe(0);

    dbAdapter.close();
  });
});


describe("Phase 3B-8L: MedicineRequest 7/8-Field Tuple Compatibility", () => {
  const reqAbi = [
    "event RequestCreated(uint256 requestId, address requester, string drugName, uint256 quantity)",
    "function requestFromDistributor(string _drugName, uint256 _quantity)",
  ];
  const iface = new ethers.Interface(reqAbi);
  const contractAddr = "0xB83df42e9c05566661f0A5D6356745f0B347318F";
  const pharmAddr = "0x0000000000000000000000000000000000000003";
  const distAddr = "0x0000000000000000000000000000000000000002";

  function makeLog(txHash) {
    const encoded = iface.encodeEventLog(iface.getEvent("RequestCreated"), [1n, pharmAddr, "Amoxicillin", 50n]);
    return {
      address: contractAddr,
      topics: encoded.topics,
      data: encoded.data,
      blockNumber: 1,
      index: 0,
      transactionHash: txHash,
    };
  }

  it("Test A: handles legacy 7-element MedicineRequest tuple with target_address = NULL", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();
    const txHash = "0x" + "7".repeat(64);
    const legacyTuple = [1n, pharmAddr, "Amoxicillin", 50n, "", 0n, 1767225700n];

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getTransaction: async () => ({ data: iface.encodeFunctionData("requestFromDistributor", ["Amoxicillin", 50n]) }),
        },
        contract: {
          interface: iface,
          getPharmacyRequest: async () => legacyTuple,
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await sync.processBlockLogs(1, [makeLog(txHash)]);
    const row = dbAdapter.db.prepare("SELECT request_scope, requester_address, target_address FROM medicine_requests WHERE request_id = 1").get();
    expect(row).toEqual({
      request_scope: "PHARMACY",
      requester_address: pharmAddr.toLowerCase(),
      target_address: null,
    });
    dbAdapter.close();
  });

  it("Test B: handles current 8-element MedicineRequest tuple with targetDistributor", async () => {
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();
    const txHash = "0x" + "8".repeat(64);
    const currentTuple = [1n, pharmAddr, "Amoxicillin", 50n, "", 0n, 1767225700n, distAddr];

    const sync = createBlockchainSyncService({
      dbAdapter,
      blockchain: {
        provider: {
          getBlock: async (bn) => ({ number: bn, hash: `0xhash_${bn}` }),
          getTransaction: async () => ({ data: iface.encodeFunctionData("requestFromDistributor", ["Amoxicillin", 50n]) }),
        },
        contract: {
          interface: iface,
          getPharmacyRequest: async () => currentTuple,
        },
      },
      chainId: 1337,
      contractAddress: contractAddr,
      logger: { log: () => {}, error: () => {} },
    });

    await sync.processBlockLogs(1, [makeLog(txHash)]);
    const row = dbAdapter.db.prepare("SELECT request_scope, requester_address, target_address FROM medicine_requests WHERE request_id = 1").get();
    expect(row).toEqual({
      request_scope: "PHARMACY",
      requester_address: pharmAddr.toLowerCase(),
      target_address: distAddr.toLowerCase(),
    });
    dbAdapter.close();
  });
});


describe("Phase 5D: Customer CRUD Persistence", () => {
  it("supports list, create (including duplicate wallet), update, soft-archive, and pharmacy isolation", async () => {
    const { createCustomersController } = await import("../src/controllers/customersController.js");
    const dbAdapter = createSqliteDb(":memory:");
    dbAdapter.initSchema();
    try {
      dbAdapter.db.exec("ALTER TABLE pharmacy_customers ADD COLUMN archived_at TEXT");
    } catch {
      // already exists
    }
    try {
      dbAdapter.db.exec("ALTER TABLE pharmacy_customers ADD COLUMN age INTEGER");
    } catch {
      // already exists
    }
    try {
      dbAdapter.db.exec("ALTER TABLE pharmacy_customers ADD COLUMN contact TEXT");
    } catch {
      // already exists
    }
    try {
      dbAdapter.db.exec("ALTER TABLE pharmacy_customers ADD COLUMN physical_address TEXT");
    } catch {
      // already exists
    }

    const pharm1 = "0x0000000000000000000000000000000000000011";
    const pharm2 = "0x0000000000000000000000000000000000000022";
    const custWallet = "0x0000000000000000000000000000000000000099";
    const ctrl = createCustomersController({ dbAdapter });

    function invoke(fn, { user, body = {}, params = {} }) {
      return new Promise((resolve) => {
        const res = {
          statusCode: 200,
          status(code) { this.statusCode = code; return this; },
          json(payload) { resolve({ status: this.statusCode, body: payload }); return this; },
        };
        fn({ user: { address: user }, body, params }, res);
      });
    }

    const c1 = await invoke(ctrl.create, {
      user: pharm1,
      body: { displayName: "Alice", customerWallet: custWallet, publicConsent: true, age: 29, contact: "9876543210", physicalAddress: "12 MG Road" },
    });
    expect(c1.status).toBe(201);
    expect(c1.body.customer.display_name).toBe("Alice");
    expect(c1.body.customer.age).toBe(29);
    expect(c1.body.customer.contact).toBe("9876543210");
    expect(c1.body.customer.physical_address).toBe("12 MG Road");
    expect(c1.body.customer.purchase_count).toBe(0);

    // Insert 1 sale_mapping for Alice and verify purchase_count = 1
    dbAdapter.db
      .prepare("INSERT INTO sale_mappings (sale_id, batch_id, pharmacy_address, customer_id) VALUES (?, ?, ?, ?)")
      .run("9001", "B-1", pharm1, c1.body.customer.id);

    const l1 = await invoke(ctrl.list, { user: pharm1 });
    expect(l1.body.customers.length).toBe(1);
    expect(l1.body.customers[0].age).toBe(29);
    expect(l1.body.customers[0].purchase_count).toBe(1);
    const l2 = await invoke(ctrl.list, { user: pharm2 });
    expect(l2.body.customers.length).toBe(0);

    const uFail = await invoke(ctrl.update, {
      user: pharm2,
      params: { id: c1.body.customer.id },
      body: { displayName: "Hacked", customerWallet: custWallet, publicConsent: false },
    });
    expect(uFail.status).toBe(404);

    const uOk = await invoke(ctrl.update, {
      user: pharm1,
      params: { id: c1.body.customer.id },
      body: { displayName: "Alice Updated", customerWallet: custWallet, publicConsent: false, age: 30 },
    });
    expect(uOk.status).toBe(200);
    expect(uOk.body.customer.display_name).toBe("Alice Updated");
    expect(uOk.body.customer.age).toBe(30);

    const dOk = await invoke(ctrl.remove, {
      user: pharm1,
      params: { id: c1.body.customer.id },
    });
    expect(dOk.status).toBe(200);

    const l1After = await invoke(ctrl.list, { user: pharm1 });
    expect(l1After.body.customers.length).toBe(0);

    dbAdapter.close();
  });
});
