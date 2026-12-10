---
description: Switch subagent backend between Claude Code native (Opus-Haiku), agy headless workers (Neon low/medium), and OpenCode headless workers (Neon low/medium)
---

Switch the active subagent backend for this session based on `$ARGUMENTS`:

- `agy`: Delegate specialist roles (`engineer`, `librarian`, `auditor`) through `mcp__worker__run` with `backend: "agy"` (pass `role`, `prompt`, `cwd`, and `conversationId` for warm follow-ups). Do not call `Agent` or `Task` for specialist roles. `claude/hooks/register.js` enforces this mode.
- `opencode`: Delegate specialist roles (`engineer`, `librarian`, `auditor`) through `mcp__worker__run` with `backend: "opencode"` (pass `role`, `prompt`, `cwd`, and `conversationId` for warm follow-ups). Do not call `Agent` or `Task` for specialist roles. `claude/hooks/register.js` enforces this mode.
- `native`: Delegate specialist roles through Claude Code's `Agent` tool with the `model:` value from `~/.carol/agents/<role>.md`. Do not call `mcp__worker__run`. `claude/hooks/register.js` enforces this mode.
- Empty or unrecognized argument: Report the current mode without changing it.

Confirm the active mode in one line:
- `Subagent backend: agy (headless worker MCP — Neon low/medium 1x).`
- `Subagent backend: opencode (headless worker MCP — OpenCode AI Ultra Neon low/medium).`
- `Subagent backend: native (Claude Code Agent — Opus/Haiku).`
