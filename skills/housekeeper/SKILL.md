---
name: housekeeper
description: Deterministic local-model worker via caroline --mcp (configured in ~/.config/caroline/presets.md) for UMI framework discovery, current/reference project exploration over Doxygen XML, post-audit Doxygen + hygiene loop, and syntactic CODING/NAMES/BLESSED compliance refactors.
---

# Housekeeper Protocol (`caroline --mcp`)

Housekeeper runs on `caroline --mcp` using the active model and presets in `~/.config/caroline/presets.md` and `~/.config/caroline/models.md`, and templates in `~/.config/caroline/templates/`.

## Core Discipline — Small-Slice Loop

This discipline holds regardless of the configured model. The codebase is large, sophisticated, and SSOT-coupled.

1. **Slice small, loop, and validate:** Split broad scope into laser-focused slices — one concern per discovery query, one header per Doxygen or compliance call. Run one slice, validate the output against the code, then run the next.
2. **Never one-shot broad scope:** One-shotting a multi-subsystem query or a large file batch degrades accuracy, drops symbols, and invites bypass.
3. **No synthesis from thin slicing:** Broad objectives can span many modules, the current project, and 2–3 reference projects. Never stop after one thin slice and fill gaps by inference. Keep running focused Housekeeper slices until every touched concern cites an actual working pattern or isomorphic abstraction.
4. **Never bypass the protocol:** Do not skip Housekeeper to browse raw headers or delegate Doxygen to `@Engineer`. Bypassing floods CONDUCTOR's context with unrelated code, causes wrong reasoning, and compromises the rest of the session (CAROL.md PP-2).
5. **Be patient and repair at the right layer:** Wait for each slice to finish. If a slice misses a target, narrow the slice and re-run Housekeeper. If a generated Doxygen block has a 1–2 line prose inaccuracy, CONDUCTOR fixes those 1–2 lines directly via `saw`. If the pipeline itself fails, fix `caroline` or its template.

## MANIFESTO Contract Alignment

Housekeeper discipline enforces Design by Contract across every sprint:

- Use the framework API to its fullest extent.
- Follow verbatim established patterns.
- Never blame the framework or request contract violations from a lazy read with wrong context.
- Extend the framework only when a genuine shared SSOT abstraction does not yet exist.

## Duties & Presets

1. **UMI Framework Module Discovery (`IndexRouter`, `preset: "housekeeper"`):**
   - Pass `directory`, `preset: "housekeeper"`, `query`, `indexPath` (`/Users/jreng/Documents/Poems/dev/jam/user-modules-index.md`), and `playbookPath` (`/Users/jreng/.carol/playbook/jam.md`).
   - Closed-enum GBNF (`minItems: 1`) guarantees non-empty, zero-hallucination module selection. Hooks deny raw reads of `user-modules-info.md` by any primary or specialist.
   - Run one focused query per subsystem or capability when the objective spans multiple concerns.
2. **Project & Reference Project Exploration (`Router::buildExploreJob`, `preset: "housekeeper"`):**
   - Pass `directory` (current working project or each sibling reference project), `preset: "housekeeper"` (or `housekeeper-fast` for a single-focus lookup), and `query` — omit `indexPath`.
   - Parses `<directory>/docs/xml/index.xml` natively in C++ and constrains `symbol` and `file` via closed-enum GBNF (`minItems: 1`) with exact `L<line>` member pointers.
   - Run focused loop slices across the current project and any 2–3 reference projects until every needed pattern or abstraction is cited.
3. **Post-Audit Doxygen Pass + Hygiene Loop (`TemplateRouter`, `templateName: "doxygen"`):**
   - Pass `directory`, `templateName: "doxygen"`, `targetFiles: ["Source/Foo.h"]` (one header per call), `ledgerPath: "/tmp/doxygen-ledger.md"`, `applyPatch: true`, and optional `hygieneCommand: "ninja doxygen"`.
   - Reads formatting layout, escape table, system prompt, instruction, and JSON schema from `~/.config/caroline/templates/doxygen.md` (`preset: "doxygen"`).
   - Applies verified `saw patch --apply --expect N` edits with `tx-id` rollback ledger, then runs `hygieneCommand` and fails closed on any warning/error.
   - CONDUCTOR validates every generated block against `.h` and `.cpp` and fixes 1–2 line prose inaccuracies directly via `saw`.
4. **Syntactic Compliance & Mechanical Reformat (`TemplateRouter`, `templateName: "compliance"` or `"reformat"`):**
   - Pass `directory`, `templateName: "compliance"` (or `"reformat"`), `targetFiles: ["Source/Foo.h"]` (small focused slices), `ledgerPath`, and `applyPatch: false` (dry-run) or `true` (atomic apply).
   - Behavior-preserving syntactic edits only (`CODING.md`, `NAMES.md`, `BLESSED`), verified line-for-line against live file contents before `saw patch`.

## Tools

| Tool | Purpose |
| :--- | :--- |
| `mcp__caroline__run` | Execute a preset-configured route (`query`+`indexPath`, `templateName`+`targetFiles`, manifest, or inline `slices`). |
| `mcp__caroline__status` | Inspect daemon PID, loaded model, VRAM bytes, upstream server readiness, and active job. |
| `mcp__caroline__cancel` | Abort active token generation and cancel in-flight upstream MCP calls. |
| `mcp__caroline__unload` | Unload GGUF weights and KV cache immediately to free unified memory (`vramBytes: 0`). |

## Wiring

- Claude Code (`~/.claude.json`), Antigravity (`~/.carol/agy/mcp_config.json`), and OpenCode (`~/.carol/opencode/opencode.jsonc`) all register `caroline --mcp` (MCP `2026-07-28`).
- Always call `mcp__caroline__unload` when finished with Housekeeper runs.
