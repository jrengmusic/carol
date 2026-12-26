---
name: inventory-protocol
description: Builds the 6-layer Inventory of an objective across three targets — framework modules (JAM/KANJUT), the current working project, and any reference project — covering API, pattern usage, name families, synthesis per CODING.md rule, extend/extract candidates, and proven absences. Load it before a PLAN is written (plan-writer step 4), during pre-plan Goldfish review (/goplan), and before a post-code audit (Auditor). CONDUCTOR records the inventory in the PLAN; once pre-reviewed and locked, it becomes the sprint Inventory SSOT.
---

# Inventory Protocol

This skill is the only source of the inventory protocol.

- The inventory comes before the plan, before the code, and before the audit.
- A plan, an implementation, or an audit without the inventory has no reference. It is not valid.
- Each row cites a read of this session. A row without a citation is not written.
- The writing language follows the Writing Standard in CAROL.md. This skill does not restate it.

## Why the inventory has six layers

The API tells what exists. The pattern usage tells how the codebase uses it. The names tell
the mental model. A name is not a style preference. A name states intent (NAMES.md Rule 3).
A name outside its family "is evidence of foreign semantics" (NAMES.md Rule -1). The
synthesis tells the established form of each CODING.md rule in this codebase. The extend /
extract layer identifies existing framework modules to extend or extract into instead of
hand-rolling project code. The absence rows prove where no API and no framework owner exist.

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

Discovery follows Housekeeper's **Small-Slice Loop** and **Batched Scope Extraction** (`housekeeper` skill). Never stop after one thin read and fill gaps by inference. Run focused Housekeeper slices across every touched concern and file, validate returned citations against the code, and merge all cited facts into the 6-layer Inventory.

1. Apply the CONTRACT from your context: `MANIFESTO.md`, `CODING.md`, `NAMES.md`. Read a document from `~/.carol/` only when your context does not hold it.
2. **Framework modules (Housekeeper UMI loop):** For JAM objectives, call `mcp__caroline__run` (`housekeeper` skill, `preset: "housekeeper"`, `query`, `indexPath: /Users/jreng/Documents/Poems/dev/jam/index.md`, `playbookPath: /Users/jreng/.carol/playbook/jam.md`) in focused per-concern slices before reading `jam_core` or any JAM module headers.
   - Hooks deny direct reads of `jam/modules.md` and `jam/index.md` by every role except CONDUCTOR. A CONDUCTOR read does not replace discovery. Hooks deny `PLAN-*.md` writes until Housekeeper discovery succeeds.
   - Read the core module header (`jam_core.h` / `kuassa_core.h`), core Identifier vocabulary (`cast/core.md`), and only the shortlisted module headers, Doxygen XML, and `ling` AST (`findReferences` / `impact`) for Layers 2-6.
3. **Other touched framework modules & JUCE:** Read each shortlisted module and JUCE (the building block below the framework, CODING.md "Use the framework API fully").
4. **Current working project (Housekeeper Project Explorer loop):** Call `mcp__caroline__run` (`housekeeper` skill, `directory: <current project>`, `preset: "housekeeper"`, `query` — omit `indexPath`) in focused per-concern slices to shortlist relevant symbols, files, and member lines from `{project_root}/docs/xml/index.xml` under closed-enum GBNF (`minItems: 1`) before reading project headers or running `ling`.
5. **Reference project(s) (Housekeeper Project Explorer loop):** Call `mcp__caroline__run` (`housekeeper` skill, `directory: <reference project>`, `preset: "housekeeper"`, `query` — omit `indexPath`) in focused slices over each reference project, then read only shortlisted exemplar lines.
6. **Broad scope extraction (3 or more files):** When an objective or mid-sprint pivot spans 3 or more headers or docs, run batched `housekeeper-fast` extraction (`housekeeper` skill, Duty 3) before designing or delegating.
Each follow-up read follows the doxygen-protocol skill: the Housekeeper shortlist / index, then the compound XML, then the `ling` LSP tool, then the code at file:line.
Write one table for each layer.

### 1. API

What exists for each need of the objective.

