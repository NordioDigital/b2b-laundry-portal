# Epics & User Stories

Maintained by the `task-manager` agent on behalf of the PM. Tasks referenced
below live in `docs/sprint-backlog.md` (that file's format and "add before
coding" workflow rule is unchanged — this file adds the epic/story layer on
top of it).

Status values: `Not Started` / `In Progress` / `Shipped`.

---

## EPIC-001: Linen Inventory Tracking
**Owner agent:** `inventory-service-engineer`
**Status:** In Progress

**Story 1.1** — As an operations user, I want to see current clean/issued
linen stock, so that I know what's available to fulfill requests.
- Acceptance: `GET /api/v1/inventory/status` returns current counts through
  the gateway.
- Tasks: TASK-001

**Story 1.2** — As a facility, I want to submit a bundled linen request in
one call, so that fulfillment is atomic (all-or-nothing).
- Acceptance: multi-line requisition either fully succeeds or returns a
  `422` shortfall breakdown with nothing partially issued.
- Tasks: TASK-002, TASK-004 (identity now derived from JWT `sub`)

**Story 1.3** — As the business, I want stock state to survive a restart, so
that we don't lose inventory truth on redeploy.
- Acceptance: stock/requisition data persists in MongoDB across a container
  restart.
- Tasks: TASK-003

## EPIC-002: Client Contracts & Onboarding
**Owner agent:** `contract-service-engineer`
**Status:** Not Started

**Story 2.1** — As a sales/ops user, I want to record a new client's
contract terms (service level, pricing tier, delivery windows), so that
downstream services (Logistics, Finance) can honor them.
- Acceptance: TBD — write with the Task Manager before scheduling tasks.
- Tasks: none yet

## EPIC-003: Delivery Dispatch & Routing
**Owner agent:** `logistics-service-engineer`
**Status:** Not Started
**Story 3.1** — TBD. `services/logistics/` is currently empty; define the
first story before creating tasks.

## EPIC-004: Wash Lifecycle & Wear Tracking
**Owner agent:** `laundry-service-engineer`
**Status:** Not Started
**Story 4.1** — TBD. `services/laundry/` is currently empty; define the
first story (including the database choice) before creating tasks.

## EPIC-005: Billing & Profitability
**Owner agent:** `finance-service-engineer`
**Status:** Not Started
**Story 5.1** — TBD. `services/finance/` is currently empty; define the
first story (including the database choice) before creating tasks.
