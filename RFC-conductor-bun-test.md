# RFC — Running `bun test` from CONDUCTOR
Date: 2026-12-21
Status: open
Author: CONDUCTOR
Targets: `~/.carol/agents/conductor.md`, `~/.carol/agy/install.sh`, `~/.carol/claude/hooks/saw-gate.mjs`, `~/.carol/claude/hooks/sprint-gate.mjs`, `~/.carol/agy/hooks/agy-gate.mjs`, `~/Documents/Poems/dev/caroline/Source/{toolchain.md,Toolchain.cpp,tools.json,lanes/}`

## Problem Statement

CONDUCTOR cannot run `bun test` in a live sprint session.
ARCHITECT's words that govern this RFC, verbatim:

> "write RFC for machinist to run bun test here"

`CAROL.md` (Destructive-Edit Discipline, Runtime) requires every project conformance suite to run through `bun test`.
Every active CAROL tool (`saw`, `ling`, and upcoming Stage 6+ projects) uses `bun test` for conformance verification.
Today, no tool available to CONDUCTOR executes `bun test`.
ARCHITECT must leave the session and run `bun test` by hand at every verification gate.

## Research Summary

### 1. CONDUCTOR has no shell tool in Claude Code or agy

- `~/.carol/agents/conductor.md:6` lists CONDUCTOR's tools in Claude Code: `Agent(Engineer, Librarian, Auditor), Read, Glob, LSP, ToolSearch, mcp__ling__*, mcp__saw__*, mcp__caroline__*, mcp__worker__*, mcp__plugin_cloudflare_cloudflare__*, AskUserQuestion, EnterPlanMode, ExitPlanMode, SendMessage, TaskStop, Monitor`. `Bash` is absent.
- `~/.carol/agy/install.sh:58-66` builds `~/.gemini/config/plugins/carol/agents/CONDUCTOR.md:11-16` with five tools: `read_file`, `invoke_subagent`, `manage_subagents`, `send_message`, `ask_question`. `run_command` and `manage_task` are absent.
- Every other agy agent in `~/.carol/agy/install.sh:68-109` (`ORACLE`, `MACHINIST`, `Engineer`, `Auditor`, `Librarian`) receives `run_command` and `manage_task`.
- `~/.carol/opencode/HARNESS.md:13` maps `Bash` to `shell`, and `~/.carol/opencode/opencode.jsonc:24-32` populates each agent from `~/.carol/agents/<id>.md`.

### 2. Specialist subagents cannot run `bun`

- `~/.carol/claude/hooks/saw-gate.mjs:2-3` defines `SESSION_TOOLS` without `bun`, and `SUBAGENT_TOOLS = [...SESSION_TOOLS, 'bun']`.
- `~/.carol/agy/hooks/agy-gate.mjs:402-406` calls `gate.getShellDenial(command, meta.isSubagent, ...)` on every `run_command`.
- `CAROL.md` (Destructive-Edit Discipline, Hook enforcement) states: "A subagent also loses `bun` and `bash -c`."
- Delegating `bun test` to `@Engineer`, `@Librarian`, or `@Auditor` fails at the pre-tool hook.

### 3. `caroline --mcp` (Instrumentalist) has no `bun` tool or test lane

- `~/Documents/Poems/dev/caroline/Source/toolchain.md:7-21` declares thirteen internal tools: `cast`, `ninja`, `scout`, `git`, `saw`, `whatdbg`, `ling`, `file`, `exists`, `write`, `line`, `remove`, and `command`.
- `~/Documents/Poems/dev/caroline/Source/tools.json:63-69` limits `slices[].steps[].tool` to five values: `saw`, `ling`, `whatdbg`, `scout`, `cast`.
- `~/Documents/Poems/dev/caroline/Source/tools.json:186-237` exposes deterministic lanes for `evidenceCommand` (`git-status`, `git-log`, `git-show`, `git-diff`, `log-check`), `profileManifest`, `traceProgram`/`tracePid`, `query`, `templateName`, `tableFile`, and `lane: "git"`. No test lane exists.
- `~/Documents/Poems/dev/caroline/Source/Toolchain.cpp:248-267` executes subprocess tools through `jam::StdioClient::open` (`~/Documents/Poems/dev/jam/jam_terminal/tty/jam_StdioClient.h:48`). That signature takes `arguments` and `workingDirectory`, with no environment variable parameter.
- `~/Documents/Poems/dev/ling/test/lanes.ts:10-12` requires environment variables (`LING_BINARY`, `LING_REFERENCE_BINARY`, `LING_STRIP_DEBUG_BANNER=1`) to run Debug vs Release conformance lanes.

### 4. Observed runtime gap in this session (2026-12-21)

