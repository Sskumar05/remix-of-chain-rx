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
