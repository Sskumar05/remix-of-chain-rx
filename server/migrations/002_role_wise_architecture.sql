-- MediChain Phase 2: Role-Wise SQLite Architecture Migration
-- Additive only: preserves auth_nonces, pharmacy_customers, and sale_mappings.

-- A. participants
CREATE TABLE IF NOT EXISTS participants (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  wallet_address TEXT NOT NULL,
  role INTEGER NOT NULL CHECK (role IN (0, 1, 2, 3)),
  registered_by TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (chain_id, contract_address, wallet_address)
);

-- B. participant_history
CREATE TABLE IF NOT EXISTS participant_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  wallet_address TEXT NOT NULL,
  previous_role INTEGER NOT NULL,
  new_role INTEGER NOT NULL,
  changed_by TEXT,
  transaction_hash TEXT NOT NULL,
  log_index INTEGER NOT NULL,
  block_number INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (chain_id, contract_address, transaction_hash, log_index),
  FOREIGN KEY (chain_id, contract_address, wallet_address)
    REFERENCES participants (chain_id, contract_address, wallet_address)
    ON DELETE RESTRICT
);

-- C. batches
CREATE TABLE IF NOT EXISTS batches (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  drug_name TEXT NOT NULL,
  manufacturer_address TEXT NOT NULL,
  mfg_date TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  total_quantity INTEGER NOT NULL,
  remaining_quantity INTEGER NOT NULL,
  shipped_quantity INTEGER NOT NULL,
  ipfs_hash TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at_chain INTEGER NOT NULL,
  transaction_hash TEXT,
  PRIMARY KEY (chain_id, contract_address, batch_id),
  FOREIGN KEY (chain_id, contract_address, manufacturer_address)
    REFERENCES participants (chain_id, contract_address, wallet_address)
    ON DELETE RESTRICT
);

-- D. medicine_requests
CREATE TABLE IF NOT EXISTS medicine_requests (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  request_scope TEXT NOT NULL CHECK (request_scope IN ('DISTRIBUTOR', 'PHARMACY')),
  request_id INTEGER NOT NULL,
  requester_address TEXT NOT NULL,
  target_address TEXT,
  drug_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  preferred_batch_id TEXT,
  status INTEGER NOT NULL,
  timestamp_chain INTEGER NOT NULL,
  transaction_hash TEXT,
  PRIMARY KEY (chain_id, contract_address, request_scope, request_id)
);

-- E. shipments
CREATE TABLE IF NOT EXISTS shipments (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  shipment_id INTEGER NOT NULL,
  shipment_ref TEXT NOT NULL,
  source_batch_id TEXT NOT NULL,
  drug_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  from_address TEXT NOT NULL,
  to_address TEXT NOT NULL,
  status INTEGER NOT NULL,
  current_location TEXT,
  timestamp_chain INTEGER NOT NULL,
  transaction_hash TEXT,
  PRIMARY KEY (chain_id, contract_address, shipment_id),
  FOREIGN KEY (chain_id, contract_address, source_batch_id)
    REFERENCES batches (chain_id, contract_address, batch_id)
    ON DELETE RESTRICT
);

-- F. participant_inventory
CREATE TABLE IF NOT EXISTS participant_inventory (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  owner_address TEXT NOT NULL,
  role INTEGER NOT NULL CHECK (role IN (2, 3)),
  batch_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (chain_id, contract_address, owner_address, batch_id),
  FOREIGN KEY (chain_id, contract_address, batch_id)
    REFERENCES batches (chain_id, contract_address, batch_id)
    ON DELETE RESTRICT
);

-- G. sync_checkpoints
CREATE TABLE IF NOT EXISTS sync_checkpoints (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  last_synced_block INTEGER NOT NULL DEFAULT 0,
  last_block_hash TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (chain_id, contract_address)
);

-- H. blockchain_events
CREATE TABLE IF NOT EXISTS blockchain_events (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  transaction_hash TEXT NOT NULL,
  log_index INTEGER NOT NULL,
  block_number INTEGER NOT NULL,
  event_name TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  processed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (chain_id, contract_address, transaction_hash, log_index)
);

-- Required Indexes
CREATE INDEX IF NOT EXISTS idx_participants_role
  ON participants (chain_id, contract_address, role, is_active);

CREATE INDEX IF NOT EXISTS idx_batches_manufacturer
  ON batches (chain_id, contract_address, manufacturer_address);

CREATE INDEX IF NOT EXISTS idx_requests_requester
  ON medicine_requests (chain_id, contract_address, requester_address, status);

CREATE INDEX IF NOT EXISTS idx_requests_target
  ON medicine_requests (chain_id, contract_address, target_address, status);

CREATE INDEX IF NOT EXISTS idx_shipments_from_to
  ON shipments (chain_id, contract_address, from_address, to_address, status);

CREATE INDEX IF NOT EXISTS idx_inventory_owner
  ON participant_inventory (chain_id, contract_address, owner_address);
