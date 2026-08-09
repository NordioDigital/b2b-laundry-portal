# Architectural Rules & System Guardrails

## 🚨 SYSTEM ARCHITECTURE CONSTRAINT
You must strictly adhere to our **API Gateway Microservice Architecture**. 
- **Rule 1:** The Frontend Client NEVER communicates directly with individual microservices.
- **Rule 2:** The Frontend Client ONLY communicates with the `API Gateway`.
- **Rule 3:** The `API Gateway` acts as the Coordinator. It intercepts frontend requests, orchestrates downstream calls to relevant Microservices, handles cross-cutting processing, and returns aggregated responses.
- **Rule 4:** Microservices have strict physical data isolation. They never share databases or access each other's tables directly.

---

## 🏗️ DIRECTORY STRUCTURE & ROUTING CONTRACTS
Ensure your file paths and imports strictly match this decoupled monorepo layer layout:

📂 /apps/frontend-portal/       # UI Components. Calls ONLY /apps/api-gateway/
📂 /apps/api-gateway/          # Coordinator. Holds OpenAPI routing schemas.
📂 /services/contract/         # Microservice 1: Client profile & contract database
📂 /services/inventory/        # Microservice 2: Physical linen RFID tracking database
📂 /services/logistics/        # Microservice 3: Delivery routing & driver dispatch database
📂 /services/laundry/          # Microservice 4: Wash lifecycle & wear-and-tear tracking
📂 /services/finance/          # Microservice 5: Profitability & invoicing operations

---

## 🤖 CLAUDE CODE WORKFLOW BEST PRACTICES

### 1. Contract-First Coding (Prevent Architecture Drift)
Before modifying frontend or microservice logic, you MUST update or review the route definitions inside `/apps/api-gateway/`. 
- Every new feature request begins by writing or extending the API contract file.
- If a frontend component needs data spanning multiple domains (e.g., displaying Linen Stock alongside Contract Terms), you must write an orchestration handler inside the **API Gateway** to fetch data from both `/services/inventory` and `/services/contract` before sending a single payload to the UI.

### 2. Autonomous Testing Rules
- Every API endpoint added to the `api-gateway` must have an accompanying Jest integration test.
- The Jest test must mock the downstream microservices to verify that the Gateway transforms, filters, or aggregates data securely and safely before sending it back up to the frontend UI layer.

### 3. State Management Guardrails
- If a frontend transaction fails, look to the `api-gateway` coordinator to log structural fallbacks or manage retry policies.
- Do not let code spillover happen; fail immediately if a frontend component attempts to import an internal module or type directly from a `/services/*` directory.

## 🌐 THIRD-PARTY EXTERNAL INTEGRATION & MULTI-HOP PROTOCOLS

### 4. Isolated External Client Wrappers
- Do not make direct, raw API fetch requests to Stripe or IAM providers inside internal business logic folders.
- Wrap all third-party tool requests inside an adaptive infrastructure layer (`/services/shared/infrastructure/`). 
- If Stripe or an IAM service alters its software development kit (SDK), Claude Code must only have to edit code in this single shared folder without touching downstream microservice files.

### 5. Multi-Hop Error Handling & Transaction Integrity
- Because your internal services handle multi-hop calls before compiling a frontend message, you must implement the **Circuit Breaker** and **Timeout** patterns.
- If the Contract service speaks to the Inventory service, and the inventory call takes longer than 2000ms, the API Gateway must time out gracefully and return an actionable error code rather than leaving the browser connection hanging.
- All write/update actions spanning more than two service hops must support distributed error auditing. If Step 4 fails, a rollback event must trigger to cancel changes made in Step 2.

### 6. Strict Jest Mocking for QA Tests
- When Claude Code builds Jest integration tests for the API Gateway, it is forbidden from hitting live Stripe endpoints, live Supabase instances, or real Google/Apple OAuth networks.
- Every external SDK call must be fully intercepted using Jest mocks (`jest.mock('stripe')`). The automated tests must simulate both successful transactions and network failure exceptions to verify the system handles unexpected outages elegantly.

# Architectural Rules & System Guardrails

## 🚨 SYSTEM ARCHITECTURE CONSTRAINT
You must strictly adhere to our **API Gateway Microservice Architecture**. 
- **Rule 1:** Frontend ONLY communicates with the Kong API Gateway (port 8000).
- **Rule 3:** Microservices use strict physical data isolation via separate databases.
- **Rule 4:** To avoid context drift, updates to routes must be written to `config/kong/kong.yml` before coding app logic.

---

