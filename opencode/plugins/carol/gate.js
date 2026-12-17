import {
  getReadDenial,
  getRunDenial,
  getShellDenial as getSawShellDenial,
  getToolDenial,
} from '../../../claude/hooks/saw-gate.mjs'
import { GIT_INSTRUCTION_PATTERN, getShellGitDenial } from '../../../claude/hooks/sprint-gate.mjs'
export const DEFAULT_ROLE = 'CONDUCTOR'
export const MACHINIST_ROLE = 'MACHINIST'
export const SPRINT_LOG = 'carol/SPRINT-LOG.md'
const CONTRACT_DOCUMENTS = ['MANIFESTO', 'CODING', 'NAMES']
const CONTRACT_DOCUMENT_PATTERN = new RegExp('[\\\\/]\\.carol[\\\\/](' + CONTRACT_DOCUMENTS.join('|') + ')\\.md$')

export const NO_GATE_PATTERN = /no[ -]?gate/i
export { GIT_INSTRUCTION_PATTERN }
export const RUNTIME_REPORT_PATTERN = /Implementation complete\.\s*Waiting for ARCHITECT runtime report/i
export const GOPLAN_COMMAND_PATTERN = /^\s*\/goplan\b/i

export const CONTRACT_GATE = 'Before a question to ARCHITECT, read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again, in full, with the read tool or saw page --no-limit (conductor.md Options & Recommendations). Then filter each option against them. Delete each option that breaks CONTRACT: a revert to a past state, a patch that violates CONTRACT, and a question about a name (NAMES.md Rule -1). One option remains: execute it, because it is not a question. No option remains: research until one compliant solution exists. Ask only when two or more compliant options remain.'
const BACKGROUND_GATE = 'A subagent runs no background command (CAROL.md Subagent Return Format: the report is the final output). Run this command in the foreground, wait for it to finish, and put its result in your report.'
export const SCOUT_GATE = 'scout MCP is restricted to Instrumentalist (caroline --mcp profileManifest) only (CAROL.md Profiling). Write the manifest and invoke caroline_run with profileManifest.'
export const WHATDBG_GATE = 'whatdbg MCP is restricted to Instrumentalist (caroline --mcp traceProgram) only (CAROL.md Debugging). Invoke caroline_run with traceProgram.'
export const STEP_GATE = 'No gate until /log: this run ends at the sprint log. A text-only end of turn is a report, not the endpoint. Per CAROL.md Step Gate, a stop before the log is evidence that CONTRACT was not read at that point. Read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again with the Read tool, then read the implicated code at file:line. Correct course with the CONTRACT clause that covers it, and do the next step. Stop only for the closed stop set in CAROL.md Step Gate. If a subagent is still running, end the turn and wait for it.'

export const SAW_TOOL = 'saw_run'
export const SCOUT_TOOL_PATTERN = /^scout_/
export const WHATDBG_TOOL_PATTERN = /^whatdbg_/
const DENIED_TOOL_ROWS = { edit: 'Edit', patch: 'Edit', grep: 'grep', write: 'Write' }

export const DENIED_TOOLS = Object.fromEntries(Object.entries(DENIED_TOOL_ROWS).map(([tool, row]) => [tool, getToolDenial(row, SAW_TOOL)]))
export const SAW_TOOLS = Object.keys(DENIED_TOOLS)

export function getShellDenial({ command, isSubagent, isBackground, canApply }) {
  if (isSubagent && isBackground) return BACKGROUND_GATE
  return getSawShellDenial(command, isSubagent, canApply, SAW_TOOL) ?? getShellGitDenial(command)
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
