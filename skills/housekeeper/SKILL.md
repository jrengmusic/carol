---
name: housekeeper
description: Deterministic local-model context builds via caroline --mcp (job -> steps -> slices -> report) for cc and agy.
---

# Housekeeper Protocol (`caroline --mcp`)

Use Housekeeper whenever CONDUCTOR needs bulk read-only repository context (such as `jam/user-modules-info.md` module inventories, multi-module API maps, or pre-audit scans) without spending frontier context window on raw file reads.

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
