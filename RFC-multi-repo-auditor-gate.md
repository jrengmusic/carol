# RFC — Multi-Repo Auditor Gate
Date: 2026-12-09
Status: open
Author: CONDUCTOR
Targets: MACHINIST (`~/.carol/`)

## Problem Statement

The sprint-gate hook blocks multi-repo sprints from running one independent Auditor worker per changed repository.

During a three-repo sprint (`jam`, `end`, `caroline`), ARCHITECT instructed:
> `[] /audit use worker, individual auditor per repo changed in this sprint`

The hook denied all three `invoke_subagent` calls for `Auditor` with:
> `tool call denied by pre-tool hook: The Auditor runs once for each sprint, and this sprint already had its audit (CAROL.md Roles). Each step is validated by your own read against CONTRACT and the PLAN. Do not retry.`

ARCHITECT then directed:
> `write RFC for MACHINIST to ~/.carol/ to lift the hooks`
> `- agy, claude code, any harness, can spawn up to 3 max independent auditor for each repo touches in sprint with ARCHITECT explicit instructions. always use worker`
> `- by default it's still 1 auditor per sprint`

This RFC specifies the hook, test, and contract changes across all CAROL harnesses.

## Research Summary

### 1. Shared Gate Logic (`~/.carol/claude/hooks/sprint-gate.mjs`)

- `sprint-gate.mjs:7`: `MAX_LIVE_SUBAGENTS = 3`.
- `sprint-gate.mjs:8`: `REUSABLE_ROLES = new Set(['engineer', 'librarian'])`. `auditor` is excluded, so `getSubagentReuseDenial` (`sprint-gate.mjs:138-149`) does not cap `auditor` spawns.
- `sprint-gate.mjs:28`: `AUDIT_COMMAND_PATTERN = /^\s*\/audit(?:\s|$)/i`. This pattern anchors to the start of the whole prompt. A checklist line such as `[] /audit ...` or `- [ ] /audit ...` does not match.
- `sprint-gate.mjs:34-35`: `AUDIT_ONCE_GATE` and `AUDIT_INSTRUCTION_GATE` hold the two denial messages.
- `sprint-gate.mjs:53-55`: `isBuildSlotOpen(events)` checks `!events.slice(events.lastIndexOf(AUDIT_EVENT) + 1).includes(BUILD_EVENT)`. Multiple `AUDIT_EVENT` entries do not break the post-audit build slot once all parallel Auditors finish before the second verification build.
- `sprint-gate.mjs:112-116`: `getAuditDenial({ events, isNoGateArmed, isAuditInstructed })` returns:
  - `undefined` whenever `isAuditInstructed` is `true` (no upper cap of 3, and no distinction between default 1-per-sprint and explicit multi-repo fan-out).
  - `AUDIT_ONCE_GATE` whenever `isAuditInstructed` is `false` and `events.includes(AUDIT_EVENT)`.
  - `AUDIT_INSTRUCTION_GATE` whenever both `isAuditInstructed` and `isNoGateArmed` are `false`.

### 2. Harness Adapters and Event Timing Parity

- **Antigravity CLI (`~/.carol/agy/hooks/agy-gate.mjs`):**
  - Line `281`: sets `state.isAuditInstructed = sprintGate.AUDIT_COMMAND_PATTERN.test(userInput)`.
  - Line `248`: calls `sprintGate.getAuditDenial(...)` in `handlePreToolUse` for `invoke_subagent`.
  - Lines `430-433`: records `AUDIT_EVENT` in `handlePostToolUse`. Because parallel `invoke_subagent` calls pass `PreToolUse` before `PostToolUse` runs, a post-tool event counter cannot cap simultaneous parallel spawns in one turn.
- **Claude Code (`~/.carol/claude/hooks/register.js`):**
  - Line `306`: sets `isAuditInstructed` via `AUDIT_COMMAND_PATTERN.test(e.text)`.
  - Line `270`: calls `getAuditDenial(...)` in `getDelegationDenial`.
  - Lines `360-379` (`Agent`/`Task`) and `381-395` (`mcp__worker__run`): both call `getDelegationDenial` before `next(e)` and call `addAuditEvent` after `await next(e)`. The same parallel-batch race applies as in `agy-gate.mjs`.
  - Lines `362-364` and `382-384`: enforce `workerBackend` (`native` uses `Agent`/`Task`; `agy` uses `mcp__worker__run`).
- **OpenCode (`~/.carol/opencode/plugins/carol/index.js`):**
  - Line `405`: sets `state.isAuditInstructed = AUDIT_COMMAND_PATTERN.test(text)`.
  - Lines `228-229`: calls `getAuditDenial(...)` in `execute.before` and records `addSprintEvent(session, AUDIT_EVENT)` immediately when `denial === undefined`. OpenCode already records at pre-tool time, so parallel spawns see the updated count.
- **Amplifier (`~/.carol/amplifier/local-runner.mjs`):**
  - `saw find audit` returned zero matches; Amplifier has no audit gate.

### 3. Existing Tests and Contract Docs

