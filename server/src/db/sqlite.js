import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { DatabaseSync } from "node:sqlite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultSchemaPath = path.resolve(__dirname, "001_init_customer_identity_sqlite.sql");
const roleWiseMigrationPath = path.resolve(__dirname, "../../migrations/002_role_wise_architecture.sql");

export function createSqliteDb(dbPath) {
  const isMemory = !dbPath || dbPath === ":memory:";
  if (!isMemory) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(isMemory ? ":memory:" : dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  if (!isMemory) {
    db.exec("PRAGMA journal_mode = WAL;");
  }

  function initSchema(schemaPath = defaultSchemaPath) {
    const sql = fs.readFileSync(schemaPath, "utf8");
    withTransaction(() => {
      db.exec(sql);
      if (schemaPath === defaultSchemaPath && fs.existsSync(roleWiseMigrationPath)) {
        const migrationSql = fs.readFileSync(roleWiseMigrationPath, "utf8");
        db.exec(migrationSql);
      }
    });
  }

  function withTransaction(fn) {
    db.exec("BEGIN IMMEDIATE;");
    try {
      const result = fn(db);
      db.exec("COMMIT;");
      return result;
    } catch (err) {
      try {
        db.exec("ROLLBACK;");
      } catch {
        // ignore rollback error if not in transaction
      }
      throw err;
    }
  }

  function close() {
    db.close();
  }

  return { db, initSchema, withTransaction, close };
}
