import { existsSync, readFileSync, statSync, watch } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { FRAMEWORK_MODULES_MANIFEST, LING_MANIFEST, LING_TOOL_PATTERN, getGuardedCommand, getLingFiles, isApplyAgent, isLingIndexed } from '../../../claude/hooks/saw-gate.mjs'
import { extractLatestSprintEntry, formatSprintLogContext } from '../../../claude/hooks/sprint-log.mjs'
import {
  AUDIT_COMMAND_PATTERN,
  AUDIT_EVENT,
  BUILD_EVENT,
  BUILD_GRANT_PATTERN,
  CONTRACT_GATE,
  GO_COMMAND_PATTERN,
  HEY_COMMAND_PATTERN,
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
  getPlanReadDenial,
  getPlanStopBlock,
  getPlanWriteDenial,
  getRunTargets,
  getQuestionSourceDenial,
  getQuestionStopBlock,
  getReadPaths,
  getRoleReminder,
  isReminderDue,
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
} from '../../../claude/hooks/sprint-gate.mjs'
import {
  GOPLAN_COMMAND_PATTERN,
  DEFAULT_ROLE,
  DENIED_TOOLS,
  GIT_INSTRUCTION_PATTERN,
  MACHINIST_ROLE,
  NO_GATE_PATTERN,
  RUNTIME_REPORT_PATTERN,
  SAW_TOOL,
  SAW_TOOLS,
  SCOUT_GATE,
  SCOUT_TOOL_PATTERN,
  SPRINT_LOG,
  WHATDBG_GATE,
  WHATDBG_TOOL_PATTERN,
  getModelDenial,
  getReadToolDenial,
  getRunDenial,
  getShellDenial,
} from './gate.js'
import { getLastAssistantText } from './report.js'
import { getCommandLine, getModelReference, readAgentDefinitions, readOutputStyle, readSessionStart, splitFrontmatter } from './source.js'
import { registerLspTool } from './lsp.js'

const CAROL_ROOT = path.join(os.homedir(), '.carol')
const WATCHED_DIRECTORIES = ['agents', 'cast']
const RELOAD_DELAY_MS = 200
const STOP_EVENT = 'session.execution.succeeded'
const INTERRUPT_EVENT = 'session.execution.interrupted'
const USER_REASON = 'user'
const COMPLETED_STATUS = 'completed'
const QUESTION_TOOL = 'question'
const READ_TOOL = 'read'
const SUBAGENT_TOOL = 'subagent'
const CAROLINE_TOOL = 'caroline_run'
const ENGINEER_AGENT = 'engineer'
const AUDITOR_AGENT = 'auditor'
const SHELL_TOOL = 'shell'
const WINDOWS_PLATFORM = 'win32'
const OUTPUT_STYLE_KEY = 'carol.output-style'
const SESSION_START_KEY = 'carol.session-start'
const SPRINT_LOG_KEY = 'carol.sprint-log'

function makeState() {
  return { armedAtMs: 0, isCompactArmed: false, isNoGateArmed: false, isGitInstructed: false, isBuildGranted: false, isPlanAuditPending: false, isAuditInstructed: false, isPlanContractPending: false, isContractChecked: false, isStarted: false, stepCount: 0, isStopHookActive: false, isDiscoveryReady: false, isSearchReady: false, lingFiles: [], unreadBriefPaths: new Set(), sprint: EMPTY_SPRINT, liveSubagents: { logMs: 0, agents: [] } }
}

function getUnreadBriefPaths(state) {
  return [...state.unreadBriefPaths].filter((target) => statSync(target, { throwIfNoEntry: false })?.isFile() === true)
}

function getRole(session) {
  return (session.agent ?? '').toUpperCase() || DEFAULT_ROLE
}

function getAnswerText(event) {
  if (event.status === 'error') return event.error?.message ?? ''
  return (event.result?.output?.answers ?? []).flat().join('\n')
}