- `~/.carol/opencode/plugins/carol/tests/sprint-gate.test.js:30-40,81-100`: tests single-audit enforcement under `no gate` and `/audit`, and confirms MACHINIST is ungated.
- `~/.carol/CAROL.md:103-106`: states Auditor runs once per sprint under `no gate` and hooks deny a second call in one sprint.
- `~/.carol/CAROL.md:254-256`: states fresh spawns are allowed for parallel fan-out up to 3, or `@Auditor` (once per sprint).
- `~/.carol/commands/audit.md:8` and `~/.carol/agents/auditor.md:13-17`: state Auditor runs wholesale in one invocation per sprint.

## Principles and Rationale

- **SSOT (`MANIFESTO.md`):** Keep all audit-limit rules, command patterns, and denial strings in `~/.carol/claude/hooks/sprint-gate.mjs`. Every harness adapter (`agy-gate.mjs`, `register.js`, `opencode/plugins/carol/index.js`) calls the same exported functions.
- **Bounds (`MANIFESTO.md`):** Enforce explicit integer bounds: `DEFAULT_MAX_AUDITS_PER_SPRINT = 1` and `MAX_MULTI_REPO_AUDITS_PER_SPRINT = 3`. Never allow unbounded Auditor spawns, even when `/audit` is present.
- **Deterministic (`MANIFESTO.md`):** Record `AUDIT_EVENT` at pre-tool acceptance time across all three harnesses (matching `opencode/plugins/carol/index.js:229`), or count pre-tool reservations, so parallel tool calls in one turn obey the exact cap of 1 or 3.
- **Explicit (`MANIFESTO.md`):** Require explicit ARCHITECT instruction to unlock more than 1 Auditor. Without explicit multi-repo audit instruction, the cap remains 1 per sprint.
- **Always use worker:** Every harness already routes Auditor through its worker/subagent tool (`invoke_subagent` in `agy`, `Agent`/`Task` or `mcp__worker__run` in `claude`, `subagent` in `opencode`). No harness grants an inline-audit bypass.

### Considered and Rejected

- **Adding `auditor` to `REUSABLE_ROLES` (`sprint-gate.mjs:8`):** Rejected. `REUSABLE_ROLES` enforces warm session reuse (`SUBAGENT_REUSE_GATE`), which contradicts independent clean-context per-repo auditing (`CAROL.md:103`, `commands/audit.md:8`).
- **Removing the Auditor cap whenever `/audit` appears:** Rejected. Breaks ARCHITECT's explicit constraint ("up to 3 max" and "by default it's still 1 auditor per sprint").

## Scaffold

Proposed SSOT constants and gate logic for `~/.carol/claude/hooks/sprint-gate.mjs`:

```js
export const DEFAULT_MAX_AUDITS_PER_SPRINT = 1
export const MAX_MULTI_REPO_AUDITS_PER_SPRINT = 3

export const AUDIT_COMMAND_PATTERN = /(?:^|\n)\s*(?:[-*]\s*)?(?:\[\s*\]\s*)?\/audit(?:\s|$)/i
export const MULTI_REPO_AUDIT_PATTERN = /\b(?:per\s+repo|each\s+repo|individual\s+auditor|multi[- ]?repo|parallel\s+auditor)\b/i

export const AUDIT_CAP_GATE = 'At most 3 independent Auditor workers run in one sprint, even with multi-repo instruction (CAROL.md Roles). Do not retry.'

export function getAuditLimit({ isAuditInstructed, isMultiRepoAuditInstructed }) {
  if (isAuditInstructed && isMultiRepoAuditInstructed) return MAX_MULTI_REPO_AUDITS_PER_SPRINT
  return DEFAULT_MAX_AUDITS_PER_SPRINT
}

export function getAuditDenial({ events, isNoGateArmed, isAuditInstructed, isMultiRepoAuditInstructed = false }) {
  if (!isAuditInstructed && !isNoGateArmed) return AUDIT_INSTRUCTION_GATE
  const auditCount = events.filter((event) => event === AUDIT_EVENT).length
  const limit = getAuditLimit({ isAuditInstructed, isMultiRepoAuditInstructed })
  if (auditCount >= limit) return limit > DEFAULT_MAX_AUDITS_PER_SPRINT ? AUDIT_CAP_GATE : AUDIT_ONCE_GATE
  return undefined
}
```

Harness adapter changes (same contract in `agy-gate.mjs`, `claude/hooks/register.js`, and `opencode/plugins/carol/index.js`):

1. Store `isMultiRepoAuditInstructed = MULTI_REPO_AUDIT_PATTERN.test(text)` alongside `isAuditInstructed = AUDIT_COMMAND_PATTERN.test(text)` on each new user prompt.
2. Pass `isMultiRepoAuditInstructed` into `getAuditDenial(...)`.
3. Record `addSprintEvent(..., AUDIT_EVENT)` at pre-tool approval time in `agy-gate.mjs` and `claude/hooks/register.js` (matching `opencode/plugins/carol/index.js:229`) so a parallel batch of 3 Auditor workers increments the count deterministically (`0 -> 1 -> 2 -> 3`, denying the 4th).

