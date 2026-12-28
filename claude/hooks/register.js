import { atom, read, update } from 'claude-code'
import {
  LING_MANIFEST,
  LING_TOOL_PATTERN,
  FRAMEWORK_MODULES_MANIFEST,
  getGuardedCommand,
  getLingFiles,
  getLingIndexPaths,
  getReadDenial,
  getReadToolDenial,
  getRunDenial,
  getShellDenial,
  getToolDenial,
  isApplyAgent,
  isLingIndexed,
} from './saw-gate.mjs'
import { extractLatestSprintEntry, formatSprintLogContext } from './sprint-log.mjs'
import {
  AUDIT_COMMAND_PATTERN,
  AUDIT_EVENT,
  BUILD_EVENT,
  BUILD_GRANT_PATTERN,
  CONTRACT_GATE,
  GO_COMMAND_PATTERN,
  GIT_INSTRUCTION_PATTERN,
  LOG_COMMAND_PATTERN,
  PLAN_AUDIT_EVENT,
  EMPTY_SPRINT,
  PLAN_COMMAND_PATTERN,
  STEP_GATE,
  STOP_COMMAND_PATTERN,
  getAbsolutePath,
  getAuditDenial,
  getAuditScopeDenial,
  getBriefPaths,
  getBriefReadDenial,
  getBuildDenial,
  getGitCallDenial,
  getShellGitDenial,
  getPlanContractDenial,
  getPlanReadDenial,
  getPlanStopBlock,
  getPlanVerdictBlock,
  getPlanWriteDenial,
  getRunTargets,
  getReadPaths,
  getQuestionSourceDenial,
  getQuestionStopBlock,
  getRoleReminder,
  isReminderDue,
  HEY_COMMAND_PATTERN,
  REMINDER_STEP_INTERVAL,
  getSkippedReadBlock,
  getSprintEvents,
  getSprintWith,
  getSprintWithout,
  getSprintWithoutLast,
  getSprintLogDenial,
  getSubagentReuseDenial,
  isDiscoveryCall,
  isQueryCall,
  isPlanWrite,
  isSlotBuild,
} from './sprint-gate.mjs'

const DEFAULT_ROLE = 'CONDUCTOR'
const MACHINIST_ROLE = 'MACHINIST'
const ENGINEER_AGENT = 'engineer'
const AUDITOR_AGENT = 'auditor'
const SPECIALIST_AGENTS = ['engineer', 'librarian', 'auditor']
const WORKER_BACKEND_NATIVE = 'native'
const WORKER_BACKEND_AGY = 'agy'
const WORKER_BACKEND_OPENCODE = 'opencode'
const HEADLESS_BACKENDS = [WORKER_BACKEND_AGY, WORKER_BACKEND_OPENCODE]
const WORKER_MCP_TOOL = 'mcp__worker__run'
const CAROLINE_RUN_TOOL = 'mcp__caroline__run'
const SEND_MESSAGE_TOOL = 'SendMessage'
const ROLE_FILE = '/.carol-role'
const AGENTS_DIRECTORY = '/agents/'
const SPRINT_LOG = 'carol/SPRINT-LOG.md'
const QUESTION_TOOL = 'AskUserQuestion'
const ENTER_PLAN_TOOL = 'EnterPlanMode'
const EXIT_PLAN_TOOL = 'ExitPlanMode'
const USER_SOURCE = 'user'
const FILE_KIND = 'file'

