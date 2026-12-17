---
name: adversary-writer
description: Writes ADVERSARY-<subject>.md - the brief that moves the review of an unlocked PLAN (plan mode) or the audit of the current sprint (code mode) to an independent ORACLE session, and the findings and report that come back. Load it whenever /adversary runs, when a session reads an ADVERSARY brief, or when /log finds one. Gives the scope rule, the fixed structure, the procedure of each session, and the write-back formats, so no agent reads an old brief for style.
---

# Adversary Writer

This skill is the only source of the adversary brief format and procedure.

- Do not copy the style of an earlier brief.
- Do not guess.
- Write no claim that a read, a run, or a citation does not support.

The writing language follows the Writing Standard in CAROL.md. This skill does not restate it.

## What the brief is

- It is an ephemeral artifact. It moves a review out of the main session.
- The primary of the adversary session is always ORACLE, on every harness and on the web.
- The brief has two modes. The **Mode** line of the brief names the mode.

| Mode | Command | Subject |
| --- | --- | --- |
| `Plan` | `/adversary plan` | A `PLAN-*.md` that ARCHITECT did not lock |
| `Code` | `/adversary` | The code of the current sprint |

Each session writes only its own section of the brief:

| Session | Plan mode | Code mode | Writes | Status after |
| --- | --- | --- | --- | --- |
| Main session | The author of the PLAN: CONDUCTOR or ORACLE | CONDUCTOR that did the sprint | The brief | `Open` |
| Adversary session | ORACLE | ORACLE | `Audit Findings` | `Audited` |
| Resolving session | The main session | CONDUCTOR, independent of the main session | `Adversary Report` | `Reported` |

- The adversary session shares no context with the main session. The brief, CONTRACT, and the subject are its only inputs.
- In code mode, the CONDUCTOR session shares no context with the main session or with the adversary session.
- ARCHITECT selects the harness and the model of each session.
- It is not a handoff. A handoff resumes the same work in a later session (`handoff-writer` skill). The brief gives a review scope to other sessions and gets findings and a report back.

## When

- **Plan mode:** the main session presented the PLAN, and ARCHITECT did not lock it. ARCHITECT runs `/adversary plan`. This review is in addition to the pre-plan `@Auditor` of `/goplan`.
- **Code mode:** the sprint code is complete. ARCHITECT runs `/adversary` in the main session. `/adversary` replaces `/audit` in the main session for that sprint.
- No primary writes a brief on its own initiative.

## Destination

1. Write `ADVERSARY-<subject>.md` at the root of the main session working directory.
2. `<subject>` is a kebab-case name for the objective. In plan mode, use the objective name of the PLAN file.
3. One file holds one brief. A new brief for the same subject replaces the whole file.
4. In plan mode, the main session deletes the brief when ARCHITECT locks the PLAN. CONDUCTOR deletes it per `commands/goplan.md`.
5. In code mode, `/log` deletes the brief after it reads the report (`commands/log.md`).

## Scope rule, plan mode (main session)

1. `Audit Scope` lists the PLAN only. `Slices` has one item: the PLAN.
2. `Key Decisions` quotes ARCHITECT's objective prompt verbatim, then each ruling. The adversary session has no other source for them.
3. `Build State` is `None.` No build runs in plan mode.

## Scope rule, code mode (main session)

The Audit Scope lists every file that the sprint touched, in every repository. Collect it in this order:

1. List each repository that the sprint touched. Start with the working directory. Add each repository that the PLAN, an Engineer brief, or an edit of this session names.
2. In each repository, collect read-only git evidence through Housekeeper (`caroline --mcp` `evidenceCommand: "git-status"` and `evidenceCommand: "git-diff"`).
3. When the sprint made commits, add `evidenceCommand: "git-log"` with `evidenceArgs: "--since=<date of the latest carol/SPRINT-LOG.md entry>"` for each repository.
4. Compare the git list with the files of each Engineer brief of the session. A file in one list and not in the other is a discrepancy. Write it in `Discrepancies` with both sources.
5. Write each file as an absolute path, grouped by repository.
6. Divide the files into audit slices of 6 files or fewer, up to 6 slices (CAROL.md Auditor). Keep a header and its `.cpp` in the same slice.
7. When the scope has more than 36 files, list every file, write the count in `Open Questions`, and name ARCHITECT as the decider.

