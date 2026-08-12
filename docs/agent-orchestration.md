# Running the "Engineering Team" as Claude Code Subagents

This describes how the former human roles — Frontend Engineer, one Backend
Engineer per microservice, an API Gateway Engineer, plus a Task Manager and a
QA Engineer — map onto Claude Code subagents defined in `.claude/agents/`,
and how you (the PM) direct and parallelize their work.

There are **two operating modes**, and they're complementary, not
competing:

- **Batch mode** — you (or a live session) dispatch a `Task`/`Agent` tool
  call, the subagent works in isolation, and reports back a summary when
  done. No back-and-forth mid-task. Good for well-scoped work against an
  already-published contract.
- **Live channel mode** — a standalone `claude --agent <name>` terminal per
  role, each in its own git worktree, that you talk to directly and that can
  message other live sessions on the same machine. Good for anything
  judgment-heavy: contract negotiation, debugging, resolving a QA defect.

Use live channels for the roles where iteration matters (Frontend, API
Gateway, the Backend team, QA, DevOps); use batch subagents for routine,
clearly specced work fanned out from those channels or from you directly.

## 1. The roster

**Coordination roles** (cross-cutting, work for the PM, don't own product code):

| Subagent | Owns | Cannot touch |
|---|---|---|
| `task-manager` | `docs/backlog/`, `docs/sprint-backlog.md` | any application code, `.claude/agents/*` |
| `qa-engineer` | `docs/qa/`, test dirs (`*/tests/`) in every service/app | any application source code, `docs/backlog/*` |
| `devops-engineer` | `compose.dev.yml` (+ future `compose.*.yml`), `.github/workflows/`, `scripts/`, env/secrets conventions | any `services/*/Dockerfile`, any application source code, `infra/` |
| `infrastructure-engineer` | the platform *beneath* DevOps — future `infra/`/`deploy/` IaC (cloud/provider, network, host capacity, DB sizing), prod-like environments | `compose.dev.yml`, `.github/`, `scripts/`, any `services/*`/Dockerfile, `config/kong/kong.yml` |

**Two coordination-layer conventions:**
- **QA waits — it does not self-start.** QA (Wave 3) only begins once the task is marked `Ready for QA` **and** every owning engineer (Backend as the single Backend interface, API Gateway, and/or Frontend) has self-checked their own area and confirmed readiness to QA. This stops premature testing against a moving target (the "firefighting" failure mode).
- **DevOps buffers Infrastructure.** Back-end, Front-end, and QA bring deployment failures, crashes, and env-var needs to **DevOps**, which builds automation so they never need to talk to Infrastructure directly. **DevOps escalates to `infrastructure-engineer` only when the underlying platform itself is broken** (cloud, network, host capacity). Infrastructure otherwise partners **directly** with Backend (DB sizing, low-level network, infra-caused API latency) and QA (isolated prod-like test environments, shared storage/DB access), and rarely Frontend (resource/log diagnosis).

**Build roles:**

| Subagent (`.claude/agents/*.md`) | Owns | Cannot touch |
|---|---|---|
| `api-gateway-engineer` | `apps/api-gateway/`, `config/kong/` | any `/services/*` DB code |
| `frontend-engineer` | `apps/frontend-portal/` | any `/services/*`, gateway config |
| `backend-engineer` | **all business microservices** under `services/*` (contract, inventory, logistics, laundry, finance + any new one the PM adds) | gateway config, frontend, `compose.dev.yml`/CI, `services/shared/infrastructure/`, `CLAUDE.md` |
| `shared-infrastructure-engineer` | `services/shared/infrastructure/` (third-party SDK wrappers) | business logic in any service |

**Backend is a single lead, not a team channel.** `backend-engineer` is the one
interface to every other channel AND a team lead: it may **delegate** focused or
parallel per-service work to specialist subagents, each of which owns exactly one
service directory (which restores strict per-directory isolation for that unit of
work). The specialists are delegated to by the lead — they are **not** their own
live channels:

| Specialist subagent (delegated by `backend-engineer`) | Owns when delegated |
|---|---|
| `contract-service-engineer` | `services/contract/` (Postgres) |
| `inventory-service-engineer` | `services/inventory/` (MongoDB) |
| `logistics-service-engineer` | `services/logistics/` (Postgres) |
| `laundry-service-engineer` | `services/laundry/` (DB TBD) |
| `finance-service-engineer` | `services/finance/` (DB TBD) |

The `backend-engineer` stays accountable for integrating their work, holding Rule 3
(no service touches another's DB), and running the boundary checks before QA.

`CLAUDE.md` (the architecture rulebook) is loaded automatically for every
subagent — you don't need to repeat those rules per agent, but each agent's
own file restates the rules most relevant to its job so it doesn't have to
infer them.

**Note on enforcement:** subagent instructions are prompting, not a hard
sandbox — nothing stops an agent from technically editing a file outside its
owned path if it decides to, in either mode. The real backstop is
`scripts/check-agent-boundaries.sh`, which every agent is told to run before
handing off, and which you should also wire in as a required CI check on
pull requests (see §6).

## 2. The live channel model

Six channels, each a real session you can talk to — sized to what one person
can actually supervise at once (2-4 live sessions is the practical ceiling
most people report before review overhead outpaces the benefit). Backend is a
single lead session; it delegates to per-service specialist subagents itself,
so you still only supervise one Backend seat.

| # | Channel | Session(s) | Notes |
|---|---|---|---|
| 1 | **You + Task Manager** | `task-manager` | Not a build channel — this is where requirements become epics/stories/tasks. Everything downstream reads from what this channel writes to `docs/backlog/` and `docs/sprint-backlog.md`. |
| 2 | **Frontend** | `frontend-engineer` | Where you describe a UI/feature change. |
| 3 | **API Gateway** | `api-gateway-engineer` | Contract-first hub. Frontend and Backend both negotiate through this channel whenever a route/contract needs to change. |
| 4 | **Backend** | `backend-engineer` | **One lead session** that owns every business microservice and is the single Backend interface to the other channels. When work needs to fan out, the lead **delegates** to per-service specialist subagents (via the Task tool, `isolation: worktree` for parallel builds) — each specialist owns exactly one service dir, so Rule 3 (physical data isolation) still holds under iteration. You talk to the one lead; it coordinates its specialists. `shared-infrastructure-engineer` stays a separate role for third-party SDK wrappers. |
| 5 | **QA** | `qa-engineer` | Pulls in once Frontend/Gateway/Backend say a task is ready, verifies through the gateway, signs off or bounces it back. |
| 6 | **DevOps** | `devops-engineer` | Infrastructure, not a feature-building channel. Owns `compose.dev.yml`, CI (`.github/workflows/`), and `scripts/`. Backend messages this channel when a new service needs to join the Docker network or CI; QA messages it if a test needs a new environment/fixture. Doesn't own any service's Dockerfile — that stays with the Backend Engineer. |

This directly answers what you described: you type into the Frontend
channel, it messages the API Gateway channel about the contract it needs,
Gateway messages the Backend Engineer (who handles it or delegates to a
service specialist), it confirms back, Gateway publishes the contract,
Frontend picks it up and tests — back and forth until it actually works,
without you relaying every message by hand.

### 2.1 Setting up a channel

One git worktree + one `claude --agent <name>` session per channel:

```bash
# from the repo root
git worktree add ../b2b-laundry-frontend   -b live/frontend
git worktree add ../b2b-laundry-gateway    -b live/api-gateway
git worktree add ../b2b-laundry-inventory  -b live/inventory
git worktree add ../b2b-laundry-contract   -b live/contract
git worktree add ../b2b-laundry-logistics  -b live/logistics
git worktree add ../b2b-laundry-laundry    -b live/laundry-service
git worktree add ../b2b-laundry-finance    -b live/finance
git worktree add ../b2b-laundry-qa         -b live/qa

# one terminal tab per worktree
cd ../b2b-laundry-frontend  && claude --agent frontend-engineer
cd ../b2b-laundry-gateway   && claude --agent api-gateway-engineer
cd ../b2b-laundry-inventory && claude --agent inventory-service-engineer
# ...and so on for the rest of Backend, plus:
cd ../b2b-laundry-qa        && claude --agent qa-engineer

git worktree add ../b2b-laundry-devops -b live/devops
cd ../b2b-laundry-devops    && claude --agent devops-engineer
```

Run `task-manager` from your main checkout (no worktree needed — it never
touches application code, so there's nothing to isolate).

### 2.2 Letting channels talk to each other

Claude Code sessions on the same machine can find and message each other
directly (`ListAgents` to discover reachable sessions, `SendMessage` to talk
to one by name) — you don't call these tools yourself, you just tell a
session what the other one should know and it handles delivery. Only plain
text moves between sessions, not files, conversation history, or
permissions — which is exactly why the contract still has to live on disk
(`config/kong/kong.yml`, `docs/sprint-backlog.md`, `docs/qa/`) rather than
purely in a chat message. Treat the messaging as the negotiation layer and
the files as the source of truth both sides check against.

Example: in the Frontend channel —

> "I need the requisition screen to show delivery ETA alongside stock
> status. Message the api-gateway session and ask what it needs from us to
> add that, then message the qa session once we've got something testable."

The Frontend session finds and messages the Gateway session; Gateway may in
turn message the Backend Engineer (who handles the Logistics ETA work itself
or delegates it to the logistics specialist); once the contract's published
to `kong.yml`, Gateway messages Frontend back; you watch this happen instead
of typing it yourself into three terminals.

### 2.3 If this outgrows plain messaging: Agent Teams

Claude Code also has an experimental **Agent Teams** mode (env-var gated) —
a shared task list, a mailbox, and a team-lead session that coordinates
teammates who claim work themselves rather than waiting to be told. The
Task Manager channel is a natural team lead if you adopt this: its job
already is turning requirements into tracked tasks without touching code.
Start with plain cross-session messaging (§2.2) first — it's simpler and not
flagged experimental — and only reach for Agent Teams if you find yourself
manually recreating a shared task queue across channels.

## 3. Contract-first sequencing (this is what makes either mode safe)

Per `CLAUDE.md` Rule 4, nothing gets built until the contract exists. Map
this onto whichever mode you're using:

**Wave 0 — Task Manager:** turns the requirement into (or files it under) an
epic + user story in `docs/backlog/epics.md` with acceptance criteria, then
breaks it into task(s) appended to `docs/sprint-backlog.md`, tagged with the
owning build agent.

**Wave 1 — API Gateway:** drafts/updates the Kong route in
`config/kong/kong.yml` and the gateway's contract, and writes (or stubs) the
orchestration handler. In live mode this is where Frontend/Backend
negotiation happens (§2.2) before the contract is considered published.

**Wave 2 — Backend + Frontend, in parallel:** once the contract is
published, the Backend Engineer (building the service itself, or delegating to
a per-service specialist subagent) and Frontend build against it
simultaneously — live sessions coordinate by messaging each other if
something's unclear; batch subagents just work from the published contract
since they can't message mid-flight.

**Wave 3 — QA:** exercises the finished work through the Kong Gateway
against the Wave 0 acceptance criteria, and writes a pass/fail report to
`docs/qa/`. Defects go back to the owning build agent/channel, not fixed by
QA itself.

**Wave 4 — DevOps (as needed, not every task):** if the task added a new
service to the Docker network for the first time, or needs a new CI check,
DevOps updates `compose.dev.yml`/`.github/workflows/` once the owning
service engineer has confirmed the port/DB/container-name it needs. Most
tasks don't touch this wave at all — it's only for infrastructure changes,
not routine feature work.

`docs/sprint-backlog.md` and `docs/backlog/epics.md` are the shared source
of truth regardless of mode — a live channel and a batch subagent working
the same task should both be reading and updating the same files, not
diverging into separate private state.

## 4. Batch mode: running subagents in parallel

For work that doesn't need live iteration, dispatch `Task`/`Agent` tool
calls with `isolation: worktree` — each gets its own git worktree, so two
agents editing different directories never collide on disk, and you get one
clean diff per agent to review before merging.

```
Using the contract-service-engineer subagent, on isolation: worktree,
implement TASK-005 from docs/sprint-backlog.md (client onboarding endpoint).

Using the inventory-service-engineer subagent, on isolation: worktree,
implement TASK-006 (linen loss write-off endpoint).
```

Send both in the same turn if you want them to run genuinely in parallel.
Each returns a branch + worktree path; review the diff, run
`scripts/check-agent-boundaries.sh` against it if the agent didn't already,
then merge.

If you don't need worktree isolation (e.g. a quick single-file fix),
invoke the subagent without `isolation` and it works directly in the main
checkout.

## 5. Docker workflow

`compose.dev.yml` is the shared runtime contract every agent/channel tests
against, in either mode — **owned by `devops-engineer`**, not by any
service engineer.

- A service engineer (live or batch) starting new work should be able to
  bring up just their service + its dependencies: `docker compose -f
  compose.dev.yml up inventory-service inventory-db kong-gateway`.
- No service engineer edits `compose.dev.yml` directly, including their own
  block — they confirm the port/DB/container-name they need with
  `devops-engineer`, who makes the edit. This is a narrower rule than
  earlier drafts of this doc ("add your own block") because a shared file
  with N unowned editors is exactly the kind of drift `CLAUDE.md` Rule 3 is
  trying to prevent one level up, at the infra layer.
- When a new service directory goes from empty to real code (logistics,
  laundry, finance are all currently empty), the owning engineer tells
  `devops-engineer` the container name (must match the Kong upstream host),
  port, DB image, and any volumes needed; DevOps adds the block following
  the `inventory-service` pattern already in the file.
- Each service still owns its own `Dockerfile` — DevOps only owns the file
  that wires services together, not how any one of them is built.

## 6. Boundary enforcement in CI

`.github/workflows/agent-boundaries-and-tests.yml` (owned by
`devops-engineer`) runs on every PR:

```
scripts/check-agent-boundaries.sh <owner> <owned-prefix>
```

for whichever owner's prefix(es) the PR actually touched, mapped from the
table in §1, plus each service's own test suite. The `backend-engineer` owns
all of `services/*` (except `services/shared/infrastructure/`), so its check
lists every service prefix the change touched — a single Backend change may
legitimately span more than one service now, e.g.:

```
scripts/check-agent-boundaries.sh backend-engineer services/inventory services/contract
```

When the lead delegates to a specialist subagent on `isolation: worktree`, that
specialist's diff should touch only its one service dir — check it against that
single prefix. A PR that crosses a *non-service* boundary (into gateway,
frontend, or DevOps files) still fails by design — a signal the contract wasn't
published first, and Wave 1 should be redone. The workflow currently only wires
up `services/inventory/`'s test suite since it's the only service with real
code — `devops-engineer` adds a matching job as each other service comes online.

## 7. What the PM (you) actually does

With engineers replaced by agents/channels, your job condenses to:

1. Hand requirements to the Task Manager channel to become an epic/story/task
   (Wave 0).
2. Watch/steer Wave 1 in the API Gateway channel — this is the one place
   live iteration usually pays for itself every time.
3. Let Wave 2 run — Backend/Frontend channels negotiating directly, or
   batch subagents fanned out from a published contract.
4. Review diffs, run boundary checks, resolve any contract disagreements a
   channel escalates to you (you're the tiebreaker `CLAUDE.md` doesn't
   automate away).
5. Send it to the QA channel (Wave 3) for a written sign-off before calling
   it done.
6. If the task touched infrastructure (new service on the Docker network,
   new CI check), loop in the DevOps channel (Wave 4) — most tasks skip
   this.
7. Merge, and let the Task Manager channel update status to `[x] Completed`
   in the backlog — only once a QA report backs it up, not on a channel's
   say-so.

## 8. Trusting agent self-reports

Every agent/channel — including Task Manager and QA themselves — can be
wrong about its own work. Treat "done" claims from a Frontend/Backend/
Gateway channel as a draft status until QA has independently verified it
through the gateway, and treat the Task Manager's backlog as the plan, not
as evidence something shipped. In live mode, a channel confidently telling
another channel "done" is still just a text message — it doesn't replace a
QA sign-off backed by `docs/qa/`. When in doubt, run
`scripts/check-agent-boundaries.sh` yourself and skim the actual diff before
merging.
