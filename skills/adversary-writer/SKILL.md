---
name: adversary-writer
description: Writes ADVERSARY-<subject>.md - the brief that moves the audit of the current sprint to two independent sessions (AUDITOR finds, CONDUCTOR validates and resolves), and the findings and report that come back. Load it whenever /adversary runs, when a session reads an ADVERSARY brief, or when /log finds one. Gives the scope rule, the fixed structure, the procedure of each session, and the write-back formats, so no agent reads an old brief for style.
---

# Adversary Writer

This skill is the only source of the adversary brief format and procedure.

- Do not copy the style of an earlier brief.
- Do not guess.
- Write no claim that a read, a run, or a citation does not support.

The writing language follows the Writing Standard in CAROL.md. This skill does not restate it.

## What the brief is

- It is an ephemeral artifact. It moves the audit of the current sprint out of the main session.
- Three sessions use the brief. Each session writes only its own section.

| Session | Primary | Writes | Status after |
| --- | --- | --- | --- |
| Main session | CONDUCTOR that did the sprint | The brief | `Open` |
| AUDITOR session | AUDITOR (web, trigger `auditor rock n roll`) | `Audit Findings` | `Audited` |
| CONDUCTOR session | CONDUCTOR, independent of the main session | `Adversary Report` | `Reported` |

- The AUDITOR session and the CONDUCTOR session share no context with the main session or with each other. The brief, CONTRACT, and the code are their only inputs.
- The main session runs `/log` after **Status** is `Reported`.
- It is not a handoff. A handoff resumes the same work in a later session (`handoff-writer` skill). The brief gives audit scope to other sessions and gets findings and a report back.

## When

- ARCHITECT runs `/adversary` in the main session.
- The sprint code is complete. `/adversary` replaces `/audit` in the main session for that sprint.
- No primary writes a brief on its own initiative.

## Destination

1. Write `ADVERSARY-<subject>.md` at the root of the main session working directory.
2. `<subject>` is a kebab-case name for the sprint objective.
3. One file holds one brief. A new brief for the same subject replaces the whole file.
4. `/log` deletes the brief after it reads the report (`commands/log.md`).

## Scope rule (main session)

The Audit Scope lists every file that the sprint touched, in every repository. Collect it in this order:

1. List each repository that the sprint touched. Start with the working directory. Add each repository that the PLAN, an Engineer brief, or an edit of this session names.
2. In each repository, collect the read-only git evidence that CAROL.md Git permits: `git status --porcelain` and `git diff --stat`.
3. When the sprint made commits, add `git log --name-only --since=<date of the latest carol/SPRINT-LOG.md entry>` for each repository.
4. Compare the git list with the files of each Engineer brief of the session. A file in one list and not in the other is a discrepancy. Write it in `Discrepancies` with both sources.
5. Write each file as an absolute path, grouped by repository.
6. Divide the files into audit slices of 6 files or fewer, up to 6 slices (CAROL.md Auditor). Keep a header and its `.cpp` in the same slice.
7. When the scope has more than 36 files, list every file, write the count in `Open Questions`, and name ARCHITECT as the decider.

## Build rule (main session)

CAROL.md Build permits one verification build before the audit and one after it.

1. The pre-audit build is the last build of the sprint code in the main session.
2. Write its exact command and its result in `Build State`.
3. When no build ran, write `Not run.` in `Build State`. Add an item to `Open Questions`, with ARCHITECT as the decider.
4. The CONDUCTOR session runs the post-audit build. The AUDITOR session runs no build.

## Evidence rules

1. Every fact cites its evidence: file:line, doc quote, or command output.
2. Quote each ARCHITECT ruling of the sprint verbatim in `Key Decisions`. A paraphrased ruling is a new decision, and no brief records one.
3. Write no self-assessment. Do not state that a file is compliant, clean, correct, or verified. The other sessions read the code with no bias from the main session.
4. `Change` for a file states what changed, as a fact. It does not state that the change is correct.
5. An empty section stays in the brief with the words `None.` A section is never removed.
6. The brief holds no commit message.

