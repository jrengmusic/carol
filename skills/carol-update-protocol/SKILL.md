---
name: carol-update-protocol
description: Mandatory coherence, zero-redundancy, cross-harness parity, and ASD-STE100 audit protocol for MACHINIST whenever updating or auditing the CAROL framework (~/.carol/).
---

# CAROL Update Protocol

Load this skill before every edit or audit inside `~/.carol/`.

Every CAROL change must stay clear, concise, comprehensive, coherent, and compliant with ASD-STE100.

## 1. SSOT Placement (Zero Redundancy)

Put each rule in one canonical layer. Cite the owner instead of repeating text.

| Layer | File | Owns |
| :--- | :--- | :--- |
| Doctrine | `CAROL.md` | Roles, gates, scope, build, git, and writing standard. |
| Role contract | `agents/*.md` | Role-specific behavior and boundaries. |
| Procedure | `skills/*/SKILL.md` | Ordered workflows, tool schemas, and templates. |
| Enforcement | `claude/hooks/saw-gate.mjs`, `claude/hooks/sprint-gate.mjs` | Shared deterministic gate logic for all harnesses. |
| Harness glue | `claude/hooks/register.js`, `agy/hooks/agy-gate.mjs`, `opencode/plugins/carol/`, `amp/plugins/carol/` | Thin harness adapters only. |

Never hardcode mutable model filenames or paths in `CAROL.md` or skills. Cite `~/.config/caroline/models.md` and `presets.md` as SSOT.

## 2. Contradiction and Deadlock Check

Before you write any edit, audit all touched clauses and hooks against existing rules:

1. Search `~/.carol/` for every reference to the changed concept, preset, tool, or gate.
2. Remove stale or conflicting text in the same edit.
3. Check every new hook gate against active gates: `CONTRACT_GATE`, `CONTRACT_LOAD_GATE`, `PLAN_CONTRACT_GATE`, `PLAN_DISCOVERY_GATE`, `PLAN_INVENTORY_GATE`, `PLAN_AUDIT_PROMPT_GATE`, `PLAN_SEARCH_GATE`, `PLAN_VERDICT_GATE`, `STEP_GATE`, `QUESTION_STOP_GATE`, `QUESTION_SOURCE_GATE`, `SPRINT_LOG_GATE`, `LING_SEARCH_GATE`, `FRAMEWORK_MANIFEST_GATE`, `APPLY_GATE`, `BUILD_SLOT_GATE`, `AUDIT_ONCE_GATE`, `AUDIT_CAP_GATE`, and `AUDIT_SCOPE_GATE`.
4. Confirm no gate blocks another gate's required action (for example, the first-load reads of `MANIFESTO.md`, `CODING.md`, and `NAMES.md` in agy).

## 3. Cross-Harness Parity

1. Put shared gate logic in `claude/hooks/saw-gate.mjs` or `claude/hooks/sprint-gate.mjs`.
2. Read `HARNESS_IDS` in `bin/carol`. It is the only harness list. Verify that every harness in it invokes the shared function identically.
3. Check every role, command, or gate change against the glue of each harness in that list.
4. Run `bash ~/.carol/agy/install.sh` after any edit to `CAROL.md`, `agents/*.md`, `skills/`, or `agy/`. The install splits `CAROL.md` into two rule files, `AGENTS.md` and `AGENTS-2.md`. It fails when one part is over 24,000 bytes.
5. Run `bash ~/.carol/amp/install.sh` after any edit to `amp/install.sh` or `amp/mcp.json`. Amp reads its plugin, `agents/`, and `commands/` from `~/.carol/` directly.

## 4. ASD-STE100 Writing Standard

Check every edited doc, skill, and gate denial string against ASD-STE100 (`output-styles.md`):

- One fact or one instruction per sentence.
- Active voice and present tense.
- 20 words or fewer per sentence.
- Plain, consistent vocabulary with no synonyms for the same concept.
- Ordered steps for procedures.

## 5. Mandatory Verification

Run all four checks before you report done:

1. Syntax check all hook files:
   `cd ~/.carol && for f in claude/hooks/sprint-gate.mjs claude/hooks/saw-gate.mjs claude/hooks/register.js agy/hooks/agy-gate.mjs opencode/plugins/carol/gate.js opencode/plugins/carol/index.js; do bun build --no-bundle "$f" > /dev/null || echo "FAIL $f"; done`
2. Run the hook test suites and add tests for every new gate:
   `bun test ~/.carol/opencode/plugins/carol/tests/ ~/.carol/amp/plugins/carol/tests/ ~/.carol/agy/hooks/tests/`
3. Run the Claude Code plugin suite from `~/.carol`:
   `claude plugin test claude`
4. Sync and validate the Antigravity plugin:
   `bash ~/.carol/agy/install.sh`

## 6. Harness Limits

Each harness loads `CAROL.md` whole only inside its limit. Run `saw count ~/.carol/CAROL.md` after each edit of the file.

| Harness | Limit | Source |
|---|---|---|
| Amp | 500 lines for a text file that a message names with `@` | Amp manual |
| Antigravity | 24,000 bytes for each rule file | `agy/install.sh` (`RULE_BYTE_LIMIT`) |
| Claude Code | 40,000 characters for each instruction file | Claude Code warning |

Keep `CAROL.md` under 500 lines and under 40,000 characters. Do not delete a rule to meet a limit. Merge the sentences that say one rule two times.