## BLESSED Compliance Checklist

- [x] Bounds — explicit `DEFAULT_MAX_AUDITS_PER_SPRINT = 1` and `MAX_MULTI_REPO_AUDITS_PER_SPRINT = 3` constants.
- [x] Lean — reuses existing `events` array and `AUDIT_EVENT` entries; adds one boolean prompt flag.
- [x] Explicit — default remains 1 per sprint; multi-repo fan-out requires explicit ARCHITECT instruction.
- [x] SSOT — all patterns, limits, and denial messages live in `claude/hooks/sprint-gate.mjs`.
- [x] Stateless — `getAuditLimit` and `getAuditDenial` are pure functions over passed state.
- [x] Encapsulation — harness adapters read prompt state and call `sprint-gate.mjs`; no adapter duplicates limit math.
- [x] Deterministic — pre-tool `AUDIT_EVENT` recording removes the parallel-spawn race in `agy` and `claude`.

## Open Questions

1. **Multi-repo unlock trigger syntax** (ARCHITECT to settle):
   - **Option A (Recommended — Explicit + Lean):** Match `/audit` (including checklist lines like `[] /audit`) plus a multi-repo phrase pattern (`per repo`, `each repo`, `individual auditor`, `multi-repo`, `parallel auditor`) to raise the cap from 1 to 3.
   - **Option B:** Add an explicit slash flag such as `/audit --multi` or `/audit --per-repo` (or `/audit 3`) so only structured syntax raises the cap from 1 to 3.
   - **Option C:** Allow any explicit `/audit` prompt to unlock up to 3 Auditors when ARCHITECT names multiple repos, and keep `no gate` capped at 1.
2. **Stale `AUDIT_EVENT` reset across unlogged multi-turn work** (ARCHITECT to settle):
   - In `sprint-gate.mjs:45-47`, `events` resets only when `carol/SPRINT-LOG.md` `mtimeMs` changes. If a previous session or earlier prompt logged an `AUDIT_EVENT` before `/log`, a fresh `/audit` prompt can hit `AUDIT_ONCE_GATE`.
   - **Option A (Recommended — Explicit):** Keep `carol/SPRINT-LOG.md` `mtimeMs` as the sprint boundary, and let an explicit new `/audit` prompt reset the audit count only when `auditCount < limit` (no silent reset of past sprint audits).
   - **Option B:** Let an explicit `/audit` prompt clear prior `AUDIT_EVENT` entries for the current turn's audit pass, still capped at 1 (default) or 3 (multi-repo).
3. **Pre-tool vs. post-tool rollback on failed Auditor spawn** (MACHINIST / ARCHITECT to settle):
   - Recording `AUDIT_EVENT` at pre-tool time prevents parallel batches from bypassing the cap of 3. If a spawn fails with a tool error, should `PostToolUse` / `outcome.isError` pop one `AUDIT_EVENT`, or leave the event recorded?
   - **Option A (Recommended — Deterministic):** Pop one `AUDIT_EVENT` on `outcome.isError === true` so a transient tool failure does not consume a slot.
   - **Option B:** Keep the recorded event and require a fresh `/audit` prompt on failure.
4. **Denial message text for `AUDIT_CAP_GATE`** (ARCHITECT to settle):
   - Confirm exact wording for the 4th-Auditor denial message (drafted in `Scaffold` above).

## Handoff Notes

- **Target role:** MACHINIST (`~/.carol/`). Follow the `carol-update-protocol` skill for cross-harness parity and zero-redundancy checks.
- **Files to update:**
  1. `~/.carol/claude/hooks/sprint-gate.mjs` (SSOT patterns, constants, `getAuditLimit`, `getAuditDenial`, `AUDIT_CAP_GATE`).
  2. `~/.carol/claude/hooks/register.js` (prompt flag, `getDelegationDenial` arg, pre-tool `AUDIT_EVENT` recording on both `Agent`/`Task` and `mcp__worker__run`).
  3. `~/.carol/agy/hooks/agy-gate.mjs` (prompt flag, `getDelegationDenial` arg, pre-tool `AUDIT_EVENT` recording on `invoke_subagent`).
  4. `~/.carol/opencode/plugins/carol/index.js` (prompt flag, `getAuditDenial` arg).
  5. `~/.carol/opencode/plugins/carol/tests/sprint-gate.test.js` (unit + integration tests covering: default cap = 1, checklist `[] /audit` detection, multi-repo cap = 3, 4th Auditor denied, parallel batch of 3 allowed).
  6. `~/.carol/CAROL.md` (lines `103-106` and `254-256`), `~/.carol/commands/audit.md` (line `8`), `~/.carol/agents/auditor.md` (lines `13-17`), and synced skill mirrors under `~/.gemini/config/` if applicable.
- **Verification:** Run `bun test` on `~/.carol/opencode/plugins/carol/tests/sprint-gate.test.js` after implementation.
- **Current sprint status in `jam`:** Unblocked once MACHINIST updates the hooks; CONDUCTOR is paused before `/audit` across `jam`, `end`, and `caroline`.
