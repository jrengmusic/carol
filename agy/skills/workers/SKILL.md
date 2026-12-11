---
name: workers
description: Switch subagent backend between agy native subagents, Claude Code headless workers, and OpenCode headless workers
---

Switch the active subagent backend for this session based on `$ARGUMENTS`:

- `claude`: Delegate specialist roles (`engineer`, `librarian`, `auditor`) through `carol_worker` `run` with `backend: "claude"`. Pass `role`, `prompt`, `cwd`, and `conversationId` for warm follow-ups. Do not call `invoke_subagent` for specialist roles. `agy/hooks/agy-gate.mjs` enforces this mode.
- `opencode`: Delegate specialist roles (`engineer`, `librarian`, `auditor`) through `carol_worker` `run` with `backend: "opencode"`. Pass `role`, `prompt`, `cwd`, and `conversationId` for warm follow-ups. Do not call `invoke_subagent` for specialist roles. `agy/hooks/agy-gate.mjs` enforces this mode.
- `native`: Delegate specialist roles through `invoke_subagent`. Do not call `carol_worker` `run`. `agy/hooks/agy-gate.mjs` enforces this mode.
- Empty or unrecognized argument: Report the active mode without change.

Confirm the active mode in one line:
- `Subagent backend: claude (headless worker MCP — Haiku/Opus).`
- `Subagent backend: opencode (headless worker MCP — OpenCode Neon).`
- `Subagent backend: native (agy invoke_subagent).`
