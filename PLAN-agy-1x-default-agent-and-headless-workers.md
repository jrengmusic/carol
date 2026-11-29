# PLAN: AGY 1x Default Agent and Headless Workers

**RFC:** none — objective from ARCHITECT prompt
**Date:** 2026-11-29
**Status:** LOCKED
**BLESSED Compliance:** verified
**Language Constraints:** Bash + Node.js ESM (no LANGUAGE.md overrides)

## Overview
Run `agy` purely on its default built-in agent to avoid the 4x custom-agent quota multiplier (issue #1890) while keeping full CAROL role separation on ARCHITECT's Google AI Ultra subscription.

**Stage 1** delivers seamless CAROL-`agy` integration with zero `--agent` flags: primary roles load through skills pointing to SSOT `~/.carol/agents/<role>.md`, and specialist workers (`engineer`, `pathfinder`, `librarian`, `auditor`) run through a local stdio MCP server (`agy/mcp/worker-server.mjs`) that spawns headless `agy -p --model <id>` with any exact model-effort ID from `agy models`.

**Stage 2** wires the exact same `worker-server.mjs` into Claude Code with a mid-session `/workers` slash command (`native` ↔ `agy`), enforced deterministically by `hooks/register.js`.

## Locked Decisions
1. **Worker models (free per-role model-effort selection from `agy models`):** `engineer`, `pathfinder`, `librarian` → `gemini-4-hydrogen-medium`; `auditor` → `gemini-4-carbon-medium`.
2. **Legacy `agy/agents/`:** Delete `agy/agents/` in Step 1 (`~/.carol/agents/` is the sole SSOT).
3. **Headless worker gates:** Propagate `CAROL_WORKER_ROLE=<role>` to child `agy -p` processes so `agy/hooks/agy-gate.mjs` enforces all subagent boundaries (`saw-gate.mjs`, git bans, MCP restrictions).
4. **Stage order:** Execute and verify Stage 1 (`agy` 1x protocol parity) first, then Stage 2 (Claude Code `/workers` flippable switch).
5. **Claude Code switch default:** Sessions start on `native` (Claude Code `Agent` tool, Opus–Haiku) and flip anytime via `/workers agy` or `/workers native` with zero restart.

## Language / Framework Constraints
- `LANGUAGE.md` defines overrides for C++/JUCE and Go only. Standard BLESSED rules govern Bash and Node.js ESM here.
- Zero external npm dependencies: use Node.js built-in modules (`node:child_process`, `node:fs`, `node:os`, `node:path`, `node:readline`) matching `agy/hooks/agy-gate.mjs` and `amplifier/server.mjs`.
- All file edits use `saw` MCP (`carol_saw` / `saw_run`) with dry-run before `--apply --expect N`.

## Framework Inventory

### API
| Symbol / Interface | Location | Used In |
|---|---|---|
| `agy -p --model <id> --output-format json --dangerously-skip-permissions [-r <id>]` | `agy --help`, `agy models` | Stage 1 (Step 3, Step 5) |
| `agy plugin validate <dir>` | `agy/install.sh:58` | Stage 1 (Step 1, Step 5) |
| `saw-gate.mjs` (`getShellDenial`, `getRunDenial`, `isApplyAgent`, `isExcerptAgent`) | `hooks/saw-gate.mjs` (imported at `agy/hooks/agy-gate.mjs:314`) | Stage 1 (Step 4) |
| MCP stdio JSON-RPC (`initialize`, `notifications/initialized`, `ping`, `tools/list`, `tools/call`) | `amplifier/server.mjs:76-107` | Stage 1 (Step 3) |
| Claude Code plugin `atom`, `read`, `update`, `on('prompt.submit')`, `on('tool.call')` | `hooks/register.js:1,48-53,166-211` | Stage 2 (Step 7) |
| Claude Code user-level `mcpServers` (`~/.claude.json`) | `RFC-mcp-protocol-and-harness-wiring.md:117-121` | Stage 2 (Step 6) |
| Claude Code project slash command symlink (`commands/*.md` → `.claude/commands/`) | `bin/carol:199-201` | Stage 2 (Step 7) |

### Pattern Usage
| Pattern | Location | Used In |
|---|---|---|
| Plugin symlink installation into `~/.gemini/config/plugins/carol` | `agy/install.sh:16-37` | Stage 1 (Step 1, Step 3) |
| Role launcher exporting `CAROL_ROLE` and passing `--model "$MODEL"` | `agy/bin/agycarol:50-72` | Stage 1 (Step 1, Step 4) |
| Hook stdin JSON parse and stdout JSON decision | `agy/hooks/agy-gate.mjs:309-329` | Stage 1 (Step 4) |
| MCP server registration in `agy/mcp_config.json` | `agy/mcp_config.json:1-20` | Stage 1 (Step 3) |
| Per-session modal flag atom updated in `on('prompt.submit')` | `hooks/register.js:49,166-172` | Stage 2 (Step 7) |

### Names
| Name Family | Location | Used In |
|---|---|---|
| `agycarol`, `agyoracle`, `agymachine`, `agy-statusline.sh`, `agy-gate.mjs` | `agy/bin/`, `agy/hooks/` | Stage 1 (Step 1, Step 4) |
| `carol_ling`, `carol_whatdbg`, `carol_scout`, `carol_saw` → `carol_worker` (`worker` in `mcp_config.json`, `mcp__worker__run` in Claude Code) | `agy/mcp_config.json:2-19`, `~/.claude.json` | Stage 1 (Step 3, Step 4), Stage 2 (Step 6, Step 7) |
| `CAROL_ROLE`, `CAROL_ROOT`, `CAROL_WORKER_ROLE` | `agy/bin/agycarol:69`, `agy/hooks/agy-gate.mjs:42,54` | Stage 1 (Step 3, Step 4) |
| `workerBackend` atom, `/workers` (`commands/workers.md`) | `hooks/register.js`, `commands/` | Stage 2 (Step 7) |

### Synthesis
| Rule | Application | Used In |
|---|---|---|
| SSOT (`MANIFESTO.md`) | Role prompts live solely in `~/.carol/agents/<role>.md`; skills and `worker-server.mjs` read them directly instead of duplicating files in `agy/agents/`. One `worker-server.mjs` serves both `agy` and Claude Code. | Stage 1 (Step 1–3), Stage 2 (Step 6) |
| Bound (`MANIFESTO.md`) | `worker-server.mjs` caps worker output size, enforces explicit timeout constants, and kills child processes on exit. | Stage 1 (Step 3) |
| Lean (`MANIFESTO.md`) | One small ESM file (`agy/mcp/worker-server.mjs`) with zero dependencies and a static role-to-model constant map. | Stage 1 (Step 3) |
| Deterministic (`MANIFESTO.md`) | Every `agy -p` invocation passes an explicit `--model` ID from `agy models` and never passes `--agent`. Claude Code `workerBackend` mode is enforced by `hooks/register.js`, never left to model memory. | Stage 1 (Step 3), Stage 2 (Step 7) |

### Absence
| Need | Proof of Absence | Hand-Rolled Solution | Used In |
|---|---|---|---|
| Built-in `agy` subagent spawning at 1x rate with free per-role model-effort selection | Issue #1890 confirms custom `--agent` and plugin `agents/` trigger a 4x quota multiplier; `invoke_subagent` limits `Model` to `inherit\|flash_lite\|flash\|pro`; `agy/mcp_config.json` has no worker MCP server. | `agy/mcp/worker-server.mjs` wrapping headless `agy -p --model <id>` with `-r <conversationId>` reuse. | Stage 1 (Step 3), Stage 2 (Step 6) |
| Mid-session Claude Code switch between native subagents and `agy` headless workers | `hooks/register.js` gates only `Agent`/`Task` model tiers and has no backend switch atom or `/workers` command. | `workerBackend` atom + `commands/workers.md` + `tool.call` gate in `hooks/register.js`. | Stage 2 (Step 7) |

## Validation Gate
Each step is validated before proceeding to the next — against `MANIFESTO.md` (BLESSED), `NAMES.md`, `~/.carol/CODING.md`, and the locked PLAN decisions (no deviation, no scope drift).

---

## Stage 1: CAROL-AGY 1x Seamless Integration (No `--agent`)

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
**Inventory:** `agy -p` CLI (`agy --help`), `agy models`, MCP JSON-RPC pattern (`amplifier/server.mjs:76-107`), `agy/mcp_config.json`, Bound/Lean/Deterministic (`MANIFESTO.md`).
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

### Step 5: Install and verify Stage 1 end-to-end 1x `agy` session
**Scope:** `agy/install.sh`, live `agycarol` verification
**Action:**
1. Run `agy/install.sh`.
2. Verify `agy plugin validate ~/.gemini/config/plugins/carol` exits 0.
3. Have ARCHITECT restart `agycarol` and confirm `.tmp/statusline_agy_<id>.json` contains no `"agent"` key, `/counselor` activates cleanly, and a `carol_worker` `run` call completes on Hydrogen (`gemini-4-hydrogen-medium`) and Carbon (`gemini-4-carbon-medium`) at 1x rate.
**Inventory:** `agy plugin validate` (`agy/install.sh:58`), statusline telemetry (`agy/bin/agy-statusline.sh:187`).
**Validation:** Clean plugin validation, zero `"agent"` key in statusline JSON, successful warm worker round-trip, and ARCHITECT confirmation of 1x quota behavior.

---

## Stage 2: Claude Code Flippable `/workers` Switch

### Step 6: Register `worker` MCP server in Claude Code
**Scope:** `~/.claude.json`
**Action:**
1. Register `"worker"` under top-level `mcpServers` in `~/.claude.json` pointing to `node /Users/jreng/.carol/agy/mcp/worker-server.mjs`.
2. Verify Claude Code exposes `mcp__worker__run`, `mcp__worker__models`, and `mcp__worker__kill`.
**Inventory:** Claude Code `mcpServers` (`RFC-mcp-protocol-and-harness-wiring.md:117-121`), `agy/mcp/worker-server.mjs`.
**Validation:** Confirm valid JSON in `~/.claude.json` and `claude mcp list` reports `worker` connected.

### Step 7: Add `/workers` command and deterministic gate in `hooks/register.js`
**Scope:** `commands/workers.md` (new), `hooks/register.js`, `hooks/tests/gate.test.ts`
**Action:**
1. Create `commands/workers.md` taking `$ARGUMENTS` (`agy` or `native`): instructs the primary which delegation tool is active (`mcp__worker__run` in `agy` mode with `conversationId` reuse; `Agent` tool with `model:` in `native` mode) and confirms the active backend in one line.
2. In `hooks/register.js`:
   - Add session atom `workerBackend = atom({ plugin: 'carol', key: 'workerBackend' }, 'native')`.
   - In `on('prompt.submit')`, match raw `/workers agy` or `/workers native` on user-origin prompts and update `workerBackend`.
   - In `on('tool.call', { tool: ['Agent', 'Task'] })`: when `workerBackend === 'agy'` and `subagent_type` is a specialist (`engineer`, `pathfinder`, `librarian`, `auditor`), deny and direct the primary to `mcp__worker__run`.
   - Add `on('tool.call', { tool: 'mcp__worker__run' })`: when `workerBackend === 'native'`, deny and direct the primary to `Agent` (or `/workers agy`); when `workerBackend === 'agy'` and role is `MACHINIST` calling `engineer`, deny per `CAROL.md` Roles.
3. Add test cases in `hooks/tests/gate.test.ts` covering default `native` mode, flip to `agy`, flip back to `native`, and `MACHINIST` engineer block.
**Inventory:** `hooks/register.js:48-53,166-211`, `bin/carol:199-201`, `hooks/tests/gate.test.ts`.
**Validation:** Run Claude Code plugin hook test suite (`claude plugin test .` or repo test runner); verify all existing and new tests pass.

### Step 8: Verify Stage 2 live flip in Claude Code
**Scope:** Live Claude Code session
**Action:**
1. Have ARCHITECT launch Claude Code on a CAROL project (primary on Claude subscription).
2. Confirm default `native` mode delegates to Claude Code `Agent` (Opus–Haiku) and blocks `mcp__worker__run`.
3. Run `/workers agy` mid-session; confirm `Agent` is blocked for specialists and `mcp__worker__run` spawns headless `agy -p` (`gemini-4-hydrogen-medium` / `gemini-4-carbon-medium`) at 1x rate with zero `--agent` flag.
4. Run `/workers native` mid-session; confirm delegation returns to native `Agent` with zero restart.
**Inventory:** `commands/workers.md`, `hooks/register.js`, `agy/mcp/worker-server.mjs`.
**Validation:** ARCHITECT confirms seamless mid-session flip in both directions and 1x quota on `agy` workers.

## BLESSED Alignment
- **Bounds:** `worker-server.mjs` enforces explicit timeout and output byte-cap constants and cleans up child processes on exit.
- **Lean:** Single zero-dependency Node.js ESM MCP server serves both `agy` and Claude Code; removes redundant plugin `agents/` layer.
- **Explicit:** Static role-to-model constant table using exact `agy models` IDs, explicit `CAROL_WORKER_ROLE` env propagation, explicit `read_file` paths in skills, explicit `/workers` mode atom.
- **SSOT:** `~/.carol/agents/*.md` is the sole source of role prompts for primary skills and headless workers; `worker-server.mjs` is the sole worker runner for both harnesses.
- **Stateless:** Worker conversation state lives in `agy`'s own conversation store keyed by `conversationId`; the MCP server keeps no disk state.
- **Encapsulation:** `worker-server.mjs` isolates `agy -p` CLI invocation and JSON parsing behind three clean MCP tools.
- **Deterministic:** Explicit `--model` on every `agy -p` call; zero `--agent` flags anywhere; `hooks/register.js` enforces active Claude Code backend deterministically.

## Risks / Open Questions
None — all decisions locked by ARCHITECT.
