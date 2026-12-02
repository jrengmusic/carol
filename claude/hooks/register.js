import { atom, read, update } from 'claude-code'
import {
  getExcerptBlocks,
  getGuardedCommand,
  getReadDenial,
  getReportDenial,
  getRunDenial,
  getShellDenial,
  getToolDenial,
  isApplyAgent,
  isExcerptAgent,
} from './saw-gate.mjs'
import { extractLatestSprintEntry, formatSprintLogContext } from './sprint-log.mjs'

const DEFAULT_ROLE = 'CONDUCTOR'
const MACHINIST_ROLE = 'MACHINIST'
const ENGINEER_AGENT = 'engineer'
const READ_ONLY_GIT_AGENT = 'pathfinder'
const SPECIALIST_AGENTS = ['engineer', 'pathfinder', 'librarian', 'auditor']
const WORKER_BACKEND_NATIVE = 'native'
const WORKER_BACKEND_AGY = 'agy'
const WORKER_MCP_TOOL = 'mcp__worker__run'
const DOXYGEN_TASK_PATTERN = /doxygen/i
const ROLE_FILE = '/.carol-role'
const AGENTS_DIRECTORY = '/agents/'
const SPRINT_LOG = 'carol/SPRINT-LOG.md'
const CONTRACT_DOCUMENTS = ['MANIFESTO', 'CODING', 'NAMES']
const QUESTION_TOOL = 'AskUserQuestion'

const NO_GATE_PATTERN = /no[ -]?gate/i
const GIT_INSTRUCTION_PATTERN = /\b(git|commit|push)\b/i
const WORKERS_COMMAND_PATTERN = /^\s*\/workers\s+(agy|native)\b/i

const COMMAND_START = '(?:^|(?<=[;&|\\n(`]|\\$\\(|-exec(?:dir)?))\\s*'
const COMMAND_PREFIX = '(?:(?:\\w+=\\S*|sudo|exec|time|nohup|command|env|xargs(?:\\s+-\\S+)*)\\s+)*'
const COMMAND_HEAD = COMMAND_START + COMMAND_PREFIX + '(?:\\S*/)?'
const GIT_OPTIONS = '(?:\\s+(?:-C\\s+\\S+|-c\\s+\\S+|--[a-z-]+(?:=\\S+)?))*\\s+'
const GIT_SUFFIX = '(?:[\\s;&|)]|$)'
const GIT_COMMAND_PATTERN = new RegExp(COMMAND_HEAD + 'git(?:\\s|$)', 'g')
const GIT_READ_ONLY_PATTERN = new RegExp(COMMAND_HEAD + 'git' + GIT_OPTIONS + '(?:status|log|diff|show)' + GIT_SUFFIX, 'g')
const GIT_SYNC_PATTERN = new RegExp(COMMAND_HEAD + 'git' + GIT_OPTIONS + '(?:push|pull)' + GIT_SUFFIX, 'g')
const CONTRACT_DOCUMENT_PATTERN = new RegExp('[\\\\/]\\.carol[\\\\/](' + CONTRACT_DOCUMENTS.join('|') + ')\\.md$')

