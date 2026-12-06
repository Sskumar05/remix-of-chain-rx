-- MediChain Phase 2H-G: Customer Identity & Sale Mapping Schema
-- DO NOT EXECUTE AUTOMATICALLY

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS auth_nonces (
  nonce TEXT PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pharmacy_customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_address TEXT NOT NULL,
  customer_wallet TEXT NOT NULL,
  display_name TEXT NOT NULL,
  public_consent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (pharmacy_address, customer_wallet)
);

CREATE TABLE IF NOT EXISTS sale_mappings (
  sale_id BIGINT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  pharmacy_address TEXT NOT NULL,
  customer_id UUID NOT NULL REFERENCES pharmacy_customers(id) ON DELETE RESTRICT,
  tx_hash TEXT UNIQUE NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sale_mappings_batch_id ON sale_mappings (batch_id);
CREATE INDEX IF NOT EXISTS idx_sale_mappings_pharmacy_address ON sale_mappings (pharmacy_address);
CREATE INDEX IF NOT EXISTS idx_pharmacy_customers_customer_wallet ON pharmacy_customers (customer_wallet);
