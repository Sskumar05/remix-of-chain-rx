import crypto from "crypto";
import { ethers } from "ethers";

export function createSalesController({ dbAdapter, pgAdapter = null, blockchain }) {
  const { db, withTransaction } = dbAdapter;

  return {
    async mapSaleCustomer(req, res) {
      const pharmacyAddress = req.user.address;
      const { saleId, displayName, publicConsent } = req.body || {};

      const saleIdStr = typeof saleId === "number" ? String(saleId) : typeof saleId === "string" ? saleId.trim() : "";
      if (!/^[1-9]\d*$/.test(saleIdStr)) {
        return res.status(400).json({ error: "Valid positive integer saleId is required." });
      }

      const trimmedName = typeof displayName === "string" ? displayName.trim() : "";
      if (!trimmedName || trimmedName.length > 120) {
        return res.status(400).json({ error: "Valid displayName (1-120 chars) is required." });
      }

      const consentInt = publicConsent ? 1 : 0;

      let sale;
      try {
        sale = await blockchain.getSale(saleIdStr);
      } catch {
        return res.status(502).json({ error: "Unable to verify sale on blockchain." });
      }

      if (!sale || String(sale.saleId) !== saleIdStr || !sale.batchId) {
        return res.status(404).json({ error: "Sale not found on-chain." });
      }

      if (sale.pharmacy.toLowerCase() !== pharmacyAddress.toLowerCase()) {
        return res.status(403).json({ error: "Sale belongs to a different pharmacy." });
      }

      if (!ethers.isAddress(sale.customer) || sale.customer === ethers.ZeroAddress) {
        return res.status(400).json({ error: "On-chain sale has an invalid customer address." });
      }

      const customerWallet = ethers.getAddress(sale.customer);

      try {
        if (pgAdapter) {
          const existingSale = db
            .prepare("SELECT sale_id FROM sale_mappings WHERE sale_id = ?")
            .get(saleIdStr);
          if (existingSale) {
            return res.status(409).json({ error: "Sale is already mapped." });
          }

          let customerId;
          await pgAdapter.withTransaction(async (client) => {
            const existingCust = await client.query(
              "SELECT id FROM pharmacy_customers WHERE pharmacy_address = $1 AND customer_wallet = $2 ORDER BY created_at DESC LIMIT 1",
              [pharmacyAddress, customerWallet]
            );
            if (existingCust.rows.length > 0) {
              customerId = existingCust.rows[0].id;
              await client.query(
                "UPDATE pharmacy_customers SET display_name = $1, public_consent = $2 WHERE id = $3",
                [trimmedName, consentInt, customerId]
              );
            } else {
              customerId = crypto.randomUUID();
              await client.query(
                "INSERT INTO pharmacy_customers (id, pharmacy_address, customer_wallet, display_name, public_consent) VALUES ($1, $2, $3, $4, $5)",
                [customerId, pharmacyAddress, customerWallet, trimmedName, consentInt]
              );
            }
          });

          withTransaction(() => {
            db.prepare(
              `INSERT INTO pharmacy_customers
               (id, pharmacy_address, customer_wallet, display_name, public_consent)
               VALUES (?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET
                 display_name = excluded.display_name,
                 public_consent = excluded.public_consent`
            ).run(customerId, pharmacyAddress, customerWallet, trimmedName, consentInt);

            db.prepare(
              "INSERT INTO sale_mappings (sale_id, batch_id, pharmacy_address, customer_id) VALUES (?, ?, ?, ?)"
            ).run(saleIdStr, sale.batchId, pharmacyAddress, customerId);
          });
        } else {
          withTransaction(() => {
            const existingSale = db
              .prepare("SELECT sale_id FROM sale_mappings WHERE sale_id = ?")
              .get(saleIdStr);
            if (existingSale) {
              const err = new Error("Sale is already mapped.");
              err.status = 409;
              throw err;
            }

            const existingCust = db
              .prepare("SELECT id FROM pharmacy_customers WHERE pharmacy_address = ? AND customer_wallet = ?")
              .get(pharmacyAddress, customerWallet);

            let customerId;
            if (existingCust) {
              customerId = existingCust.id;
              db.prepare(
                "UPDATE pharmacy_customers SET display_name = ?, public_consent = ? WHERE id = ?"
              ).run(trimmedName, consentInt, customerId);
            } else {
              customerId = crypto.randomUUID();
              db.prepare(
                "INSERT INTO pharmacy_customers (id, pharmacy_address, customer_wallet, display_name, public_consent) VALUES (?, ?, ?, ?, ?)"
              ).run(customerId, pharmacyAddress, customerWallet, trimmedName, consentInt);
            }

            db.prepare(
              "INSERT INTO sale_mappings (sale_id, batch_id, pharmacy_address, customer_id) VALUES (?, ?, ?, ?)"
            ).run(saleIdStr, sale.batchId, pharmacyAddress, customerId);
          });
        }

        return res.status(201).json({
          ok: true,
          saleId: saleIdStr,
          batchId: sale.batchId,
          consentGranted: Boolean(consentInt),
        });
      } catch (err) {
        return res.status(err.status || 500).json({ error: err.message || "Failed to persist sale mapping." });
      }
    },
  };
}