const GIT_GATE = "This git command needs ARCHITECT's instruction, and ARCHITECT's last prompt names no git command (CAROL.md Git). Read-only git is allowed in the main session and in Pathfinder, never in another subagent and never in a Pathfinder whose task description names doxygen, and the MACHINIST main session also runs push and pull. Do not retry. Read the working tree with the Read tool, or report what you need."
const SAW_MCP_TOOL = 'mcp__saw__run'
const SAW_MCP_TOOLS = [SAW_MCP_TOOL]
const SCOUT_MCP_PATTERN = /^mcp__scout__/
const WHATDBG_MCP_PATTERN = /^mcp__whatdbg__/
const SCOUT_GATE = 'scout MCP is restricted to Instrumentalist (caroline --mcp profileManifest) only (CAROL.md Profiling). Write the manifest and invoke mcp__caroline__run with profileManifest.'
const WHATDBG_GATE = 'whatdbg MCP is restricted to Instrumentalist (caroline --mcp traceProgram) only (CAROL.md Debugging). Invoke mcp__caroline__run with traceProgram.'
const EXCERPT_VERB = 'excerpt'
const CONTRACT_GATE = 'Before a question to ARCHITECT, read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again, in full, with the Read tool (conductor.md Options & Recommendations). Then filter each option against them. Delete each option that breaks CONTRACT: a revert to a past state, a patch that violates CONTRACT, and a question about a name (NAMES.md Rule -1). One option remains: execute it, because it is not a question. No option remains: research until one compliant solution exists. Ask only when two or more compliant options remain.'
const BACKGROUND_GATE = 'A subagent runs no background command (CAROL.md Subagent Return Format: the report is the final output). Run this command in the foreground, wait for it to finish, and put its result in your report.'
const STEP_GATE = 'No gate until /log: this run ends at the sprint log. A text-only end of turn is a report, not the endpoint. Per CAROL.md Step Gate, a stop before the log is evidence that CONTRACT was not read at that point. Read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again with the Read tool, then read the implicated code at file:line. Correct course with the CONTRACT clause that covers it, and do the next step. Stop only for the closed stop set in CAROL.md Step Gate. If a subagent is still running, end the turn and wait for it.'
const READ_DIRECTIVE = "If your reasoning still leaves an open end to fill in, read again thoroughly with the Read tool. Find the answer as a citable fact from the codebase, checked against ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md, and from the agreed rulings in the RFC and the PLAN. Above all, use ARCHITECT's explicit discussion recorded in the chat history. Never fill in a gap. Never leave an open end that reading can answer. Respond only with a citable fact."
const WORKERS_AGY_GATE = 'Subagent backend is set to agy (/workers agy). Delegate specialist roles via mcp__worker__run, not Agent/Task. Run /workers native to switch back.'
const WORKERS_NATIVE_GATE = 'Subagent backend is set to native. Delegate specialist roles via Agent, or run /workers agy to switch to headless agy workers.'
const MACHINIST_ENGINEER_GATE = 'MACHINIST never delegates to Engineer (CAROL.md Roles).'
const OPEN_END_PATTERN = /\b(?:not read yet|(?:still )?needs? to (?:be )?verif(?:y|ied)|not yet verified|(?:have|has|had)(?: not|n't) (?:read|seen|checked|verified)|unread|do not know)\b/i
const USER_ORIGIN_KINDS = ['composer', 'bridge']
const RUNTIME_REPORT_PATTERN = /Implementation complete\.\s*Waiting for ARCHITECT runtime report/i
const GOPLAN_COMMAND_PATTERN = /^\s*\/goplan\b/i
const COMPACT_INSTRUCTIONS = 'Preserve the active PLAN, implemented files, validation state, and pending ARCHITECT runtime test.'
const IDLE_STATE = 'idle'

const armedAtMs = atom({ plugin: 'carol', key: 'armedAtMs' }, 0)
const isNoGateArmed = atom({ plugin: 'carol', key: 'isNoGateArmed' }, false)
const isGitInstructed = atom({ plugin: 'carol', key: 'isGitInstructed' }, false)
const sessionAgentType = atom({ plugin: 'carol', key: 'sessionAgentType' }, '')
const contractReads = atom({ plugin: 'carol', key: 'contractReads' }, [])
const excerptReceipts = atom({ plugin: 'carol', key: 'excerptReceipts' }, {})
const workerBackend = atom({ plugin: 'carol', key: 'workerBackend' }, WORKER_BACKEND_NATIVE)
const isCompactPending = atom({ plugin: 'carol', key: 'isCompactPending' }, false)
const isCompactArmed = atom({ plugin: 'carol', key: 'isCompactArmed' }, false)
const isSprintLogInjected = atom({ plugin: 'carol', key: 'isSprintLogInjected' }, false)

function countMatches(pattern, text) {
  return (text.match(pattern) ?? []).length
}

async function getRole($) {
  const role = await $.env.get('CAROL_ROLE')
  if (role) return role
  const roleFile = (await $.env.get('CAROL_ROOT')) + ROLE_FILE
  const fileRole = (await $.fs.exists(roleFile)) ? (await $.fs.read(roleFile)).trim() : ''
  return fileRole || DEFAULT_ROLE
}

async function armNoGate($) {
  const armedAt = await $.clock.now()
  await update($, isNoGateArmed, () => true)
  await update($, armedAtMs, () => armedAt)
}

function getFeedbackText(outcome) {
  if (outcome.isError === true) return outcome.text ?? ''
  const { answers = {}, response = '' } = outcome.result ?? {}
  return [response, ...Object.values(answers)].join('\n')
}

async function isNoGateRun($) {
  return (await read($, isNoGateArmed)) && (await getRole($)) === DEFAULT_ROLE
}

async function isContractUnread($) {
  return (await getRole($)) === DEFAULT_ROLE && (await read($, contractReads)).length < CONTRACT_DOCUMENTS.length
}

async function addContractRead($, e, outcome) {
  const document = String(e.file_path ?? '').match(CONTRACT_DOCUMENT_PATTERN)?.[1]
  const isFullRead = e.offset === undefined && e.limit === undefined && outcome.isError !== true
  if (document !== undefined && isFullRead) await update($, contractReads, (reads) => (reads.includes(document) ? reads : [...reads, document]))
}

async function getExpectedModel($, agentType) {
  const definition = (await $.env.get('CAROL_ROOT')) + AGENTS_DIRECTORY + agentType + '.md'
  if (!(await $.fs.exists(definition))) return undefined
  const line = (await $.fs.read(definition)).split('\n').find((candidate) => candidate.startsWith('model:'))
  return line.replace(/^model:\s*/, '')
}

async function isSprintLogNewer($, sprintLog, sinceMs) {
  return (await $.fs.exists(sprintLog)) && (await $.fs.stat(sprintLog)).mtimeMs > sinceMs
}

async function getAgent($, agentId) {
  const agents = await $.agent.list()
  const { type = '', description = '' } = agents.find((agent) => agent.id === agentId) ?? {}
  return { type, description }
}

async function isPathfinderAgent($, agentId) {
  return agentId !== undefined && (await getAgent($, agentId)).type.toLowerCase() === READ_ONLY_GIT_AGENT
}

async function isReadOnlyGitAgent($, agentId) {
  const { type, description } = await getAgent($, agentId)
  return type.toLowerCase() === READ_ONLY_GIT_AGENT && !DOXYGEN_TASK_PATTERN.test(description)
}

async function canApply($, agentId) {
  if (agentId === undefined) return true
  const { type, description } = await getAgent($, agentId)
  return isApplyAgent(type, description)
}

async function addExcerptReceipts($, agentId, text) {
  if (!(await isPathfinderAgent($, agentId))) return
  await update($, excerptReceipts, (receipts) => ({ ...receipts, [agentId]: { ...receipts[agentId], ...getExcerptBlocks(text) } }))
}

function getRunOutput(outcome) {
  try {
    return JSON.parse(outcome.text ?? '').output ?? ''
  } catch {
    return ''
  }
}

async function getPermittedInvocations($, command, agentId) {
  const isMainSession = agentId === undefined
  const isReadOnlyPermitted = isMainSession || (await isReadOnlyGitAgent($, agentId))
  const isSyncPermitted = isMainSession && (await read($, sessionAgentType)) === MACHINIST_ROLE
  const readOnly = isReadOnlyPermitted ? countMatches(GIT_READ_ONLY_PATTERN, command) : 0
  return isSyncPermitted ? readOnly + countMatches(GIT_SYNC_PATTERN, command) : readOnly
}

async function getBashVerdict($, command, agentId, isBackground) {
  if (agentId !== undefined && isBackground) return { deny: BACKGROUND_GATE }
  const denial = getShellDenial(command, agentId !== undefined, await canApply($, agentId), SAW_MCP_TOOL)
  if (denial !== undefined) return { deny: denial }
  const invocations = countMatches(GIT_COMMAND_PATTERN, command)
  if (invocations === 0 || (await read($, isGitInstructed))) return undefined
  return invocations === (await getPermittedInvocations($, command, agentId)) ? undefined : { deny: GIT_GATE }
}

async function failClosed($, e, next) {
  if (next.called) return next(e)
  return { deny: 'CAROL gate failed (' + next.error.kind + '), so this call was not run.' }
}

async function getInitialSprintLogContext($, e) {
  if (e.agent_id !== undefined || (await read($, isSprintLogInjected))) return undefined
  await update($, isSprintLogInjected, () => true)
  if ((await getRole($)) !== DEFAULT_ROLE || !e.cwd) return undefined
  const sprintLog = e.cwd + '/' + SPRINT_LOG
  if (!(await $.fs.exists(sprintLog))) return undefined
  const entry = extractLatestSprintEntry(await $.fs.read(sprintLog))
  return entry === undefined ? undefined : formatSprintLogContext(entry)
}

export function register(on) {
  on('classic.UserPromptSubmit', async ($, e, next) => {
    await update($, sessionAgentType, () => e.agent_type ?? '')
    const sprintLogContext = await getInitialSprintLogContext($, e)
    const result = await next(e)
    return sprintLogContext === undefined
      ? result
      : { ...result, additionalContext: [...(result.additionalContext ?? []), sprintLogContext] }
  })

  on('prompt.submit', async ($, e, next) => {
    if (USER_ORIGIN_KINDS.includes(e.origin.kind)) {
      if (NO_GATE_PATTERN.test(e.text)) await armNoGate($)
      await update($, isGitInstructed, () => GIT_INSTRUCTION_PATTERN.test(e.text))
      const workersMatch = e.text.match(WORKERS_COMMAND_PATTERN)
      if (workersMatch) await update($, workerBackend, () => workersMatch[1].toLowerCase())
      if (GOPLAN_COMMAND_PATTERN.test(e.text)) await update($, isCompactArmed, () => true)
      await update($, isCompactPending, () => false)
    }
    return next(e)
  })

  on('classic.Stop', async ($, e, next) => {
    const sprintLog = e.cwd + '/' + SPRINT_LOG
    const wasNoGate = await isNoGateRun($)
    if (wasNoGate) {
      if (await isSprintLogNewer($, sprintLog, await read($, armedAtMs))) {
        await update($, isNoGateArmed, () => false)
      } else if (e.stop_hook_active !== true) {
        return { block: STEP_GATE }
      }
    }
    if (OPEN_END_PATTERN.test(e.last_assistant_message ?? '') && e.stop_hook_active !== true) {
      return { block: READ_DIRECTIVE }
    }
    if (!wasNoGate && (await read($, isCompactArmed)) && (await getRole($)) === DEFAULT_ROLE && RUNTIME_REPORT_PATTERN.test(e.last_assistant_message ?? '')) {
      await update($, isCompactArmed, () => false)
      await update($, isCompactPending, () => true)
    }
    return next(e)
  })

  on('session.state', async ($, e, next) => {
    const result = await next(e)
    if (e.status === IDLE_STATE && (await read($, isCompactPending))) {
      await update($, isCompactPending, () => false)
      await $.session.compact({ instructions: COMPACT_INSTRUCTIONS }).catch(() => {})
    }
    return result
  })

  on('tool.call', { tool: ['AskUserQuestion', 'EnterPlanMode', 'ExitPlanMode'] }, async ($, e, next) => {
    if (await isNoGateRun($)) return { deny: STEP_GATE }
    if (e.tool === QUESTION_TOOL && (await isContractUnread($))) return { deny: CONTRACT_GATE }
    const outcome = await next(e)
    if (e.tool === QUESTION_TOOL) await update($, contractReads, () => [])
    if (NO_GATE_PATTERN.test(getFeedbackText(outcome))) await armNoGate($)
    return outcome
  }).catch(failClosed)

  on('tool.call', { tool: 'Read' }, async ($, e, next) => {
    const denial = getReadDenial(e.file_path)
    if (denial !== undefined) return { deny: denial }
    const outcome = await next(e)
    await addContractRead($, e, outcome)
    return outcome
  }).catch(failClosed)

  on('tool.call', { tool: ['Agent', 'Task'] }, async ($, e, next) => {
    const agentType = String(e.subagent_type ?? '').toLowerCase()
    if ((await read($, workerBackend)) === WORKER_BACKEND_AGY && SPECIALIST_AGENTS.includes(agentType)) {
      return { deny: WORKERS_AGY_GATE }
    }
    const expected = await getExpectedModel($, agentType)
    const passed = e.model ?? ''
    if (expected !== undefined && passed !== expected) {
      return { deny: 'Agent call needs model "' + expected + '", the model: value in ' + agentType + ".md. Pass model \"" + expected + "\" on every Agent call. Per CAROL.md Subagent Model, a tier change is ARCHITECT's edit to the definition." }
    }
    return next(e)
  }).catch(failClosed)

  on('tool.call', { tool: WORKER_MCP_TOOL }, async ($, e, next) => {
    if ((await read($, workerBackend)) !== WORKER_BACKEND_AGY) {
      return { deny: WORKERS_NATIVE_GATE }
    }
    const targetRole = String(e.role ?? '').toLowerCase()
    if ((await getRole($)) === MACHINIST_ROLE && targetRole === ENGINEER_AGENT) {
      return { deny: MACHINIST_ENGINEER_GATE }
    }
    return next(e)
  }).catch(failClosed)

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const verdict = await getBashVerdict($, e.command, e.agentId, e.run_in_background === true)
    if (verdict !== undefined) return verdict
    return next({ ...e, command: getGuardedCommand(e.command, e.agentId !== undefined) })
  }).catch(failClosed)

  on('tool.call', { tool: 'Monitor' }, async ($, e, next) => {
    if (e.agentId !== undefined) return { deny: BACKGROUND_GATE }
    return (await getBashVerdict($, e.command ?? '', undefined, false)) ?? next(e)
  }).catch(failClosed)

  on('tool.call', async ($, e, next) => {
    if (SCOUT_MCP_PATTERN.test(e.tool ?? '')) return { deny: SCOUT_GATE }
    if (WHATDBG_MCP_PATTERN.test(e.tool ?? '')) return { deny: WHATDBG_GATE }
    return next(e)
  }).catch(failClosed)
  on('tool.call', { tool: 'Edit' }, async () => ({ deny: getToolDenial('Edit', SAW_MCP_TOOL) })).catch(failClosed)
  on('tool.call', { tool: 'Write' }, async () => ({ deny: getToolDenial('Write', SAW_MCP_TOOL) })).catch(failClosed)
  on('tool.call', { tool: 'Grep' }, async () => ({ deny: getToolDenial('grep', SAW_MCP_TOOL) })).catch(failClosed)

  on('tool.call', { tool: SAW_MCP_TOOLS }, async ($, e, next) => {
    const denial = getRunDenial(e.arguments ?? [], e.agentId !== undefined, await canApply($, e.agentId))
    if (denial !== undefined) return { deny: denial }
    const outcome = await next(e)
    if (e.agentId !== undefined && e.arguments?.[0] === EXCERPT_VERB) await addExcerptReceipts($, e.agentId, getRunOutput(outcome))
    return outcome
  }).catch(failClosed)

  on('classic.SubagentStop', async ($, e, next) => {
    const receipts = (await read($, excerptReceipts))[e.agent_id] ?? {}
    const isChecked = isExcerptAgent(e.agent_type ?? '') && e.stop_hook_active !== true
    const denial = isChecked ? getReportDenial(e.last_assistant_message ?? '', (header) => receipts[header]) : undefined
    return denial === undefined ? next(e) : { block: denial }
  })
}
