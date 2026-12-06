import jwt from "jsonwebtoken";
import { config } from "../config/env.js";

export function requirePharmacyAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Authentication required." });
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (!payload?.address || payload.role !== "pharmacy") {
      return res.status(403).json({ error: "Pharmacy authorization required." });
    }
    req.user = payload;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session token." });
  }
}
