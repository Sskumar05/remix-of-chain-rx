import { config } from "./config/env.js";
import { createSqliteDb } from "./db/sqlite.js";
import * as pgAdapter from "./db/postgres.js";
import { createBlockchainService } from "./services/blockchainService.js";
import { createBlockchainSyncService } from "./services/blockchainSyncService.js";
import { createApp } from "./app.js";

const dbAdapter = createSqliteDb(config.sqlitePath);
dbAdapter.initSchema();

const blockchain = createBlockchainService();
const syncService = createBlockchainSyncService({ dbAdapter, pgAdapter, blockchain });
const app = createApp({ dbAdapter, pgAdapter, blockchain });

console.log("[DIAG A] before listen:", {
  pid: process.pid,
  version: process.version,
  port: config.port,
  appListenType: typeof app.listen,
});

const server = app.listen(config.port, () => {
  console.log(`MediChain Customer Identity API (SQLite) listening on port ${config.port}`);
  syncService.startBlockchainSync();
  console.log("[DIAG B] inside listen callback:", {
    pid: process.pid,
    listening: server.listening,
    address: server.address(),
    activeHandles: typeof process._getActiveHandles === "function"
      ? process._getActiveHandles().map((h) => h?.constructor?.name || typeof h)
      : "unavailable",
    activeRequests: typeof process._getActiveRequests === "function"
      ? process._getActiveRequests().map((r) => r?.constructor?.name || typeof r)
      : "unavailable",
  });
});

console.log("[DIAG D] after listen:", {
  serverConstructor: server?.constructor?.name,
  listening: server.listening,
  pid: process.pid,
});

server.on("listening", () => console.log("[DIAG C] server event: listening", server.address()));
server.on("close", () => console.log("[DIAG C] server event: close"));
server.on("error", (err) => console.error("[DIAG C] server event: error", err));
process.on("beforeExit", (code) => console.log("[DIAG C] process event: beforeExit", code));
process.on("exit", (code) => console.log("[DIAG C] process event: exit", code));

async function shutdown() {
  await syncService.stopBlockchainSync();
  server.close(async () => {
    dbAdapter.close();
    await pgAdapter.closePool();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
