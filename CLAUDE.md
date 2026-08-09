# Architectural Rules & System Guardrails

## 🚨 SYSTEM ARCHITECTURE CONSTRAINT
Strictly adhere to our **API Gateway Microservice Architecture**.

- **Rule 1:** The frontend client NEVER communicates directly with individual microservices. It talks ONLY to the Kong API Gateway (port 8000).
- **Rule 2:** The API Gateway is the coordinator. It intercepts frontend requests, orchestrates downstream calls to the relevant microservices, handles cross-cutting concerns, and returns a single aggregated response.
- **Rule 3:** Microservices have strict physical data isolation. Each owns its own database/schema and never shares a database or accesses another service's tables directly.
- **Rule 4:** Contract-first. To avoid architecture drift, update route definitions in `config/kong/kong.yml` (and the api-gateway contracts) BEFORE writing app logic.

---

## 🏗️ DIRECTORY STRUCTURE
```
📂 /apps/frontend-portal/              # Next.js/React UI. Calls ONLY /apps/api-gateway
📂 /apps/api-gateway/                  # Coordinator / BFF. Holds OpenAPI routing schemas
📂 /config/kong/                       # Kong Gateway declarative configuration
📂 /services/contract/                 # Client profile & contracts   (PostgreSQL)
📂 /services/inventory/                # Linen RFID stock tracking     (MongoDB)
📂 /services/logistics/                # Delivery routing & dispatch   (PostgreSQL)
📂 /services/laundry/                  # Wash lifecycle & wear tracking
📂 /services/finance/                  # Profitability & invoicing
📂 /services/shared/infrastructure/    # Isolated third-party client wrappers
```

A frontend component must never import an internal module or type directly from a `/services/*` directory — fail immediately if it attempts to.

---

## 🤖 CLAUDE CODE WORKFLOW

### 1. Contract-first coding (prevent drift)
- Every new feature begins by writing or extending the API contract and the Kong route in `config/kong/kong.yml`.
- If a component needs data spanning multiple domains (e.g. linen stock alongside contract terms), write an orchestration handler in the **API Gateway** that fetches from each service and returns a single payload — never let the frontend fan out to services.

### 2. Testing
- Every gateway endpoint has an accompanying Jest integration test.
- Mock all downstream microservices and third-party wrappers (Stripe, Supabase, Google IAM) — tests never hit live endpoints.
- Simulate both success and failure/outage paths to verify graceful degradation.
- Use local Docker network hostnames (e.g. `http://contract-service:3001`) for inter-service requests.

### 3. External integrations
- No raw fetch calls to Stripe/IAM inside business logic. Wrap all third-party SDKs in `/services/shared/infrastructure/` so an SDK change touches one folder only.
- Prefer querying synced billing/subscription tables (e.g. `stripe.*` via the Supabase wrapper) over raw Stripe HTTP calls. Treat synced tables as **strictly read-only**; perform mutations (e.g. creating a charge) via the SDK wrapper to preserve audit logs.

### 4. Resilience (multi-hop calls)
- Implement **circuit breaker** and **timeout** patterns for inter-service calls. If a downstream call exceeds ~2000ms, the gateway times out gracefully and returns an actionable error rather than hanging the browser.
- Any write spanning more than two service hops must support distributed error auditing with rollback on partial failure.

### 5. CRUD & database boundaries
- **Gateway rule:** the Kong gateway and BFF orchestrators must NOT import database clients (Prisma, Mongoose, supabase-js) or run raw SQL/NoSQL.
- **Microservice rule:** all queries, mutations, and connection pools live natively inside the owning `/services/*` directory.
- **Data flow:** Frontend → Kong Gateway → Microservice → managed database.
