---
description: Produce BLESSED-compliant incremental execution plan (consumes RFC.md if one exists) - CONDUCTOR
---

## Plan-Go Protocol

**Invocation:**
- `/goplan` — consume RFC.md if present, otherwise use ARCHITECT's prompt
- `/goplan no RFC` (or `no-rfc`, `skip rfc`) — explicit override: DO NOT read any RFC file, objective comes from ARCHITECT's prompt only

1. Load the `plan-writer` skill. Follow its steps 1 to 4 exactly (RFC, full reads of `~/.carol/MANIFESTO.md`, `~/.carol/CODING.md`, and `~/.carol/NAMES.md`, SPEC.md, Housekeeper UMI shortlist + CONDUCTOR `ling`/`saw` inventory).
2. **Enter plan mode** — invoke `EnterPlanMode` before writing.
3. Follow `plan-writer` step 5 exactly: write the plan in the skill's format. Validate 100% Design by Contract adherence against all three contract files (hooks deny `ExitPlanMode`, plan writes, and plan presentation until all three are read in full).
4. **Present the plan** to ARCHITECT for approval — do not begin execution.
5. **Move the plan** at approval: write it to `PLAN-[objective].md` at the project root, then delete the harness plan file (delegate the `rm` to @Engineer). This is a move, not a copy. The plan at the project root is the plan.

### Execution (CONDUCTOR)

ARCHITECT's approval of the plan is the `/go`. At approval, the plan locks. Run the `/go` re-read of the contract documents first, then delegate to @Engineer and validate each step against CONTRACT.

**Default (gated — no explicit `no gate`):**
- Implementation endpoint: stop once all code steps are implemented and validated. Do NOT run @Auditor, doxygen, or `/log`.
- End the turn with the exact line: `Implementation complete. Waiting for ARCHITECT runtime report.` The CAROL hook compacts the session automatically.
- Run @Auditor, the Housekeeper doxygen pass (`caroline --mcp`, `templateName: "doxygen"`), and `/log` only after ARCHITECT completes runtime testing and reports the result. One verification build runs before @Auditor and one after it. No other point has a build (CAROL.md Build).

**Explicit `no gate`:**
- Full endpoint, with no runtime verification: execute plan → code → one verification build → @Auditor → one verification build → Housekeeper doxygen pass → `/log` to completion without stopping. No other point has a build (CAROL.md Build).
