---
description: Switch subagent backend between Claude Code native (Opus-Haiku) and agy headless workers (1x Hydrogen/Carbon)
---

Switch the active subagent backend for this session based on `$ARGUMENTS`:

- `agy`: Delegate specialist roles (`engineer`, `pathfinder`, `librarian`, `auditor`) through `mcp__worker__run` (pass `role`, `prompt`, `cwd`, and `conversationId` for warm follow-ups). Do not call `Agent` or `Task` for specialist roles. `claude/hooks/register.js` enforces this mode.
- `native`: Delegate specialist roles through Claude Code's `Agent` tool with the `model:` value from `~/.carol/agents/<role>.md`. Do not call `mcp__worker__run`. `claude/hooks/register.js` enforces this mode.
- Empty or unrecognized argument: Report the current mode without changing it.

Confirm the active mode in one line:
- `Subagent backend: agy (headless worker MCP — Hydrogen/Carbon 1x).`
- `Subagent backend: native (Claude Code Agent — Opus/Haiku).`
