import {
  getReadDenial,
  getRunDenial,
  getShellDenial as getSawShellDenial,
  getToolDenial,
} from '../../../claude/hooks/saw-gate.mjs'
import { ANSWER_SHAPE_DIRECTIVE, ANSWER_SHAPE_PATTERN } from '../../../claude/hooks/sprint-gate.mjs'
export const DEFAULT_ROLE = 'CONDUCTOR'
export const MACHINIST_ROLE = 'MACHINIST'
export const SPRINT_LOG = 'carol/SPRINT-LOG.md'
const CONTRACT_DOCUMENTS = ['MANIFESTO', 'CODING', 'NAMES']
const CONTRACT_DOCUMENT_PATTERN = new RegExp('[\\\\/]\\.carol[\\\\/](' + CONTRACT_DOCUMENTS.join('|') + ')\\.md$')

export const NO_GATE_PATTERN = /no[ -]?gate/i
export const GIT_INSTRUCTION_PATTERN = /\b(git|commit|push)\b/i
export const RUNTIME_REPORT_PATTERN = /Implementation complete\.\s*Waiting for ARCHITECT runtime report/i
export const GOPLAN_COMMAND_PATTERN = /^\s*\/goplan\b/i

const COMMAND_START = '(?:^|(?<=[;&|\\n(`]|\\$\\(|-exec(?:dir)?))\\s*'
const COMMAND_PREFIX = '(?:(?:\\w+=\\S*|sudo|exec|time|nohup|command|env|xargs(?:\\s+-\\S+)*)\\s+)*'
const COMMAND_HEAD = COMMAND_START + COMMAND_PREFIX + '(?:\\S*/)?'
const GIT_OPTIONS = '(?:\\s+(?:-C\\s+\\S+|-c\\s+\\S+|--[a-z-]+(?:=\\S+)?))*\\s+'
const GIT_SUFFIX = '(?:[\\s;&|)]|$)'
const GIT_COMMAND_PATTERN = new RegExp(COMMAND_HEAD + 'git(?:\\s|$)', 'g')
const GIT_READ_ONLY_PATTERN = new RegExp(COMMAND_HEAD + 'git' + GIT_OPTIONS + '(?:status|log|diff|show)' + GIT_SUFFIX, 'g')
const GIT_SYNC_PATTERN = new RegExp(COMMAND_HEAD + 'git' + GIT_OPTIONS + '(?:push|pull)' + GIT_SUFFIX, 'g')