const NO_GATE_PATTERN = /no[ -]?gate/i
const WORKERS_COMMAND_PATTERN = /^\s*\/workers\s+(agy|opencode|native)\b/i
const SAW_MCP_TOOL = 'mcp__saw__run'
const SAW_MCP_TOOLS = [SAW_MCP_TOOL]
const SCOUT_MCP_PATTERN = /^mcp__scout__/
const WHATDBG_MCP_PATTERN = /^mcp__whatdbg__/
const SCOUT_GATE = 'scout MCP is restricted to Instrumentalist (caroline --mcp profileManifest) only (CAROL.md Profiling). Write the manifest and invoke mcp__caroline__run with profileManifest.'
const WHATDBG_GATE = 'whatdbg MCP is restricted to Instrumentalist (caroline --mcp traceProgram) only (CAROL.md Debugging). Invoke mcp__caroline__run with traceProgram.'
const BACKGROUND_GATE = 'A subagent runs no background command (CAROL.md Subagent Return Format: the report is the final output). Run this command in the foreground, wait for it to finish, and put its result in your report.'
const getHeadlessWorkerGate = (backend) => `Subagent backend is set to ${backend} (/workers ${backend}). Delegate specialist roles via mcp__worker__run with backend "${backend}", not Agent/Task. Run /workers native to switch back.`
const getBackendMismatchGate = (active, passed) => `Subagent backend is set to ${active} (/workers ${active}). Pass backend "${active}" to mcp__worker__run, or run /workers ${passed} to switch.`
const WORKERS_NATIVE_GATE = 'Subagent backend is set to native. Delegate specialist roles via Agent, or run /workers agy or /workers opencode to switch to headless workers.'
const MACHINIST_ENGINEER_GATE = 'MACHINIST never delegates to Engineer (CAROL.md Roles).'
const USER_ORIGIN_KINDS = ['composer', 'bridge']
const RUNTIME_REPORT_PATTERN = /Implementation complete\.\s*Waiting for ARCHITECT runtime report/i
const GOPLAN_COMMAND_PATTERN = /^\s*\/goplan\b/i
const TRUTH_COMMAND_PATTERN = /^\s*\/truth(?:\s|$)/i
const FRONTMATTER_PATTERN = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/
const TRUTH_COMMAND_FILE = '/commands/truth.md'
const CONTRACT_COMMAND_FILE = '/commands/contract.md'
const COMPACT_INSTRUCTIONS = 'Preserve the active PLAN, implemented files, validation state, and pending ARCHITECT runtime test. List as open work only what the active PLAN or the words of ARCHITECT name. Do not list a test, a build or a check that neither one names.'
const IDLE_STATE = 'idle'

const armedAtMs = atom({ plugin: 'carol', key: 'armedAtMs' }, 0)
const isNoGateArmed = atom({ plugin: 'carol', key: 'isNoGateArmed' }, false)
const isGitInstructed = atom({ plugin: 'carol', key: 'isGitInstructed' }, false)
const isBuildGranted = atom({ plugin: 'carol', key: 'isBuildGranted' }, false)
const stepCount = atom({ plugin: 'carol', key: 'stepCount' }, 0)
const sessionAgentType = atom({ plugin: 'carol', key: 'sessionAgentType' }, '')
const isContractChecked = atom({ plugin: 'carol', key: 'isContractChecked' }, false)
const workerBackend = atom({ plugin: 'carol', key: 'workerBackend' }, WORKER_BACKEND_NATIVE)
const isCompactPending = atom({ plugin: 'carol', key: 'isCompactPending' }, false)
const isCompactArmed = atom({ plugin: 'carol', key: 'isCompactArmed' }, false)
const isSprintLogInjected = atom({ plugin: 'carol', key: 'isSprintLogInjected' }, false)
const isPlanAuditPending = atom({ plugin: 'carol', key: 'isPlanAuditPending' }, false)
const isAuditInstructed = atom({ plugin: 'carol', key: 'isAuditInstructed' }, false)
const isPlanContractPending = atom({ plugin: 'carol', key: 'isPlanContractPending' }, false)
const sprint = atom({ plugin: 'carol', key: 'sprint' }, EMPTY_SPRINT)
const unreadBriefPaths = atom({ plugin: 'carol', key: 'unreadBriefPaths' }, [])
const liveSubagents = atom({ plugin: 'carol', key: 'liveSubagents' }, { logMs: 0, agents: [] })
const isDiscoveryReady = atom({ plugin: 'carol', key: 'isDiscoveryReady' }, false)
const searchedAgents = atom({ plugin: 'carol', key: 'searchedAgents' }, [])
const lingFilesByAgent = atom({ plugin: 'carol', key: 'lingFilesByAgent' }, {})

async function readLiveSubagents($) {
  const logMs = await getSprintLogMs($)
  const state = await read($, liveSubagents)
  return state.logMs === logMs ? state.agents : []
}