- Project: `/Users/jreng/Documents/Poems/dev/ling` (Stage 6 JUCE-free cutover).
- Declared tool list in this agy CONDUCTOR session contains `read_file`, `invoke_subagent`, `manage_subagents`, `send_message`, `ask_question`, `call_mcp_tool`, `list_resources`, `read_resource`, `manage_task`. No shell tool exists.
- `carol_caroline` `run` schema (`/Users/jreng/.gemini/antigravity-cli/mcp/carol_caroline/run.json:1`) accepts only `saw`, `ling`, `whatdbg`, `scout`, `cast` in `slices`.
- `carol_worker` `run` schema (`/Users/jreng/.gemini/antigravity-cli/mcp/carol_worker/run.json:1`) spawns only specialist roles (`engineer`, `librarian`, `auditor`), which lose `bun` at `saw-gate.mjs:3`.
- Result: CONDUCTOR could not execute `bun test` or `LING_BINARY=Builds/Debug/ling LING_STRIP_DEBUG_BANNER=1 bun test`.

### 5. Role ownership boundary

- `CAROL.md` (Roles) assigns `~/.carol/`, harness configs, hooks, and MCP servers under `~/.carol/` to MACHINIST.
- `CAROL.md` (Roles) states: "MACHINIST never delegates to Engineer and never touches project source code — that is CONDUCTOR's."
- Any change confined to `~/.carol/` executes inside MACHINIST alone.
- Any C++ change to `caroline` or `jam` requires a CONDUCTOR sprint in those repositories.

## Principles and Rationale

- **Bounds (B):** CONDUCTOR stays shell-free for arbitrary commands. Any test runner enforces a fixed executable (`bun test`), a working directory, and explicit environment keys.
- **Lean (L):** Reuse existing CAROL infrastructure (`caroline` lanes, `~/.carol/` MCP servers, or shared `saw-gate.mjs` hooks) instead of inventing per-harness wrappers.
- **Explicit (E):** Pass `directory`, test arguments, and environment overrides as typed fields or an explicit allowlisted command.
- **Single Source of Truth (S):** Declare the rule once across all four harnesses (Claude Code, agy, OpenCode, Amp) per `carol-update-protocol`.
- **Stateless (S):** Each `bun test` run is one self-contained invocation with no hidden session state.
- **Encapsulation (E):** Typed tool arguments prevent shell quoting bugs and command injection.
- **Deterministic (D):** Return verbatim exit code, `stdout`, and `stderr` with bounded output and timeout.

### Considered and rejected

1. **Grant unrestricted `Bash` / `run_command` to CONDUCTOR.** Rejected — violates **Bounds** and **Encapsulation**. `agents/conductor.md:6` and `agy/install.sh:65` omit shell tools on purpose so CONDUCTOR stays read-only for code and delegates execution.
2. **Allow `bun` inside specialist subagents (`saw-gate.mjs:3`).** Rejected — violates **Bounds** and `CAROL.md` (Destructive-Edit Discipline). Opening `bun` to subagents permits arbitrary script execution instead of `saw`.

## Scaffold

Three compliant approaches exist. Each scaffold shows concrete structure, not pseudocode.

### Option A — Typed MCP test tool in `~/.carol/` (100% MACHINIST scope)

Expose one read-only test execution tool (either as a new MCP server under `~/.carol/mcp/` or a second tool on `~/.carol/agy/mcp/worker-server.mjs`) that spawns `bun test` directly via `Bun.spawn` with `shell: false`.

```json
{
  "name": "run_tests",
  "inputSchema": {
    "type": "object",
    "properties": {
      "directory": { "type": "string" },
      "args": { "type": "array", "items": { "type": "string" } },
      "env": { "type": "object", "additionalProperties": { "type": "string" } },
      "timeoutMs": { "type": "integer", "minimum": 1000, "maximum": 600000 }
    },
    "required": ["directory"],
    "additionalProperties": false
  }
}
```

- Spawns `["bun", "test", ...(args ?? [])]` with `cwd: directory` and `{ ...process.env, ...(env ?? {}) }`.
- Rejects `args` containing path traversal outside `directory` or flags outside `bun test`.
- Keeps CONDUCTOR completely shell-free in all four harnesses.
- Lives 100% in `~/.carol/` (MACHINIST implements directly with zero C++ changes).

### Option B — Dedicated `test` lane in `caroline` (Instrumentalist SSOT)

Add `bun` as a subprocess tool in `caroline/Source/toolchain.md`, add `caroline/Source/lanes/test.md`, and extend `jam::StdioClient::open` (`jam_StdioClient.h:48`) + `Toolchain::runSubprocessStep` (`caroline/Source/Toolchain.cpp:248-267`) to accept an environment map.

```markdown
| key | transport  | unload | markers | projectFile | arguments | failure | description                |
| --- | ---------- | ------ | ------- | ----------- | --------- | ------- | -------------------------- |
| bun | subprocess | 1      | 0       |             |           |         | Run one bun test step.     |
```

