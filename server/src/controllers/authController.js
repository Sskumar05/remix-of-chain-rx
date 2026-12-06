import crypto from "crypto";
import { ethers } from "ethers";
import jwt from "jsonwebtoken";
import { config } from "../config/env.js";

export function buildCanonicalAuthMessage({ domain, chainId, address, nonce, expiresAt }) {
  return [
    `${domain} wants you to sign in with your Ethereum account:`,
    address,
    "",
    "Authenticate Pharmacy session for MediChain.",
    "",
    `Chain ID: ${chainId}`,
    `Nonce: ${nonce}`,
    `Expiration Time: ${expiresAt}`,
  ].join("\n");
}

export function createAuthController({ dbAdapter, blockchain }) {
  const { db, withTransaction } = dbAdapter;

  return {
    async getNonce(req, res) {
      const address = typeof req.query.address === "string" ? req.query.address.trim() : "";
      if (!ethers.isAddress(address) || address === ethers.ZeroAddress) {
        return res.status(400).json({ error: "Valid Ethereum address is required." });
      }

      const nonce = crypto.randomBytes(24).toString("hex");
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const normalized = ethers.getAddress(address);

      db.prepare(
        "INSERT INTO auth_nonces (nonce, wallet_address, expires_at, used) VALUES (?, ?, ?, 0)"
      ).run(nonce, normalized, expiresAt);

      const message = buildCanonicalAuthMessage({
        domain: config.appDomain,
        chainId: config.chainId.toString(),
        address: normalized,
        nonce,
        expiresAt,
      });

      return res.json({ nonce, expiresAt, message });
    },

    async verifySignature(req, res) {
      const { address, signature, nonce } = req.body || {};
      if (!ethers.isAddress(address || "") || !signature || !nonce) {
        return res.status(400).json({ error: "address, signature, and nonce are required." });
      }

      const normalized = ethers.getAddress(address);
      const nowIso = new Date().toISOString();

      let nonceRow;
      try {
        nonceRow = withTransaction(() => {
          const row = db
            .prepare(
              "UPDATE auth_nonces SET used = 1 WHERE nonce = ? AND wallet_address = ? AND used = 0 AND expires_at > ? RETURNING nonce, expires_at"
            )
            .get(nonce, normalized, nowIso);
          if (!row) {
            const err = new Error("Invalid, expired, or already used nonce.");
            err.status = 401;
            throw err;
          }
          return row;
        });
      } catch (err) {
        return res.status(err.status || 500).json({ error: err.message || "Authentication failed." });
      }

      const message = buildCanonicalAuthMessage({
        domain: config.appDomain,
        chainId: config.chainId.toString(),
        address: normalized,
        nonce,
        expiresAt: nonceRow.expires_at,
      });

      let recovered;
      try {
        recovered = ethers.verifyMessage(message, signature);
      } catch {
        return res.status(401).json({ error: "Invalid signature format." });
      }

      if (recovered.toLowerCase() !== normalized.toLowerCase()) {
        return res.status(401).json({ error: "Signature does not match wallet address." });
      }

      try {
        const onChainRole = await blockchain.getRole(normalized);
        if (onChainRole !== 3) {
          return res.status(403).json({ error: "Wallet does not have on-chain Pharmacy role." });
        }
      } catch {
        return res.status(502).json({ error: "Unable to verify on-chain Pharmacy role." });
      }

      const token = jwt.sign(
        { address: normalized, role: "pharmacy" },
        config.jwtSecret,
        { expiresIn: "30m" }
      );

      return res.json({ token, address: normalized, role: "pharmacy" });
    },
  };
}
