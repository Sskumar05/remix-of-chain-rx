import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pg from "pg";
import { config } from "../config/env.js";

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultCaPath = path.resolve(__dirname, "../../certs/supabase-prod-ca.crt");

let poolInstance = null;

export function loadSupabaseCa(caPath = defaultCaPath) {
  if (!fs.existsSync(caPath)) {
    throw new Error(`Supabase CA certificate not found at ${caPath}`);
  }
  const pem = fs.readFileSync(caPath, "utf8");
  if (!pem.includes("-----BEGIN CERTIFICATE-----")) {
    throw new Error("Supabase CA certificate is not valid PEM format.");
  }
  return pem;
}

export function validateDatabaseUrl(url = config.databaseUrl) {
  const trimmed = typeof url === "string" ? url.trim() : "";
  if (!trimmed) {
    throw new Error("DATABASE_URL is not configured.");
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL.");
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error("DATABASE_URL must use postgresql:// or postgres:// protocol.");
  }
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("ssl");
  return parsed.toString();
}

export function getPool() {
  if (!poolInstance) {
    const connectionString = validateDatabaseUrl(config.databaseUrl);
    const ca = loadSupabaseCa();
    poolInstance = new Pool({
      connectionString,
      ssl: {
        ca,
        rejectUnauthorized: true,
      },
    });
  }
  return poolInstance;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}

export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (poolInstance) {
    const p = poolInstance;
    poolInstance = null;
    await p.end();
  }
}
