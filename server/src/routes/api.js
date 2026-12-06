import express from "express";
import rateLimit from "express-rate-limit";
import { requirePharmacyAuth } from "../middleware/authMiddleware.js";
import { createAuthController } from "../controllers/authController.js";
import { createSalesController } from "../controllers/salesController.js";
import { createVerifyController } from "../controllers/verifyController.js";

export function createApiRouter({ dbAdapter, blockchain }) {
  const router = express.Router();
  const auth = createAuthController({ dbAdapter, blockchain });
  const sales = createSalesController({ dbAdapter, blockchain });
  const verify = createVerifyController({ dbAdapter, blockchain });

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

  return router;
}
