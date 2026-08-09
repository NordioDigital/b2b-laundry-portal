# Sprint Backlog — Corporate Dry Cleaning Portal

## Active tasks

### TASK-001: Core Inventory CRUD microservice engine
- **Status:** [x] Completed
- **Location:** `/services/inventory/`
- **Runtime port:** 3002
- **DB boundary:** `inventory_schema` namespace
- **Functional requirements:**
  - TypeScript Express app with a stateful in-memory tracking structure for sheets and tablecloths.
  - `GET /api/v1/inventory/status`
  - `POST /api/v1/inventory/receipts` — increments clean inventory stock quantities.
  - `POST /api/v1/inventory/issues` — decrements stock; returns `422` if requested issued quantities exceed available clean stock.
- **Verification:** Generate a `postman_collection.json` inside the service folder pointing to `http://localhost:8000` to exercise the routes through the gateway.

### TASK-002: Inventory requisition generation (frontend-initiated)
- **Status:** [x] Completed _(entry added retroactively; see workflow note below)_
- **Location:** `/services/inventory/`
- **DB boundary:** `inventory_schema` namespace
- **Context:** The frontend channels (web + mobile app) submit a bundled linen request through the Kong API Gateway; the service generates and fulfills a requisition record.
- **Functional requirements:**
  - `POST /api/v1/inventory/requisitions` — body `{ requestedBy, lineItems: [{ item, quantity }], notes? }`, where `requestedBy` is the authenticated user/account id passed by the frontend app.
  - Fulfillment is **atomic**: every line is checked against clean stock first; if any line falls short, nothing is issued and the service returns `422` with a `shortfalls[]` breakdown. On success it returns `201` with the generated `REQ-####` record and updated stock.
  - `GET /api/v1/inventory/requisitions` — list all requisitions (newest first).
  - `GET /api/v1/inventory/requisitions/:id` — fetch one; `404` if not found.
  - `400` for malformed bodies (missing `requestedBy`, empty `lineItems`, bad item/quantity).
- **Verification:** Jest integration tests (11 passing) + `postman_collection.json` requisition requests exercised through the gateway at `http://localhost:8000`.

### TASK-003: Wire Inventory API to MongoDB persistence
- **Status:** [x] Completed
- **Location:** `/services/inventory/`
- **DB:** MongoDB (`inventory-db`, `mongo:6.0`) — matches the architecture-of-record.
- **Context:** Inventory state is currently in-memory and resets on restart. Persist stock + requisitions to MongoDB.
- **Functional requirements:**
  - Introduce an `InventoryStorePort` interface; keep the in-memory store as an offline/test implementation and add a `MongoInventoryStore`.
  - Stock modeled as a **single document** so multi-item requisition decrements stay atomic (oversell-proof) without distributed transactions.
  - Collections: `stock` (single ledger doc), `requisitions`, `counters` (for `REQ-####` ids). Idempotent seed of `sheet 100 / tablecloth 40` on first boot.
  - Service connects via `MONGO_URL`; add a named volume so data survives restarts. No change to the HTTP contract or the Kong route.
- **Verification:** existing 11 HTTP tests stay green (in-memory); add a `mongodb-memory-server` integration test for the Mongo atomic logic; prove persistence by restarting the container and confirming stock is retained.

### TASK-004: Gateway JWT auth (NordioApex) + permission enforcement
- **Status:** [x] Completed — verified end-to-end (Kong verifies real Supabase ES256 tokens; service enforces permissions). Positive `200` path requires the Custom Access Token Hook to be enabled in the Supabase dashboard so tokens carry `apps`/`permissions` claims.
- **Location:** `config/kong/kong.yml`, `/services/inventory/`
- **Context:** Authenticate frontend calls via NordioApex (Supabase-issued JWTs). Kong verifies the token at the edge; the inventory service enforces per-request permissions from the token claims and derives identity from `sub`.
- **Functional requirements:**
  - Kong `jwt` plugin on `inventory-routes`, verifying Supabase **ES256** tokens against the project's JWKS public key (`iss = https://vnnpiyqfoftecrtandsq.supabase.co/auth/v1`). Missing/invalid/expired → 401 before reaching the service.
  - Inventory service reads the (Kong-verified) token, scopes to app `b2b-laundry-portal`, and enforces: `inventory:read` for GET status/requisitions; `inventory:write` for receipts/issues; `requisition:create` for POST requisitions. Missing permission → 403.
  - Requisition `requestedBy` is derived from the token `sub` (no longer client-supplied) — closes the spoofable-identity gap from TASK-002.
- **Verification:** offline service tests with crafted claim tokens (401/403/200 paths); through Kong, 401 without a token; end-to-end with a real Supabase-signed token where possible.

---

## Workflow note
New work is added here as a task **before** coding begins, and reviewed/confirmed first — matching the contract-first guardrail in `CLAUDE.md`. Task state is updated to `[x] Completed` once implemented and verified through the gateway.