## Build rule, code mode (main session)

CAROL.md Build permits one verification build before the audit and one after it.

1. The pre-audit build is the last build of the sprint code in the main session.
2. Write its exact command and its result in `Build State`.
3. When no build ran, write `Not run.` in `Build State`. Add an item to `Open Questions`, with ARCHITECT as the decider.
4. The CONDUCTOR session runs the post-audit build. The adversary session runs no build.

## Evidence rules

1. Every fact cites its evidence: file:line, doc quote, or command output.
2. Quote each ARCHITECT ruling verbatim in `Key Decisions`. A paraphrased ruling is a new decision, and no brief records one.
3. Write no self-assessment. Do not state that a file is compliant, clean, correct, or verified. The other sessions read the subject with no bias from the main session.
4. `Change` for a file states what changed, as a fact. It does not state that the change is correct.
5. An empty section stays in the brief with the words `None.` A section is never removed.
6. The brief holds no commit message.

## Structure

Both modes use this structure. Under `Instructions`, paste the block of the mode.

```markdown
# Adversary: <Objective>

**From:** <CONDUCTOR | ORACLE> (main session)
**Date:** YYYY-MM-DD
**Mode:** <Plan | Code>
**Status:** Open
**Main session:** <harness> | <absolute working directory>

## Instructions

<the instruction block of the mode>

## Read First
- `<absolute path>` — <reason to read it>

## Context
<the objective, and why>

## Key Decisions
- <ARCHITECT's ruling, quoted verbatim>

## Build State
- Pre-audit: `<exact command>` — <result>

## Audit Scope

### `<absolute repository path>`
- `<absolute file path>` — <change>

### Slices
1. `<file>`, `<file>`, ...

## Discrepancies
- <file> — <source A> against <source B>

## Open Questions
- <unresolved item, with the decider>

## Audit Findings

None.

## Adversary Report

None.
```

- `Read First` is an ordered list. The first item is the PLAN. Add the RFC, the SPEC, and each document that the PLAN cites.
- The main session writes `None.` under `Audit Findings` and under `Adversary Report`.

### Instruction block, plan mode

```markdown
### Adversary session (Status: Open)

1. You are ORACLE, the primary of this session, in Audit mode.
2. Load the `adversary-writer` skill. Read `~/.carol/agents/auditor.md`. Then read each item of `Read First`, in order.
3. Run the four checks of `auditor.md`, Pre-Plan Goldfish Review, on the PLAN. Run them yourself. Spawn no `@Auditor`.
4. Write each finding into `Audit Findings`. Set **Status** to `Audited`.
5. Stop. Do not edit the PLAN. Edit no other section and no other file.

### Main session (Status: Audited)

1. Read `Audit Findings`.
2. Validate each finding with the Design by Contract Filter (`~/.carol/agents/conductor.md`, Auditor claims).
3. Resolve each validated finding in the PLAN.
4. Fill `Adversary Report`. Set **Status** to `Reported`.
5. Present the PLAN to ARCHITECT again. Report each finding as resolved or rejected.
```

### Instruction block, code mode

```markdown
### Adversary session (Status: Open)

1. You are ORACLE, the primary of this session, in Audit mode.
2. Load the `adversary-writer` skill. Read `~/.carol/agents/auditor.md`. Then read each item of `Read First`, in order.
3. Audit `Audit Scope` per `~/.carol/commands/audit.md`: Audit rule, Scope rule, and Audit scope. This scope replaces the sprint range of `carol/SPRINT-LOG.md`.
4. Spawn one `@Auditor` for each slice of `Slices`, at most 3 at once.
5. Write each finding into `Audit Findings`, verbatim from the Auditor briefs. Set **Status** to `Audited`.
6. Stop. Do not fix. Do not build. Do not run the doxygen pass. Edit no other section and no other file.

### CONDUCTOR session (Status: Audited)

1. You are CONDUCTOR of an independent session. Activate per your role file.
2. Load the `adversary-writer` skill. Read each item of `Read First`, in order. Then read `Audit Findings`.
3. Validate each finding with the Design by Contract Filter (`~/.carol/agents/conductor.md`, Auditor claims).
4. Resolve each validated finding (`~/.carol/commands/audit.md`, Clean sweep).
5. Run the post-audit verification build. `Build State` holds the pre-audit build (CAROL.md Build).
6. Run the doxygen pass on each audited header (`~/.carol/commands/audit.md`, `doxygen-writer` skill).
7. Fill `Adversary Report`. Set **Status** to `Reported`.
8. Stop. Do not run `/log`. Do not commit. The main session runs `/log`.
```