## 🏗️ DIRECTORY STRUCTURE
📂 /apps/frontend-portal/       # Next.js/React Client Interface
📂 /apps/api-gateway/          # Custom BFF/Orchestration service (if needed)
📂 /config/kong/               # Kong Gateway Declarative Configuration
📂 /services/contract/         # Contract service (PostgreSQL DB)
📂 /services/inventory/        # Inventory service (MongoDB NoSQL DB)
📂 /services/logistics/        # Logistics service (PostgreSQL DB)

---

## 🤖 CLAUDE CODE WORKFLOW
- Write Jest integration tests to verify features backend business rules.
- Mock downstream dependencies or third-party client wrappers (Stripe, Supabase, Google IAM).
- Use local Docker network hostnames (e.g., `http://contract-service:3001`) for inter-service communication requests.

## 🏎️ PERFORMANCE & TRAFFIC ROUTING OPTIMIZATION
- Do not build custom microservice router endpoints for third-party tools if the action is read-only and uses client-side tokens. Configure a direct declarative route proxy inside `config/kong/kong.yml` instead.
- Only construct an internal microservice route handler if the external integration requires a server-side secret key, triggers an internal data state change, or runs multi-hop business validation logic.

## 🗄️ DIRECT DATABASE-TO-API CONNECTIVITY RULES
- When a microservice requires billing or subscription data, always prioritize querying the synced database tables (e.g., `stripe.*` tables via Supabase Wrapper or Stripe DB connection) over raw Stripe API HTTP requests.
- All queries targeting synced external tables must treat those datasets as **Strictly Read-Only**. Data alterations (like creating a new subscription charge) must still be triggered via the standard external API client SDK wrapper to guarantee audit logs.
- Write strict Jest database mocks simulating the synced schema tables so integration tests can validate billing processing rules completely offline.

## 🧱 CRUD & DATABASE UPDATE BOUNDARIES
- **The Gateway Layer Rule:** The Kong API Gateway and any internal BFF orchestrators are strictly prohibited from importing database clients (Prisma, Mongoose, Supabase-js Client) or running raw SQL/NoSQL operations.
- **The Microservice Layer Rule:** All database mutations, queries, CRUD actions, and connection pool allocations must be initiated and executed natively within the target microservice directory (`/services/*`).
- **Data Flow Expectation:** Frontend Request ──> Kong Gateway ──> Microservice ──> Managed Supabase DB.

# Architectural Rules & System Guardrails

## 🚨 SYSTEM ARCHITECTURE CONSTRAINT
You must strictly adhere to our **API Gateway Microservice Architecture**. 
- **Rule 1:** Frontend ONLY communicates with the Kong API Gateway (port 8000).
- **Rule 2:** Microservices use strict physical data isolation via separate database schemas.
- **Rule 3:** To avoid context drift, updates to routes must be written to `config/kong/kong.yml` before coding app logic.
- **Rule 4:** Read `docs/sprint-backlog.md` to pick up outstanding tasks and run on autopilot.

---

## 🏗️ DIRECTORY STRUCTURE
📂 /apps/frontend-portal/       # Next.js/React Client Interface
📂 /apps/api-gateway/          # Custom BFF/Orchestration service (if needed)
📂 /config/kong/               # Kong Gateway Declarative Configuration
📂 /services/contract/         # Contract service (Schema: contract_schema)
📂 /services/inventory/        # Inventory service (Schema: inventory_schema)

---

## 🤖 AUTOPILOT SPRINT PROTOCOL
1. Always scan `docs/sprint-backlog.md` first to identify your next actionable task.
2. Initialize packages, files, and server infrastructure inside target directories.
3. Print clear logs matching our logical namespace when running database mutations.
4. Output a verified `postman_collection.json` file inside the service workspace for manual validation gates.
5. Update the `docs/sprint-backlog.md` task state to [COMPLETED] before exiting.

# Current Sprints - Corporate Dry Cleaning Portal

## Active Backlog Tasks

- [ ] **TASK-001: Implement Core Inventory CRUD Microservice Engine**
  - **Location:** `/services/inventory/`
  - **Port Runtime:** 3002
  - **DB Target Boundary:** `inventory_schema` namespace
  - **Functional Requirements:**
    - Build a TypeScript Express app with a stateful in-memory tracking structure for sheets and tablecloths.
    - Implement route `GET /api/v1/inventory/status`.
    - Implement route `POST /api/v1/inventory/receipts` (increments clean inventory stock quantities).
    - Implement route `POST /api/v1/inventory/issues` (decrements stock; returns 422 if requested issued quantities exceed actual clean stock metrics).
  - **Manual Verification Output Required:** Generate a valid `postman_collection.json` inside the service folder pointing to `http://localhost:8000` to test the microservice actions.

