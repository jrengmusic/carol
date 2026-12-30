// @amp-agent-mode {"key":"carol-conductor","label":"CONDUCTOR"}
// @amp-agent-mode {"key":"carol-oracle","label":"ORACLE"}
// @amp-agent-mode {"key":"carol-machinist","label":"MACHINIST"}

import type { PluginAPI } from '@ampcode/plugin'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const description = 'CAROL on Amp: CONDUCTOR, ORACLE and MACHINIST modes, Engineer, Auditor and Librarian child threads, and the CAROL protocol gates shared with Claude Code and OpenCode.'

const CAROL_ROOT = path.join(os.homedir(), '.carol')
const PRIMARY_ROLES = ['conductor', 'oracle', 'machinist']
const SPECIALIST_ROLES = ['engineer', 'auditor']
const LIBRARIAN_ROLE = 'librarian'
const LIBRARIAN_BACKEND = 'agy'
const CONDUCTOR_ROLE = 'conductor'
const MACHINIST_ROLE = 'machinist'
const ENGINEER_ROLE = 'engineer'
const AUDITOR_ROLE = 'auditor'
const MODE_PREFIX = 'carol-'
const DEFAULT_PROVIDER = 'anthropic/'
const SPECIALIST_TIMEOUT_MS = 15 * 60 * 1000
const SPRINT_LOG = 'carol/SPRINT-LOG.md'

const AGENT_TOOL = 'carol_agent'
const WORKER_TOOL = 'mcp__worker__run'
const SAW_TOOL = 'mcp__saw__run'
const CAROLINE_TOOL = 'mcp__caroline__run'
const SHELL_TOOL = 'shell_command'
const READ_TOOL = 'Read'
const QUESTION_TOOL = 'ask_user_choice'
const CODE_MODE_TOOLS = ['tool_search', 'code_exec']
const DENIED_TOOL_ROWS: Record<string, string> = { edit_file: 'Edit', apply_patch: 'Edit', create_file: 'Write' }
const PRIMARY_EXCLUDED_TOOLS = [...Object.keys(DENIED_TOOL_ROWS), 'Task', 'create_thread', 'web_search', 'read_web_page', ...CODE_MODE_TOOLS]
const SPECIALIST_TOOL_NAMES: Record<string, string[]> = {
  Read: [READ_TOOL],
  Bash: [SHELL_TOOL, 'shell_command_status', 'shell_command_kill'],
}

