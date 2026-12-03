---
name: housekeeper
description: Deterministic local-model worker via caroline --mcp (Qwen3.5-4B, reasoning=true) for UMI framework discovery, current/reference project exploration over Doxygen XML, post-audit Doxygen + hygiene loop, and syntactic CODING/NAMES/BLESSED compliance refactors.
---

# Housekeeper Protocol (`caroline --mcp`)

Housekeeper runs on `caroline --mcp` (`Qwen3.5-4B-Q4_K_M.gguf`, 2.54 GiB VRAM) using user-configurable presets in `~/.config/caroline/settings.md` and templates in `~/.config/caroline/templates/`.

## Duties & Presets

1. **UMI Framework Module Discovery (`IndexRouter`, `preset: "housekeeper"`):**
   - Pass `directory`, `preset: "housekeeper"` (`reasoning: true`, `reasoningBudget: 3072`, `temp: 0.6`, `topP: 0.95`), `query`, `indexPath` (`/Users/jreng/Documents/Poems/dev/jam/user-modules-index.md`), and `playbookPath` (`/Users/jreng/.carol/playbook/jam.md`).
   - Closed-enum GBNF (`minItems: 1`) guarantees non-empty, zero-hallucination module selection. Hooks deny raw reads of `user-modules-info.md` by any primary or specialist.
2. **Project & Reference Project Exploration (`Router::buildExploreJob`, `preset: "housekeeper"`):**
   - Pass `directory` (current working project or a sibling reference project), `preset: "housekeeper"` (`reasoning: true`, `reasoningBudget: 3072`; or opt-in `housekeeper-fast` with `reasoning: false` for quick single-focus lookups), and `query` — omit `indexPath`.
   - Parses `<directory>/docs/xml/index.xml` natively in C++ and constrains `symbol` and `file` via closed-enum GBNF (`minItems: 1`) with exact `L<line>` member pointers.
3. **Post-Audit Doxygen Pass + Hygiene Loop (`TemplateRouter`, `templateName: "doxygen"`):**
   - Pass `directory`, `templateName: "doxygen"`, `targetFiles: ["Source/Foo.h", ...]`, `ledgerPath: "/tmp/doxygen-ledger.md"`, `applyPatch: true`, and optional `hygieneCommand: "ninja doxygen"`.
   - Reads formatting layout, escape table, system prompt, instruction, and JSON schema from `~/.config/caroline/templates/doxygen.md` (preset `doxygen`: `reasoning: true`, `temp: 0.6`, `topP: 0.95`, `reasoningBudget: 1536`).
   - Applies verified `saw patch --apply --expect N` edits with `tx-id` rollback ledger, then runs `hygieneCommand` and fails closed on any warning/error.
4. **Syntactic Compliance & Mechanical Reformat (`TemplateRouter`, `templateName: "compliance"` or `"reformat"`):**
   - Pass `directory`, `templateName: "compliance"` (or `"reformat"`), `targetFiles: [...]`, `ledgerPath`, and `applyPatch: false` (dry-run) or `true` (atomic apply).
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
- Always call `mcp__caroline__unload` when finished with bulk Housekeeper runs.
