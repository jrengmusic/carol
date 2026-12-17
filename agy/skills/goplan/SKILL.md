---
name: goplan
description: Produce BLESSED-compliant incremental execution plan (consumes RFC.md if one exists) - CONDUCTOR
---

## Plan-Go Protocol

**Invocation:**
- `/goplan` — consume RFC.md if present, otherwise use ARCHITECT's prompt
- `/goplan no RFC` (or `no-rfc`, `skip rfc`) — explicit override: DO NOT read any RFC file, objective comes from ARCHITECT's prompt only

1. Load the `plan-writer` skill. Follow its steps 1 to 4 exactly (RFC, full reads of `~/.carol/MANIFESTO.md`, `~/.carol/CODING.md`, and `~/.carol/NAMES.md`, SPEC.md, Housekeeper UMI/project shortlist + CONDUCTOR `ling`/`saw` 6-layer Inventory).
2. Follow `plan-writer` step 5 exactly: validate 100% Design by Contract adherence against all three contract files, then write `PLAN-[objective].md` at the project root in the skill's format (hooks deny plan writes and plan presentation until all three contract files are read in full).
3. **Pre-plan Goldfish Audit:** writing `PLAN-[objective].md` unlocks 1 fresh `@Auditor` (does not consume post-code audit or build slots). Invoke `@Auditor` to review `PLAN-[objective].md` (Comprehension, Codebase/Inventory Fit via Housekeeper + `ling`, Contract & Extend/Extract vs Absence challenge, Zoom Out). Resolve validated findings in `PLAN-[objective].md`.
4. **Present the plan for approval** — write the audited plan to `<Artifact Directory>/PLAN-[objective].md` with `ArtifactMetadata: { UserFacing: true, RequestFeedback: true, Summary: "..." }`. Do not re-summarize the plan in chat. Stop and wait for ARCHITECT to approve (`Proceed`).
   ARCHITECT can run `/adversary plan` before approval (`adversary-writer` skill).
5. **Delete the Artifact Directory file** at approval. This is a move, not a copy. The plan at the project root is the plan. Delete any plan-mode `ADVERSARY-*.md` too (delegate `rm` to @Engineer).

### Execution (CONDUCTOR)

ARCHITECT's approval (`Proceed` or `/go`) locks the plan. Run the `/go` re-read of the contract documents first, then delegate to @Engineer and validate each step against CONTRACT.

**Default (gated — no explicit `no gate`):**
- Implementation endpoint: stop once all code steps are implemented and validated. Do NOT run @Auditor, doxygen, or `/log`.
- End the turn with the exact line: `Implementation complete. Run /compact, then send the runtime report.` Wait for ARCHITECT's runtime report.
- Run @Auditor, the Housekeeper doxygen pass (`caroline --mcp`, `templateName: "doxygen"`), and `/log` only after ARCHITECT completes runtime testing and reports the result. One verification build runs before @Auditor and one after it. No other point has a verification build (CAROL.md Build).

**Explicit `no gate`:**
- Full endpoint, with no runtime verification: execute plan → code → one verification build → @Auditor → one verification build → Housekeeper doxygen pass → `/log` to completion without stopping. No other point has a verification build (CAROL.md Build).
