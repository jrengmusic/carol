---
name: gobuild
description: Execute with CONTRACT active and build permission unblocked until /stop or /log
---

/gobuild activates /go and unblocks build permission until /stop or /log (CAROL.md Build).
Re-read the contract documents now, then proceed with execution:

- ~/.carol/MANIFESTO.md (BLESSED principles)
- ~/.carol/CODING.md (coding standards)
- ~/.carol/NAMES.md (naming philosophy)

Rules:
- Correctness first. Follow the codebase's established patterns — framework API used
  to its fullest, existing lexicon, existing structure.
- A name, method, or pattern takes its shape from the established family (NAMES.md
  Rule 5), found by a read. No name goes to ARCHITECT (NAMES.md Rule -1).
- A locked plan runs to its endpoint. A stop before it follows CAROL.md Step Gate:
  read the contract and the code again, correct course by the CONTRACT clause, and
  continue. Implementation details within a locked plan (exact lines, signatures,
  established patterns) are execution — no gate.
- PROJECT DECISIONS (SPEC.md, PLAN.md, ARCHITECTURE.md) hold throughout.
- Validate each step yourself against the CONTRACT. Without explicit `no gate`, stop after
  implementation for ARCHITECT's runtime test; @Auditor runs only after ARCHITECT's runtime
  report (or after all code steps under explicit `no gate`).

## Plan Tracking

Locate the active plan and track one step each in context. Source priority: `PLAN.md` /
`PLAN-*.md` at project root → agreement-based plan held in context (verbal with
ARCHITECT this session, or `/pay` brief) → none (proceed without step list). Add a step
for each mid-sprint addition. Never silently expand or drop steps.
