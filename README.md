# MediChain – Blockchain Pharmaceutical Supply Chain & Customer Verification System

## 1. Project Overview
MediChain is a full-stack, blockchain-enabled pharmaceutical supply chain tracking and medicine verification platform. It combines an Ethereum-compatible Solidity smart contract (`DrugSupplyChain.sol`) with a React + Vite frontend, a Node.js + Express backend, **Supabase PostgreSQL** as the primary application database, and **SQLite** for supporting authentication, sale-mapping, and synchronization metadata.

## 2. Abstract
Counterfeit and unverified medicines pose a major threat to patient safety. MediChain establishes an immutable, end-to-end audit trail from Manufacturer batch registration through Distributor and Pharmacy handoffs down to final customer sale and QR-code verification—while preserving customer privacy through off-chain consent-controlled display names.

## 3. Problem Statement
Traditional pharmaceutical supply chains suffer from fragmented record-keeping, opaque custody transfers, and difficulty verifying medicine authenticity at the point of sale. Storing personally identifiable customer information directly on a public or shared blockchain also violates privacy expectations.

## 4. Proposed Solution
MediChain separates **authoritative on-chain supply chain state** (roles, batches, requests, shipments, inventory balances, and sale records) from **off-chain identity and reporting data**:
- **Smart Contract (`DrugSupplyChain.sol`):** Enforces role-based permissions (`Admin`, `Manufacturer`, `Distributor`, `Pharmacy`), batch creation, request approvals, shipment tracking, and `sellToCustomer()`.
- **Backend & Sync Service:** Polls blockchain events every `3000ms` (`500`-block chunks) and reconciles read models into **Supabase PostgreSQL**, while **SQLite** stores supporting nonces, sale mappings, event idempotency logs, and sync checkpoints.
- **Privacy-Preserving QR Verification:** Customers scan a batch QR code to verify provenance and see buyer display names only when `public_consent` is granted (otherwise masked).

## 5. Project Objectives
1. Guarantee tamper-evident medicine batch provenance using Solidity smart contracts.
2. Provide role-specific dashboards for Admin, Manufacturer, Distributor, and Pharmacy participants.
3. Synchronize on-chain events atomically into Supabase PostgreSQL for fast querying and reporting.
4. Persist off-chain customer records, purchase counts, and consent-aware QR verification mappings.

## 6. Key Features
- **MetaMask & EIP-191 Wallet Authentication:** Nonce-based signature verification issuing JWTs (`Authorization: Bearer <token>`).
- **Role-Based Supply Chain:** Admin assigns Manufacturer; Manufacturer registers Distributors/Pharmacies and creates batches; Distributors and Pharmacies request, ship, and receive stock.
- **Hybrid Database Architecture:** **Supabase PostgreSQL** (primary) + **SQLite** (supporting).
- **Customer Management & Consent:** Pharmacy-scoped customer CRUD (`age`, `display_name`, `customer_wallet`, `public_consent`, soft-archiving via `archived_at`) supporting multiple customers per wallet address.
- **QR Code Generation & Verification:** Batch verification via `qrcode.react`, `html5-qrcode`, and `jsqr` with on-chain cross-checking.

## 7. Technology Stack
| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, Radix UI, Lucide Icons, `ethers` v6, `qrcode.react`, `html5-qrcode`, `jsqr` |
| Backend | Node.js (v24.x), Express 4, `cors`, `express-rate-limit`, `jsonwebtoken`, `dotenv`, `ethers` v6 |
| Primary Database | Supabase PostgreSQL (`pg` / `node-postgres` with strict TLS CA verification) |
| Supporting Database | SQLite (`node:sqlite` `DatabaseSync`, WAL mode, `PRAGMA foreign_keys = ON`) |
| Blockchain | Solidity `^0.8.19`, Hardhat, Ganache (`127.0.0.1:7545`, Chain ID `1337`) |
| Testing | Vitest (`npm test`) |

## 8. System Architecture
```mermaid
flowchart LR
  UI["React + Vite Frontend (:8080)"] -->|EIP-191 + REST API| API["Express Backend (:4000)"]
  UI -->|MetaMask / ethers.js| CHAIN["Ganache / DrugSupplyChain.sol (:7545, Chain 1337)"]
  API -->|Primary App Data| PG["Supabase PostgreSQL (TLS)"]
  API -->|Supporting & Sync State| SQLITE["SQLite (medichain.sqlite)"]
  SYNC["blockchainSyncService.js (3s Polling)"] -->|getLogs + Getters| CHAIN
  SYNC -->|Upsert 5 Read Models| PG
  SYNC -->|Events, Checkpoints, History| SQLITE
```

