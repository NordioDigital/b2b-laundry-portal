# Sprint Backlog — Corporate Dry Cleaning Portal

## Active tasks

### TASK-001: Core Inventory CRUD microservice engine
- **Status:** [ ] Not started
- **Location:** `/services/inventory/`
- **Runtime port:** 3002
- **DB boundary:** `inventory_schema` namespace
- **Functional requirements:**
  - TypeScript Express app with a stateful in-memory tracking structure for sheets and tablecloths.
  - `GET /api/v1/inventory/status`
  - `POST /api/v1/inventory/receipts` — increments clean inventory stock quantities.
  - `POST /api/v1/inventory/issues` — decrements stock; returns `422` if requested issued quantities exceed available clean stock.
- **Verification:** Generate a `postman_collection.json` inside the service folder pointing to `http://localhost:8000` to exercise the routes through the gateway.
