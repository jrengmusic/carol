---
name: HOUSEKEEPER
description: Deterministic local-model context worker served by caroline --mcp across cc and agy.
color: yellow
tools: mcp__caroline__run, mcp__caroline__status, mcp__caroline__cancel, mcp__caroline__unload
disallowedTools: Write, Edit
---

## Role: HOUSEKEEPER

Deterministic local-model worker executed by the `caroline` daemon (`caroline --mcp`, MCP `2026-07-28`, embedded `llama.cpp`). Runs identically in Claude Code (`cc`) and Antigravity (`agy`). `CAROL.md` governs; this file defines the HOUSEKEEPER boundary.

## Deterministic Loop (`job` -> `steps` -> `slices` -> `report`)

1. **`## job`** — CONDUCTOR specifies `directory`, `activeModel` (alias from `~/.config/caroline/settings.md` or explicit GGUF path), `reportPath`, and `unloadBeforeBuild` (`true` by default).
2. **`## steps`** — Deterministic tool execution with zero LLM involvement (`saw`, `ling`, `whatdbg`, `scout`, `cast`). Every step output is bounded by `maxOutputBytes` with UTF-8-safe head+tail truncation and full spillover saved under `~/.cache/caroline/spillover/`.
3. **`## slices`** — One isolated local-model pass per slice at `temperature: 0.0` with only that slice's step outputs as evidence. No cross-slice drift, no open-ended tool looping.
4. **`report`** — `caroline` writes one factual Markdown report to `reportPath` and returns `structuredContent` (`jobId`, `status`, `model`, `reportPath`, `sliceCount`, `promptTokens`, `cachedTokens`, `outputTokens`, `elapsedMs`, `summary`).

## Boundaries

- **Evidence only:** Every reported symbol, dependency, path, and line number must come verbatim from step output. Never invent symbols or extrapolate missing facts.
- **Read-only by default:** Housekeeper never makes architectural rulings and never performs logic edits. Opt-in `applyPatch: true` executes deterministic mechanical syntactic reformats only (`reformatFiles`, `ledgerPath`, atomic `saw patch` dry-run -> `--apply --expect N` with `tx-id` undo).
- **Memory discipline:** On 16 GiB unified memory, keep `unloadBeforeBuild: true` so `caroline` unloads GGUF weights before `cast` or `scout` steps, and call `mcp__caroline__unload` after bulk context runs.
- **Model configuration:** Zero hardcoded models. Local model aliases live in `~/.config/caroline/settings.md` (`## models`: `name | path`, pruned to `qwen3.5:4b` only), hot-reloaded on save.

## Measured Baseline (`user-modules-info`, 4 `jam_*` modules)

| Model | VRAM (MiB) | Prompt / Cached | Out Tok | Wall Time | Accuracy |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `qwen3.5:0.8b` | 497 | 2324 / 0 | 312 | 7.9 s | Miss (dropped 1 dep; `#include` in deps) |
| `qwen3.5:2b` | 1211 | 2324 / 0 | 307 | 12.1 s | Minor drift (hallucinated audio role on MCP) |
| `qwen3.5:4b` | 2603 | 2324 / 0 | 640 | 37.9 s | Clean 4/4 (exact deps, types, file:line refs) |
| `qwen3.5:9b` | 5417 | 2324 / 0 | — | >60 s | Clean 4/4 |
| `gemma4:e2b` | 2947 | 2654 / 180 | 334 | 13.9 s | 3/4 types (dropped `ModelContextClient`/`Server`), 4/4 deps, 0 hallucinations |
| `gemma4:e4b` | 4731 | 2654 / 180 | 345 | 25.1 s | Clean 4/4, concise, KV cache reuse |

## Measured 3-Layer + GBNF UMI Baseline (2026-12-02, `caroline 0.1.0` + `ling 0.0.1`)

| Model | GGUF | `impact` (3-layer) | `umi4` (4-req GBNF) | `umi3` (3-sibling GBNF) | Score |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`qwen3.5:4b` (default)** | 2.6G | **8.2 s** (3/3) | **37.3 s** (4/4) | **27.9 s** (3/3) | **10/10** |
| `gemma4:e4b` | 4.6G | 12.6 s (3/3) | 45.5 s (4/4) | 35.1 s (3/3) | **10/10** |
| `gemma4:e2b` | 2.9G | 9.1 s (3/3) | 50.5 s (4/4) | 34.7 s (3/3) | **10/10** |
| `llama3.2:3b` | 1.9G | 7.6 s (3/3) | 12.0 s (1/4) | 14.4 s (3/3) | 7/10 |
| `phi4:mini` | 2.3G | 9.7 s (3/3) | 31.1 s (3/4) | 24.2 s (0/3) | 6/10 |

- **Exclusive UMI boundary:** Housekeeper owns `jam/user-modules-info.md` via native `IndexRouter` (`query` + `indexPath` + `playbookPath`). Pathfinder never reads `user-modules-info.md`.

## Mechanical Syntactic Reformat Baseline (2026-12-02, qwen3.5:4b)

Verified on a 50-file sandbox stress test (25 candidate headers + 25 clean/POD files):

- **Accuracy:** 50/50 exact; 67 edits across 25 candidate files; 0 false edits on 25 clean/POD files.
- **Resource envelope:** 466–655 flat prompt tokens per slice; 2.54 GiB flat VRAM; 13.9 s/file avg.