| Need | Module | API | Source | Step |
|---|---|---|---|---|

- **Need:** what the objective does, in plain words.
- **API:** the exact class, function, or type.
- **Source:** the compound XML, or the header file:line. Never `modules.md` or `index.md`: the Auditor cannot read them.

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

### 5. Extend / Extract

Existing framework modules (`JAM` or `KANJUT`) that own the domain when no exact Layer 1 API exists.

| Need | Owner Module | Existing Abstraction | Proposed Extension / Extraction | Step |
|---|---|---|---|---|

- Check this layer before writing any Layer 6 Absence row.
- **Owner Module:** the framework module that owns the concept.
- **Existing Abstraction:** the nearest class, function, or template at file:line.
- **Proposed Extension / Extraction:** the minimal API addition or shared extraction in the framework so project code does not hand-roll duplicate logic.

### 6. Absence

A need with no Layer 1 API and no Layer 5 framework owner to extend or extract into.

| Need | Query | Result | Nearest type | Why no extension |
|---|---|---|---|---|

- **Query:** the doxygen index read, the `workspaceSymbol` query, or the `findReferences`
  call.
- **Result:** the empty result, cited. The doxygen-protocol skill: *"An absence claim cites
  an empty `findReferences` or `workspaceSymbol` result, and the call that gave it."*
- **Nearest type:** the existing type nearest to the need, at file:line. Write "none" only with
  the empty result of a Housekeeper query and of a `ling` query.
- **Why no extension:** the CONTRACT clause that an extension of the nearest type breaks, quoted,
  or the code at file:line that makes the extension impossible.
- **Extension test:** the row passes only when both columns hold their citation. "It does not
  serve as it is" is not a reason: it describes a type to extend. Write a Layer 5 row for it.
- A need without an Absence row, an Extend / Extract row, or an API row is not inventoried.
  Hand-rolled project code for that need has no justification.

## Users

- **CONDUCTOR** runs Housekeeper (`mcp__caroline__run`) per the `housekeeper` skill across framework modules, the current project, reference projects, and broad-scope file batches. CONDUCTOR consumes the returned JSON/report, validates shortlisted citations at exact `file:line`, and writes the 6-layer Inventory into `PLAN-*.md`.
- **CONDUCTOR** quotes the rows of each step in its Engineer delegation. Step validation checks the code against those rows.
- **Pre-plan Auditor (`/goplan`) and plan-mode ORACLE (`/adversary plan`)** cross-check the `PLAN-*.md` Inventory with their own search (`auditor.md`, Pre-Plan Goldfish Review, checks 2 and 3). Once ARCHITECT resolves findings and locks the plan, the PLAN Inventory is the sprint's verified **Inventory SSOT**.
- **Post-code Auditor (`/audit` / `/adversary`)** uses the locked PLAN Inventory as baseline SSOT and runs Housekeeper and `ling` on deltas (entangled files, new symbols, uninventoried patterns) instead of rebuilding the full framework map from scratch. When no locked PLAN exists, Auditor builds its own 6-layer inventory (auditor.md, Framework Inventory).
- **Hook enforcement** in each project:
  - Hooks deny direct reads of `jam/modules.md` and `jam/index.md` by every role except CONDUCTOR.
  - Hooks deny a pre-plan Auditor prompt that quotes no words of ARCHITECT, gives no PLAN path, or names a source file outside a quote.
  - In Claude Code and agy, hooks send a pre-plan brief with no row verdict back one time.
- **Hook enforcement** in a project with `project-info.md` or `modules.md` at its root:
  - Hooks deny a `PLAN-*.md` write until Housekeeper discovery succeeds.
  - Hooks deny a `PLAN-*.md` write with no `## Framework Inventory` section or no `### 6. Absence` table.
  - Hooks deny a `PLAN-*.md` write with an Inventory row that cites `modules.md` or `index.md`, or with an Absence row that has no citation in the last two columns. The hook checks that the citations exist. The Auditor checks that they are true.
  - Hooks deny the PLAN to the pre-plan Auditor until its own Housekeeper query succeeds.