- Unifies build (`cast`), debug (`whatdbg`), profile (`scout`), and test (`bun test`) inside Instrumentalist (`caroline --mcp`).
- Requires a CONDUCTOR sprint in `jam` and `caroline` first; MACHINIST then updates `instrumentalist/SKILL.md` and `sprint-gate.mjs`.

### Option C — Allowlisted `run_command` / `Bash` on CONDUCTOR (100% MACHINIST scope)

Add `run_command` and `manage_task` to CONDUCTOR in `~/.carol/agy/install.sh:65` and `Bash` to `~/.carol/agents/conductor.md:6`.
Add a CONDUCTOR-only gate in `~/.carol/claude/hooks/saw-gate.mjs` (enforced by `register.js`, `agy-gate.mjs`, OpenCode plugin, and Amp plugin):

```js
const CONDUCTOR_ALLOWED_COMMAND = /^(?:[A-Z_][A-Z0-9_]*=[^\s;&|`$()<>]+\s+)*bun\s+test(?:\s+[^\s;&|`$()<>]+)*$/
```

- Allows CONDUCTOR to run only `bun test` (with optional `KEY=VALUE` env assignments and safe arguments).
- Denies every other shell command from CONDUCTOR at pre-tool hook.
- Lives 100% in `~/.carol/` (MACHINIST implements directly with zero C++ changes).

## BLESSED Compliance Checklist

- [x] Bounds — Every option restricts execution to `bun test` with explicit timeout and working directory.
- [x] Lean — Reuses existing CAROL MCP, `caroline`, or shared `saw-gate.mjs` surfaces.
- [x] Explicit — Working directory, env vars (`LING_BINARY`, `LING_STRIP_DEBUG_BANNER`), and args are explicit.
- [x] SSOT — One implementation serves Claude Code, agy, OpenCode, and Amp.
- [x] Stateless — Each invocation runs independently and returns exit code, stdout, and stderr.
- [x] Encapsulation — Options A and B avoid raw shell parsing entirely; Option C enforces a strict regex boundary.
- [x] Deterministic — Returns verbatim `bun test` output and exit code without summarization.

## Open Questions

1. **Execution mechanism (ARCHITECT decides):** Which option should implement `bun test` execution for CONDUCTOR?
   - Option A: Typed MCP `run_tests` tool in `~/.carol/` (`Bun.spawn` with `shell: false`, zero shell tool on CONDUCTOR, 100% MACHINIST scope). Recommended by **Bounds** and **Encapsulation** for immediate MACHINIST delivery.
   - Option B: Dedicated `test` lane in `caroline` (Instrumentalist SSOT across build/debug/profile/test; requires `jam::StdioClient` env support + `caroline` C++ sprint by CONDUCTOR before MACHINIST doc/hook update). Recommended by **SSOT** if ARCHITECT prefers Instrumentalist to own all execution.
   - Option C: Add `run_command` / `Bash` to CONDUCTOR allowlisted solely to `bun test` in `saw-gate.mjs` (100% MACHINIST scope, minimal code).
2. **Gate policy for `bun test` (ARCHITECT decides):** Should `bun test` run freely during a sprint (like `saw` reads and standing debug/profile builds), or gate behind a sprint rule (e.g., blocked during `/goplan` or gated per `CAROL.md` Build)?
   - Free in CONDUCTOR main sessions (still denied to specialist subagents).
   - Blocked during `/goplan` until `/go` (same phase gate as verification builds in `sprint-gate.mjs:63`).
3. **Harness scope (ARCHITECT decides):** If Option A is chosen, should the tool live on an existing `~/.carol/` MCP server (for example `carol_worker` / a shared CAROL MCP server registered across all four harnesses) or as a dedicated MCP server registered in `claude`, `agy`, `opencode`, and `amp`?

## Handoff Notes

- This RFC was triggered during `ling` Stage 6 (`PLAN-ling-juce-free.md`) at workflow step 2 (`bun test`).
- Any `~/.carol/` edit must follow `carol-update-protocol` (cross-harness parity across Claude Code, agy, OpenCode, and Amp; run `~/.carol/agy/install.sh` and equivalent installers).
- `ling/test/lanes.ts:10-12` needs environment variables (`LING_BINARY`, `LING_REFERENCE_BINARY`, `LING_STRIP_DEBUG_BANNER`) and timeouts up to 3–5 minutes for cold C++ indexing lanes (`coldCppTimeoutMs`).
- If ARCHITECT selects Option B, split execution: CONDUCTOR implements `jam::StdioClient` env support + `caroline` `test` lane first, then MACHINIST updates `~/.carol/skills/instrumentalist/SKILL.md` and hook rules.
- `CAROL.md` (Build) requires: "A sprint builds and tests only its own project. A test that does not decide the sprint objective, and each test of another project, is forbidden." Ensure the chosen tool enforces `directory` matches the active project root (or allow explicit workspace root verification).
