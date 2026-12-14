---
name: instrumentalist
description: Invoke Instrumentalist via caroline --mcp (preset instrumentalist in ~/.config/caroline/presets.md) for cast builds, whatdbg traces, scout profiles, and read-only git/log evidence.
---

# Instrumentalist Protocol (`caroline --mcp`)

Instrumentalist is the sole CAROL role allowed to build (`cast`), debug (`whatdbg`), profile (`scout`), and run delegated read-only evidence (`git-status`, `git-log`, `git-show`, `git-diff`, `log-check`). It runs inside `caroline --mcp` (`preset: "instrumentalist"` in `~/.config/caroline/presets.md`, `reasoning: false`, `temp: 0.0`, `unloadBeforeBuild: true`). It never edits source and never proposes fixes.
## Build Purposes

A build never validates code. CONDUCTOR validates each step by its own read against CONTRACT and the PLAN. A build has three purposes only: profiling (`profileManifest`), debugging (`traceProgram` with `traceBuildFlag`), and final verification (`cast`). `scout` profile builds and `whatdbg` debug builds have ARCHITECT's standing grant for iterative builds. Final verification builds (`cast`) in a CONDUCTOR sprint are phase-gated: blocked during `/goplan` until `/go`, blocked while Engineer brief files are unread, and capped at two (one before post-code `@Auditor` and one after it). The hooks deny every other build (CAROL.md Build).

## Invocations (`mcp__caroline__run`)

1. **Debug Trace (`traceProgram`):** Pass `directory`, `preset: "instrumentalist"`, `traceProgram`, `traceBreakpoints`, `traceExpressions`, optional `traceBuildFlag`, `traceTimeoutMs`, `reportPath`. Fails closed (`outputTokens: 0`) on compile error or missed breakpoint; appends verbatim DAP outputs to `reportPath`.
2. **Profile Run (`profileManifest`):** Pass `directory`, `preset: "instrumentalist"`, `profileManifest`, `reportPath`. Runs `scout` with `unloadBeforeBuild: true`, parses fixed-point `ms` descending with `sharePercent`, appends verbatim `scout` report.
3. **Read-Only Evidence (`evidenceCommand`):** Pass `directory`, `preset: "instrumentalist"`, `evidenceCommand` (`git-status`, `git-log`, `git-show`, `git-diff`, or `log-check`), optional `evidenceArgs` / `evidencePath` / `evidencePattern`, `reportPath`. Deterministic C++ parsers compute exact counts, redact `Author:`, attach `--stat` caveats, and append `### Verbatim Evidence`.
4. **Verification Build (`cast`):** Pass `steps` with `tool: "cast"`, `operation: "cast/spell.md"` (warm target; pass `--debug` only when debugging), `unloadBeforeBuild: true`. Fails closed with verbatim compiler diagnostics (errors/warnings only). A sprint has exactly two verification builds: one before the Auditor runs and one after it. The hook denies a third.

## Memory Cleanup

`caroline` unloads GGUF weights automatically before `cast`/`scout` (`unloadBeforeBuild: true`) and after 30 s idle (`idleUnloadMs = 30000`). Do not call `mcp__caroline__unload` manually.
