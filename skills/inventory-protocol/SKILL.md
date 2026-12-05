---
name: inventory-protocol
description: Builds the 5-layer Inventory of an objective across three targets — framework modules (JAM/KANJUT), the current working project, and any reference project — covering API, pattern usage, name families, synthesis per CODING.md rule, and proven absences. Load it before a PLAN is written (plan-writer step 4) and before an audit (Auditor). CONDUCTOR records the inventory in the PLAN. The same inventory is the checklist for each step and the reference that the Auditor checks again.
---

# Inventory Protocol

This skill is the only source of the inventory protocol.

- The inventory comes before the plan, before the code, and before the audit.
- A plan, an implementation, or an audit without the inventory has no reference. It is not valid.
- Each row cites a read of this session. A row without a citation is not written.
- The writing language follows the Writing Standard in CAROL.md. This skill does not restate it.

## Why the inventory has five layers

The API tells what exists. The pattern usage tells how the codebase uses it. The names tell
the mental model. A name is not a style preference. A name states intent (NAMES.md Rule 3).
A name outside its family "is evidence of foreign semantics" (NAMES.md Rule -1). The
synthesis tells the established form of each CODING.md rule in this codebase. The absence
rows prove where no API exists.

MANIFESTO **E**: *"Find the established pattern. Extend it. A new pattern where one already
exists is always wrong."* An inventory that lists the API only cannot find the established
pattern.

## Scope

Every inventory covers up to three targets:

1. **Framework modules** — JAM (`~/Documents/Poems/dev/jam/`) and KANJUT (`~/Documents/Poems/kuassa/user_modules/`). CIUM is deferred.
2. **Current working project** — `{project_root}/docs/xml/index.xml` and touched project sources.
3. **Reference project(s)** — any sibling project (`{reference_project_root}/docs/xml/index.xml`) cited for established patterns or exemplars.

| Framework | Core module | Identifier vocabulary |
|---|---|---|
| JAM | `~/Documents/Poems/dev/jam/jam_core/` | `~/Documents/Poems/dev/jam/cast/<module>.md` |
| KANJUT | `~/Documents/Poems/kuassa/user_modules/kuassa_core/` | `~/Documents/Poems/kuassa/user_modules/cast/<module>.md` |

The doxygen index locations are in the doxygen-protocol skill. This skill does not restate
them.

The Identifier vocabulary in `cast/<module>.md` generates `generated/<prefix>_<Module>.h`.
The core module header includes it (`jam_core.h`, `kuassa_core.h`).

## Order

Discovery follows Housekeeper's **Small-Slice Loop** (`housekeeper` skill). Broad objectives can span many modules, the current project, and 2–3 reference projects. Never one-shot a broad objective into a single query. Never stop after one thin slice and synthesize by inference to fill gaps. Run laser-focused Housekeeper slices per concern, validate each returned shortlist against the code, and merge all cited facts into the 5-layer Inventory.

Disciplined discovery keeps CONDUCTOR's context surgical and enforces MANIFESTO alignment: use the framework API to its fullest extent, follow verbatim established patterns, never blame the framework from a lazy read, and extend the framework only when a genuine shared SSOT abstraction does not yet exist.

1. Read the CONTRACT: `~/.carol/MANIFESTO.md`, `~/.carol/CODING.md`, `~/.carol/NAMES.md`.
2. **Framework modules (Housekeeper UMI loop):** For JAM objectives, call `mcp__caroline__run` (`housekeeper` skill, `preset: "housekeeper"`, `query`, `indexPath: /Users/jreng/Documents/Poems/dev/jam/user-modules-index.md`, `playbookPath: /Users/jreng/.carol/playbook/jam.md`) in focused per-concern slices before reading `jam_core` or any JAM module headers.
   - Hooks deny direct reads of `user-modules-info.md` by CONDUCTOR or `@Auditor`. `caroline` owns `user-modules-info.md` exclusively.
   - Read the core module header (`jam_core.h` / `kuassa_core.h`), core Identifier vocabulary (`cast/core.md`), and only the shortlisted module headers, Doxygen XML, and `ling` AST (`findReferences` / `impact`) for Layers 2-5.
