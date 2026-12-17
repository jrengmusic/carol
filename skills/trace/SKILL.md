---
name: trace
description: Debug native binaries through Instrumentalist (caroline --mcp traceProgram) over whatdbg --mcp (breakpoints, crash triage, locals, expressions, stack inspection). Only Instrumentalist may execute whatdbg; hooks deny direct whatdbg MCP calls from all other roles. No Lua scripts, no DAP wrappers, no profiling (profiling uses scout exclusively).
---

# trace

`whatdbg` is the native debugger (CAROL.md Debugging). It runs as a native MCP stdio server (`whatdbg --mcp`). No Lua scripts and no spec files are used.

Profiling and stack sampling belong exclusively to `scout` (`profile` skill). Never use `whatdbg` for profiling.

## Access

- Only **Instrumentalist** (`caroline --mcp` with `traceProgram`) executes `whatdbg` sessions.
- Hooks (`~/.carol/claude/hooks/register.js`, `~/.carol/agy/hooks/agy-gate.mjs`, `~/.carol/opencode/plugins/carol/index.js`, `~/.carol/amp/plugins/carol/index.ts`) deny direct `whatdbg` MCP calls from all roles and subagents.

## Tools (`whatdbg` MCP server)

| Phase | Tools |
|---|---|
| Session start | `launch` (`program`, optional `cwd`) or `attach` (`pid`, optional `cwd`) → returns `{session}` |
| Setup | `setBreakpoints` (`session`, `source.path`, `breakpoints`), then `configurationDone` (`session`) |
| Wait for events | `events` (`session`, `timeoutMs`) — returns `stopped`, `output`, `process`, `thread`, `breakpoint`, `exited`, `terminated` |
| Inspect | `threads`, `stackTrace`, `scopes`, `variables`, `evaluate`, `exceptionInfo` |
| Control | `continue`, `next`, `stepIn`, `stepOut`, `pause` |
| Session end | `disconnect` (`session`, `terminateDebuggee`) or `terminate` (`session`) |

## Protocol

1. CONDUCTOR invokes Instrumentalist via `mcp__caroline__run` (`traceProgram`, `traceBreakpoints`, `traceExpressions`, optional `traceBuildFlag`, `reportPath`, `unloadBeforeBuild: true`).
2. With `traceBuildFlag`, Instrumentalist builds the target first. This is a debug build: it runs only on ARCHITECT's grant (CAROL.md Build). Without `traceBuildFlag`, the target binary is already built.
3. Instrumentalist calls `launch`, then `setBreakpoints` with absolute source paths, then `configurationDone`.
4. Instrumentalist polls `events` with a bounded `timeoutMs` (up to `60000`) for a `stopped` or `exited` event.
5. On a stop, Instrumentalist reads `stackTrace`, `scopes`, `variables`, and `evaluate`.
6. Instrumentalist always ends the session with `disconnect` (`terminateDebuggee: true`).
7. Instrumentalist fails closed (`outputTokens: 0`) on a compile error or a missed breakpoint, and returns verbatim evidence.

## Limits

- `launch` takes `program` and `cwd` only; it passes no command-line arguments and sets no environment. `traceProgram` has no `attach` route, so a target that needs command-line arguments has no trace through Instrumentalist.
- Breakpoints use absolute `file` paths and 1-based `line` numbers.
- Function names resolve without `-g`; `file:line` locations and locals require `-g`.
