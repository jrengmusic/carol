---
name: architecture-writer
description: Writes or updates ARCHITECTURE.md at the project root - the map of what the code is. Load it whenever ARCHITECT asks COUNSELOR or TELECASTER to write or update ARCHITECTURE.md, and in the /audit docs sync. Gives the source rule, the fixed structure, and the evidence rules, so no agent reads an old ARCHITECTURE.md for style.
---

# Architecture Writer

This skill is the only source of the ARCHITECTURE.md format.

- Do not copy the style of an earlier ARCHITECTURE.md.
- Do not guess.
- Write no claim that a read, a run, or a citation does not support.

The writing language follows the Writing Standard in CAROL.md. This skill does not restate it.

## What ARCHITECTURE.md is

- It is a persistent document. The lossless rule applies to every module, contract, and decision it records.
- It is descriptive. It records what EXISTS in the code, not what SHOULD exist.
- It is a PROJECT DECISION document (CAROL.md Instruction Hierarchy level 4).
- It is not a SPEC (design intent), a PLAN (steps), or a README (public face).

## Who and when

1. COUNSELOR writes it. TELECASTER writes it as the solo coder. No other role writes it.
2. Writing ARCHITECTURE.md is gated (CAROL.md Decision Gate). The writer writes it only when ARCHITECT asks, or in the `/audit` docs sync.
3. The first draft comes after ARCHITECT approves SPEC.md.
4. An update comes in the same sprint as the code change that makes it necessary.

## Source rule

The codebase is the SSOT. SSOT order: codebase, then ARCHITECTURE.md, then SPEC.md.

1. Read SPEC.md for the design intent.
2. Read the code for what exists. On C++ work, follow the `doxygen-protocol` skill: doxygen XML first, then `ling`.
3. Read MANIFESTO.md, CODING.md, and NAMES.md. The document uses the names and patterns that they govern.
4. When the document and the code differ, the document is wrong. Change the document to match the code.
5. Never change code to match the document.
6. When the code and SPEC.md differ, stop and report both citations to ARCHITECT (CAROL.md Decision Gate).

## Evidence rules

1. Every module, pattern, contract, and flow cites its location: `path/file:line`.
2. A path or a line number that is not current is removed or corrected. A hypothetical path never appears.
3. A code example is real code from the codebase, with its citation. It is never pseudocode.
4. A pattern goes in `Design Patterns in Use` only when the code uses it 3 or more times. Cite each call site.
5. Every entry states WHY, not only WHAT. The WHY cites MANIFESTO.md, SPEC.md, or ARCHITECT's words quoted verbatim.
6. A decision that ARCHITECT did not state goes in `Open Questions` with the mark `[ARCHITECTURAL DECISION NEEDED]`. It never goes in `Key Design Decisions`.
7. A name passes the four checks of NAMES.md Rule -1. A name is not an open question.

## Stop and ask ARCHITECT

Stop and report with citations when the read shows one of these:

1. A layer calls a higher layer.
2. Two modules depend on each other.
3. Code reads global state with no context passed in.
4. One problem has 3 or more different solutions.
5. A pattern contradicts MANIFESTO.md, or code breaks a documented pattern.
6. The threading rule, the error strategy, or the dependency direction of a component is not clear.

Use this format:

```
ARCHITECTURAL DECISION NEEDED

<what the read shows, with file:line>

<the options, 2 to 4, each with its citation>

<the specific question>
```

## File

- Path: `ARCHITECTURE.md` at the project root. Never in `carol/`.
- One file per project. An update edits the file. It never makes a second file.

## Structure

```markdown
# <PROJECT> - Architecture

**Status:** DRAFT | STABLE | EVOLVING
**Last Updated:** YYYY-MM-DD
**Version:** <version of the codebase>

## Document Scope
## Project Overview          <purpose, architecture stance, technology stack>
## Module Structure          <module map, module table: Module | Location | Responsibility | Dependencies>
## Layer Separation Rules    <layer hierarchy; per pair: allowed, forbidden, example with file:line>
## Design Patterns in Use    <per pattern: used for, location, real code, key insight, call sites>
## Interface Contracts       <per contract: between, call site, signature, preconditions, postconditions, errors, concurrency>
## Data Flow                 <per flow: trigger, path, transformations, failure modes>
## State Management          <owner, persistence, who mutates, propagation, concurrency>
## Threading Model
## Dependency Graph          <graph; allowed, forbidden; command that detects a violation>
## File Structure            <directory layout, naming conventions>
## Key Design Decisions      <per decision: date, context, options, decision, rationale, consequences>
## Anti-Patterns Avoided     <per item: what it looks like, why rejected, correct pattern>
## Extension Points          <per extension: steps, files to change, patterns to follow>
## Known Limitations         <per item: impact, workaround>
## Glossary                  <table: Term | Definition>
## Open Questions            <[ARCHITECTURAL DECISION NEEDED] items, with the decider>
```

- `Document Scope` states the SSOT order and the rule that the code wins.
- An empty section stays in the file with the words `None.` A section is never removed.
- A DRAFT before the first implementation fills `Module Structure`, `Layer Separation Rules`, `Dependency Graph`, and `Threading Model` from SPEC.md. The sections that only code can prove (`Design Patterns in Use`, `Interface Contracts`, `Anti-Patterns Avoided`) say `None.` until code exists.
- `Threading Model` says `Single-threaded.` when the code has one thread. A real-time project adds the latency budget and the lock-free rules to it.
- A framework project fills `Extension Points` and the versioning rule of its API.
- A removed module leaves the document. A pattern that is no longer used leaves the document. Git keeps the history.

## Delivery

- Write the file at the path above. ARCHITECT commits.
- Report the path and the count of open questions in chat. Do not repeat the document in chat.