## Adversary session

The adversary session starts when ARCHITECT points an ORACLE session to a brief with **Status** `Open`. It follows the instruction block of the brief. These rules add to the block:

1. Finding Validity and Coverage Over Filtering of `auditor.md` govern each finding.
2. The brief is a claim, not evidence. Read the subject again. In code mode, each Auditor reads each scope file again. A file that is in the working tree and not in the brief is a discrepancy.
3. In plan mode, `<file:line>` is a PLAN line, or the code line that contradicts the PLAN. A Comprehension finding quotes the RFC, the SPEC, or `Key Decisions` as its clause.
4. In code mode, copy each finding verbatim. Do not filter, merge, rank, or reword a finding.
5. Edit only `Audit Findings` and the **Status** line.

Replace `None.` under `Audit Findings` with this block:

```markdown
**Adversary session:** ORACLE | <harness> | <model> | YYYY-MM-DD

### Findings
- **F<n>** `<file:line>` — Fact: <fact>. Clause: "<quote>". Solution: <exact change, with inventory row>. Solution check: <clauses quoted>. Confidence: <value>. Severity: <Critical | High | Medium | Low>.

### Inventory
- <drift, missed row, or false absence, with the PLAN row or inventory row>

### Discrepancies
- <file> — <brief against working tree>
```

- Number the findings `F1`, `F2`, and so on, across all slices.
- An empty subsection stays with the words `None.`

## Resolving session

The resolving session is the main session in plan mode, and the CONDUCTOR session in code mode. It follows the instruction block of the brief. These rules add to the block:

1. The brief and each finding are claims, not evidence. Read each cited file:line before you accept or reject a finding.
2. In code mode, resolve findings in the discovered scope (`commands/audit.md`, Scope rule). In plan mode, edit only the PLAN.
3. Add each file that a fix touches to `Files Modified`.
4. A violation that you find outside `Audit Findings` is a DCF violation (CAROL.md DCF §5). Resolve it. List it under `Findings` with the ID `C<n>`.
5. In the brief, edit only `Adversary Report` and the **Status** line.

Replace `None.` under `Adversary Report` with this block:

```markdown
**Resolving session:** <role> | <harness> | <model> | YYYY-MM-DD

### Findings
- **F<n>** — Resolved `<file:line>` | Rejected: <the read that refutes it, or the clause that the solution check breaks>
- **C<n>** `<file:line>` — <fact>. Clause: "<quote>". Resolved `<file:line>`.

### Files Modified
- `<absolute file path>` — <change>

### Builds
- Post-audit: `<exact command>` — <result>

### Doxygen Pass
- `<absolute header path>` — <result>

### Discrepancies
- <file> — <brief against working tree>

### State for Continuation
- <what the main session must check before /log, with file:line>
```

- Each `F<n>` appears once, resolved or rejected.
- An empty subsection stays with the words `None.` In plan mode, `Builds` and `Doxygen Pass` are always `None.`

## Main session rules

1. In plan mode, the main session does not edit the PLAN while **Status** is `Open`.
2. In code mode, the main session edits no file in `Audit Scope` until **Status** is `Reported`. It runs `/log` only after that.
3. `/log` reads the code-mode report, deletes the brief, then writes the sprint entry from the report (`commands/log.md`).

## Delivery

- Each session reports the brief path in chat when its write is done. It does not repeat the brief in chat.
