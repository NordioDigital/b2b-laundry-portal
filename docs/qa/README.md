# QA Reports

One file per task, named `<task-id>-qa-report.md`, written by the
`qa-engineer` agent after exercising a completed task through the Kong API
Gateway. A task is not considered "Completed" by the `task-manager` agent
until a report exists here with a Pass verdict (or documented, accepted
exceptions).

## Report template

```
# QA Report — <TASK-ID>: <short title>

**Tested against:** Kong Gateway (http://localhost:8000)
**Date:**
**Verdict:** Pass / Fail / Pass with exceptions

## Acceptance criteria checked
- [ ] <criterion from docs/backlog/epics.md> — pass/fail, notes

## Paths exercised
- [ ] Happy path
- [ ] Validation errors (4xx)
- [ ] Auth failure (401/403)
- [ ] Downstream outage / timeout (if applicable)

## Defects found
(severity, repro steps, owning agent to hand off to — or "none")
```
