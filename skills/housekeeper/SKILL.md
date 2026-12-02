---
name: housekeeper
description: Deterministic local-model context builds via caroline --mcp (job -> steps -> slices -> report) for cc and agy.
---

# Housekeeper Protocol (`caroline --mcp`)

Housekeeper owns `jam/user-modules-info.md` and bulk read-only repository inventories (multi-module API maps, pre-audit scans). CONDUCTOR never sends `user-modules-info.md` to Pathfinder and never reads it raw.

## Default Model & Native UMI Routing

- **Default model:** `qwen3.5:4b` (pruned `qwen3.5:4b`-only setup in `~/.config/caroline/settings.md`; 2.6 GiB, 10/10 exact on 3-layer impact + GBNF UMI routing).
- **Native UMI mode (`IndexRouter`):** Pass `query`, `indexPath` (`/Users/jreng/Documents/Poems/dev/jam/user-modules-index.md`), and `playbookPath` (`/Users/jreng/.carol/playbook/jam.md`) to `mcp__caroline__run`. Lane 1 pre-filters `## taxonomy` deterministically; Lane 2 runs `qwen3.5:4b` under a closed-enum GBNF JSON Schema.
- **3-layer `ling` steps:** Housekeeper steps can invoke `ling` `impact` (`{"file":"<rel>","line":N,"column":M}`, 1-based) alongside `saw` `run` fallback steps.

## Mechanical Syntactic Reformat Mode (Opt-In)

Housekeeper runs read-only by default. Opt-in `applyPatch: true` executes deterministic mechanical syntactic reformats only, with zero logic edits.

- **`mcp__caroline__run` parameters:**
  - `directory`: Absolute repository path.
  - `model`: `"qwen3.5:4b"`.
  - `reformatFiles`: Target file path array (`[...]`).
  - `ledgerPath`: Per-file handoff ledger path (for example, `"/tmp/reformat-ledger.md"`).
  - `applyPatch`: `false` runs a dry-run preview; `true` runs atomic `saw patch --apply --expect N` and writes the per-file ledger handoff.
- **Supported deterministic mechanical rules:**
  - `JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR` banner: Inserts `//===...` with the exact line indent of the macro.
  - `namespace` enclosure separators: Inserts `/*` + 76 `_` + `*/` on open and `/**` + 29 `_` + `END OF NAMESPACE` + 30 `_` + `*/\n}// namespace <name>` on close.
- **Execution and rollback guarantees:**
  - Lane 1 pre-filter skips non-candidate files in `<5 ms`.
  - Retain-none per-file slices keep VRAM flat at `2.54 GiB`.
  - Every applied file records its `saw` `tx-id` in `ledgerPath` for single-step `saw undo <tx-id>`.

## Wiring (`cc` and `agy`)

- Claude Code (`~/.claude.json`) and Antigravity (`~/.carol/agy/mcp_config.json`) both register:
  `{"command": "caroline", "args": ["--mcp"]}`
- Local model aliases are user-configured in `~/.config/caroline/settings.md` (`## models`: `name | path`). Zero models are hardcoded in `caroline`.

## Tools

| Tool | Purpose |
| :--- | :--- |
| `mcp__caroline__run` | Execute a Markdown job manifest (`manifest`) or inline `slices` payload and write `reportPath`. |
| `mcp__caroline__status` | Inspect daemon PID, loaded model, VRAM bytes, upstream server readiness, and active job. |
| `mcp__caroline__cancel` | Abort active token generation and cancel in-flight upstream MCP tool calls. |
| `mcp__caroline__unload` | Unload GGUF weights and KV cache immediately to free unified memory. |

## Canonical Manifest Format

```markdown
# Job: <name>

## job

| key | value |
| :--- | :--- |
| directory | /absolute/path/to/repo |
| activeModel | qwen3.5:4b |
| reportPath | /tmp/caroline-<name>.md |
| unloadBeforeBuild | true |

## steps

| slice | tool | operation | arguments |
| :--- | :--- | :--- | :--- |
| <slice_name> | saw | run | {"directory":"/absolute/path/to/repo","arguments":["page","path/to/file.h"]} |
| <slice_name> | saw | run | {"directory":"/absolute/path/to/repo","arguments":["find","--regex","^(class\|struct) [A-Z]","subdir"]} |

## slices

| slice | instruction |
| :--- | :--- |
| <slice_name> | Concise factual extraction instruction. Cite exact symbols and paths; do not invent facts. |
```

## Authoring Rules

1. **Escape pipes in table cells:** Always write `\|` for regex alternation inside Markdown pipe-table cells (`^(class\|struct)`).
2. **`saw` arguments require `directory` and array `arguments`:** Every `saw` `run` step must pass `{"directory": "<abs_path>", "arguments": ["<verb>", ...]}` (never a single string).
3. **Chunk large files into <=14 KB slices:** `caroline` truncates each step at `maxOutputBytes` (`16384` bytes default). For large files like `jam/user-modules-info.md` (942 KB), first find section bounds (`saw find --regex "^## " user-modules-info.md`), then split the target table (e.g. `## module` lines `39:337`) into <=14 KB line-range slices (`39:188`, `189:337`) so zero rows spill over.
4. **Release VRAM after bulk runs:** Always call `mcp__caroline__unload` when the context build finishes before starting builds or switching models.
5. **Conductor consumes only the report:** Read `reportPath` (or `structuredContent.summary`) and verify any flagged drift directly with targeted `saw` reads before editing.
