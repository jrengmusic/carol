---
name: housekeeper
description: Deterministic local-model worker via caroline --mcp (configured in ~/.config/caroline/models.md and presets.md) for UMI discovery, project exploration, batched broad-scope verbatim extraction, post-audit Doxygen, syntactic compliance refactors, read-only git/log evidence, and all git operations.
---

# Housekeeper Protocol (`caroline --mcp`)

Housekeeper runs on `caroline --mcp` using `~/.config/caroline/models.md`, `~/.config/caroline/presets.md`, and `~/.config/caroline/templates/`.

## Core Discipline — Patient, Thorough, Small Slices

Be patient. Accuracy is non-negotiable. Read the full scope through Housekeeper. Never narrow scope by assumption or inference.

1. **Read thoroughly:** Broad objectives and mid-sprint pivots touch many SSOT files. Extract every affected file before you design or delegate.
2. **Slice small:** Give each slice one concern or one file (`<= 2,500` prompt tokens). Run sequential batches until you cover the full scope.
3. **Never one-shot broad scope:** Keep each `query` to one narrow concern (16 words or fewer, 120 characters or fewer, no multi-item lists). Hooks deny broad queries.
4. **Never bypass after a timeout:** If a call times out, check `caroline` `status`, narrow the query or slice, and loop. Never replace discovery with direct reads of `jam/modules.md`, `jam/index.md`, or raw headers. Hooks deny direct manifest reads by every role except CONDUCTOR. Hooks block `PLAN-*.md` writes until Housekeeper discovery succeeds.
5. **Respect the reliability boundary:** Use Housekeeper for closed-enum routing, verbatim extraction, and mechanical Doxygen. Never use Housekeeper for code auditing or violation hunting.
6. **Repair at the right layer:** Wait for each batch to finish. Fix 1–2 line Doxygen prose slips directly via `saw`. Fix pipeline failures in `caroline` or its template.

## Duties and Presets

1. **UMI Framework Discovery (`preset: "housekeeper"`):**
   - Pass `directory`, `preset: "housekeeper"`, `query`, `indexPath` (`/Users/jreng/Documents/Poems/dev/jam/index.md`), and `playbookPath` (`/Users/jreng/.carol/playbook/jam.md`).
   - Run one focused query per capability. Hooks deny broad queries. Hooks deny direct reads of `jam/modules.md` and `jam/index.md` by every role except CONDUCTOR.

2. **Project and Reference Exploration (`preset: "housekeeper"`):**
   - Pass `directory` (current or reference project), `preset: "housekeeper"`, and `query`. Omit `indexPath`.
   - `caroline` queries `ling` when `project-info.md` exists, and falls back to `docs/xml/index.xml`.

3. **Batched Broad-Scope Extraction (`preset: "housekeeper-fast"`):**
   - Trigger at sprint init and whenever a mid-sprint blocker or discussion widens scope to 3 or more files.
   - Pass `directory`, `preset: "housekeeper-fast"` (`reasoning: false`, `temp: 0.0`), and `slices`.
   - Put one file and one narrow verbatim JSON `schema` in each slice (classes, base classes, overrides, types, flags, or signatures).
   - Batch **4–5 slices per `run` call** (~80–110s each). Hooks deny `slices.length > 6` and deny `preset: "housekeeper"` on multi-slice calls.
   - Run batches back-to-back until every file in scope is extracted. Read exact `file:line` targets via `saw excerpt` only when designing or validating edits.

4. **Post-Audit Doxygen Pass (`templateName: "doxygen"`):**
   - Pass `directory`, `templateName: "doxygen"`, `targetFiles: ["Source/Foo.h"]` (one header per call), `ledgerPath: "/tmp/doxygen-ledger.md"`, `applyPatch: true`, and optional `hygieneCommand: "ninja doxygen"`.
   - Validate every generated block against the header and implementation.

5. **Syntactic Compliance (`templateName: "compliance"` or `"reformat"`):**
   - Pass `directory`, `templateName`, `targetFiles` (one file per call), `ledgerPath`, and `applyPatch: false` (dry-run) or `true`.
   - Use for mechanical syntax formatting only, never for semantic or audit checks.

6. **Read-Only Git and Log Evidence (`evidenceCommand`):**
   - Pass `directory`, `evidenceCommand` (`git-status`, `git-log`, `git-show`, `git-diff`, or `log-check`), optional `evidenceArgs` / `evidencePath` / `evidencePattern`, and `reportPath`.
   - Deterministic C++ parsers compute exact counts, redact `Author:`, attach `--stat` caveats, and write verbatim evidence.

7. **Git Operations (`lane: "git"`):**
   - Pass `directory`, `lane: "git"`, and `fields` (`operation`, plus `message`, `remote`, `paths`, `edits`, `expect`, or `args`).
   - Supported operations (`~/.config/caroline/lanes/git.md`): `commit-push`, `commit`, `amend`, `push`, `pull`, `force-push-lease`, `rm-cached`, `blame`, `checkout`, `switch`, `reset`, `stash`, `clean`, `branch-delete`, `restore`, `revert`, and `gitignore`.
   - Shell git is denied. MACHINIST runs `lane: "git"` freely. CONDUCTOR and ORACLE require ARCHITECT's explicit instruction in a prompt of the session. Specialist subagents cannot run git.
## Memory Cleanup

`caroline` unloads GGUF weights automatically before `cast`/`scout` (`unloadBeforeBuild: true`) and after 30 s idle (`idleUnloadMs = 30000`). Do not call `unload` between sequential batches.

## Tools

| Tool | Purpose |
| :--- | :--- |
| `mcp__caroline__run` | Execute a route (`query`+`indexPath`, `query`, `slices`, `templateName`, `evidenceCommand`, `lane`, or `manifest`). |
| `mcp__caroline__status` | Inspect daemon PID, active model, VRAM bytes, upstream readiness, and active job. |
| `mcp__caroline__cancel` | Abort active generation and cancel in-flight upstream MCP calls. |
| `mcp__caroline__unload` | Unload GGUF weights immediately if RAM is needed before the 30 s idle timer. |