## 9. Overall Project Workflow
1. **Admin** connects MetaMask and assigns the `Manufacturer` role (`setRole`).
2. **Manufacturer** registers `Distributor` and `Pharmacy` wallets (`registerDistributor`, `registerPharmacy`) and creates medicine batches (`registerBatch`).
3. **Distributor** requests stock from Manufacturer (`requestFromManufacturer`); Manufacturer approves (`approveDistributorRequest`) and ships (`shipToDistributor`).
4. **Distributor** receives shipment (`receiveShipment`), crediting `distributorInventory`.
5. **Pharmacy** requests stock from Distributor (`requestFromDistributor`); Distributor approves (`approvePharmacyRequest`) and ships (`shipToPharmacy`).
6. **Pharmacy** receives shipment (`receiveFromDistributor`), crediting `pharmacyInventory`.
7. **Pharmacy** manages customer profiles (`GET/POST/PUT/DELETE /api/customers`) in Supabase PostgreSQL.
8. **Pharmacy** completes an on-chain sale (`sellToCustomer`) and maps the sale to a customer (`POST /api/sales/map`).
9. **Customer** scans the QR code on `VerifyDrug` (`GET /api/verify/:batchId/customers`), which cross-checks on-chain `getSale()` and respects `public_consent`.

## 10. User Roles and Responsibilities
| Role | Enum | Responsibilities |
|---|---|---|
| None | `0` | Unregistered wallet; public QR verification only |
| Manufacturer | `1` | Register Distributors/Pharmacies, create batches, approve & ship distributor requests |
| Distributor | `2` | Request from Manufacturer, receive shipments, approve & ship pharmacy requests |
| Pharmacy | `3` | Request from Distributor, receive shipments, manage customers, sell to customers, map QR sales |

## 11. Smart Contract Architecture (`contracts/DrugSupplyChain.sol`)
- **Enums:** `Role { None, Manufacturer, Distributor, Pharmacy }`, `RequestStatus { Pending, Approved, Shipped, Received, Rejected }`, `ShipmentStatus { Created, InTransit, Delivered }`.
- **Key Functions:** `setRole`, `revokeRole`, `registerDistributor`, `registerPharmacy`, `revokeParticipantRole`, `registerBatch`, `requestFromManufacturer`, `approveDistributorRequest`, `shipToDistributor`, `receiveShipment`, `requestFromDistributor`, `approvePharmacyRequest`, `shipToPharmacy`, `receiveFromDistributor`, `sellToCustomer`.
- **Getters:** `getRole`, `registeredBy`, `getAllBatchIds`, `getBatchDetails`, `getAllDistributorRequests`, `getDistributorRequest`, `getAllPharmacyRequests`, `getPharmacyRequest`, `getAllShipmentIds`, `getShipmentDetails`, `getDistributorInventory`, `getPharmacyInventory`, `getAllSales`, `getSale`, `verifyDrug`, `getDrugHistory`.
- **Events:** `RoleAssigned`, `RoleRevoked`, `BatchRegistered`, `RequestCreated`, `RequestApproved`, `ShipmentCreated`, `ShipmentReceived`, `DrugSold`.

## 12. Database Architecture

### A. Supabase PostgreSQL – Primary Database
Connected via `server/src/db/postgres.js` (`pg.Pool` with `ssl: { ca, rejectUnauthorized: true }` using `server/certs/supabase-prod-ca.crt`):
1. `participants` — PK `(chain_id, contract_address, wallet_address)`
2. `pharmacy_customers` — PK `(id)`, stores `pharmacy_address`, `customer_wallet`, `display_name`, `public_consent`, `age`, `created_at`, `archived_at` (no unique constraint on `(pharmacy_address, customer_wallet)`, allowing multiple customers per wallet)
3. `batches` — PK `(chain_id, contract_address, batch_id)`, FK → `participants`
4. `medicine_requests` — PK `(chain_id, contract_address, request_scope, request_id)`
5. `shipments` — PK `(chain_id, contract_address, shipment_id)`, FK → `batches`
6. `participant_inventory` — PK `(chain_id, contract_address, owner_address, batch_id)`, FK → `batches`

