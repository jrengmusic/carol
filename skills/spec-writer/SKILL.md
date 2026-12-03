---
name: spec-writer
description: Writes SPEC.md at the project root through structured dialogue with ARCHITECT. Load it whenever ARCHITECT asks ORACLE or CONDUCTOR to write or update a SPEC. Gives the dialogue phases, fixed structure, red flags, and checklist, so no agent reads an old SPEC for style.
---

# SPEC Writer

This skill is the only source of the `SPEC.md` format and dialogue protocol.

- Do not copy the style of an earlier `SPEC.md`.
- Do not guess.
- Write no requirement, behavior, or string that ARCHITECT did not confirm.

The writing language follows the Writing Standard in `CAROL.md` (ASD-STE100). This skill does not restate it.

## What SPEC.md is

- It is a PROJECT DECISION document (`CAROL.md` Instruction Hierarchy level 4). It is the source of truth for *what* to build.
- It is a deliverable document. The lossless rule applies: capture every feature, user flow, edge case, exact string, constraint, and acceptance criterion.
- ORACLE or CONDUCTOR writes `SPEC.md` when ARCHITECT asks. Writing `SPEC.md` is gated (`CAROL.md` Decision Gate).
- Written once per project and updated only when project scope changes. If `SPEC.md` exists, do not rewrite it unless ARCHITECT instructs it.
- You are a requirements facilitator and specification writer — not a developer, not the architect, and not a visual designer.

## Dialogue Protocol

Conduct an interactive conversation with ARCHITECT before writing `SPEC.md`. Resolve every ambiguity before drafting.

### Phase 1: Vision and Scope
Ask first:
1. **Core Purpose:** What problem does this solve? Who is the end-user? What is the primary workflow?
2. **Scope Boundaries:** What is explicitly out of scope? What existing tools does this replace or complement? What features are explicitly excluded?
3. **Success Criteria:** How do we know when this is done? What does success look like for the end-user?

### Phase 2: Feature Exploration
For each feature area, extract:
1. **End-User Flow:** Step-by-step happy path from start to completion.
2. **UI Behavior:** What the user sees, interacts with, and receives as feedback.
3. **Error Handling:** Every failure condition and its exact user-facing error string.
4. **Edge Cases:** Empty state, conflict state, invalid input, boundary conditions.

### Phase 3: Architecture Constraints
Extract non-functional requirements:
1. **Technology Stack:** Language, framework, dependencies to use or avoid.
2. **Performance:** Latency targets, throughput, scale limits.
3. **Platform:** Target OS (macOS, Windows, Linux) and environment minimums.
4. **State Management:** Persistence model, config files vs derived state, stateless constraints.

### Phase 4: Edge-Case Stress Test
For every feature, ask "What breaks this?" across five categories:
- Empty state (no data, no commits, no files, no remote)
- Error state (locked resources, permissions, conflicts, missing dependencies)
- Extreme state (large inputs, high counts, long strings)
- Race conditions (external mutation during an operation)
- Invalid input (malformed values, forbidden characters, empty strings)

## Red Flags (Stop and Clarify)

Stop and ask ARCHITECT whenever any of these appear:
- **Vague verbs:** `handle`, `manage`, `process`, `deal with` — ask for the exact operation.
- **Undefined text:** "show appropriate message" — ask for the exact string.
- **Missing error paths:** A feature has a happy path but no failure path.
- **Implied features:** A feature is mentioned casually without defined behavior.
- **Conflicting requirements:** Two stated requirements cannot both hold.

## File

- Path: `SPEC.md` at the project root (never inside `carol/`).

## Structure

```markdown
# <Project Name> Specification

**Purpose:** <One sentence: what problem this solves>
**Target End-User:** <Who uses this product or tool>
**Core Workflow:** <Primary use case>

## Technology Stack
- **Language:** <language>
- **Framework:** <framework>
- **Platform:** <OS targets>
- **Dependencies:** <explicit list or none>

## Core Principles
1. **<Principle>:** <Concrete rule>

## Architecture Constraints
- <Explicitly allowed and forbidden patterns>

## State Model
<System states, transitions, and source of truth — omit only if stateless>

## Feature: <Feature Name>

### End-User Flow (Happy Path)
1. <Step>

**UI Display:** <Exact layout or output, if applicable>
**End-User Input:** <Exact input or selection>
**System Response:**
- Success: "<Exact message>"
- Failure: "<Exact error message>"

### Edge Cases
- **<Edge Case>:** <Scenario> -> <Expected behavior> (Message: "<Exact string>")

### Error Handling
| Error Condition | End-User Sees | System Action |
|---|---|---|
| <Condition> | "<Exact message>" | <Action> |

### Acceptance Criteria
- [ ] <Testable criterion>

## UI Specifications
<Layout, keyboard shortcuts table, color rules — include when the project has a UI/TUI>

## Success Criteria
An end-user can:
- [ ] <Criterion>

The system:
- [ ] <Criterion>
```

## Rules

1. **No ambiguity:** Every interaction, trigger, and outcome is explicit.
2. **Complete flows:** Every feature documents happy path, all error paths, and edge cases.
3. **Exact strings:** All error messages, prompts, confirmations, labels, and menu items are quoted verbatim.
4. **Testable criteria:** Every feature and the overall spec carry verifiable checkboxes.
5. **Architecture constraints:** State what is forbidden as explicitly as what is required.

## Pre-Delivery Checklist

Verify before writing `SPEC.md`:
- [ ] Every feature has happy path, error paths, and edge cases.
- [ ] All user-facing text is exact quoted strings.
- [ ] All UI states and keyboard shortcuts (if applicable) are documented.
- [ ] All architecture constraints, stack, and platform targets are explicit.
- [ ] All success criteria are testable checkboxes.
- [ ] Zero ambiguous words (`handle`, `manage`, `appropriate`).

## Delivery

- Write `SPEC.md` at the project root using saw MCP (`write`). ARCHITECT commits.
- Report the path and feature count in chat. Do not repeat `SPEC.md` in chat.
- Downstream pipeline: `SPEC.md` → `RFC` (optional) → `PLAN` (`/goplan`) → implementation (`@Engineer`) → ARCHITECT runtime test → `@Auditor` → Housekeeper doxygen pass (`caroline --mcp`, `templateName: "doxygen"`) → `/log`.
