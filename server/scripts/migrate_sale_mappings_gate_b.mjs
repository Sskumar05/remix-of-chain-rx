import { DatabaseSync } from "node:sqlite";

const HISTORICAL_CONTRACT = "0xB83df42e9c05566661f0A5D6356745f0B347318F";

export function migrateSaleMappings(dbPath) {
  const db = new DatabaseSync(dbPath);
  try {
    const beforeCount = db.prepare("SELECT COUNT(*) AS n FROM sale_mappings").get().n;
    const beforeCustomers = db.prepare("SELECT COUNT(*) AS n FROM pharmacy_customers").get().n;

    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(`
        CREATE TABLE sale_mappings_new (
          contract_address TEXT NOT NULL DEFAULT '${HISTORICAL_CONTRACT}',
          sale_id TEXT NOT NULL,
          batch_id TEXT NOT NULL,
          pharmacy_address TEXT NOT NULL,
          customer_id TEXT NOT NULL REFERENCES pharmacy_customers(id) ON DELETE RESTRICT,
          tx_hash TEXT UNIQUE,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (contract_address, sale_id)
        );
      `);

      db.prepare(`
        INSERT INTO sale_mappings_new (contract_address, sale_id, batch_id, pharmacy_address, customer_id, tx_hash, created_at)
        SELECT ?, sale_id, batch_id, pharmacy_address, customer_id, tx_hash, created_at
        FROM sale_mappings
      `).run(HISTORICAL_CONTRACT);

      db.exec("DROP TABLE sale_mappings;");
      db.exec("ALTER TABLE sale_mappings_new RENAME TO sale_mappings;");
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }

    const afterCount = db.prepare("SELECT COUNT(*) AS n FROM sale_mappings").get().n;
    const afterCustomers = db.prepare("SELECT COUNT(*) AS n FROM pharmacy_customers").get().n;
    const backfillCount = db
      .prepare("SELECT COUNT(*) AS n FROM sale_mappings WHERE contract_address = ?")
      .get(HISTORICAL_CONTRACT).n;
    const integrity = db.prepare("PRAGMA integrity_check").get();
    const fkCheck = db.prepare("PRAGMA foreign_key_check").all();

    return {
      beforeCount,
      afterCount,
      beforeCustomers,
      afterCustomers,
      backfillCount,
      integrity,
      fkViolations: fkCheck.length,
    };
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"))) {
  const dbPath = process.argv[2] || "./server/data/medichain.sqlite";
  console.log(JSON.stringify(migrateSaleMappings(dbPath), null, 2));
}
