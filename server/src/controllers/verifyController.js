import { maskDisplayName } from "../utils/masking.js";

export function createVerifyController({ dbAdapter, pgAdapter = null, blockchain }) {
  const { db } = dbAdapter;

  return {
    async getBatchCustomers(req, res) {
      const batchId = typeof req.params.batchId === "string" ? req.params.batchId.trim() : "";
      if (!batchId) {
        return res.status(400).json({ error: "batchId is required." });
      }

      try {
        let rows;
        if (pgAdapter) {
          const mappings = db
            .prepare(
              `SELECT sale_id, pharmacy_address, customer_id
               FROM sale_mappings
               WHERE batch_id = ?
               ORDER BY CAST(sale_id AS INTEGER) ASC`
            )
            .all(batchId);
          const customerIds = [...new Set(mappings.map((m) => m.customer_id))];
          const custMap = new Map();
          if (customerIds.length > 0) {
            const pgRes = await pgAdapter.query(
              "SELECT id, display_name, public_consent FROM pharmacy_customers WHERE id = ANY($1::text[])",
              [customerIds]
            );
            for (const c of pgRes.rows) {
              custMap.set(c.id, c);
            }
          }
          rows = mappings
            .map((m) => {
              const c = custMap.get(m.customer_id);
              return c ? { ...m, display_name: c.display_name, public_consent: c.public_consent } : null;
            })
            .filter(Boolean);
        } else {
          rows = db
            .prepare(
              `SELECT sm.sale_id, sm.pharmacy_address, pc.display_name, pc.public_consent
               FROM sale_mappings sm
               JOIN pharmacy_customers pc ON pc.id = sm.customer_id
               WHERE sm.batch_id = ?
               ORDER BY CAST(sm.sale_id AS INTEGER) ASC`
            )
            .all(batchId);
        }

        const verifiedCustomers = [];
        for (const row of rows) {
          try {
            const onChainSale = await blockchain.getSale(row.sale_id);
            if (
              onChainSale &&
              String(onChainSale.saleId) === String(row.sale_id) &&
              onChainSale.batchId === batchId &&
              onChainSale.pharmacy.toLowerCase() === row.pharmacy_address.toLowerCase()
            ) {
              const consent = Boolean(row.public_consent);
              verifiedCustomers.push({
                saleId: Number(row.sale_id),
                customerDisplay: consent ? row.display_name : maskDisplayName(row.display_name),
                consentGranted: consent,
              });
            }
          } catch {
            // Skip unverified records if on-chain check fails
          }
        }

        return res.json({ batchId, customers: verifiedCustomers });
      } catch {
        return res.status(500).json({ error: "Unable to retrieve customer verification records." });
      }
    },
  };
}