const GIT_GATE = "This git command needs ARCHITECT's instruction, and ARCHITECT's last prompt names no git command (CAROL.md Git). Read-only git is allowed in the main session and via Instrumentalist (caroline --mcp evidenceCommand), never in specialist subagents, and the MACHINIST main session also runs push and pull. Do not retry. Read the working tree with the read tool, or report what you need."
export const CONTRACT_GATE = 'Before a question to ARCHITECT, read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again, in full, with the read tool (conductor.md Options & Recommendations). Then filter each option against them. Delete each option that breaks CONTRACT: a revert to a past state, a patch that violates CONTRACT, and a question about a name (NAMES.md Rule -1). One option remains: execute it, because it is not a question. No option remains: research until one compliant solution exists. Ask only when two or more compliant options remain.'
const BACKGROUND_GATE = 'A subagent runs no background command (CAROL.md Subagent Return Format: the report is the final output). Run this command in the foreground, wait for it to finish, and put its result in your report.'
export const SCOUT_GATE = 'scout MCP is restricted to Instrumentalist (caroline --mcp profileManifest) only (CAROL.md Profiling). Write the manifest and invoke caroline_run with profileManifest.'
export const WHATDBG_GATE = 'whatdbg MCP is restricted to Instrumentalist (caroline --mcp traceProgram) only (CAROL.md Debugging). Invoke caroline_run with traceProgram.'
export const STEP_GATE = 'No gate until /log: this run ends at the sprint log. A text-only end of turn is a report, not the endpoint. Per CAROL.md Step Gate, a stop before the log is evidence that CONTRACT was not read at that point. Read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again with the Read tool, then read the implicated code at file:line. Correct course with the CONTRACT clause that covers it, and do the next step. Stop only for the closed stop set in CAROL.md Step Gate. If a subagent is still running, end the turn and wait for it.'
const READ_DIRECTIVE = "If your reasoning still leaves an open end to fill in, read again thoroughly with the Read tool. Find the answer as a citable fact from the codebase, checked against ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md, and from the agreed rulings in the RFC and the PLAN. Above all, use ARCHITECT's explicit discussion recorded in the chat history. Never fill in a gap. Never leave an open end that reading can answer. Respond only with a citable fact."
const OPEN_END_PATTERN = /\b(?:not (?:yet )?(?:read|seen|checked|verified)|(?:still )?needs? to (?:be )?verif(?:y|ied)|(?:have|has|had)(?: not|n['’]t) (?:read|seen|checked|verified)|unread|(?:(?:do|did|does|could|would)(?: not|n['’]t)|can(?: not|not|['’]t)) (?:know|read|check|find|identify|verify|determine|prove|confirm|give you)|not found|not identified)\b/i

export const SAW_TOOL = 'saw_run'
export const SCOUT_TOOL_PATTERN = /^scout_/
export const WHATDBG_TOOL_PATTERN = /^whatdbg_/
const DENIED_TOOL_ROWS = { edit: 'Edit', patch: 'Edit', grep: 'grep', write: 'Write' }

export const DENIED_TOOLS = Object.fromEntries(Object.entries(DENIED_TOOL_ROWS).map(([tool, row]) => [tool, getToolDenial(row, SAW_TOOL)]))
export const SAW_TOOLS = Object.keys(DENIED_TOOLS)

function countMatches(pattern, text) {
  return (text.match(pattern) ?? []).length
}

function getPermittedInvocations(command, isSubagent, isMachinistSession) {
  const isSyncPermitted = !isSubagent && isMachinistSession
  const readOnly = !isSubagent ? countMatches(GIT_READ_ONLY_PATTERN, command) : 0
  return isSyncPermitted ? readOnly + countMatches(GIT_SYNC_PATTERN, command) : readOnly
}

export function getShellDenial({ command, isSubagent, isBackground, canApply, isGitInstructed, isMachinistSession }) {
  if (isSubagent && isBackground) return BACKGROUND_GATE
  const denial = getSawShellDenial(command, isSubagent, canApply, SAW_TOOL)
  if (denial !== undefined) return denial
  const invocations = countMatches(GIT_COMMAND_PATTERN, command)
  if (invocations === 0 || isGitInstructed) return undefined
  return invocations === getPermittedInvocations(command, isSubagent, isMachinistSession) ? undefined : GIT_GATE
}

export { getReadDenial, getRunDenial }

export function isFullRead(input) {
  return input?.offset === undefined && input?.limit === undefined
}

export function getContractDocument(input) {
  return isFullRead(input) ? String(input?.path ?? '').match(CONTRACT_DOCUMENT_PATTERN)?.[1] : undefined
}

export function isContractUnread(contractReads) {
  return contractReads.size < CONTRACT_DOCUMENTS.length
}

export function getModelDenial(agentID, expected, passed) {
  if (passed === '' || passed === expected) return undefined
  return 'Agent call needs model "' + expected + '", the model of the ' + agentID + ' agent definition. Omit model, or pass "' + expected + '". Per CAROL.md Subagent Model, a tier change is ARCHITECT\'s edit to the definition.'
}

export function getStopBlock({ isNoGateRun, isSprintLogNewer, isStopHookActive, lastAssistantMessage }) {
  if (isNoGateRun && !isSprintLogNewer && !isStopHookActive) return STEP_GATE
  if (OPEN_END_PATTERN.test(lastAssistantMessage)) return READ_DIRECTIVE
  if (ANSWER_SHAPE_PATTERN.test(lastAssistantMessage)) return ANSWER_SHAPE_DIRECTIVE
  return undefined
}
