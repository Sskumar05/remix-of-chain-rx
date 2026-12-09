import express from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { config } from "../config/env.js";
import { requirePharmacyAuth } from "../middleware/authMiddleware.js";
import { createAuthController } from "../controllers/authController.js";
import { createSalesController } from "../controllers/salesController.js";
import { createVerifyController } from "../controllers/verifyController.js";
import { createCustomersController } from "../controllers/customersController.js";

export function createApiRouter({ dbAdapter, pgAdapter = null, blockchain }) {
  const router = express.Router();
  const auth = createAuthController({ dbAdapter, blockchain });
  const sales = createSalesController({ dbAdapter, pgAdapter, blockchain });
  const verify = createVerifyController({ dbAdapter, pgAdapter, blockchain });
  const customersController = createCustomersController({ dbAdapter, pgAdapter });

  const publicLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
  });

  router.get("/auth/nonce", publicLimiter, auth.getNonce);
  router.post("/auth/verify", publicLimiter, auth.verifySignature);
  router.post("/sales/map", requirePharmacyAuth, sales.mapSaleCustomer);
  router.get("/verify/:batchId/customers", publicLimiter, verify.getBatchCustomers);
  router.get("/customers", requirePharmacyAuth, customersController.list);
  router.post("/customers", requirePharmacyAuth, customersController.create);
  router.put("/customers/:id", requirePharmacyAuth, customersController.update);
  router.delete("/customers/:id", requirePharmacyAuth, customersController.remove);

  router.get("/batches", async (req, res) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return res.status(401).json({ error: "Authorization bearer token required." });
    }
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const address = String(payload?.address || "");
      const role = Number(await blockchain.getRole(address));
      if (!address || ![1, 2, 3].includes(role)) {
        return res.status(403).json({ error: "Registered supply-chain participant role required." });
      }
      const chainId = Number(config.chainId);
      const contractAddr = String(config.contractAddress).toLowerCase();
      const rows =
        role === 1
          ? dbAdapter.db
            .prepare(
              `SELECT batch_id, drug_name, manufacturer_address, mfg_date, expiry_date,
                        total_quantity, remaining_quantity, shipped_quantity, ipfs_hash,
                        is_active, created_at_chain
                 FROM batches
                 WHERE chain_id = ? AND LOWER(contract_address) = ? AND LOWER(manufacturer_address) = LOWER(?)
                 ORDER BY created_at_chain DESC`
            )
            .all(chainId, contractAddr, address)
          : dbAdapter.db
            .prepare(
              `SELECT batch_id, drug_name, manufacturer_address, mfg_date, expiry_date,
                        total_quantity, remaining_quantity, shipped_quantity, ipfs_hash,
                        is_active, created_at_chain
                 FROM batches
                 WHERE chain_id = ? AND LOWER(contract_address) = ? AND is_active = 1
                 ORDER BY created_at_chain DESC`
            )
            .all(chainId, contractAddr);

      return res.json({
        batches: rows.map((b) => ({
          batchId: b.batch_id,
          drugName: b.drug_name,
          quantity: Number(b.remaining_quantity),
          totalQuantity: Number(b.total_quantity),
          shippedQuantity: Number(b.shipped_quantity),
          expiry: b.expiry_date,
          mfgDate: b.mfg_date,
          ipfsHash: b.ipfs_hash || "",
          manufacturer: b.manufacturer_address,
          isActive: Boolean(b.is_active),
          createdAt: Number(b.created_at_chain),
        })),
      });
    } catch {
      return res.status(401).json({ error: "Invalid or expired authentication token." });
    }
  });

  return router;
}
