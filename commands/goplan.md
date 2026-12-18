---
description: Produce BLESSED-compliant incremental execution plan (consumes RFC.md if one exists) - CONDUCTOR
---

## Plan-Go Protocol

**Invocation:**
- `/goplan` — consume RFC.md if present, otherwise use ARCHITECT's prompt
- `/goplan no RFC` (or `no-rfc`, `skip rfc`) — explicit override: DO NOT read any RFC file, objective comes from ARCHITECT's prompt only

1. Load the `plan-writer` skill. Follow its steps 1 to 4 exactly (RFC, CONTRACT validation against `MANIFESTO.md`, `CODING.md`, and `NAMES.md` in your context, SPEC.md, Housekeeper UMI/project shortlist + CONDUCTOR `ling`/`saw` 6-layer Inventory).
2. **Enter plan mode** — invoke `EnterPlanMode` before writing.
3. Follow `plan-writer` step 5 exactly: write `PLAN-[objective].md` at the project root in the skill's format. Validate 100% Design by Contract adherence against CONTRACT in your context (hooks deny `ExitPlanMode`, plan writes, and plan presentation one time each, with the contract gate).
4. **Pre-plan Goldfish Audit:** writing `PLAN-[objective].md` unlocks 1 fresh `@Auditor` (does not consume post-code audit or build slots). Invoke `@Auditor` to review `PLAN-[objective].md` (Comprehension, Codebase/Inventory Fit via Housekeeper + `ling`, Contract & Extend/Extract vs Absence challenge, Zoom Out). Resolve validated findings in `PLAN-[objective].md`.
5. **Present the plan** to ARCHITECT for approval — do not begin execution. ARCHITECT can run `/adversary plan` before approval (`adversary-writer` skill). At approval, delete any harness plan file and any plan-mode `ADVERSARY-*.md` (delegate `rm` to @Engineer). The plan at the project root is the plan.

### Execution (CONDUCTOR)

ARCHITECT's approval of the plan is the `/go`. At approval, the plan locks. Run the `/go` re-read of the contract documents first, then delegate to @Engineer and validate each step against CONTRACT.

**Default (gated — no explicit `no gate`):**
- Implementation endpoint: stop once all code steps are implemented and validated. Do NOT run @Auditor, doxygen, or `/log`.
- End the turn with the exact line: `Implementation complete. Waiting for ARCHITECT runtime report.` The CAROL hook compacts the session automatically.
- Run @Auditor, the Housekeeper doxygen pass (`caroline --mcp`, `templateName: "doxygen"`), and `/log` only after ARCHITECT completes runtime testing and reports the result. One verification build runs before @Auditor and one after it. No other point has a verification build (CAROL.md Build).

**Explicit `no gate`:**
- Full endpoint, with no runtime verification: execute plan → code → one verification build → @Auditor → one verification build → Housekeeper doxygen pass → `/log` to completion without stopping. No other point has a verification build (CAROL.md Build).