const WORKER_BACKEND_NATIVE = 'native'
const HEADLESS_BACKENDS = ['agy', 'opencode']
const WORKER_BACKENDS = [WORKER_BACKEND_NATIVE, ...HEADLESS_BACKENDS]
const COMMANDS_DIR = 'commands'
const COMMAND_CATEGORY = 'CAROL'
const COMMAND_EXTENSION = '.md'
const WORKERS_COMMAND = 'workers'
const MODEL_ALIAS_PATTERN = /`ANTHROPIC_DEFAULT_([A-Z]+)_MODEL`\s*\|\s*`([^`]+)`/g
const TOOL_LIST_PATTERN = /[^,(]+(?:\([^)]*\))?/g
const DELEGATE_PATTERN = /Agent\(([^)]*)\)/
const COMMAND_LINE_PATTERN = /^\s*\/([\w-]+)(?:\s+([\s\S]*))?$/
const ARGUMENTS_PLACEHOLDER = '$ARGUMENTS'
const SCOUT_PATTERN = /^mcp__scout__/
const WHATDBG_PATTERN = /^mcp__whatdbg__/
const NO_GATE_PATTERN = /no[ -]?gate/i
const WORKERS_COMMAND_PATTERN = /^\s*\/workers\s+(agy|opencode|native)\b/i
const GOPLAN_COMMAND_PATTERN = /^\s*\/goplan\b/i

const SCOUT_GATE = 'scout MCP is restricted to Instrumentalist (caroline --mcp profileManifest) only (CAROL.md Profiling). Write the manifest and invoke mcp__caroline__run with profileManifest.'
const WHATDBG_GATE = 'whatdbg MCP is restricted to Instrumentalist (caroline --mcp traceProgram) only (CAROL.md Debugging). Invoke mcp__caroline__run with traceProgram.'
const AGENT_MODE_GATE = 'carol_agent runs only in a CAROL mode (carol-conductor, carol-oracle, carol-machinist).'
const LIBRARIAN_WORKER_GATE = `Librarian runs headless on its own harness search, never as a native child thread. Call mcp__worker__run with role "librarian" and backend "${LIBRARIAN_BACKEND}".`
const WORKERS_NATIVE_GATE = 'Subagent backend is set to native. Delegate specialist roles via carol_agent, or run /workers agy or /workers opencode to switch to headless workers.'
const getHeadlessWorkerGate = (backend: string) => `Subagent backend is set to ${backend} (/workers ${backend}). Delegate specialist roles via mcp__worker__run with backend "${backend}", not carol_agent. Run /workers native to switch back.`
const getBackendMismatchGate = (active: string, passed: string) => `Subagent backend is set to ${active} (/workers ${active}). Pass backend "${active}" to mcp__worker__run, or run /workers ${passed} to switch.`
const getDelegateGate = (role: string, delegates: string[]) => `This role delegates only to ${delegates.join(', ') || 'no specialist'} (agent definition tools: Agent(...)). ${role} is not one of them (CAROL.md Roles).`

type Context = { role: string; isSubagent: boolean; rootID: string; threadID: string }
type Verdict = { action: 'allow' } | { action: 'reject-and-continue'; message: string } | { action: 'modify'; input: Record<string, unknown> }
type LiveSubagent = { id: string; role: string; busy: boolean }

const ALLOW: Verdict = { action: 'allow' }
const reject = (message: string): Verdict => ({ action: 'reject-and-continue', message })

function readText(file: string) {
  return readFileSync(path.join(CAROL_ROOT, file), 'utf8')
}

function readJson(file: string) {
  const target = path.join(CAROL_ROOT, file)
  return existsSync(target) ? JSON.parse(readFileSync(target, 'utf8')) : {}
}

function splitToolList(value: string | undefined) {
  return (value?.match(TOOL_LIST_PATTERN) ?? []).map((entry) => entry.trim()).filter(Boolean)
}

function getOutputText(output: unknown): string {
  if (typeof output === 'string') return output
  if (Array.isArray(output)) return output.map((block) => getOutputText(block?.text ?? block)).join('\n')
  if (output !== null && typeof output === 'object' && Array.isArray((output as { content?: unknown[] }).content)) return getOutputText((output as { content: unknown[] }).content)
  return output === undefined ? '' : JSON.stringify(output)
}

function makeState() {
  return {
    armedAtMs: 0,
    continuation: '',
    isNoGateArmed: false,
    isGitInstructed: false,
    isPlanAuditPending: false,
    isAuditInstructed: false,
    isPlanContractPending: false,
    isContractChecked: false,
    isBuildGranted: false,
    isSprintLogInjected: false,
    promptCount: 0,
    isStopHookActive: false,
    isDiscoveryReady: false,
    searchedThreads: new Set<string>(),
    lingFiles: new Map<string, string[]>(),
    workerBackend: WORKER_BACKEND_NATIVE,
    unreadBriefPaths: new Set<string>(),
    sprint: undefined as unknown,
    liveSubagents: { logMs: 0, agents: [] as LiveSubagent[] },
  }
}

export default async function (amp: PluginAPI) {
  const sawGate = await import(path.join(CAROL_ROOT, 'claude/hooks/saw-gate.mjs'))
  const sprintGate = await import(path.join(CAROL_ROOT, 'claude/hooks/sprint-gate.mjs'))
  const sprintLog = await import(path.join(CAROL_ROOT, 'claude/hooks/sprint-log.mjs'))
  const source = await import(path.join(CAROL_ROOT, 'opencode/plugins/carol/source.js'))

  const directory = amp.system.workspaceRoot === null ? process.cwd() : amp.helpers.filePathFromURI(amp.system.workspaceRoot)
  const overrides = readJson('amp/agents.json')
  const aliases = Object.fromEntries([...readText('cast/anthropic.md').matchAll(MODEL_ALIAS_PATTERN)].map((match) => [match[1].toLowerCase(), match[2]]))
  const sessionStart = source.readSessionStart(CAROL_ROOT) ?? ''

  const roleByName = new Map<string, string>()
  const delegatesByRole = new Map<string, string[]>()
  const specialists = new Map<string, ReturnType<PluginAPI['createAgent']>>()

  function readDefinition(role: string) {
    const { fields, body } = source.splitFrontmatter(readText('agents/' + role + '.md'))
    const raw = aliases[fields.model] ?? fields.model
    const model = overrides[role]?.model ?? (raw.includes('/') ? raw : DEFAULT_PROVIDER + raw)
    const reasoningEffort = overrides[role]?.effort ?? fields.effort
    roleByName.set(fields.name, role)
    return { fields, body: body.trim(), model, reasoningEffort }
  }

  for (const role of PRIMARY_ROLES) {
    const { fields, body, model, reasoningEffort } = readDefinition(role)
    const delegates = (fields.tools?.match(DELEGATE_PATTERN)?.[1] ?? '').split(',').map((entry: string) => entry.trim().toLowerCase()).filter(Boolean)
    delegatesByRole.set(role, delegates)
    const agent = amp.createAgent({
      name: fields.name,
      model,
      reasoningEffort,
      instructions: [sessionStart, body].join('\n\n'),
      tools: { exclude: PRIMARY_EXCLUDED_TOOLS },
      display: { label: fields.name },
    })
    amp.registerAgentMode({ key: MODE_PREFIX + role, label: fields.name, description: fields.description, agent: agent.definition })
  }

  for (const role of SPECIALIST_ROLES) {
    const { fields, body, model, reasoningEffort } = readDefinition(role)
    const tools = splitToolList(fields.tools).flatMap((entry) => (entry.startsWith('mcp__') ? [entry] : SPECIALIST_TOOL_NAMES[entry] ?? []))
    specialists.set(role, amp.createAgent({
      name: fields.name,
      model,
      reasoningEffort,
      instructions: body,
      tools: { include: ['skill', ...tools], exclude: CODE_MODE_TOOLS },
      display: { label: fields.name },
    }))
  }

  const contexts = new Map<string, Context>()
  const states = new Map<string, ReturnType<typeof makeState>>()
  const sprintEvents = new Map<string, string>()

  function getState(rootID: string) {
    if (!states.has(rootID)) states.set(rootID, { ...makeState(), sprint: sprintGate.EMPTY_SPRINT })
    return states.get(rootID)!
  }

  async function getContext(thread: { id: string; agent(): Promise<{ definition: { kind: string; name?: string } }>; parentThreadID(): Promise<string | null> }) {
    if (!contexts.has(thread.id)) {
      const definition = (await thread.agent()).definition
      const role = definition.kind === 'agent-definition' ? roleByName.get(definition.name ?? '') ?? '' : ''
      const isSubagent = SPECIALIST_ROLES.includes(role)
      const rootID = isSubagent ? (await thread.parentThreadID()) ?? thread.id : thread.id
      contexts.set(thread.id, { role, isSubagent, rootID, threadID: thread.id })
    }
    return contexts.get(thread.id)!
  }

  const isConductor = (context: Context) => context.role === CONDUCTOR_ROLE && !context.isSubagent
  const canApply = (context: Context) => !context.isSubagent || sawGate.isApplyAgent(context.role)
  const isLingActive = () => {
    const manifest = path.join(directory, sawGate.LING_MANIFEST)
    return existsSync(manifest) && sawGate.isLingIndexed(readFileSync(manifest, 'utf8'), (relative: string) => existsSync(path.join(directory, relative)))
  }
  const getSeenLingFiles = (context: Context) => (isLingActive() ? (getState(context.rootID).lingFiles.get(context.threadID) ?? []) : undefined)
  const isDiscoverySurface = () => existsSync(path.join(directory, sawGate.LING_MANIFEST)) || existsSync(path.join(directory, sawGate.FRAMEWORK_MODULES_MANIFEST))
  const getSprintLogMs = () => (existsSync(path.join(directory, SPRINT_LOG)) ? statSync(path.join(directory, SPRINT_LOG)).mtimeMs : 0)
  const readSprintEvents = (state: ReturnType<typeof makeState>) => sprintGate.getSprintEvents(state.sprint, getSprintLogMs())
  const addSprintEvent = (state: ReturnType<typeof makeState>, event: string) => { state.sprint = sprintGate.getSprintWith(state.sprint, getSprintLogMs(), event) }
  const getUnreadBriefPaths = (state: ReturnType<typeof makeState>) => [...state.unreadBriefPaths].filter((target) => statSync(target, { throwIfNoEntry: false })?.isFile() === true && sawGate.getReadDenial(target, true) === undefined)

  function readLiveSubagents(state: ReturnType<typeof makeState>) {
    return state.liveSubagents.logMs === getSprintLogMs() ? state.liveSubagents.agents : []
  }

  function upsertLiveSubagent(state: ReturnType<typeof makeState>, id: string, role: string, busy: boolean) {
    const rest = readLiveSubagents(state).filter((entry) => entry.id !== id)
    state.liveSubagents = { logMs: getSprintLogMs(), agents: [...rest, { id, role, busy }] }
  }

  function armNoGate(state: ReturnType<typeof makeState>) {
    state.isNoGateArmed = true
    state.armedAtMs = Date.now()
  }

  function readManifestText(input: Record<string, unknown>) {
    const manifest = input.manifest === undefined ? '' : sprintGate.getAbsolutePath(String(input.directory ?? directory), String(input.manifest))
    return manifest !== '' && existsSync(manifest) ? readFileSync(manifest, 'utf8') : ''
  }


  function getDelegationDenial(toolUseID: string, role: string, prompt: unknown, context: Context, isResume: boolean) {
    const state = getState(context.rootID)
    const delegates = delegatesByRole.get(context.role) ?? []
    if (!delegates.includes(role)) return getDelegateGate(role, delegates)
    if (role === AUDITOR_ROLE) {
      const scopeDenial = sprintGate.getAuditScopeDenial(prompt, state.isPlanAuditPending)
      if (scopeDenial !== undefined) return scopeDenial
    }
    if (!isConductor(context)) return undefined
    const reuseDenial = sprintGate.getSubagentReuseDenial({ role, liveSubagents: readLiveSubagents(state), isResume })
    if (reuseDenial !== undefined) return reuseDenial
    if (role === ENGINEER_ROLE) {
      const briefDenial = sprintGate.getBriefReadDenial(getUnreadBriefPaths(state))
      if (briefDenial !== undefined) return briefDenial
      state.isPlanAuditPending = false
    }
    if (role !== AUDITOR_ROLE) return undefined
    const auditDenial = sprintGate.getAuditDenial({
      events: readSprintEvents(state),
      isNoGateArmed: state.isNoGateArmed,
      isAuditInstructed: state.isAuditInstructed,
      isPlanAuditPending: state.isPlanAuditPending,
    })
    if (auditDenial !== undefined) return auditDenial
    const auditEvent = state.isPlanAuditPending ? sprintGate.PLAN_AUDIT_EVENT : sprintGate.AUDIT_EVENT
    addSprintEvent(state, auditEvent)
    sprintEvents.set(toolUseID, auditEvent)
    return undefined
  }

  const getPlanReadDenialFor = (context: Context, targets: string[]) => {
    const state = getState(context.rootID)
    return sprintGate.getPlanReadDenial({
      targets,
      isAuditor: context.role === AUDITOR_ROLE,
      isPlanAuditPending: state.isPlanAuditPending,
      isDiscoverySurface: isDiscoverySurface(),
      isSearchReady: state.searchedThreads.has(context.threadID),
    })
  }

  type Check = (input: Record<string, unknown>, context: Context, toolUseID: string) => Verdict | string | undefined

  const checks: Record<string, Check> = {
    [SHELL_TOOL]: (input, context) => {
      const command = String(input.command ?? '')
      const denial = sawGate.getShellDenial(command, context.isSubagent, canApply(context), SAW_TOOL) ?? sprintGate.getShellGitDenial(command, !context.isSubagent && context.role === MACHINIST_ROLE)
      if (denial !== undefined) return denial
      const guarded = sawGate.getGuardedCommand(command, context.isSubagent, canApply(context))
      return guarded !== command && process.platform !== 'win32' ? { action: 'modify', input: { ...input, command: guarded } } : undefined
    },
    [READ_TOOL]: (input) => sawGate.getReadToolDenial(input.path, SAW_TOOL),
    [SAW_TOOL]: (input, context) => {
      const runArguments = (input.arguments as unknown[]) ?? []
      const state = getState(context.rootID)
      const lingFiles = getSeenLingFiles(context)
      const denial = sawGate.getRunDenial(runArguments, input.directory ?? directory, context.isSubagent, canApply(context), lingFiles !== undefined, isConductor(context), lingFiles) ?? getPlanReadDenialFor(context, sprintGate.getRunTargets(runArguments, String(input.directory ?? directory)))
      if (denial !== undefined) return denial
      const logDenial = sprintGate.getSprintLogDenial({ runArguments, directory: String(input.directory ?? directory), stdin: input.stdin, isConductorSession: isConductor(context) })
      if (logDenial !== undefined) return logDenial
      const planDenial = sprintGate.getPlanWriteDenial({
        runArguments,
        directory: String(input.directory ?? directory),
        stdin: input.stdin,
        isConductorSession: isConductor(context),
        isDiscoverySurface: isDiscoverySurface(),
        isDiscoveryReady: state.isDiscoveryReady,
        isContractChecked: state.isContractChecked,
      })
      if (planDenial !== undefined) setContractChecked(state)
      return planDenial
    },
    [CAROLINE_TOOL]: (input, context, toolUseID) => {
      const state = getState(context.rootID)
      const manifestText = readManifestText(input)
      const gitDenial = sprintGate.getGitCallDenial({
        input,
        manifestText,
        isGitInstructed: state.isGitInstructed,
        isSubagent: context.isSubagent,
        isMachinistSession: !context.isSubagent && context.role === MACHINIST_ROLE,
      })
      if (gitDenial !== undefined) return gitDenial
      const events = readSprintEvents(state)
      const denial = sprintGate.getBuildDenial({
        input,
        manifestText,
        events,
        isConductorSession: isConductor(context),
        isBuildGranted: state.isBuildGranted,
        isPlanAuditPending: state.isPlanAuditPending,
        unreadBriefPaths: isConductor(context) ? getUnreadBriefPaths(state) : [],
      })
      if (denial === undefined && isConductor(context) && sprintGate.isSlotBuild(input, manifestText, state.isBuildGranted)) {
        addSprintEvent(state, sprintGate.BUILD_EVENT)
        sprintEvents.set(toolUseID, sprintGate.BUILD_EVENT)
      }
      return denial
    },
    [QUESTION_TOOL]: (input, context) => {
      const state = getState(context.rootID)
      if (isConductor(context) && state.isNoGateArmed) return sprintGate.STEP_GATE
      if (!context.isSubagent && !state.isContractChecked) {
        setContractChecked(state)
        return sprintGate.CONTRACT_GATE
      }
      return sprintGate.getQuestionSourceDenial({ questions: input, isConductorSession: isConductor(context) })
    },
    [AGENT_TOOL]: (input, context, toolUseID) => {
      if (String(input.role ?? '').toLowerCase() === LIBRARIAN_ROLE) return LIBRARIAN_WORKER_GATE
      const backend = getState(context.rootID).workerBackend
      if (HEADLESS_BACKENDS.includes(backend)) return getHeadlessWorkerGate(backend)
      return getDelegationDenial(toolUseID, String(input.role ?? '').toLowerCase(), input.prompt, context, typeof input.id === 'string' && input.id !== '')
    },
    [WORKER_TOOL]: (input, context, toolUseID) => {
      const role = String(input.role ?? '').toLowerCase()
      if (role === LIBRARIAN_ROLE) return getDelegationDenial(toolUseID, role, input.prompt, context, false)
      const backend = getState(context.rootID).workerBackend
      if (!HEADLESS_BACKENDS.includes(backend)) return WORKERS_NATIVE_GATE
      const passed = String(input.backend ?? HEADLESS_BACKENDS[0]).toLowerCase()
      if (passed !== backend) return getBackendMismatchGate(backend, passed)
      return getDelegationDenial(toolUseID, String(input.role ?? '').toLowerCase(), input.prompt, context, false)
    },
    ...Object.fromEntries(Object.entries(DENIED_TOOL_ROWS).map(([tool, row]) => [tool, () => sawGate.getToolDenial(row, SAW_TOOL)])),
  }

  function addBriefPaths(context: Context, role: string, text: string) {
    if (role !== ENGINEER_ROLE || !isConductor(context)) return
    const state = getState(context.rootID)
    sprintGate.getBriefPaths(text).forEach((target: string) => state.unreadBriefPaths.add(sprintGate.getAbsolutePath(directory, target)))
  }

  function setContractChecked(state: ReturnType<typeof makeState>) {
    state.isContractChecked = true
    state.isPlanContractPending = false
  }

  type Finish = (input: Record<string, unknown>, context: Context, output: unknown) => void

  const finishes: Record<string, Finish> = {
    [SAW_TOOL]: (input, context) => {
      if (context.isSubagent) return
      const state = getState(context.rootID)
      const runArguments = ((input.arguments as unknown[]) ?? []).map(String)
      sprintGate.getReadPaths(runArguments).forEach((target: string) => state.unreadBriefPaths.delete(sprintGate.getAbsolutePath(String(input.directory ?? directory), target)))
      if (isConductor(context) && sprintGate.isPlanWrite(runArguments, String(input.directory ?? directory)) && runArguments.includes('--apply')) state.isPlanAuditPending = true
    },
    [CAROLINE_TOOL]: (input, context) => {
      if (isConductor(context) && sprintGate.isDiscoveryCall(input, readManifestText(input))) getState(context.rootID).isDiscoveryReady = true
      if (sprintGate.isQueryCall(input)) getState(context.rootID).searchedThreads.add(context.threadID)
    },
    [QUESTION_TOOL]: (input, context, output) => {
      const state = getState(context.rootID)
      state.isContractChecked = false
      if (NO_GATE_PATTERN.test(getOutputText(output))) armNoGate(state)
    },
    [WORKER_TOOL]: (input, context, output) => addBriefPaths(context, String(input.role ?? '').toLowerCase(), getOutputText(output)),
    [AGENT_TOOL]: (input, context, output) => addBriefPaths(context, String(input.role ?? '').toLowerCase(), getOutputText(output)),
  }

  amp.registerTool({
    name: AGENT_TOOL,
    title: 'CAROL specialist',
    defer: false,
    description: 'Run a CAROL specialist (engineer, librarian, auditor) in a child thread on the model of its agent definition, and return its final report. Pass id from an earlier result to send the next task to that live specialist and keep its context. Only CAROL modes call this tool.',
    inputSchema: {
      type: 'object',
      properties: {
        role: { type: 'string', enum: SPECIALIST_ROLES },
        prompt: { type: 'string', description: 'The complete delegation brief.' },
        id: { type: 'string', description: 'Thread ID of a live specialist of the same role, from an earlier carol_agent result.' },
      },
      required: ['role', 'prompt'],
    },
    async execute(input, ctx) {
      const role = String(input.role).toLowerCase()
      const context = await getContext(ctx.thread)
      const state = getState(context.rootID)
      const resumeID = typeof input.id === 'string' && input.id !== '' ? input.id : undefined
      const child = resumeID === undefined ? await specialists.get(role)!.createThread({ parentThreadID: ctx.thread.id }) : amp.threads.get(resumeID as `T-${string}`)
      upsertLiveSubagent(state, child.id, role, true)
      ctx.signal.addEventListener('abort', () => void child.cancel())
      try {
        await child.appendUserMessage({ type: 'user-message', content: String(input.prompt) })
        const reply = await child.waitForResponse({ timeoutMs: SPECIALIST_TIMEOUT_MS })
        const text = reply.content.filter((block) => block.type === 'text').map((block) => (block as { text: string }).text).join('\n')
        return text + '\n\nid: ' + child.id
      } finally {
        upsertLiveSubagent(state, child.id, role, false)
      }
    },
  })

  amp.on('tool.call', async (event, ctx) => {
    try {
      const context = await getContext(ctx.thread)
      if (context.role === '') return event.tool === AGENT_TOOL ? reject(AGENT_MODE_GATE) : ALLOW
      if (SCOUT_PATTERN.test(event.tool)) return reject(SCOUT_GATE)
      if (WHATDBG_PATTERN.test(event.tool)) return reject(WHATDBG_GATE)
      const verdict = checks[event.tool]?.(event.input, context, event.toolUseID)
      if (verdict === undefined) return ALLOW
      return typeof verdict === 'string' ? reject(verdict) : verdict
    } catch (error) {
      return reject('CAROL gate failed (' + (error as Error).message + '), so this call was not run.')
    }
  })

  amp.on('tool.result', async (event, ctx) => {
    const context = await getContext(ctx.thread)
    if (context.role === '') return
    if (sawGate.LING_TOOL_PATTERN.test(event.tool)) {
      const seen = getState(context.rootID).lingFiles
      seen.set(context.threadID, [...new Set([...(seen.get(context.threadID) ?? []), ...sawGate.getLingFiles(JSON.stringify([event.input, event.output]))])])
    }
    const sprintEvent = sprintEvents.get(event.toolUseID)
    sprintEvents.delete(event.toolUseID)
    if (event.status !== 'done') {
      if (sprintEvent !== undefined) {
        const state = getState(context.rootID)
        state.sprint = sprintGate.getSprintWithoutLast(state.sprint, getSprintLogMs(), sprintEvent)
      }
      return
    }
    finishes[event.tool]?.(event.input, context, event.output)
  })

  function readCommandContext(text: string) {
    const match = text.match(COMMAND_LINE_PATTERN)
    if (match === null) return undefined
    const file = path.join(CAROL_ROOT, 'commands', match[1] + '.md')
    if (!existsSync(file)) return undefined
    const body = source.splitFrontmatter(readFileSync(file, 'utf8')).body.trim()
    return body === '' ? undefined : 'ARCHITECT ran /' + match[1] + '. Command:\n\n' + body.split(ARGUMENTS_PLACEHOLDER).join((match[2] ?? '').trim())
  }

  function readContractReminder(role: string) {
    const contract = source.splitFrontmatter(readText('commands/contract.md')).body.trim()
    return sprintGate.getRoleReminder(role, contract)
  }
  function readSprintLogContext(context: Context, state: ReturnType<typeof makeState>) {
    if (state.isSprintLogInjected) return undefined
    state.isSprintLogInjected = true
    const target = path.join(directory, SPRINT_LOG)
    if (context.role !== CONDUCTOR_ROLE || !existsSync(target)) return undefined
    const entry = sprintLog.extractLatestSprintEntry(readFileSync(target, 'utf8'))
    return entry === undefined ? undefined : sprintLog.formatSprintLogContext(entry)
  }

  function applyPrompt(state: ReturnType<typeof makeState>, text: string) {
    if (NO_GATE_PATTERN.test(text)) armNoGate(state)
    if (sprintGate.GIT_INSTRUCTION_PATTERN.test(text)) state.isGitInstructed = true
    if (sprintGate.BUILD_GRANT_PATTERN.test(text)) state.isBuildGranted = true
    if (sprintGate.STOP_COMMAND_PATTERN.test(text)) {
      state.isNoGateArmed = false
      state.isPlanContractPending = false
      state.isPlanAuditPending = false
    }
    if (sprintGate.LOG_COMMAND_PATTERN.test(text) || sprintGate.GO_COMMAND_PATTERN.test(text)) state.isPlanAuditPending = false
    state.isAuditInstructed = sprintGate.AUDIT_COMMAND_PATTERN.test(text)
    if (state.isAuditInstructed) {
      state.isPlanAuditPending = false
      state.sprint = sprintGate.getSprintWithout(state.sprint, getSprintLogMs(), sprintGate.AUDIT_EVENT)
    }
    const workers = text.match(WORKERS_COMMAND_PATTERN)
    if (workers !== null) state.workerBackend = workers[1].toLowerCase()
    if (sprintGate.PLAN_COMMAND_PATTERN.test(text)) {
      state.isContractChecked = false
      state.isPlanContractPending = true
    }
    if (GOPLAN_COMMAND_PATTERN.test(text)) {
      state.isDiscoveryReady = false
      state.isPlanAuditPending = true
      state.sprint = sprintGate.getSprintWithout(state.sprint, getSprintLogMs(), sprintGate.PLAN_AUDIT_EVENT)
    }
  }

  amp.on('agent.start', async (event, ctx) => {
    const context = await getContext(ctx.thread)
    if (context.role === '' || context.isSubagent) return {}
    const state = getState(context.rootID)
    const isContinuation = state.continuation !== '' && event.message === state.continuation
    state.continuation = ''
    if (isContinuation) return {}
    applyPrompt(state, event.message)
    state.promptCount += 1
    const isReminderDue = sprintGate.HEY_COMMAND_PATTERN.test(event.message) || sprintGate.isReminderDue(state.promptCount, sprintGate.REMINDER_PROMPT_INTERVAL)
    const reminder = isReminderDue ? readContractReminder(context.role) : undefined
    const injected = [readSprintLogContext(context, state), readCommandContext(event.message), reminder].filter((value) => value !== undefined)
    return injected.length === 0 ? {} : { message: { content: injected.join('\n\n') } }
  })

  amp.on('agent.end', async (event, ctx) => {
    const context = await getContext(ctx.thread)
    if (context.role === '' || context.isSubagent) return
    const state = getState(context.rootID)
    if (event.status === 'cancelled') {
      state.isNoGateArmed = false
      state.isStopHookActive = false
      return
    }
    if (event.status !== 'done') return
    if (isConductor(context) && state.isNoGateArmed && getSprintLogMs() > state.armedAtMs) state.isNoGateArmed = false
    const lastAssistant = event.messages.findLast((message) => message.role === 'assistant')
    const lastAssistantMessage = lastAssistant?.role === 'assistant' ? lastAssistant.content.filter((block) => block.type === 'text').map((block) => (block as { text: string }).text).join('\n') : ''
    const isStopHookActive = state.isStopHookActive
    state.isStopHookActive = false
    const planStopBlock = sprintGate.getPlanStopBlock({
      isConductorSession: isConductor(context),
      isPlanContractPending: state.isPlanContractPending,
      isStopHookActive,
    })
    const skippedReadBlock = planStopBlock === undefined ? sprintGate.getSkippedReadBlock({ lastAssistantMessage, isStopHookActive }) : undefined
    const questionStopBlock = sprintGate.getQuestionStopBlock({ lastAssistantMessage, isConductorSession: isConductor(context), isNoGateArmed: state.isNoGateArmed, isStopHookActive })
    const block = planStopBlock ?? skippedReadBlock ?? questionStopBlock
    if (block !== undefined && block !== skippedReadBlock) setContractChecked(state)
    if (block === undefined) return
    state.isStopHookActive = true
    state.continuation = block
    return { action: 'continue', userMessage: block }
  })

  const commandsDirectory = path.join(CAROL_ROOT, COMMANDS_DIR)
  if (existsSync(commandsDirectory)) {
    for (const file of readdirSync(commandsDirectory).filter((entry) => entry.endsWith(COMMAND_EXTENSION)).sort()) {
      const name = path.basename(file, COMMAND_EXTENSION)
      const { fields, body } = source.splitFrontmatter(readFileSync(path.join(commandsDirectory, file), 'utf8'))
      const hasArguments = body.includes(ARGUMENTS_PLACEHOLDER)
      amp.registerCommand(
        MODE_PREFIX + name,
        { title: '/' + name, category: COMMAND_CATEGORY, description: fields.description },
        async (ctx) => {
          if (ctx.thread === undefined) {
            await ctx.ui.notify('Open a thread to run /' + name + '.')
          } else if (name === WORKERS_COMMAND) {
            const context = await getContext(ctx.thread)
            const current = getState(context.rootID).workerBackend
            const selected = await ctx.ui.select({
              title: 'CAROL: /workers',
              message: 'Select subagent backend',
              initialValue: current,
              options: WORKER_BACKENDS,
            })
            if (selected !== undefined) await ctx.thread.appendUserMessage({ type: 'user-message', content: '/' + name + ' ' + selected })
          } else {
            await ctx.ui.insertPromptText('/' + name + (hasArguments ? ' ' : ''))
          }
        },
      )
    }
  }
}