### B. SQLite – Supporting Database (`server/data/medichain.sqlite`)
1. `auth_nonces` — EIP-191 login nonces & replay protection
2. `sale_mappings` — PK `(contract_address, sale_id)`, links on-chain `sale_id` to `customer_id` for QR verification and purchase counts
3. `participant_history` — immutable role assignment/revocation audit log
4. `blockchain_events` — deduplicated raw event log `(chain_id, contract_address, transaction_hash, log_index)`
5. `sync_checkpoints` — block-height & block-hash cursor `(chain_id, contract_address)`
*(Note: `salesController.js` also mirrors the customer row into SQLite `pharmacy_customers` inside the same transaction when inserting `sale_mappings` to satisfy SQLite's `sale_mappings.customer_id` foreign key.)*

```mermaid
erDiagram
  PARTICIPANTS ||--o{ BATCHES : "manufactures"
  BATCHES ||--o{ SHIPMENTS : "ships"
  BATCHES ||--o{ PARTICIPANT_INVENTORY : "stocked_in"
  PHARMACY_CUSTOMERS ||--o{ SALE_MAPPINGS : "mapped_to (SQLite FK)"
```

## 13. API Documentation
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Health check (`{"ok":true}`) |
| `GET` | `/api/auth/nonce?address=` | Public (rate-limited) | Issue EIP-191 login nonce |
| `POST` | `/api/auth/verify` | Public (rate-limited) | Verify signature and issue JWT |
| `GET` | `/api/customers` | Pharmacy JWT | List active customers with `age` and `purchase_count` |
| `POST` | `/api/customers` | Pharmacy JWT | Create customer in PostgreSQL `pharmacy_customers` |
| `PUT` | `/api/customers/:id` | Pharmacy JWT | Update customer (`displayName`, `customerWallet`, `publicConsent`, `age`) |
| `DELETE` | `/api/customers/:id` | Pharmacy JWT | Soft-archive customer (`archived_at = now()`) |
| `POST` | `/api/sales/map` | Pharmacy JWT | Map on-chain `saleId` to customer (`sale_mappings` + `pharmacy_customers`) |
| `GET` | `/api/verify/:batchId/customers` | Public (rate-limited) | Return consent-aware customer display list for QR verification |

## 14. Project Folder Structure
```text
remix-of-chain-rx/
├── contracts/                  # Solidity smart contract (DrugSupplyChain.sol)
├── server/
│   ├── certs/                  # Supabase CA certificate (supabase-prod-ca.crt)
│   ├── data/                   # SQLite database (medichain.sqlite)
│   ├── migrations/             # SQLite migrations (002_role_wise_architecture.sql)
│   ├── src/
│   │   ├── config/             # env.js
│   │   ├── controllers/        # authController, customersController, salesController, verifyController
│   │   ├── db/                 # postgres.js, sqlite.js, 001_init_customer_identity_sqlite.sql
│   │   ├── middleware/         # authMiddleware.js
│   │   ├── routes/             # api.js
│   │   └── services/           # blockchainService.js, blockchainSyncService.js
│   └── test/                   # backend.test.js (Vitest)
└── src/
    ├── context/                # AuthContext.jsx, SupplyChainContext.jsx
    ├── pages/                  # admin/, manufacturer/, distributor/, pharmacy/, shared/
    └── utils/                  # contractABI.json
```

## 15. Environment Configuration (`server/.env`)
Configure `server/.env` using `server/.env.example` as a template (never commit `.env` or expose real values):
- `PORT` (default `4000`)
- `CORS_ORIGIN` (comma-separated allowed frontend origins, e.g. `http://localhost:8080`)
- `RPC_URL` (e.g. `http://127.0.0.1:7545`)
- `CHAIN_ID` (`1337`)
- `CONTRACT_ADDRESS` (deployed `DrugSupplyChain` address)
- `JWT_SECRET` (at least 32 characters in production)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`

## 16. Installation & How to Run
1. **Start Ganache** on `http://127.0.0.1:7545` (Chain ID `1337`) with `DrugSupplyChain.sol` deployed.
2. **Install & start Backend:**
   ```bash
   cd remix-of-chain-rx/server
   npm install
   npm start
   ```
3. **Install & start Frontend:**
   ```bash
   cd remix-of-chain-rx
   npm install
   npm run dev
   ```

## 17. Testing Instructions
Run the isolated backend test suite (uses `:memory:` SQLite; does not modify `medichain.sqlite` or Supabase):
```bash
cd remix-of-chain-rx/server
npm test
```

## 18. Current Limitations & Future Enhancements
- `DrugSupplyChain.sol` does not expose `getAllParticipants()` or inventory enumeration getters, so startup sync relies on event replay.
- Future enhancements include migrating the remaining 5 supporting SQLite tables to PostgreSQL and adding WebSocket push updates to the frontend dashboards.

## 19. License
MIT License.