export default {
  id: 'carol',
  async setup(ctx) {
    const root = ctx.options.root ?? CAROL_ROOT
    const states = new Map()
    const buildCalls = new Set()
    let definitions = readAgentDefinitions(root)

    function getState(sessionID) {
      if (!states.has(sessionID)) states.set(sessionID, makeState())
      return states.get(sessionID)
    }

    async function getRootSession(session) {
      return session.parentID === undefined ? session : getRootSession(await ctx.session.get({ sessionID: session.parentID }))
    }

    function isNoGateRun(rootSession) {
      return getState(rootSession.id).isNoGateArmed && getRole(rootSession) === DEFAULT_ROLE
    }

    function armNoGate(state) {
      state.isNoGateArmed = true
      state.armedAtMs = Date.now()
    }

    function getSessionDirectory(session) {
      return session.location?.directory ?? ctx.location.directory
    }

    function isLingActive(session) {
      const directory = getSessionDirectory(session)
      const manifest = path.join(directory, LING_MANIFEST)
      return existsSync(manifest) && isLingIndexed(readFileSync(manifest, 'utf8'), (relative) => existsSync(path.join(directory, relative)))
    }

    function isDiscoverySurface(session) {
      const directory = getSessionDirectory(session)
      return existsSync(path.join(directory, LING_MANIFEST)) || existsSync(path.join(directory, FRAMEWORK_MODULES_MANIFEST))
    }

    function getSprintLogMs(session) {
      const sprintLog = path.join(getSessionDirectory(session), SPRINT_LOG)
      return existsSync(sprintLog) ? statSync(sprintLog).mtimeMs : 0
    }

    function isSprintLogNewer(session, sinceMs) {
      return getSprintLogMs(session) > sinceMs
    }


    function readLiveSubagents(session) {
      const logMs = getSprintLogMs(session)
      const current = getState(session.id).liveSubagents
      return current.logMs === logMs ? current.agents : []
    }

    function upsertLiveSubagent(session, id, role, busy) {
      if (!id) return
      const logMs = getSprintLogMs(session)
      const state = getState(session.id)
      const base = state.liveSubagents.logMs === logMs ? state.liveSubagents.agents : []
      const rest = base.filter((entry) => entry.id !== id)
      state.liveSubagents = { logMs, agents: [...rest, { id, role, busy }] }
    }
    function readSprintEvents(session) {
      return getSprintEvents(getState(session.id).sprint, getSprintLogMs(session))
    }

    function addSprintEvent(session, event) {
      const state = getState(session.id)
      state.sprint = getSprintWith(state.sprint, getSprintLogMs(session), event)
    }

    function clearAuditEvents(session, event = AUDIT_EVENT) {
      const state = getState(session.id)
      state.sprint = getSprintWithout(state.sprint, getSprintLogMs(session), event)
    }

    function removeLastSprintEvent(session, event) {
      const state = getState(session.id)
      state.sprint = getSprintWithoutLast(state.sprint, getSprintLogMs(session), event)
    }

    function readLatestSprintLogContext(session) {
      if (getRole(session) !== DEFAULT_ROLE) return undefined
      const sprintLog = path.join(getSessionDirectory(session), SPRINT_LOG)
      if (!existsSync(sprintLog)) return undefined
      const entry = extractLatestSprintEntry(readFileSync(sprintLog, 'utf8'))
      return entry === undefined ? undefined : formatSprintLogContext(entry)
    }

    async function startSession(session) {
      const entries = [
        [OUTPUT_STYLE_KEY, readOutputStyle(root)],
        [SESSION_START_KEY, readSessionStart(root)],
        [SPRINT_LOG_KEY, readLatestSprintLogContext(session)],
      ].filter(([, value]) => value !== undefined)
      await Promise.all(entries.map(([key, value]) => ctx.session.instructions.entry.put({ sessionID: session.id, key, value })))
    }

    async function getQuestionDenial(event) {
      const rootSession = await getRootSession(await ctx.session.get({ sessionID: event.sessionID }))
      if (isNoGateRun(rootSession)) return STEP_GATE
      const state = getState(rootSession.id)
      if (!state.isContractChecked) {
        setContractChecked(state)
        return CONTRACT_GATE
      }
      return getQuestionSourceDenial({ questions: event.input, isConductorSession: getRole(rootSession) === DEFAULT_ROLE })
    }

    function canApply(event, session) {
      return session.parentID === undefined || isApplyAgent(event.agent ?? '')
    }

    async function getShellDenialFor(event) {
      const session = await ctx.session.get({ sessionID: event.sessionID })
      const isSubagent = session.parentID !== undefined
      const rootSession = await getRootSession(session)
      const command = String(event.input?.command ?? '')
      const denial = getShellDenial({
        command,
        isSubagent,
        isBackground: event.input?.background === true,
        canApply: canApply(event, session),
        isGitInstructed: getState(rootSession.id).isGitInstructed,
        isMachinistSession: getRole(rootSession) === MACHINIST_ROLE,
      })
      if (denial === undefined && process.platform !== WINDOWS_PLATFORM) event.input = { ...event.input, command: getGuardedCommand(command, isSubagent, canApply(event, session)) }
      return denial
    }

    async function getModelDenialFor(event, agentID) {
      if (!definitions.has(agentID)) return undefined
      const model = (await ctx.agent.get({ agentID })).data?.model
      if (model === undefined) return undefined
      return getModelDenial(agentID, getModelReference(model), String(event.input?.model ?? ''))
    }

    async function getTargetAgent(event) {
      const childID = event.input?.sessionID
      const agent = event.input?.agent ?? (childID === undefined ? undefined : (await ctx.session.get({ sessionID: childID }))?.agent)
      return String(agent ?? '').toLowerCase()
    }

    async function getDelegationDenial(event, agentID) {
      const session = await ctx.session.get({ sessionID: event.sessionID })
      if (session.parentID !== undefined || getRole(session) !== DEFAULT_ROLE) return undefined
      const state = getState(session.id)
      const isResume = event.input?.sessionID !== undefined
      const reuseDenial = getSubagentReuseDenial({ role: agentID, liveSubagents: readLiveSubagents(session), isResume })
      if (reuseDenial !== undefined) return reuseDenial
      if (agentID === ENGINEER_AGENT) {
        const briefDenial = getBriefReadDenial(getUnreadBriefPaths(state))
        if (briefDenial !== undefined) return briefDenial
        state.isPlanAuditPending = false
      }
      if (isResume) upsertLiveSubagent(session, event.input.sessionID, agentID, true)
      if (agentID !== AUDITOR_AGENT) return undefined
      const denial = getAuditDenial({
        events: readSprintEvents(session),
        isNoGateArmed: state.isNoGateArmed,
        isAuditInstructed: state.isAuditInstructed,
        isPlanAuditPending: state.isPlanAuditPending,
      })
      if (denial === undefined) addSprintEvent(session, state.isPlanAuditPending ? PLAN_AUDIT_EVENT : AUDIT_EVENT)
      return denial
    }

    async function getSubagentDenial(event) {
      const agentID = await getTargetAgent(event)
      if (agentID === AUDITOR_AGENT) {
        const scopeDenial = getAuditScopeDenial(event.input?.prompt, getState(event.sessionID).isPlanAuditPending)
        if (scopeDenial !== undefined) return scopeDenial
      }
      return (await getModelDenialFor(event, agentID)) ?? getDelegationDenial(event, agentID)
    }

    async function getBuildDenialFor(event) {
      const session = await ctx.session.get({ sessionID: event.sessionID })
      const isSubagent = session.parentID !== undefined
      const rootSession = await getRootSession(session)
      const input = event.input ?? {}
      const manifest = input.manifest === undefined ? '' : getAbsolutePath(input.directory, input.manifest)
      const manifestText = manifest !== '' && existsSync(manifest) ? readFileSync(manifest, 'utf8') : ''
      const state = getState(rootSession.id)
      const gitDenial = getGitCallDenial({
        input,
        manifestText,
        isGitInstructed: state.isGitInstructed,
        isSubagent,
        isMachinistSession: !isSubagent && getRole(rootSession) === MACHINIST_ROLE,
      })
      if (gitDenial !== undefined) return gitDenial
      const isConductorSession = !isSubagent && getRole(rootSession) === DEFAULT_ROLE
      const events = readSprintEvents(rootSession)
      const denial = getBuildDenial({
        input,
        manifestText,
        events,
        isConductorSession,
        isBuildGranted: state.isBuildGranted,
        isPlanAuditPending: state.isPlanAuditPending,
        unreadBriefPaths: isConductorSession ? getUnreadBriefPaths(state) : [],
      })
      if (denial === undefined && isConductorSession && isSlotBuild(input, manifestText, state.isBuildGranted)) {
        addSprintEvent(rootSession, BUILD_EVENT)
        buildCalls.add(event.id)
      }
      return denial
    }

    async function getPlanReadDenialFor(session, targets) {
      const rootSession = await getRootSession(session)
      return getPlanReadDenial({
        targets,
        isAuditor: session.parentID !== undefined && (session.agent ?? '').toLowerCase() === AUDITOR_AGENT,
        isPlanAuditPending: getState(rootSession.id).isPlanAuditPending,
        isDiscoverySurface: isDiscoverySurface(session),
        isSearchReady: getState(session.id).isSearchReady,
      })
    }

    async function getRunDenialFor(event) {
      const session = await ctx.session.get({ sessionID: event.sessionID })
      const runArguments = event.input?.arguments ?? []
      const isConductorSession = session.parentID === undefined && getRole(session) === DEFAULT_ROLE
      const lingFiles = isLingActive(session) ? getState(session.id).lingFiles : undefined
      const denial = getRunDenial(runArguments, event.input?.directory, session.parentID !== undefined, canApply(event, session), lingFiles !== undefined, isConductorSession, lingFiles) ?? (await getPlanReadDenialFor(session, getRunTargets(runArguments, event.input?.directory)))
      if (denial !== undefined) return denial
      const logDenial = getSprintLogDenial({ runArguments, directory: event.input?.directory, stdin: event.input?.stdin, isConductorSession })
      if (logDenial !== undefined) return logDenial
      const state = getState(session.id)
      const planDenial = getPlanWriteDenial({
        runArguments,
        directory: event.input?.directory,
        stdin: event.input?.stdin,
        isConductorSession,
        isDiscoverySurface: isDiscoverySurface(session),
        isDiscoveryReady: state.isDiscoveryReady,
        isContractChecked: state.isContractChecked,
      })
      if (planDenial !== undefined) setContractChecked(state)
      return planDenial
    }

    function getReadDenialFor(event) {
      return getReadToolDenial(event.input?.path, SAW_TOOL)
    }

    const denials = {
      [QUESTION_TOOL]: getQuestionDenial,
      [READ_TOOL]: getReadDenialFor,
      [SUBAGENT_TOOL]: getSubagentDenial,
      [SHELL_TOOL]: getShellDenialFor,
      [SAW_TOOL]: getRunDenialFor,
      [CAROLINE_TOOL]: getBuildDenialFor,
      ...Object.fromEntries(SAW_TOOLS.map((tool) => [tool, () => DENIED_TOOLS[tool]])),
    }

    async function onQuestionFinished(event) {
      const rootSession = await getRootSession(await ctx.session.get({ sessionID: event.sessionID }))
      const state = getState(rootSession.id)
      state.isContractChecked = false
      const answer = getAnswerText(event)
      if (NO_GATE_PATTERN.test(answer)) armNoGate(state)
    }

    function setContractChecked(state) {
      state.isContractChecked = true
      state.isPlanContractPending = false
    }

    async function onRunFinished(event) {
      if (event.status === COMPLETED_STATUS) {
        const runArguments = event.input?.arguments ?? []
        const paths = getReadPaths(runArguments).map((target) => getAbsolutePath(event.input?.directory, target))
        paths.forEach((target) => getState(event.sessionID).unreadBriefPaths.delete(target))
        const session = await ctx.session.get({ sessionID: event.sessionID })
        if (session.parentID === undefined && getRole(session) === DEFAULT_ROLE && isPlanWrite(runArguments, event.input?.directory) && runArguments.includes('--apply')) {
          getState(event.sessionID).isPlanAuditPending = true
        }
      }
    }

    async function onSubagentFinished(event) {
      const session = await ctx.session.get({ sessionID: event.sessionID })
      if (session.parentID !== undefined) return
      const role = String(event.input?.agent ?? event.result?.output?.agent ?? '').toLowerCase()
      if (event.status !== COMPLETED_STATUS) {
        const auditEvent = getState(session.id).isPlanAuditPending ? PLAN_AUDIT_EVENT : AUDIT_EVENT
        if (getRole(session) === DEFAULT_ROLE && role === AUDITOR_AGENT) removeLastSprintEvent(session, auditEvent)
        return
      }
      const childID = event.result?.output?.sessionID ?? event.input?.sessionID
      if (childID && role) upsertLiveSubagent(session, childID, role, false)
    }

    async function onCarolineFinished(event) {
      const isSlotCall = buildCalls.delete(event.id)
      const rootSession = await getRootSession(await ctx.session.get({ sessionID: event.sessionID }))
      if (event.status !== COMPLETED_STATUS) {
        if (isSlotCall) removeLastSprintEvent(rootSession, BUILD_EVENT)
        return
      }
      if (getRole(rootSession) !== DEFAULT_ROLE) return
      const input = event.input ?? {}
      const manifest = input.manifest === undefined ? '' : getAbsolutePath(input.directory, input.manifest)
      const manifestText = manifest !== '' && existsSync(manifest) ? readFileSync(manifest, 'utf8') : ''
      if (isDiscoveryCall(input, manifestText)) getState(rootSession.id).isDiscoveryReady = true
      if (isQueryCall(input)) getState(event.sessionID).isSearchReady = true
    }

    const finishes = {
      [QUESTION_TOOL]: onQuestionFinished,
      [SAW_TOOL]: onRunFinished,
      [SUBAGENT_TOOL]: onSubagentFinished,
      [CAROLINE_TOOL]: onCarolineFinished,
    }

    async function onStop(sessionID) {
      const session = await ctx.session.get({ sessionID })
      if (session.parentID !== undefined) {
        await addEngineerBrief(session)
        const parent = await ctx.session.get({ sessionID: session.parentID })
        const existing = readLiveSubagents(parent).find((entry) => entry.id === session.id)
        if (existing !== undefined) upsertLiveSubagent(parent, session.id, existing.role, false)
        return
      }
      if (getSessionDirectory(session) !== ctx.location.directory) return
      const state = getState(session.id)
      const wasNoGate = isNoGateRun(session)
      if (wasNoGate && isSprintLogNewer(session, state.armedAtMs)) state.isNoGateArmed = false
      const lastAssistantMessage = getLastAssistantText(await ctx.session.context({ sessionID }))
      const isStopHookActive = state.isStopHookActive
      state.isStopHookActive = false
      const planStopBlock = getPlanStopBlock({
        isConductorSession: getRole(session) === DEFAULT_ROLE,
        isPlanContractPending: state.isPlanContractPending,
        isStopHookActive,
      })
      if (planStopBlock !== undefined) {
        setContractChecked(state)
        state.isStopHookActive = true
        await ctx.session.synthetic({ sessionID, text: planStopBlock })
        return
      }
      const skippedReadBlock = getSkippedReadBlock({ lastAssistantMessage, isStopHookActive })
      if (skippedReadBlock !== undefined) {
        state.isStopHookActive = true
        await ctx.session.synthetic({ sessionID, text: skippedReadBlock })
        return
      }
      const questionStopBlock = getQuestionStopBlock({
        lastAssistantMessage,
        isConductorSession: getRole(session) === DEFAULT_ROLE,
        isNoGateArmed: state.isNoGateArmed,
        isStopHookActive,
      })
      if (questionStopBlock !== undefined) {
        setContractChecked(state)
        state.isStopHookActive = true
        await ctx.session.synthetic({ sessionID, text: questionStopBlock })
        return
      }
      if (!wasNoGate && state.isCompactArmed && getRole(session) === DEFAULT_ROLE && RUNTIME_REPORT_PATTERN.test(lastAssistantMessage)) {
        state.isCompactArmed = false
        await ctx.session.compact?.({ sessionID, delivery: 'queue' })
      }
    }

    async function addEngineerBrief(session) {
      const parent = await ctx.session.get({ sessionID: session.parentID })
      if ((session.agent ?? '').toLowerCase() === ENGINEER_AGENT && parent.parentID === undefined && getRole(parent) === DEFAULT_ROLE) {
        const text = getLastAssistantText(await ctx.session.context({ sessionID: session.id }))
        const state = getState(parent.id)
        getBriefPaths(text).forEach((target) => state.unreadBriefPaths.add(getAbsolutePath(getSessionDirectory(parent), target)))
      }
    }

    async function onInterrupt(data) {
      if (data.reason === USER_REASON) getState(data.sessionID).isNoGateArmed = false
    }

    const executionEvents = {
      [STOP_EVENT]: (data) => onStop(data.sessionID),
      [INTERRUPT_EVENT]: onInterrupt,
    }

    await ctx.agent.transform((editor) => {
      definitions.forEach((definition, id) => {
        editor.update(id, (agent) => {
          agent.name = definition.name
          agent.system = definition.system
          agent.permissions = [...agent.permissions, ...definition.permissions]
          if (definition.description !== undefined) agent.description = definition.description
          if (agent.model === undefined && definition.model !== undefined) agent.model = definition.model
          if (definition.color !== undefined) agent.color = definition.color
        })
      })
    })

    let reloadTimer
    let isClosed = false
    const watchers = WATCHED_DIRECTORIES.map((directory) =>
      watch(path.join(root, directory), () => {
        if (!isClosed) {
          clearTimeout(reloadTimer)
          reloadTimer = setTimeout(() => {
            if (!isClosed) {
              definitions = readAgentDefinitions(root)
              void ctx.agent.reload().catch(console.error)
            }
          }, RELOAD_DELAY_MS)
        }
      }),
    )

    await ctx.session.hook('prompt', async (event) => {
      const session = await ctx.session.get({ sessionID: event.sessionID })
      if (session.parentID !== undefined) return
      const state = getState(session.id)
      if (!state.isStarted) {
        await startSession(session)
        state.isStarted = true
      }
      const text = getCommandLine(root, event.prompt.text) ?? event.prompt.text
      if (NO_GATE_PATTERN.test(text)) armNoGate(state)
      if (HEY_COMMAND_PATTERN.test(text)) state.stepCount = REMINDER_STEP_INTERVAL - 1
      if (PLAN_COMMAND_PATTERN.test(text)) {
        state.isContractChecked = false
        state.isPlanContractPending = true
      }
      if (GOPLAN_COMMAND_PATTERN.test(text)) {
        state.isCompactArmed = true
        state.isDiscoveryReady = false
        state.isPlanAuditPending = true
        clearAuditEvents(session, PLAN_AUDIT_EVENT)
      }
      if (GIT_INSTRUCTION_PATTERN.test(text)) state.isGitInstructed = true
      if (BUILD_GRANT_PATTERN.test(text)) state.isBuildGranted = true
      if (STOP_COMMAND_PATTERN.test(text)) {
        state.isNoGateArmed = false
        state.isPlanContractPending = false
        state.isPlanAuditPending = false
      }
      if (LOG_COMMAND_PATTERN.test(text) || GO_COMMAND_PATTERN.test(text)) {
        state.isPlanAuditPending = false
      }
      const isAudit = AUDIT_COMMAND_PATTERN.test(text)
      state.isAuditInstructed = isAudit
      if (isAudit) {
        state.isPlanAuditPending = false
        clearAuditEvents(session)
      }
    })

    await ctx.session.hook('context', async (event) => {
      const session = await ctx.session.get({ sessionID: event.sessionID })
      const isSubagent = session.parentID !== undefined
      const removed = [...Object.keys(DENIED_TOOLS), ...(isSubagent ? [QUESTION_TOOL] : [])]
      removed.forEach((tool) => delete event.tools[tool])
      if (!isSubagent) {
        const state = getState(session.id)
        state.stepCount += 1
        if (isReminderDue(state.stepCount, REMINDER_STEP_INTERVAL)) {
          const contract = splitFrontmatter(readFileSync(path.join(root, 'commands', 'contract.md'), 'utf8')).body.trim()
          event.system.push({ type: 'text', text: getRoleReminder(getRole(session), contract) })
        }
      }
    })

    await ctx.tool.hook('execute.before', async (event) => {
      if (SCOUT_TOOL_PATTERN.test(event.tool ?? '')) throw new Error(SCOUT_GATE)
      if (WHATDBG_TOOL_PATTERN.test(event.tool ?? '')) throw new Error(WHATDBG_GATE)
      const denial = await Promise.resolve(denials[event.tool]?.(event)).catch((error) => 'CAROL gate failed (' + error.message + '), so this call was not run.')
      if (denial !== undefined) throw new Error(denial)
    })

    await ctx.tool.hook('execute.after', async (event) => {
      if (LING_TOOL_PATTERN.test(event.tool ?? '')) {
        const state = getState(event.sessionID)
        state.lingFiles = [...new Set([...state.lingFiles, ...getLingFiles(JSON.stringify([event.input, event.result, event.content]))])]
      }
      await Promise.resolve(finishes[event.tool]?.(event)).catch(console.error)
    })

    const stopLsp = await registerLspTool(ctx, root)

    const controller = new AbortController()
    void (async () => {
      for await (const event of ctx.event.subscribe({ types: Object.keys(executionEvents), signal: controller.signal })) {
        await executionEvents[event.type](event.data).catch(console.error)
      }
    })().catch(console.error)

    return () => {
      isClosed = true
      controller.abort()
      clearTimeout(reloadTimer)
      watchers.forEach((watcher) => watcher.close())
      stopLsp()
    }
  },
}
