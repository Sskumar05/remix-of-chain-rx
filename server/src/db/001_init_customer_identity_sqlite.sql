-- MediChain Phase 2H-M: SQLite Customer Identity & Sale Mapping Schema

CREATE TABLE IF NOT EXISTS auth_nonces (
  nonce TEXT PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pharmacy_customers (
  id TEXT PRIMARY KEY,
  pharmacy_address TEXT NOT NULL,
  customer_wallet TEXT NOT NULL,
  display_name TEXT NOT NULL,
  public_consent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (pharmacy_address, customer_wallet)
);

CREATE TABLE IF NOT EXISTS sale_mappings (
  sale_id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  pharmacy_address TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES pharmacy_customers(id) ON DELETE RESTRICT,
  tx_hash TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sale_mappings_batch_id ON sale_mappings (batch_id);
CREATE INDEX IF NOT EXISTS idx_sale_mappings_pharmacy_address ON sale_mappings (pharmacy_address);
CREATE INDEX IF NOT EXISTS idx_pharmacy_customers_customer_wallet ON pharmacy_customers (customer_wallet);
