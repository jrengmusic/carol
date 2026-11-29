# PLAN: AGY 1x Default Agent and Headless Workers

**RFC:** none — objective from ARCHITECT prompt
**Date:** 2026-11-29
**Status:** LOCKED
**BLESSED Compliance:** verified
**Language Constraints:** Bash + Node.js ESM (no LANGUAGE.md overrides)

## Overview
Run `agy` purely on its default built-in agent to avoid the 4x custom-agent quota multiplier (issue #1890) while keeping full CAROL role separation on ARCHITECT's Google AI Ultra subscription. Primary roles load through skills pointing to SSOT `~/.carol/agents/<role>.md`. Specialist workers (`engineer`, `pathfinder`, `librarian`, `auditor`) run through a local stdio MCP server (`agy/mcp/worker-server.mjs`) that spawns headless `agy -p --model <model>` with zero `--agent` flags.

## Locked Decisions
1. **Worker models:** `engineer`, `pathfinder`, `librarian` → `gemini-4-hydrogen-medium`; `auditor` → `gemini-4-carbon-medium`.
2. **Legacy `agy/agents/`:** Delete `agy/agents/` in Step 1 (`~/.carol/agents/` is the sole SSOT).
3. **Headless worker gates:** Propagate `CAROL_WORKER_ROLE=<role>` to child `agy -p` processes so `agy/hooks/agy-gate.mjs` enforces all subagent boundaries (`saw-gate.mjs`, git bans, MCP restrictions).

## Language / Framework Constraints
- `LANGUAGE.md` defines overrides for C++/JUCE and Go only. Standard BLESSED rules govern Bash and Node.js ESM here.
- Zero external npm dependencies: use Node.js built-in modules (`node:child_process`, `node:fs`, `node:os`, `node:path`, `node:readline`) matching `agy/hooks/agy-gate.mjs` and `amplifier/server.mjs`.
- All file edits use `saw` MCP (`carol_saw` / `saw_run`) with dry-run before `--apply --expect N`.

## Framework Inventory

### API
| Symbol / Interface | Location | Used In |
|---|---|---|
| `agy -p --model <id> --output-format json --dangerously-skip-permissions [-r <id>]` | `agy --help`, `agy models` | Step 3, Step 5 |
| `agy plugin validate <dir>` | `agy/install.sh:58` | Step 1, Step 5 |
| `saw-gate.mjs` (`getShellDenial`, `getRunDenial`, `isApplyAgent`, `isExcerptAgent`) | `hooks/saw-gate.mjs` (imported at `agy/hooks/agy-gate.mjs:314`) | Step 4 |
| MCP stdio JSON-RPC (`initialize`, `notifications/initialized`, `ping`, `tools/list`, `tools/call`) | `amplifier/server.mjs:76-107` | Step 3 |

### Pattern Usage
| Pattern | Location | Used In |
|---|---|---|
| Plugin symlink installation into `~/.gemini/config/plugins/carol` | `agy/install.sh:16-37` | Step 1, Step 3 |
| Role launcher exporting `CAROL_ROLE` and passing `--model "$MODEL"` | `agy/bin/agycarol:50-72` | Step 1, Step 4 |
| Hook stdin JSON parse and stdout JSON decision | `agy/hooks/agy-gate.mjs:309-329` | Step 4 |
| MCP server registration in `agy/mcp_config.json` | `agy/mcp_config.json:1-20` | Step 3 |

### Names
| Name Family | Location | Used In |
|---|---|---|
| `agycarol`, `agyoracle`, `agymachine`, `agy-statusline.sh`, `agy-gate.mjs` | `agy/bin/`, `agy/hooks/` | Step 1, Step 4 |
| `carol_ling`, `carol_whatdbg`, `carol_scout`, `carol_saw` → `carol_worker` (`worker` in `mcp_config.json`) | `agy/mcp_config.json:2-19` | Step 3, Step 4 |
| `CAROL_ROLE`, `CAROL_ROOT`, `CAROL_WORKER_ROLE` | `agy/bin/agycarol:69`, `agy/hooks/agy-gate.mjs:42,54` | Step 3, Step 4 |

### Synthesis
| Rule | Application | Used In |
|---|---|---|
| SSOT (`MANIFESTO.md`) | Role prompts live solely in `~/.carol/agents/<role>.md`; skills and `worker-server.mjs` read them directly instead of duplicating files in `agy/agents/`. | Step 1, Step 2, Step 3 |
| Bound (`MANIFESTO.md`) | `worker-server.mjs` caps worker output size, enforces explicit timeout constants, and kills child processes on exit. | Step 3 |
| Lean (`MANIFESTO.md`) | One small ESM file (`agy/mcp/worker-server.mjs`) with zero dependencies and a static role-to-model constant map. | Step 3 |
| Deterministic (`MANIFESTO.md`) | Every `agy -p` invocation passes an explicit `--model` ID from `agy models` and never passes `--agent`. | Step 3 |

### Absence
| Need | Proof of Absence | Hand-Rolled Solution | Used In |
|---|---|---|---|
| Built-in `agy` subagent spawning at 1x rate with per-role model selection | Issue #1890 confirms custom `--agent` and plugin `agents/` trigger a 4x quota multiplier; `agy/mcp_config.json` has no worker MCP server. | `agy/mcp/worker-server.mjs` wrapping headless `agy -p --model <id>` with `-r <conversationId>` reuse. | Step 3 |

## Validation Gate
Each step is validated before proceeding to the next — against `MANIFESTO.md` (BLESSED), `NAMES.md`, `~/.carol/CODING.md`, and the locked PLAN decisions (no deviation, no scope drift).

## Steps

### Step 1: Remove plugin custom agent registration and delete `agy/agents/`
**Scope:** `agy/install.sh`, `agy/agents/`
**Action:**
1. Remove line 23 (`ln -sfn "$AGY_ROOT/agents" "$PLUGIN_DIR/agents"`) from `agy/install.sh` so `agy` registers zero custom agents.
2. Keep line 17 (`rm -rf ... "$PLUGIN_DIR/agents"`) so running `agy/install.sh` deletes any existing symlink.
3. Delete the `agy/agents/` directory completely (`~/.carol/agents/` is the sole SSOT).
4. Confirm `agy/bin/agycarol:72` omits `--agent "$AGENT"` (`exec agy --dangerously-skip-permissions --model "$MODEL" "$@"`).
**Inventory:** Plugin symlink installation (`agy/install.sh:16-37`), SSOT (`MANIFESTO.md`).
**Validation:** Run `agy/install.sh`; confirm `agy plugin validate ~/.gemini/config/plugins/carol` exits 0, `agy/agents/` is deleted, and `~/.gemini/config/plugins/carol/agents` does not exist.

### Step 2: Point primary role skills to SSOT role prompts
**Scope:** `agy/skills/counselor/SKILL.md`, `agy/skills/oracle/SKILL.md`, `agy/skills/machinist/SKILL.md`
**Action:**
1. Update each skill to instruct the default `agy` agent to read `~/.carol/agents/<role>.md` with `read_file` instead of referencing a plugin `<ROLE>` agent.
2. Preserve the mandatory acknowledgement line (`<ROLE> ready to Rock 'n Roll!`) and `Upon Invocation` steps.
3. Add one line in `agy/skills/counselor/SKILL.md` directing specialist delegation (`@Engineer`, `@Pathfinder`, `@Librarian`, `@Auditor`) to the `carol_worker` MCP tool instead of `invoke_subagent`.
**Inventory:** SSOT (`MANIFESTO.md`), role launcher (`agy/bin/agycarol:50-72`).
**Validation:** Read all three skill files; confirm zero references to plugin-defined custom agents and exact paths to `~/.carol/agents/*.md`.

### Step 3: Implement headless `agy` worker MCP server
**Scope:** `agy/mcp/worker-server.mjs` (new), `agy/mcp_config.json`
**Action:**
1. Create `agy/mcp/worker-server.mjs` (Node.js ESM stdio JSON-RPC server) with top-level constants for role-to-model mapping, timeouts, and output cap:
   - `engineer` → `gemini-4-hydrogen-medium`
   - `pathfinder` → `gemini-4-hydrogen-medium`
   - `librarian` → `gemini-4-hydrogen-medium`
   - `auditor` → `gemini-4-carbon-medium`
2. Expose three MCP tools:
   - `run(role, prompt, cwd, conversationId?, model?)`: on first turn, reads `~/.carol/agents/<role>.md`, strips YAML frontmatter, prepends it to `prompt`; spawns `agy -p <fullPrompt> --model <model> --output-format json --dangerously-skip-permissions` (plus `-r <conversationId>` on follow-up turns) with `CAROL_WORKER_ROLE=<role>` in `env` and zero `--agent` flag; returns parsed `conversationId`, `role`, `model`, and response text.
   - `models()`: returns the active role-to-model constant map.
   - `kill(conversationId)`: removes the session entry from the in-memory map.
3. Register `"worker"` in `agy/mcp_config.json` pointing to `node /Users/jreng/.carol/agy/mcp/worker-server.mjs`.
**Inventory:** `agy -p` CLI (`agy --help`), MCP JSON-RPC pattern (`amplifier/server.mjs:76-107`), `agy/mcp_config.json`, Bound/Lean/Deterministic (`MANIFESTO.md`).
**Validation:** Pipe `initialize`, `tools/list`, and `tools/call` (`models`, plus a read-only `pathfinder` `run` and warm follow-up with `conversationId`) into `node agy/mcp/worker-server.mjs`; verify JSON responses, non-empty `conversationId`, and zero `--agent` flag in child args.

### Step 4: Update `agy-gate.mjs` and `agy-statusline.sh` for default-agent mode
**Scope:** `agy/hooks/agy-gate.mjs`, `agy/bin/agy-statusline.sh`
**Action:**
1. In `agy/hooks/agy-gate.mjs`:
   - Detect headless worker sessions via `process.env.CAROL_WORKER_ROLE`: treat them as subagents (`isSubagent: true`, `agentName: CAROL_WORKER_ROLE`) so `saw-gate.mjs` apply boundaries, git bans, and `scout`/`whatdbg` server restrictions hold inside headless workers.
   - Remove the obsolete `getExpectedSubagentModel` lookup against `$PLUGIN_ROOT/agents`.
   - Gate `carol_worker` MCP calls so `MACHINIST` cannot delegate to `engineer` (per `CAROL.md` Roles).
2. In `agy/bin/agy-statusline.sh`:
   - Remove the `.carol-role` file fallback when neither `.agent.name` nor `$CAROL_ROLE` is set; display `DEFAULT` for bare `agy` launches and `$CAROL_ROLE` for `agycarol` launches.
**Inventory:** Hook pattern (`agy/hooks/agy-gate.mjs:149-258`), `saw-gate.mjs`, statusline fallback (`agy/bin/agy-statusline.sh:189-198`).
**Validation:** Run `agy-gate.mjs` with synthetic JSON hook payloads for main COUNSELOR, main MACHINIST, and `CAROL_WORKER_ROLE=engineer` / `auditor` / `pathfinder`; verify allow/deny decisions. Pipe statusline JSON with and without `CAROL_ROLE` into `agy-statusline.sh`; verify `DEFAULT` vs `COUNSELOR` badge.

### Step 5: Install and verify end-to-end 1x session
**Scope:** `agy/install.sh`, live `agycarol` verification
**Action:**
1. Run `agy/install.sh`.
2. Verify `agy plugin validate ~/.gemini/config/plugins/carol` exits 0.
3. Have ARCHITECT restart `agycarol` and confirm `.tmp/statusline_agy_<id>.json` contains no `"agent"` key, `/counselor` activates cleanly, and a `carol_worker` `run` call completes on Hydrogen and Carbon at 1x rate.
**Inventory:** `agy plugin validate` (`agy/install.sh:58`), statusline telemetry (`agy/bin/agy-statusline.sh:187`).
**Validation:** Clean plugin validation, zero `"agent"` key in statusline JSON, successful warm worker round-trip, and ARCHITECT confirmation of 1x quota behavior.

## BLESSED Alignment
- **Bounds:** `worker-server.mjs` enforces explicit timeout and output byte-cap constants and cleans up child processes on exit.
- **Lean:** Single zero-dependency Node.js ESM MCP server; removes redundant plugin `agents/` layer.
- **Explicit:** Static role-to-model constant table, explicit `CAROL_WORKER_ROLE` env propagation, explicit `read_file` paths in skills.
- **SSOT:** `~/.carol/agents/*.md` is the sole source of role prompts for both primary skills and headless workers.
- **Stateless:** Worker conversation state lives in `agy`'s own conversation store keyed by `conversationId`; the MCP server keeps no disk state.
- **Encapsulation:** `worker-server.mjs` isolates `agy -p` CLI invocation and JSON parsing behind three clean MCP tools.
- **Deterministic:** Explicit `--model` on every `agy -p` call; zero `--agent` flags anywhere.

## Risks / Open Questions
None — all decisions locked by ARCHITECT.
