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

---

## Workflow note
New work is added here as a task **before** coding begins, and reviewed/confirmed first — matching the contract-first guardrail in `CLAUDE.md`. Task state is updated to `[x] Completed` once implemented and verified through the gateway.
