# CAROL on Amp

This session runs in Amp. The CAROL documents name Claude Code tools and files. Read each name as its
Amp counterpart in these tables. Where a table gives "None", Amp has no counterpart.

## Tools

| Claude Code | Amp |
| ----------- | --- |
| Agent, Task | `carol_agent`, with `role` (`engineer`, `auditor`) and `prompt`. Each call runs the specialist in a child thread on the model of its agent definition. Local Housekeeper and Instrumentalist run through `caroline` MCP (`mcp__caroline__run`). |
| SendMessage | `carol_agent` with the `id` that the last `carol_agent` result of that specialist gives |
| `mcp__worker__run` | `mcp__worker__run`, with the same arguments, after `/workers agy` or `/workers opencode` |
| Agent (Librarian) | `mcp__worker__run` with `role` `librarian` and `backend` `agy`, on every backend. Librarian searches with the search tool of its own harness. |
| AskUserQuestion | `ask_user_choice` |
| Bash | `shell_command`. There is no `run_in_background`: a command that runs longer than `timeout_ms` returns a `pid`. Wait for it with `shell_command_status`. |
| Read | `Read`, with `path`. `read_range` is a partial read. |
| Write, Edit, Glob, Grep | None. Search, edit, and write with saw. |
| `mcp__saw__run` | `mcp__saw__run`, with the same arguments |
| `mcp__ling__*`, `mcp__caroline__*` | The same names, with the same arguments |
| `mcp__whatdbg__*`, `mcp__scout__*` | The same names. Only Instrumentalist runs them. |
| WebFetch, WebSearch | None in Amp sessions. Delegate web research to Librarian. |
| Skill | `skill` |
| LSP | None. Use `ling` MCP. |
| EnterPlanMode, ExitPlanMode | None. Present the plan in chat. ARCHITECT's reply is the approval. |
| TaskStop, Monitor, Workflow | None |

## Subagent Model

CAROL.md Subagent Model says that every Agent call passes `model`. In Amp, `carol_agent` has no `model`
argument. The agent definition sets the model of each child thread.

## Subagent Backend

The default backend is native: `carol_agent`. Librarian is the exception: it always runs on `mcp__worker__run`, backend `agy`. `/workers agy` or `/workers opencode` moves specialist work to
`mcp__worker__run`, and `/workers native` moves it back. The carol plugin denies the tool of the backend
that is not active.

## Files

| Claude Code | Amp |
| ----------- | --- |
| `~/.carol/claude/hooks/register.js` (the `tool.call`, `prompt.submit` and `Stop` hooks) | `~/.carol/amp/plugins/carol/`, with the same gates |
| `CLAUDE.md` | Project guidance. Amp loads it with `AGENTS.md`. |
| The CAROL output style | The instructions of the CAROL agent mode |
| The settings ask list | None |
| Automatic compaction after the runtime report | None. ARCHITECT compacts the thread. |
| The Claude Code harness | The Amp harness. Its CAROL integration is `~/.carol/amp/`. |
