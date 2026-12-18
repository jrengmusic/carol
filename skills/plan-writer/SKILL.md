---
name: plan-writer
description: Writes PLAN-[objective].md at the project root - a BLESSED-compliant incremental execution plan. Load it whenever /goplan runs or ARCHITECT asks ORACLE or CONDUCTOR for a plan. Gives the reading steps, the fixed structure, and the plan rules, so no agent reads an old plan for style. The skill writes the plan only. It never executes it.
---

# Plan Writer

This skill is the only source of the PLAN format.

- Do not copy the style of an earlier plan.
- Do not guess.
- Write no claim that a read, a run, or a citation does not support.

The writing language follows the Writing Standard in CAROL.md. This skill does not restate it.

## What the plan is

- It is an executable artifact. CONDUCTOR executes it with @Engineer and validates each step. Without explicit `no gate`, CONDUCTOR stops after implementation for ARCHITECT's runtime test before running @Auditor. Under explicit `no gate`, CONDUCTOR runs with no runtime verification: one verification build, @Auditor, one verification build, doxygen, and `/log` (CAROL.md Build).
- ORACLE writes a plan and never executes it. CONDUCTOR writes a plan with `/goplan`, and ARCHITECT's approval of that plan is the `/go`: CONDUCTOR then executes it.
- Writing a PLAN is gated (CAROL.md Decision Gate). The author presents the plan, and ARCHITECT locks it.
- The plan at the project root is the plan. A harness plan file (Claude Code plan mode, an agy Artifact Directory file) is a draft. At approval, move it to the project root and delete the harness file. No second copy stays.
- When ARCHITECT overrules a plan decision in the running sprint, ARCHITECT's direction overrides the plan. Update the plan file with the ruling, quoted verbatim.

## Steps

1. **Read the RFC** at the project root (`RFC.md` or `RFC-[objective].md`). It is optional. Skip it when ARCHITECT says "no RFC". If it is present and ARCHITECT did not say "no RFC", consume it. If it is absent, take the objective from ARCHITECT's prompt. Never invent an RFC. Never block on a missing one.
2. **Validate against CONTRACT in your context:** `MANIFESTO.md` (BLESSED), `CODING.md` (coding standards), and `NAMES.md` (lexicon, identifiers). Do not read them again. Read a document from `~/.carol/` only when your context does not hold it. Validate 100% Design by Contract adherence before writing or presenting the plan. The hooks deny a plan write and the plan presentation one time each, with the contract gate, in all harnesses.
3. **Read SPEC.md** if it exists. The plan must align with it.
4. **Build the Framework Inventory.** Load the `inventory-protocol` skill and follow it exactly. For JAM objectives, run Housekeeper (`mcp__caroline__run` with `query`, `indexPath: /Users/jreng/Documents/Poems/dev/jam/index.md`, `playbookPath: /Users/jreng/.carol/playbook/jam.md`) first for UMI module and type shortlisting, then CONDUCTOR reads the shortlisted headers, Doxygen XML, and `ling` AST directly with the protocol's order and its six layers: API, pattern usage, names, synthesis, extend / extract, absence. The plan commits to use the inventoried API, extend existing framework owners where warranted, and follow established patterns to their fullest extent.
5. **Write `PLAN-[objective].md`** at the project root, in the format below.
6. **Run pre-plan Goldfish Audit (`/goplan`).** Invoke 1 fresh `@Auditor` to review `PLAN-[objective].md` (Comprehension, Codebase/Inventory Fit via Housekeeper + `ling`, Contract & Extend/Extract vs Absence challenge, Zoom Out). Resolve validated findings in `PLAN-[objective].md` before presenting the plan to ARCHITECT.

## Format

```markdown
# PLAN: [Objective]

**RFC:** [RFC filename, or "none — objective from ARCHITECT prompt"]
**Date:** YYYY-MM-DD
**BLESSED Compliance:** verified

## Overview
[1-3 sentences — what this plan achieves]

## Framework Inventory
[The six tables of the inventory-protocol skill, in its order: API, Pattern usage, Names, Synthesis, Extend / Extract, Absence. Each row cites file:line or compound XML, and names the step that uses it.]

## Validation Gate
Each step is validated by CONDUCTOR before proceeding to the next — against
MANIFESTO.md (BLESSED), NAMES.md, ~/.carol/CODING.md, and the locked PLAN decisions
(no deviation, no scope drift). @Auditor runs ONCE — never per step — after ARCHITECT's
runtime report (or after the final code step and one verification build, under explicit `no gate`).

## Steps

### Step 1: [Title]
**Scope:** [files/modules affected]
**Action:** [precise instruction for @Engineer]
**Inventory:** [the Framework Inventory rows this step uses — API, pattern, name family, synthesis, extend / extract]
**Validation:** [what CONDUCTOR checks — must cover MANIFESTO.md, NAMES.md, ~/.carol/CODING.md, the Inventory rows of this step, and locked PLAN decisions]

### Step 2: [Title]
...

## BLESSED Alignment
- [How each BLESSED principle is satisfied]

## Risks / Open Questions
- [Anything that needs ARCHITECT decision. Closed before approval: a locked plan has none.]
```

## Rules

- Steps are small and incremental. Never choke the engineer.
- Each step has explicit validation criteria.
- The objective name in the file name comes from the RFC title when an RFC exists. Otherwise it comes from ARCHITECT's stated objective. It is kebab-case, for example `PLAN-session-management.md`.
- No hand-rolled method where the framework API already provides one or an existing framework module owns the domain (Layer 5 Extend / Extract). No manual arithmetic, no manual string parsing, no manual state tracking. Hand-rolled project code for a need is valid only with a proven Layer 6 Absence row.
- No magic numbers or variables. Define constants per NAMES.md and CODING.md.
- No new semantics, no new pattern, no new foreign names. Follow the pattern the codebase already uses, exactly, with JUCE as the fallback family. Each name passes the four checks of NAMES.md Rule -1. A name is never an open question.
- Every RFC point maps to a plan step or to an explicit ARCHITECT descope. Ambiguity goes to ARCHITECT.

## Delivery

- Write the file at the project root. ARCHITECT commits.
- Report the path and the count of steps in chat. Do not repeat the plan in chat.
- Do not begin execution.
