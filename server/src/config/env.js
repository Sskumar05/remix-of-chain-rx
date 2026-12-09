import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function resolveJwtSecret(env = process.env) {
  const isProd = env.NODE_ENV === "production";
  const secret = typeof env.JWT_SECRET === "string" ? env.JWT_SECRET.trim() : "";

  if (isProd) {
    if (!secret || secret.length < 32) {
      throw new Error("JWT_SECRET must be configured with at least 32 characters in production.");
    }
    return secret;
  }

  return secret || "dev-only-change-in-production";
}

export function parseCorsOrigins(raw = process.env.CORS_ORIGIN) {
  const source = typeof raw === "string" && raw.trim() ? raw : "http://localhost:5173";
  return source
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export const config = {
  port: Number(process.env.PORT || 4000),
  sqlitePath: process.env.SQLITE_PATH || path.resolve(__dirname, "../../data/medichain.sqlite"),
  jwtSecret: resolveJwtSecret(process.env),
  rpcUrl: process.env.RPC_URL || "http://127.0.0.1:7545",
  chainId: BigInt(process.env.CHAIN_ID || "1337"),
  contractAddress: process.env.CONTRACT_ADDRESS || "0xB83df42e9c05566661f0A5D6356745f0B347318F",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN),
  appDomain: process.env.APP_DOMAIN || "medichain.local",
  supabaseUrl: typeof process.env.SUPABASE_URL === "string" ? process.env.SUPABASE_URL.trim() : "",
  supabaseServiceRoleKey:
    typeof process.env.SUPABASE_SERVICE_ROLE_KEY === "string"
      ? process.env.SUPABASE_SERVICE_ROLE_KEY.trim()
      : "",
  databaseUrl: typeof process.env.DATABASE_URL === "string" ? process.env.DATABASE_URL.trim() : "",
};