async function upsertLiveSubagent($, id, role, busy) {
  if (!id) return
  const logMs = await getSprintLogMs($)
  await update($, liveSubagents, (current) => {
    const base = current.logMs === logMs ? current.agents : []
    const rest = base.filter((entry) => entry.id !== id)
    return { logMs, agents: [...rest, { id, role, busy }] }
  })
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

async function setContractChecked($) {
  await update($, isContractChecked, () => true)
  await update($, isPlanContractPending, () => false)
}

async function getExpectedModel($, agentType) {
  const definition = (await $.env.get('CAROL_ROOT')) + AGENTS_DIRECTORY + agentType + '.md'
  if (!(await $.fs.exists(definition))) return undefined
  const line = (await $.fs.read(definition)).split('\n').find((candidate) => candidate.startsWith('model:'))
  return line?.replace(/^model:\s*/, '')
}

async function isSprintLogNewer($, sprintLog, sinceMs) {
  return (await $.fs.exists(sprintLog)) && (await $.fs.stat(sprintLog)).mtimeMs > sinceMs
}

async function getAgent($, agentId) {
  const agents = await $.agent.list()
  const { type = '', description = '' } = agents.find((agent) => agent.id === agentId) ?? {}
  return { type, description }
}

async function getWorkerRole($) {
  const role = await $.env.get('CAROL_WORKER_ROLE')
  return role ? role.trim().toLowerCase() : ''
}

async function isSubagentCall($, agentId) {
  return agentId !== undefined || (await getWorkerRole($)) !== ''
}

async function canApply($, agentId) {
  if (agentId !== undefined) {
    const { type } = await getAgent($, agentId)
    return isApplyAgent(type)
  }
  const workerRole = await getWorkerRole($)
  return workerRole === '' || isApplyAgent(workerRole)
}

async function getBashVerdict($, command, agentId, isBackground) {
  const isSubagent = await isSubagentCall($, agentId)
  if (isSubagent && isBackground) return { deny: BACKGROUND_GATE }
  const isMachinistSession = !isSubagent && ((await getRole($)) === MACHINIST_ROLE || (await read($, sessionAgentType)) === MACHINIST_ROLE)
  const denial = getShellDenial(command, isSubagent, await canApply($, agentId), SAW_MCP_TOOL) ?? getShellGitDenial(command, isMachinistSession)
  return denial === undefined ? undefined : { deny: denial }
}

async function failClosed($, e, next) {
  $.ui.log('CAROL hook failed (' + next.error.kind + ') on ' + (e.tool ?? 'event') + ': ' + (next.error.message ?? ''))
  if (next.called) return next(e)
  return { deny: 'CAROL gate failed (' + next.error.kind + '), so this call was not run.' }
}

async function getInitialSprintLogContext($, e) {
  if ((await isSubagentCall($, e.agent_id)) || (await read($, isSprintLogInjected))) return undefined
  await update($, isSprintLogInjected, () => true)
  if ((await getRole($)) !== DEFAULT_ROLE || !e.cwd) return undefined
  const sprintLog = e.cwd + '/' + SPRINT_LOG
  if (!(await $.fs.exists(sprintLog))) return undefined
  const entry = extractLatestSprintEntry(await $.fs.read(sprintLog))
  return entry === undefined ? undefined : formatSprintLogContext(entry)
}

async function getTruthCommandContext($, e) {
  if (e.agent_id !== undefined || !TRUTH_COMMAND_PATTERN.test(e.prompt ?? '')) return undefined
  const truthPath = (await $.env.get('CAROL_ROOT')) + TRUTH_COMMAND_FILE
  if (!(await $.fs.exists(truthPath))) return undefined
  const body = (await $.fs.read(truthPath)).replace(FRONTMATTER_PATTERN, '').trim()
  return body === '' ? undefined : body
}

async function isLingActive($) {
  const directory = await $.session.cwd()
  const manifest = directory + '/' + LING_MANIFEST
  const manifestText = (await $.fs.exists(manifest)) ? await $.fs.read(manifest) : ''
  const indexPaths = getLingIndexPaths(manifestText)
  const presence = await Promise.all(indexPaths.map((relative) => $.fs.exists(directory + '/' + relative)))
  return isLingIndexed(manifestText, (relative) => presence[indexPaths.indexOf(relative)])
}

async function isDiscoverySurface($) {
  const directory = await $.session.cwd()
  return (await $.fs.exists(directory + '/' + LING_MANIFEST)) || (await $.fs.exists(directory + '/' + FRAMEWORK_MODULES_MANIFEST))
}

async function getSeenLingFiles($, agentId) {
  return (await isLingActive($)) ? ((await read($, lingFilesByAgent))[agentId ?? ''] ?? []) : undefined
}

async function addLingFiles($, agentId, evidence) {
  const owner = agentId ?? ''
  const files = getLingFiles(evidence)
  await update($, lingFilesByAgent, (current) => ({ ...current, [owner]: [...new Set([...(current[owner] ?? []), ...files])] }))
}

async function getSprintLogMs($, directory) {
  const sprintLog = directory + '/' + SPRINT_LOG
  return (await $.fs.exists(sprintLog)) ? (await $.fs.stat(sprintLog)).mtimeMs : 0
}

async function readSprintEvents($, directory) {
  return getSprintEvents(await read($, sprint), await getSprintLogMs($, directory))
}

async function addSprintEvent($, directory, event) {
  const sprintLogMs = await getSprintLogMs($, directory)
  await update($, sprint, (current) => getSprintWith(current, sprintLogMs, event))
}

async function clearAuditEvents($, directory, event = AUDIT_EVENT) {
  const sprintLogMs = await getSprintLogMs($, directory)
  await update($, sprint, (current) => getSprintWithout(current, sprintLogMs, event))
}

async function removeLastAuditEvent($, agentType, agentId, event = AUDIT_EVENT) {
  if (agentType === AUDITOR_AGENT && (await isConductorSession($, agentId))) {
    const directory = await $.session.cwd()
    const sprintLogMs = await getSprintLogMs($, directory)
    await update($, sprint, (current) => getSprintWithoutLast(current, sprintLogMs, event))
  }
}

async function getManifestText($, e) {
  const manifest = e.manifest === undefined ? '' : getAbsolutePath(e.directory, e.manifest)
  return manifest !== '' && (await $.fs.exists(manifest)) ? $.fs.read(manifest) : ''
}

async function removeFailedBuild($, e) {
  if (isSlotBuild(e, await getManifestText($, e), await read($, isBuildGranted))) {
    const directory = await $.session.cwd()
    const sprintLogMs = await getSprintLogMs($, directory)
    await update($, sprint, (current) => getSprintWithoutLast(current, sprintLogMs, BUILD_EVENT))
  }
}

async function addBriefPaths($, text) {
  const directory = await $.session.cwd()
  const paths = getBriefPaths(text).map((target) => getAbsolutePath(directory, target))
  await update($, unreadBriefPaths, (unread) => [...new Set([...unread, ...paths])])
}

async function removeBriefPaths($, paths) {
  await update($, unreadBriefPaths, (unread) => unread.filter((target) => !paths.includes(target)))
}

async function getUnreadBriefPaths($) {
  const unread = await read($, unreadBriefPaths)
  const kinds = await Promise.all(unread.map(async (target) => ((await $.fs.exists(target)) ? (await $.fs.stat(target)).kind : undefined)))
  return unread.filter((target, index) => kinds.at(index) === FILE_KIND && getReadDenial(target, true) === undefined)
}

async function isConductorSession($, agentId) {
  return !(await isSubagentCall($, agentId)) && (await getRole($)) === DEFAULT_ROLE
}

async function addEngineerBrief($, agentType, parentAgentId, text) {
  if (agentType === ENGINEER_AGENT && (await isConductorSession($, parentAgentId))) await addBriefPaths($, text)
}

async function getPlanReadDenialFor($, agentId, targets) {
  return getPlanReadDenial({
    targets,
    isAuditor: agentId !== undefined && (await getAgent($, agentId)).type.toLowerCase() === AUDITOR_AGENT,
    isPlanAuditPending: await read($, isPlanAuditPending),
    isDiscoverySurface: await isDiscoverySurface($),
    isSearchReady: (await read($, searchedAgents)).includes(agentId),
  })
}

async function getDelegationDenial($, agentType, agentId) {
  if (!(await isConductorSession($, agentId))) return undefined
  if (agentType === ENGINEER_AGENT) return getBriefReadDenial(await getUnreadBriefPaths($))
  if (agentType !== AUDITOR_AGENT) return undefined
  const events = await readSprintEvents($, await $.session.cwd())
  return getAuditDenial({
    events,
    isNoGateArmed: await read($, isNoGateArmed),
    isAuditInstructed: await read($, isAuditInstructed),
    isPlanAuditPending: await read($, isPlanAuditPending),
  })
}

async function addAuditEvent($, agentType, agentId, event = AUDIT_EVENT) {
  if (agentType === AUDITOR_AGENT && (await isConductorSession($, agentId))) await addSprintEvent($, await $.session.cwd(), event)
}

async function getBuildVerdict($, e) {
  const directory = await $.session.cwd()
  const manifestText = await getManifestText($, e)
  const isSubagent = await isSubagentCall($, e.agentId)
  const role = await getRole($)
  const isMachinistSession = !isSubagent && (role === MACHINIST_ROLE || (await read($, sessionAgentType)) === MACHINIST_ROLE)
  const gitDenial = getGitCallDenial({
    input: e,
    manifestText,
    isGitInstructed: await read($, isGitInstructed),
    isSubagent,
    isMachinistSession,
  })
  if (gitDenial !== undefined) return { deny: gitDenial }
  const isConductor = !isSubagent && role === DEFAULT_ROLE
  const events = await readSprintEvents($, directory)
  const denial = getBuildDenial({
    input: e,
    manifestText,
    events,
    isConductorSession: isConductor,
    isBuildGranted: await read($, isBuildGranted),
    isPlanAuditPending: await read($, isPlanAuditPending),
    unreadBriefPaths: isConductor ? await getUnreadBriefPaths($) : [],
  })
  if (denial !== undefined) return { deny: denial }
  if (isConductor && isSlotBuild(e, manifestText, await read($, isBuildGranted))) await addSprintEvent($, directory, BUILD_EVENT)
  return undefined
}

async function getContractReminder($) {
  const contract = await $.fs.read((await $.env.get('CAROL_ROOT')) + CONTRACT_COMMAND_FILE)
  return getRoleReminder(await getRole($), contract.replace(FRONTMATTER_PATTERN, '').trim())
}

async function getStepReminder($, agentId) {
  if (await isSubagentCall($, agentId)) return undefined
  const count = await update($, stepCount, (previous) => previous + 1)
  return isReminderDue(count, REMINDER_STEP_INTERVAL) ? getContractReminder($) : undefined
}

export function register(on) {
  on('classic.UserPromptSubmit', async ($, e, next) => {
    await update($, sessionAgentType, () => e.agent_type ?? '')
    const sprintLogContext = await getInitialSprintLogContext($, e)
    const truthContext = await getTruthCommandContext($, e)
    const isReminderAsked = e.agent_id === undefined && HEY_COMMAND_PATTERN.test(e.prompt ?? '')
    const commandReminder = isReminderAsked ? await getContractReminder($) : undefined
    const injected = [sprintLogContext, truthContext, commandReminder].filter((value) => value !== undefined)
    const result = await next(e)
    return injected.length === 0
      ? result
      : { ...result, additionalContext: [...(result.additionalContext ?? []), ...injected] }
  })

  on('prompt.submit', async ($, e, next) => {
    if (USER_ORIGIN_KINDS.includes(e.origin.kind)) {
      if (NO_GATE_PATTERN.test(e.text)) await armNoGate($)
      if (GIT_INSTRUCTION_PATTERN.test(e.text)) await update($, isGitInstructed, () => true)
      if (BUILD_GRANT_PATTERN.test(e.text)) await update($, isBuildGranted, () => true)
      if (STOP_COMMAND_PATTERN.test(e.text)) {
        await update($, isNoGateArmed, () => false)
        await update($, isPlanContractPending, () => false)
        await update($, isPlanAuditPending, () => false)
      }
      if (LOG_COMMAND_PATTERN.test(e.text) || GO_COMMAND_PATTERN.test(e.text)) {
        await update($, isPlanAuditPending, () => false)
      }
      const isAudit = AUDIT_COMMAND_PATTERN.test(e.text)
      await update($, isAuditInstructed, () => isAudit)
      if (isAudit) {
        await update($, isPlanAuditPending, () => false)
        await clearAuditEvents($, await $.session.cwd())
      }
      const workersMatch = e.text.match(WORKERS_COMMAND_PATTERN)
      if (workersMatch) await update($, workerBackend, () => workersMatch[1].toLowerCase())
      if (PLAN_COMMAND_PATTERN.test(e.text)) {
        await update($, isContractChecked, () => false)
        await update($, isPlanContractPending, () => true)
      }
      if (GOPLAN_COMMAND_PATTERN.test(e.text)) {
        await update($, isCompactArmed, () => true)
        await update($, isDiscoveryReady, () => false)
        await update($, isPlanAuditPending, () => true)
        await clearAuditEvents($, await $.session.cwd(), PLAN_AUDIT_EVENT)
      }
      await update($, isCompactPending, () => false)
    }
    return next(e)
  })

  on('classic.Stop', async ($, e, next) => {
    const sprintLog = e.cwd + '/' + SPRINT_LOG
    const wasNoGate = await isNoGateRun($)
    if (wasNoGate && (await isSprintLogNewer($, sprintLog, await read($, armedAtMs)))) {
      await update($, isNoGateArmed, () => false)
    }
    const planStopBlock = getPlanStopBlock({
      isConductorSession: (await getRole($)) === DEFAULT_ROLE,
      isPlanContractPending: await read($, isPlanContractPending),
      isStopHookActive: e.stop_hook_active,
    })
    if (planStopBlock !== undefined) {
      await setContractChecked($)
      return { block: planStopBlock }
    }
    const skippedReadBlock = getSkippedReadBlock({ lastAssistantMessage: e.last_assistant_message ?? '', isStopHookActive: e.stop_hook_active })
    if (skippedReadBlock !== undefined) return { block: skippedReadBlock }
    const questionStopBlock = getQuestionStopBlock({
      lastAssistantMessage: e.last_assistant_message ?? '',
      isConductorSession: (await getRole($)) === DEFAULT_ROLE,
      isNoGateArmed: await read($, isNoGateArmed),
      isStopHookActive: e.stop_hook_active,
    })
    if (questionStopBlock !== undefined) {
      await setContractChecked($)
      return { block: questionStopBlock }
    }
    if (!wasNoGate && (await read($, isCompactArmed)) && (await getRole($)) === DEFAULT_ROLE && RUNTIME_REPORT_PATTERN.test(e.last_assistant_message ?? '')) {
      await update($, isCompactArmed, () => false)
      await update($, isCompactPending, () => true)
    }
    return next(e)
  })

  on('classic.SubagentStop', async ($, e, next) => {
    const verdictBlock = getPlanVerdictBlock({
      lastAssistantMessage: e.last_assistant_message ?? '',
      isAuditor: (e.agent_type ?? '').toLowerCase() === AUDITOR_AGENT,
      isPlanAuditPending: await read($, isPlanAuditPending),
      isStopHookActive: e.stop_hook_active,
    })
    const skippedReadBlock = getSkippedReadBlock({ lastAssistantMessage: e.last_assistant_message ?? '', isStopHookActive: e.stop_hook_active })
    const block = verdictBlock ?? skippedReadBlock
    return block === undefined ? next(e) : { block }
  })

  on('session.state', async ($, e, next) => {
    const result = await next(e)
    if (e.status === IDLE_STATE && (await read($, isCompactPending))) {
      await update($, isCompactPending, () => false)
      await $.session.compact({ instructions: COMPACT_INSTRUCTIONS }).catch(() => {})
    }
    return result
  })

  on('session.compact', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    await update($, stepCount, () => REMINDER_STEP_INTERVAL - 1)
    const instructions = (e.instructions ?? '').includes(COMPACT_INSTRUCTIONS) ? e.instructions : [e.instructions, COMPACT_INSTRUCTIONS].filter((text) => text !== undefined && text !== '').join(' ')
    return next({ ...e, instructions })
  })

  on('tool.call', { tool: ['AskUserQuestion', 'EnterPlanMode', 'ExitPlanMode'] }, async ($, e, next) => {
    if (await isNoGateRun($)) return { deny: STEP_GATE }
    if (e.tool === QUESTION_TOOL && !(await read($, isContractChecked))) {
      await setContractChecked($)
      return { deny: CONTRACT_GATE }
    }
    const sourceDenial = e.tool === QUESTION_TOOL ? getQuestionSourceDenial({ questions: e.questions, isConductorSession: await isConductorSession($, e.agentId) }) : undefined
    if (sourceDenial !== undefined) return { deny: sourceDenial }
    if (e.tool === ENTER_PLAN_TOOL && (await getRole($)) === DEFAULT_ROLE) {
      await update($, isContractChecked, () => false)
      await update($, isPlanContractPending, () => true)
    }
    if (e.tool === EXIT_PLAN_TOOL && (await getRole($)) === DEFAULT_ROLE) {
      const planDenial = getPlanContractDenial(await read($, isContractChecked))
      if (planDenial !== undefined) {
        await setContractChecked($)
        return { deny: planDenial }
      }
    }
    const outcome = await next(e)
    if (e.tool === QUESTION_TOOL) await update($, isContractChecked, () => false)
    if (e.tool === EXIT_PLAN_TOOL) await update($, isPlanContractPending, () => false)
    const feedback = getFeedbackText(outcome)
    if (NO_GATE_PATTERN.test(feedback)) await armNoGate($)
    return outcome
  }).catch(failClosed)

  on('tool.call', { tool: 'Read' }, async ($, e, next) => {
    const denial = getReadToolDenial(e.file_path, SAW_MCP_TOOL)
    return denial === undefined ? next(e) : { deny: denial }
  }).catch(failClosed)

  on('tool.call', { tool: ['Agent', 'Task'] }, async ($, e, next) => {
    const agentType = String(e.subagent_type ?? '').toLowerCase()
    const activeBackend = await read($, workerBackend)
    if (HEADLESS_BACKENDS.includes(activeBackend) && SPECIALIST_AGENTS.includes(agentType)) {
      return { deny: getHeadlessWorkerGate(activeBackend) }
    }
    const expected = await getExpectedModel($, agentType)
    const passed = e.model ?? ''
    if (expected !== undefined && passed !== expected) {
      return { deny: 'Agent call needs model "' + expected + '", the model: value in ' + agentType + ".md. Pass model \"" + expected + "\" on every Agent call. Per CAROL.md Subagent Model, a tier change is ARCHITECT's edit to the definition." }
    }
    if (e.agentId === undefined) {
      const reuseDenial = getSubagentReuseDenial({ role: agentType, liveSubagents: await readLiveSubagents($), isResume: false })
      if (reuseDenial !== undefined) return { deny: reuseDenial }
    }
    if (agentType === AUDITOR_AGENT) {
      const scopeDenial = getAuditScopeDenial(e.prompt, await read($, isPlanAuditPending))
      if (scopeDenial !== undefined) return { deny: scopeDenial }
    }
    const denial = await getDelegationDenial($, agentType, e.agentId)
    if (denial !== undefined) return { deny: denial }
    if (agentType === ENGINEER_AGENT && (await isConductorSession($, e.agentId))) {
      await update($, isPlanAuditPending, () => false)
    }
    const auditEvent = (await read($, isPlanAuditPending)) ? PLAN_AUDIT_EVENT : AUDIT_EVENT
    await addAuditEvent($, agentType, e.agentId, auditEvent)
    const outcome = await next(e)
    if (outcome.isError === true) await removeLastAuditEvent($, agentType, e.agentId, auditEvent)
    return outcome
  }).catch(failClosed)

  on('tool.call', { tool: WORKER_MCP_TOOL }, async ($, e, next) => {
    const activeBackend = await read($, workerBackend)
    if (!HEADLESS_BACKENDS.includes(activeBackend)) {
      return { deny: WORKERS_NATIVE_GATE }
    }
    const passedBackend = String(e.backend ?? WORKER_BACKEND_AGY).toLowerCase()
    if (passedBackend !== activeBackend) {
      return { deny: getBackendMismatchGate(activeBackend, passedBackend) }
    }
    const targetRole = String(e.role ?? '').toLowerCase()
    if ((await getRole($)) === MACHINIST_ROLE && targetRole === ENGINEER_AGENT) {
      return { deny: MACHINIST_ENGINEER_GATE }
    }
    if (targetRole === AUDITOR_AGENT) {
      const scopeDenial = getAuditScopeDenial(e.prompt, await read($, isPlanAuditPending))
      if (scopeDenial !== undefined) return { deny: scopeDenial }
    }
    const denial = await getDelegationDenial($, targetRole, e.agentId)
    if (denial !== undefined) return { deny: denial }
    if (targetRole === ENGINEER_AGENT && (await isConductorSession($, e.agentId))) {
      await update($, isPlanAuditPending, () => false)
    }
    const auditEvent = (await read($, isPlanAuditPending)) ? PLAN_AUDIT_EVENT : AUDIT_EVENT
    await addAuditEvent($, targetRole, e.agentId, auditEvent)
    const outcome = await next(e)
    if (outcome.isError === true) await removeLastAuditEvent($, targetRole, e.agentId, auditEvent)
    await addEngineerBrief($, targetRole, e.agentId, outcome.text ?? '')
    return outcome
  }).catch(failClosed)

  on('tool.call', { tool: SEND_MESSAGE_TOOL }, async ($, e, next) => {
    const { type } = await getAgent($, e.to)
    const targetRole = type.toLowerCase()
    const denial = targetRole === ENGINEER_AGENT ? await getDelegationDenial($, ENGINEER_AGENT, e.agentId) : undefined
    if (denial !== undefined) return { deny: denial }
    if (e.agentId === undefined) await upsertLiveSubagent($, e.to, targetRole, true)
    return next(e)
  }).catch(failClosed)

  on('tool.call', { tool: CAROLINE_RUN_TOOL }, async ($, e, next) => {
    const verdict = await getBuildVerdict($, e)
    if (verdict !== undefined) return verdict
    const outcome = await next(e)
    if (e.agentId !== undefined && outcome.isError !== true && isQueryCall(e)) await update($, searchedAgents, (agents) => [...new Set([...agents, e.agentId])])
    if (await isConductorSession($, e.agentId)) {
      if (outcome.isError === true) await removeFailedBuild($, e)
      else if (isDiscoveryCall(e, await getManifestText($, e))) await update($, isDiscoveryReady, () => true)
    }
    return outcome
  }).catch(failClosed)

  on('agent.report', async ($, e, next) => {
    await addEngineerBrief($, e.subagentType.toLowerCase(), e.parentAgentId, e.text)
    if (e.parentAgentId === undefined && e.agentId !== undefined) {
      await upsertLiveSubagent($, e.agentId, e.subagentType.toLowerCase(), false)
    }
    return next(e)
  })

  on('classic.Interrupt', async ($, e, next) => {
    if (e.source === USER_SOURCE) await update($, isNoGateArmed, () => false)
    return next(e)
  })

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const verdict = await getBashVerdict($, e.command, e.agentId, e.run_in_background === true)
    if (verdict !== undefined) return verdict
    return next({ ...e, command: getGuardedCommand(e.command, await isSubagentCall($, e.agentId), await canApply($, e.agentId)) })
  }).catch(failClosed)

  on('tool.call', { tool: 'Monitor' }, async ($, e, next) => {
    if (await isSubagentCall($, e.agentId)) return { deny: BACKGROUND_GATE }
    return (await getBashVerdict($, e.command ?? '', undefined, false)) ?? next(e)
  }).catch(failClosed)

  on('tool.call', async ($, e, next) => {
    if (SCOUT_MCP_PATTERN.test(e.tool ?? '')) return { deny: SCOUT_GATE }
    if (WHATDBG_MCP_PATTERN.test(e.tool ?? '')) return { deny: WHATDBG_GATE }
    const result = await next(e)
    if (LING_TOOL_PATTERN.test(e.tool ?? '')) await addLingFiles($, e.agentId, JSON.stringify(e) + '\n' + (result?.text ?? ''))
    const reminder = await getStepReminder($, e.agentId)
    return reminder === undefined ? result : { ...result, context: [...(result?.context ?? []), reminder] }
  }).catch(failClosed)
  on('tool.call', { tool: 'Edit' }, async () => ({ deny: getToolDenial('Edit', SAW_MCP_TOOL) })).catch(failClosed)
  on('tool.call', { tool: 'Write' }, async () => ({ deny: getToolDenial('Write', SAW_MCP_TOOL) })).catch(failClosed)
  on('tool.call', { tool: 'Grep' }, async () => ({ deny: getToolDenial('grep', SAW_MCP_TOOL) })).catch(failClosed)

  on('tool.call', { tool: SAW_MCP_TOOLS }, async ($, e, next) => {
    const isSubagent = await isSubagentCall($, e.agentId)
    const seenLingFiles = await getSeenLingFiles($, e.agentId)
    const denial = getRunDenial(e.arguments ?? [], e.directory, isSubagent, await canApply($, e.agentId), seenLingFiles !== undefined, await isConductorSession($, e.agentId), seenLingFiles)
    if (denial !== undefined) return { deny: denial }
    const planReadDenial = await getPlanReadDenialFor($, e.agentId, getRunTargets(e.arguments ?? [], e.directory))
    if (planReadDenial !== undefined) return { deny: planReadDenial }
    const logDenial = getSprintLogDenial({ runArguments: e.arguments, directory: e.directory, stdin: e.stdin, isConductorSession: await isConductorSession($, e.agentId) })
    if (logDenial !== undefined) return { deny: logDenial }
    const planDenial = getPlanWriteDenial({
      runArguments: e.arguments ?? [],
      directory: e.directory,
      stdin: e.stdin,
      isConductorSession: await isConductorSession($, e.agentId),
      isDiscoverySurface: await isDiscoverySurface($),
      isDiscoveryReady: await read($, isDiscoveryReady),
      isContractChecked: await read($, isContractChecked),
    })
    if (planDenial !== undefined) {
      await setContractChecked($)
      return { deny: planDenial }
    }
    const outcome = await next(e)
    if (!isSubagent && outcome.isError !== true) {
      await removeBriefPaths($, getReadPaths(e.arguments ?? []).map((target) => getAbsolutePath(e.directory, target)))
      const runArguments = e.arguments ?? []
      if ((await getRole($)) === DEFAULT_ROLE && isPlanWrite(runArguments, e.directory) && runArguments.includes('--apply')) await update($, isPlanAuditPending, () => true)
    }
    return outcome
  }).catch(failClosed)
}
