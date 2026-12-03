---
name: instrumentalist
description: Invoke Instrumentalist via caroline --mcp (preset instrumentalist: Qwen3.5-4B, reasoning=false, temp=0.0) for cast builds, whatdbg traces, scout profiles, and read-only git/log evidence.
---

# Instrumentalist Protocol (`caroline --mcp`)

Instrumentalist is the sole CAROL role allowed to build (`cast`), debug (`whatdbg`), profile (`scout`), and execute delegated read-only evidence (`git status/log/diff/show`, `log-check`). Runs deterministically inside `caroline --mcp` (`preset: "instrumentalist"` -> `Qwen3.5-4B`, `reasoning: false`, `temp: 0.0`, `unloadBeforeBuild: true`) with zero source edits and zero fix proposals.

## Invocations (`mcp__caroline__run`)

1. **Debug Trace (`traceProgram`):** Pass `directory`, `preset: "instrumentalist"`, `traceProgram`, `traceBreakpoints`, `traceExpressions`, optional `traceBuildFlag`, `traceTimeoutMs`, `reportPath`. Fails closed (`outputTokens: 0`) on compile error or missed breakpoint; appends verbatim DAP outputs to `reportPath`.
2. **Profile Run (`profileManifest`):** Pass `directory`, `preset: "instrumentalist"`, `profileManifest`, `reportPath`. Runs `scout` with `unloadBeforeBuild: true`, parses fixed-point `ms` descending with `sharePercent`, appends verbatim `scout` report.
3. **Read-Only Evidence (`evidenceCommand`):** Pass `directory`, `preset: "instrumentalist"`, `evidenceCommand` (`git-status`, `git-log`, `git-show`, `git-diff`, or `log-check`), optional `evidenceArgs` / `evidencePath` / `evidencePattern`, `reportPath`. Deterministic C++ parsers compute exact counts, redact `Author:`, attach `--stat` caveats, and append `### Verbatim Evidence`.
4. **Build Check (`cast`):** Pass `steps` with `tool: "cast"`, `operation: "cast/spell.md --debug"`, `unloadBeforeBuild: true`. Fails closed with verbatim compiler diagnostics (errors/warnings only).

## Memory Cleanup

Call `mcp__caroline__unload` when finished with a build/debug/profile/evidence sequence (`vramBytes: 0`).
