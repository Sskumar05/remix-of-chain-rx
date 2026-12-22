import crypto from "crypto";
import { ethers } from "ethers";

export function createCustomersController({ dbAdapter, pgAdapter = null }) {
  const { db } = dbAdapter;

  function normalizeWallet(raw) {
    if (typeof raw !== "string" || !raw.trim()) {
      return ethers.ZeroAddress;
    }
    const trimmed = raw.trim();
    if (!ethers.isAddress(trimmed)) {
      return null;
    }
    return ethers.getAddress(trimmed);
  }

  function normalizeAge(raw) {
    if (raw === undefined || raw === null || raw === "") {
      return null;
    }
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 0 || num > 150) {
      return undefined;
    }
    return num;
  }

  function normalizeOptionalText(raw, maxLen = 250) {
    if (raw === undefined || raw === null) return null;
    const trimmed = String(raw).trim();
    if (!trimmed) return null;
    return trimmed.slice(0, maxLen);
  }

  function getPurchaseCountMap(pharmacyAddress) {
    const countRows = db
      .prepare(
        `SELECT customer_id, COUNT(*) AS purchase_count
         FROM sale_mappings
         WHERE LOWER(pharmacy_address) = LOWER(?)
         GROUP BY customer_id`
      )
      .all(pharmacyAddress);
    const map = new Map();
    for (const r of countRows) {
      map.set(r.customer_id, Number(r.purchase_count) || 0);
    }
    return map;
  }

  return {
    async list(req, res) {
      const pharmacyAddress = req.user.address;
      try {
        const countMap = getPurchaseCountMap(pharmacyAddress);
        if (pgAdapter) {
          const result = await pgAdapter.query(
            `SELECT id, pharmacy_address, customer_wallet, display_name, public_consent, age, contact, physical_address, created_at
             FROM pharmacy_customers
             WHERE pharmacy_address = $1 AND archived_at IS NULL
             ORDER BY created_at DESC`,
            [pharmacyAddress]
          );
          const customers = result.rows.map((c) => ({
            ...c,
            purchase_count: countMap.get(c.id) || 0,
          }));
          return res.json({ customers });
        }
        const rows = db
          .prepare(
            `SELECT id, pharmacy_address, customer_wallet, display_name, public_consent, age, contact, physical_address, created_at
             FROM pharmacy_customers
             WHERE pharmacy_address = ? AND archived_at IS NULL
             ORDER BY created_at DESC`
          )
          .all(pharmacyAddress);
        const customers = rows.map((c) => ({
          ...c,
          purchase_count: countMap.get(c.id) || 0,
        }));
        return res.json({ customers });
      } catch {
        return res.status(500).json({ error: "Failed to load customers." });
      }
    },

    async create(req, res) {
      const pharmacyAddress = req.user.address;
      const { displayName, customerWallet, publicConsent, age, contact, physicalAddress } = req.body || {};
      const trimmedName = typeof displayName === "string" ? displayName.trim() : "";
      if (!trimmedName || trimmedName.length > 120) {
        return res.status(400).json({ error: "Valid displayName (1-120 chars) is required." });
      }
      const wallet = normalizeWallet(customerWallet);
      if (!wallet) {
        return res.status(400).json({ error: "Invalid customerWallet address." });
      }
      const parsedAge = normalizeAge(age);
      if (parsedAge === undefined) {
        return res.status(400).json({ error: "Invalid age (must be integer 0-150)." });
      }
      const normalizedContact = normalizeOptionalText(contact, 120);
      const normalizedAddress = normalizeOptionalText(physicalAddress, 300);
      const consentInt = publicConsent ? 1 : 0;
      const id = crypto.randomUUID();

      try {
        if (pgAdapter) {
          const result = await pgAdapter.query(
            `INSERT INTO pharmacy_customers (id, pharmacy_address, customer_wallet, display_name, public_consent, age, contact, physical_address)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING id, pharmacy_address, customer_wallet, display_name, public_consent, age, contact, physical_address, created_at`,
            [id, pharmacyAddress, wallet, trimmedName, consentInt, parsedAge, normalizedContact, normalizedAddress]
          );
          return res.status(201).json({ ok: true, customer: { ...result.rows[0], purchase_count: 0 } });
        }
        db.prepare(
          `INSERT INTO pharmacy_customers (id, pharmacy_address, customer_wallet, display_name, public_consent, age, contact, physical_address)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(id, pharmacyAddress, wallet, trimmedName, consentInt, parsedAge, normalizedContact, normalizedAddress);
        const created = db
          .prepare(
            `SELECT id, pharmacy_address, customer_wallet, display_name, public_consent, age, contact, physical_address, created_at
             FROM pharmacy_customers WHERE id = ?`
          )
          .get(id);
        return res.status(201).json({ ok: true, customer: { ...created, purchase_count: 0 } });
      } catch {
        return res.status(500).json({ error: "Failed to create customer." });
      }
    },

    async update(req, res) {
      const pharmacyAddress = req.user.address;
      const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
      if (!id) {
        return res.status(400).json({ error: "Customer id is required." });
      }
      const { displayName, customerWallet, publicConsent, age, contact, physicalAddress } = req.body || {};
      const trimmedName = typeof displayName === "string" ? displayName.trim() : "";
      if (!trimmedName || trimmedName.length > 120) {
        return res.status(400).json({ error: "Valid displayName (1-120 chars) is required." });
      }
      const wallet = normalizeWallet(customerWallet);
      if (!wallet) {
        return res.status(400).json({ error: "Invalid customerWallet address." });
      }
      const parsedAge = normalizeAge(age);
      if (parsedAge === undefined) {
        return res.status(400).json({ error: "Invalid age (must be integer 0-150)." });
      }
      const normalizedContact = normalizeOptionalText(contact, 120);
      const normalizedAddress = normalizeOptionalText(physicalAddress, 300);
      const consentInt = publicConsent ? 1 : 0;

      try {
        const countMap = getPurchaseCountMap(pharmacyAddress);
        if (pgAdapter) {
          const result = await pgAdapter.query(
            `UPDATE pharmacy_customers
             SET display_name = $1, customer_wallet = $2, public_consent = $3, age = $4, contact = $5, physical_address = $6
             WHERE id = $7 AND pharmacy_address = $8 AND archived_at IS NULL
             RETURNING id, pharmacy_address, customer_wallet, display_name, public_consent, age, contact, physical_address, created_at`,
            [trimmedName, wallet, consentInt, parsedAge, normalizedContact, normalizedAddress, id, pharmacyAddress]
          );
          if (result.rows.length === 0) {
            return res.status(404).json({ error: "Customer not found." });
          }
          return res.json({
            ok: true,
            customer: { ...result.rows[0], purchase_count: countMap.get(id) || 0 },
          });
        }
        const info = db
          .prepare(
            `UPDATE pharmacy_customers
             SET display_name = ?, customer_wallet = ?, public_consent = ?, age = ?, contact = ?, physical_address = ?
             WHERE id = ? AND pharmacy_address = ? AND archived_at IS NULL`
          )
          .run(trimmedName, wallet, consentInt, parsedAge, normalizedContact, normalizedAddress, id, pharmacyAddress);
        if (info.changes === 0) {
          return res.status(404).json({ error: "Customer not found." });
        }
        const updated = db
          .prepare(
            `SELECT id, pharmacy_address, customer_wallet, display_name, public_consent, age, contact, physical_address, created_at
             FROM pharmacy_customers WHERE id = ?`
          )
          .get(id);
        return res.json({
          ok: true,
          customer: { ...updated, purchase_count: countMap.get(id) || 0 },
        });
      } catch {
        return res.status(500).json({ error: "Failed to update customer." });
      }
    },

    async remove(req, res) {
      const pharmacyAddress = req.user.address;
      const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
      if (!id) {
        return res.status(400).json({ error: "Customer id is required." });
      }

      try {
        if (pgAdapter) {
          const result = await pgAdapter.query(
            `UPDATE pharmacy_customers
             SET archived_at = now()
             WHERE id = $1 AND pharmacy_address = $2 AND archived_at IS NULL
             RETURNING id`,
            [id, pharmacyAddress]
          );
          if (result.rows.length === 0) {
            return res.status(404).json({ error: "Customer not found." });
          }
          return res.json({ ok: true, id });
        }
        const info = db
          .prepare(
            `UPDATE pharmacy_customers
             SET archived_at = datetime('now')
             WHERE id = ? AND pharmacy_address = ? AND archived_at IS NULL`
          )
          .run(id, pharmacyAddress);
        if (info.changes === 0) {
          return res.status(404).json({ error: "Customer not found." });
        }
        return res.json({ ok: true, id });
      } catch {
        return res.status(500).json({ error: "Failed to archive customer." });
      }
    },
  };
}