3. **Other touched framework modules & JUCE:** Read each shortlisted module and JUCE (the building block below the framework, CODING.md "Use the framework API fully").
4. **Current working project (Housekeeper Project Explorer loop):** Call `mcp__caroline__run` (`housekeeper` skill, `directory: <current project>`, `preset: "housekeeper"`, `query` — omit `indexPath`) in focused per-concern slices to shortlist relevant symbols, files, and member lines from `{project_root}/docs/xml/index.xml` under closed-enum GBNF (`minItems: 1`) before reading project headers or running `ling`.
5. **Reference project(s) (Housekeeper Project Explorer loop):** When an objective draws patterns or isomorphic abstractions from sibling projects (often 2–3 projects), call `mcp__caroline__run` (`housekeeper` skill, `directory: <reference project>`, `preset: "housekeeper"`, `query` — omit `indexPath`) in focused slices over each `{reference_project_root}/docs/xml/index.xml`, then read only the shortlisted exemplar files/lines.

Each follow-up read follows the doxygen-protocol skill: the Housekeeper shortlist / index, then the compound XML, then the `ling` LSP tool, then the code at file:line.
Write one table for each layer.

### 1. API

What exists for each need of the objective.

| Need | Module | API | Source | Step |
|---|---|---|---|---|

- **Need:** what the objective does, in plain words.
- **API:** the exact class, function, or type.
- **Source:** the compound XML, or the header file:line.

### 2. Pattern usage

How the codebase uses each API in the API table.

| Pattern | Exemplar | Use sites | Step |
|---|---|---|---|

- Run LSP `findReferences` on each API row. The results are the use sites.
- **Exemplar:** the file:line of one use that follows the CONTRACT. Read it.
- Include the patterns of data flow and ownership: the listener, the Model channel, the
  owner that assigns identity, the orchestrator that tells.

### 3. Names

The name families that the objective joins.

| Family | Members | Intent | Step |
|---|---|---|---|

- **Family:** a verb family (NAMES.md Rule 1, Verb Contract), a class's reader set, a
  module's `add*` family, a set of dispatch tables (NAMES.md Rule 8), or the Identifier
  vocabulary in `cast/<module>.md`.
- **Members:** each member at file:line.
- **Intent:** the contract that the family states. For example, `get` returns and does not
  store. `add` inserts into a container.
- The nearest set comes first, then the module, then the framework (NAMES.md Rule 5,
  nearest-sibling precedence).
- No in-house family covers the concept → read the JUCE family. A name outside both is
  permitted only as a Rule -1 exception, with both reads cited (NAMES.md Rule -1).

### 4. Synthesis

The established form of each CODING.md CRITICAL RULE that the objective touches.

| Rule | Established form | Exemplar |
|---|---|---|

- **Rule:** the CODING.md CRITICAL RULE, quoted.
- **Established form:** how this codebase obeys the rule, in plain words.
- **Exemplar:** the file:line that shows it.

Examples:

- "No `==` / `!=` on strings" — the `Function::Map`, `HashMap`, or Identifier dispatch form
  at file:line.
- "Uniform signature in the type" — the `Function::Map<Key, ReturnType (Args...)>`
  declaration at file:line.
- "Consume the event payload" — the listener form at file:line.

### 5. Absence

A need with no API.

| Need | Query | Result |
|---|---|---|

- **Query:** the doxygen index read, the `workspaceSymbol` query, or the `findReferences`
  call.
- **Result:** the empty result, cited. The doxygen-protocol skill: *"An absence claim cites
  an empty `findReferences` or `workspaceSymbol` result, and the call that gave it."*
- A need without an absence row and without an API row is not inventoried. Hand-rolled code
  for that need has no justification.

## Users

- **CONDUCTOR** runs Housekeeper (`mcp__caroline__run`, `preset: "housekeeper"`) in laser-focused per-concern loop slices across all three discovery targets: (1) JAM framework modules (`query` + `indexPath` + `playbookPath`), (2) current working project (`directory: <project>`, `query` without `indexPath`), and (3) reference projects (`directory: <ref project>`, `query` without `indexPath`). CONDUCTOR never synthesizes from thin slicing, consumes only the returned JSON/report, validates every shortlisted citation against the code, and calls `mcp__caroline__unload` when done.
- **CONDUCTOR** quotes the rows of each step in its Engineer delegation. Step validation checks the code against those rows.
- **Auditor** builds its own inventory with this protocol, before it reads the PLAN inventory or the code. Then it compares the two (auditor.md, Framework Inventory).
- **Hook enforcement** denies direct reads of `user-modules-info.md` by CONDUCTOR or `@Auditor`. `caroline` owns `user-modules-info.md` exclusively.