## Structure

```markdown
# Adversary: <Objective>

**From:** CONDUCTOR (main session)
**Date:** YYYY-MM-DD
**Status:** Open
**Main session:** <harness> | <absolute working directory>

## Instructions

### AUDITOR session (Status: Open)

1. You are AUDITOR, the primary of this session.
2. Read each item of `Read First`, in order.
3. Audit `Audit Scope` per `commands/audit.md`: Audit rule, Scope rule, and Audit scope. This scope replaces the sprint range of `carol/SPRINT-LOG.md`.
4. Spawn one cloud `@Auditor` for each slice of `Slices`, at most 3 at once.
5. Write each finding into `Audit Findings`, verbatim from the Auditor briefs. Set **Status** to `Audited`.
6. Stop. Do not fix. Do not build. Do not run the doxygen pass. Edit no other section and no other file.

### CONDUCTOR session (Status: Audited)

1. You are CONDUCTOR of an independent session. Activate per your role file.
2. Read each item of `Read First`, in order. Then read `Audit Findings`.
3. Validate each finding with the Design by Contract Filter (`conductor.md`, Auditor claims).
4. Resolve each validated finding (`commands/audit.md`, Clean sweep).
5. Run the post-audit verification build. `Build State` holds the pre-audit build (CAROL.md Build).
6. Run the doxygen pass on each audited header (`commands/audit.md`, `doxygen-writer` skill).
7. Fill `Adversary Report`. Set **Status** to `Reported`.
8. Stop. Do not run `/log`. Do not commit. The main session runs `/log`.

## Read First
- `<absolute path>` — <reason to read it>

## Context
<the sprint objective, and why>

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

## AUDITOR session

The AUDITOR session follows `Instructions`, AUDITOR session, in the brief. These rules add to them:

1. The role file is `auditor.md`. Finding Validity and Coverage Over Filtering govern each finding.
2. The brief is a claim, not evidence. Each Auditor reads each scope file again. A file that is in the working tree and not in the brief is a discrepancy.
3. Copy each finding verbatim. Do not filter, merge, rank, or reword a finding.
4. Edit only `Audit Findings` and the **Status** line.

Replace `None.` under `Audit Findings` with this block:

```markdown
**AUDITOR session:** <harness> | <model> | YYYY-MM-DD

### Findings
- **F<n>** `<file:line>` — Fact: <fact>. Clause: "<quote>". Solution: <exact change, with inventory row>. Solution check: <clauses quoted>. Confidence: <value>. Severity: <Critical | High | Medium | Low>.

### Inventory
- <drift, missed row, or false absence, with the PLAN row or inventory row>

### Discrepancies
- <file> — <brief against working tree>
```

- Number the findings `F1`, `F2`, and so on, across all slices.
- An empty subsection stays with the words `None.`

## CONDUCTOR session

The CONDUCTOR session follows `Instructions`, CONDUCTOR session, in the brief. These rules add to them:

1. The brief and each finding are claims, not evidence. Read each cited file:line before you accept or reject a finding.
2. Resolve findings in the discovered scope (`commands/audit.md`, Scope rule). Add each file that a fix touches to `Files Modified`.
3. A violation that you find outside `Audit Findings` is a DCF violation (CAROL.md DCF §5). Resolve it. List it under `Findings` with the ID `C<n>`.
4. Edit only `Adversary Report` and the **Status** line.

Replace `None.` under `Adversary Report` with this block:

```markdown
**CONDUCTOR session:** <harness> | <model> | YYYY-MM-DD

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
- An empty subsection stays with the words `None.`

## Main session rules

1. After the brief is written, the main session edits no file in `Audit Scope`. This rule ends when **Status** is `Reported`.
2. `/log` reads the report, deletes the brief, then writes the sprint entry from the report (`commands/log.md`).

## Delivery

- Each session reports the brief path in chat when its write is done. It does not repeat the brief in chat.
