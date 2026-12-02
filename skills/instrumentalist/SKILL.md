---
name: instrumentalist
description: Invoke Instrumentalist via caroline --mcp for all project builds (cast), native debugging (whatdbg traceProgram), and profiling (scout profileManifest). Sole permitted role for build, debug, and profile; reports verbatim evidence only.
---

# instrumentalist

Instrumentalist is the sole CAROL role allowed to build (`cast`), debug (`whatdbg`), and profile (`scout`). It runs deterministically inside `caroline --mcp` (`qwen3.5:4b`) with zero source edits and zero fix proposals.

## Invocation (`mcp__caroline__run`)

Always pass `activeModel: "qwen3.5:4b"`, an absolute `directory`, a `reportPath` under `/tmp/`, and `unloadBeforeBuild: true`.

### 1. Debug Trace (`traceProgram`)

```json
{
  "directory": "/abs/path/to/project",
  "activeModel": "qwen3.5:4b",
  "traceProgram": "/abs/path/to/binary",
  "traceBreakpoints": ["/abs/path/to/Source/File.cpp:25"],
  "traceExpressions": ["varA", "varB"],
  "traceBuildFlag": "--debug",
  "traceTimeoutMs": 10000,
  "reportPath": "/tmp/instrumentalist-trace.md",
  "unloadBeforeBuild": true
}
```

- Omit `traceBuildFlag` when the binary is already built.
- On build failure: returns `status: "failed"`, `outputTokens: 0`, and verbatim compiler diagnostics.
- On missed breakpoint / early exit: returns `status: "failed"`, `outputTokens: 0`, and verbatim `setBreakpoints` + `events` JSON.
- On hit: returns flat 5-field GBNF JSON summary plus verbatim `stackTrace`, `variables`, and `evaluate` outputs in `reportPath`.

### 2. Profile Run (`profileManifest`)

```json
{
  "directory": "/abs/path/to/project",
  "activeModel": "qwen3.5:4b",
  "profileManifest": "/abs/path/to/benchmark/profile.md",
  "reportPath": "/tmp/instrumentalist-profile.md",
  "unloadBeforeBuild": true
}
```

- `scout` runs `## toolchain` rows first, then epochs, then writes the report.
- On toolchain/build failure: returns `status: "failed"`, `outputTokens: 0`, and verbatim `scout`/compiler output.
- On success: returns flat 7-field GBNF JSON summary (`epochMedianMs`, `topHotspotZone`, `topHotspotMedianMs`, `topHotspotSharePercent`, `dropped`) plus verbatim `scout` report in `reportPath`.

### 3. Build Check Only

Pass `steps` with `tool: "cast"`, `arguments: ["cast/spell.md", "--debug"]`, and `unloadBeforeBuild: true`. On non-zero exit, Instrumentalist fails closed with verbatim compiler output.

## Memory Cleanup

Call `mcp__caroline__unload` when finished with a build/debug/profile sequence to release GPU/unified memory (`vramBytes: 0`).
