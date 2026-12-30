#!/usr/bin/env bun
import { Database } from 'bun:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DEFAULT_ROLE = 'CONDUCTOR'
const MACHINIST_ROLE = 'MACHINIST'
const ENGINEER_AGENT = 'engineer'
const AUDITOR_AGENT = 'auditor'
const SPECIALIST_AGENTS = ['engineer', 'librarian', 'auditor']
const WORKER_BACKEND_NATIVE = 'native'
const WORKER_BACKEND_CLAUDE = 'claude'
const WORKER_BACKEND_OPENCODE = 'opencode'
const HEADLESS_BACKENDS = [WORKER_BACKEND_CLAUDE, WORKER_BACKEND_OPENCODE]
const ROLE_FILE = '.carol-role'
const SPRINT_LOG = 'carol/SPRINT-LOG.md'
const CONTRACT_COMMAND_FILE = path.join('commands', 'contract.md')

const NO_GATE_PATTERN = /no[ -]?gate/i
const GOPLAN_COMMAND_PATTERN = /^\s*\/goplan\b/i
const TRUTH_COMMAND_PATTERN = /^\s*\/truth(?:\s|$)/i
const WORKERS_COMMAND_PATTERN = /^\s*\/workers\s+(claude|opencode|native)\b/i
const FRONTMATTER_PATTERN = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/
const TRUTH_COMMAND_FILE = path.join('commands', 'truth.md')
const AGENTS_DIR = 'agents'

const SCOUT_SERVER_PATTERN = /^(?:carol_)?scout$/
const WHATDBG_SERVER_PATTERN = /^(?:carol_)?whatdbg$/
const SAW_SERVER_PATTERN = /^(?:carol_)?saw$/
const CAROLINE_SERVER_PATTERN = /^(?:carol_)?caroline$/
const WORKER_SERVER_PATTERN = /^(?:carol_)?worker$/
const LING_SERVER_PATTERN = /^(?:carol_)?ling$/
const WORKER_RUN_TOOL = 'run'
const MCP_TOOL_NAME = 'call_mcp_tool'
const DIRECT_MCP_TOOL_PATTERN = /^mcp_((?:carol_)?(?:scout|whatdbg|saw|caroline|worker|ling))_(.+)$/
const SAW_MCP_TOOL = 'carol_saw'
const SCOUT_GATE = 'scout MCP is restricted to Instrumentalist (caroline --mcp profileManifest) only (CAROL.md Profiling). Write the manifest and invoke caroline --mcp with profileManifest.'
const WHATDBG_GATE = 'whatdbg MCP is restricted to Instrumentalist (caroline --mcp traceProgram) only (CAROL.md Debugging). Invoke caroline --mcp with traceProgram.'
const MACHINIST_ENGINEER_GATE = 'MACHINIST never delegates to Engineer (CAROL.md Roles).'
const getHeadlessWorkerGate = (backend) => `Subagent backend is ${backend} (/workers ${backend}). Delegate specialist roles via carol_worker run with backend "${backend}", not invoke_subagent. Run /workers native to switch back.`
const getBackendMismatchGate = (active, passed) => `Subagent backend is ${active} (/workers ${active}). Pass backend "${active}" to carol_worker run, or run /workers ${passed} to switch.`
const WORKERS_NATIVE_GATE = 'Subagent backend is native. Delegate specialist roles via invoke_subagent, or run /workers claude or /workers opencode to switch to headless workers.'
const ENGINEER_RESULT_PATTERN = /^\{.*"role":"engineer".*\}$/m
const TOOL_RESULT_TYPE = 'GENERIC'
const ASSISTANT_TYPE = 'PLANNER_RESPONSE'
const TURN_COMPLETE_REASON = 'NO_TOOL_CALL'

const CAROL_ROOT = process.env.CAROL_ROOT || path.join(os.homedir(), '.carol')
const STATE_DIR = path.join(CAROL_ROOT, '.tmp')
const SUMMARIES_DB = 'conversation_summaries.db'
const DEFAULT_AGY_DIR = path.join(os.homedir(), '.gemini', 'antigravity-cli')
const AGY_MCP_DIR = path.join(DEFAULT_AGY_DIR, 'mcp')
const AGY_MCP_SCHEMA_FILE_PATTERN = /^(?:[^/\\]+\.json|instructions\.md)$/i
const AGY_MCP_SCHEMA_DEPTH = 2
const PATH_SPLIT_PATTERN = /[/\\]/
const SQLITE_TIMEOUT_MS = 1000
const AGY_PLUGIN_AGENTS_DIR = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'carol', 'agents')
const MODEL_LINE_PATTERN = /^model:\s*(\S+)/m
const CLAUDE_MODEL_PATTERN = /^claude-/i
const AGY_SUBAGENT_MODELS = Object.freeze({
  engineer: 'Gemini Helium (Medium)',
  librarian: 'Gemini Helium (Medium)',
})
const AGY_CLAUDE_SUBAGENT_MODELS = Object.freeze({
  engineer: 'flash',
  librarian: 'flash',
})
const AGY_PINNED_MODEL_GATE = 'Pass the pinned Model for this subagent (CAROL.md Subagent Model). Expected Model:'

function isInsideMcpDir(mcpDir, resolvedPath) {
  const relative = path.relative(mcpDir, resolvedPath)
  const parts = relative.split(PATH_SPLIT_PATTERN)
  return !path.isAbsolute(relative)
    && parts.length === AGY_MCP_SCHEMA_DEPTH
    && parts[0] !== ''
    && parts[0] !== '.'
    && parts[0] !== '..'
    && !parts[0].includes(':')
    && AGY_MCP_SCHEMA_FILE_PATTERN.test(parts[1])
}

function isAgyMcpSchemaPath(payload, filePath) {
  if (typeof filePath !== 'string' || filePath === '') return false
  const resolved = path.resolve(filePath)
  const payloadMcpDir = payload.artifactDirectoryPath
    ? path.resolve(payload.artifactDirectoryPath, '..', '..', 'mcp')
    : AGY_MCP_DIR
  return isInsideMcpDir(payloadMcpDir, resolved) || isInsideMcpDir(AGY_MCP_DIR, resolved)
}

function getRole(meta) {
  if (meta && !meta.isSubagent && meta.agentName) return meta.agentName.toUpperCase()
  if (process.env.CAROL_ROLE) return process.env.CAROL_ROLE.toUpperCase()
  const rolePath = path.join(CAROL_ROOT, ROLE_FILE)
  if (fs.existsSync(rolePath)) {
    const value = fs.readFileSync(rolePath, 'utf8').trim()
    if (value) return value.toUpperCase()
  }
  return DEFAULT_ROLE
}

function getStatePath(conversationId) {
  const safeId = String(conversationId || 'default').replace(/[^A-Za-z0-9_-]/g, '_')
  return path.join(STATE_DIR, 'agy-gate-' + safeId + '.json')
}

function makeState(sprintGate) {
  return {
    armedAtMs: 0,
    isNoGateArmed: false,
    isGitInstructed: false,
    isPlanAuditPending: false,
    isAuditInstructed: false,
    isPlanContractPending: false,
    isContractChecked: false,
    isBuildGranted: false,
    lastUserInput: '',
    contractReads: [],
    isSprintLogInjected: false,
    stepCount: 0,
    sprint: sprintGate.EMPTY_SPRINT,
    unreadBriefPaths: [],
    briefStepIndex: -1,
    isDiscoveryReady: false,
    isSearchReady: false,
    lingFiles: [],
    workerBackend: WORKER_BACKEND_NATIVE
  }
}

function loadState(sprintGate, conversationId) {
  const statePath = getStatePath(conversationId)
  if (fs.existsSync(statePath)) {
    try {
      return { ...makeState(sprintGate), ...JSON.parse(fs.readFileSync(statePath, 'utf8')) }
    } catch {}
  }
  return makeState(sprintGate)
}

function saveState(conversationId, state) {
  fs.mkdirSync(STATE_DIR, { recursive: true })
  const statePath = getStatePath(conversationId)
  const tmpPath = statePath + '.' + process.pid + '.tmp'
  fs.writeFileSync(tmpPath, JSON.stringify(state))
  fs.renameSync(tmpPath, statePath)
}
function openReadOnlyDb(dbPath) {
  const db = new Database(dbPath)
  db.exec('PRAGMA busy_timeout = ' + SQLITE_TIMEOUT_MS)
  db.exec('PRAGMA query_only = ON')
  return db
}

function getConversationMeta(payload) {
  const workerRole = String(process.env.CAROL_WORKER_ROLE || '').trim().toLowerCase()
  if (workerRole) {
    return { agentName: workerRole, isSubagent: true, parentId: '' }
  }
  const main = { agentName: '', isSubagent: false, parentId: '' }
  const conversationId = String(payload.conversationId || '')
  const dbPath = payload.artifactDirectoryPath
    ? path.resolve(payload.artifactDirectoryPath, '..', '..', SUMMARIES_DB)
    : path.join(DEFAULT_AGY_DIR, SUMMARIES_DB)
  if (!conversationId || !fs.existsSync(dbPath)) return main
  const db = openReadOnlyDb(dbPath)
  try {
    const row = db
      .prepare('SELECT agent_name, parent_conversation_id, nesting_depth FROM conversation_summaries WHERE conversation_id = ?')
      .get(conversationId)
    if (!row) return main
    return {
      agentName: String(row.agent_name || ''),
      isSubagent: Number(row.nesting_depth) > 0 || Boolean(row.parent_conversation_id),
      parentId: String(row.parent_conversation_id || '')
    }
  } finally {
    db.close()
  }
}

function getExpectedAgyModel(targetRole) {
  const filePath = path.join(AGY_PLUGIN_AGENTS_DIR, targetRole + '.md')
  if (!fs.existsSync(filePath)) return undefined
  const match = fs.readFileSync(filePath, 'utf8').match(FRONTMATTER_PATTERN)
  return match ? match[0].match(MODEL_LINE_PATTERN)?.[1] : undefined
}

async function getLiveSubagents(payload) {
  const conversationId = String(payload.conversationId || '')
  const dbPath = payload.artifactDirectoryPath
    ? path.resolve(payload.artifactDirectoryPath, '..', '..', SUMMARIES_DB)
    : path.join(DEFAULT_AGY_DIR, SUMMARIES_DB)
  if (!conversationId || !fs.existsSync(dbPath)) return []
  const sprintLogMs = getSprintLogMs(getWorkspaceDirectory(payload))
  const db = openReadOnlyDb(dbPath)
  try {
    const rows = db
      .prepare('SELECT conversation_id, agent_name, not_fully_idle, last_modified_time FROM conversation_summaries WHERE parent_conversation_id = ? AND killed = 0')
      .all(conversationId)
    return rows
      .filter((row) => sprintLogMs === 0 || Date.parse(String(row.last_modified_time || '')) >= sprintLogMs)
      .map((row) => ({
        id: String(row.conversation_id || ''),
        role: String(row.agent_name || '').toLowerCase(),
        busy: Number(row.not_fully_idle) > 0
      }))
  } finally {
    db.close()
  }
}

function canApply(gate, meta) {
  return !meta.isSubagent || gate.isApplyAgent(meta.agentName)
}

function getCommandOutput(gate, command, meta) {
  const guarded = gate.getGuardedCommand(command, meta.isSubagent, canApply(gate, meta))
  const isRewritten = guarded !== command && process.platform !== 'win32'
  return isRewritten ? { decision: 'allow', overwrite: { CommandLine: guarded } } : { decision: 'allow' }
}

function getSprintLogMs(cwd) {
  const logPath = path.join(cwd, SPRINT_LOG)
  return fs.existsSync(logPath) ? fs.statSync(logPath).mtimeMs : 0
}

function isSprintLogNewer(cwd, armedAtMs) {
  return getSprintLogMs(cwd) > armedAtMs
}

function getWorkspaceDirectory(payload) {
  return payload.cwd || payload.workspacePaths?.[0] || ''
}

function isConductorSession(meta) {
  return !process.env.CAROL_WORKER_ROLE && !meta?.isSubagent && getRole(meta) === DEFAULT_ROLE
}

function readSprintEvents(sprintGate, payload, state) {
  return sprintGate.getSprintEvents(state.sprint, getSprintLogMs(getWorkspaceDirectory(payload)))
}

function addSprintEvent(sprintGate, payload, state, event) {
  state.sprint = sprintGate.getSprintWith(state.sprint, getSprintLogMs(getWorkspaceDirectory(payload)), event)
  saveState(payload.conversationId, state)
}

function clearAuditEvents(sprintGate, payload, state, event = sprintGate.AUDIT_EVENT) {
  state.sprint = sprintGate.getSprintWithout(state.sprint, getSprintLogMs(getWorkspaceDirectory(payload)), event)
}

function removeLastAuditEvent(sprintGate, payload, state, event = sprintGate.AUDIT_EVENT) {
  state.sprint = sprintGate.getSprintWithoutLast(state.sprint, getSprintLogMs(getWorkspaceDirectory(payload)), event)
  saveState(payload.conversationId, state)
}

function getEngineerBrief(entry) {
  const line = String(entry.content ?? '').match(ENGINEER_RESULT_PATTERN)?.[0] ?? '{}'
  try {
    return String(JSON.parse(line).response ?? '')
  } catch {}
  return ''
}

function addBriefPaths(sprintGate, payload, state) {
  const cwd = getWorkspaceDirectory(payload)
  const results = getTranscriptEntries(payload.transcriptPath).filter((entry) => entry.type === TOOL_RESULT_TYPE && entry.step_index > state.briefStepIndex)
  const paths = results.flatMap((entry) => sprintGate.getBriefPaths(getEngineerBrief(entry))).map((target) => sprintGate.getAbsolutePath(cwd, target))
  if (results.length > 0) {
    state.unreadBriefPaths = [...new Set([...state.unreadBriefPaths, ...paths])]
    state.briefStepIndex = results.at(-1).step_index
    saveState(payload.conversationId, state)
  }
}

function removeBriefPaths(sprintGate, payload, state, paths, meta) {
  if (isConductorSession(meta)) {
    addBriefPaths(sprintGate, payload, state)
    state.unreadBriefPaths = state.unreadBriefPaths.filter((target) => !paths.includes(target))
    saveState(payload.conversationId, state)
  }
}

function isNoGateActive(payload, state) {
  if (!state.isNoGateArmed) return false
  if (isSprintLogNewer(getWorkspaceDirectory(payload) || process.cwd(), state.armedAtMs)) {
    state.isNoGateArmed = false
    saveState(payload.conversationId, state)
    return false
  }
  return true
}

function getUnreadBriefPaths(state) {
  return state.unreadBriefPaths.filter((target) => fs.statSync(target, { throwIfNoEntry: false })?.isFile() === true)
}

function getDelegationDenial(sprintGate, payload, state, targetRole) {
  if (targetRole === ENGINEER_AGENT) {
    addBriefPaths(sprintGate, payload, state)
    return sprintGate.getBriefReadDenial(getUnreadBriefPaths(state))
  }
  if (targetRole !== AUDITOR_AGENT) return undefined
  return sprintGate.getAuditDenial({
    events: readSprintEvents(sprintGate, payload, state),
    isNoGateArmed: isNoGateActive(payload, state),
    isAuditInstructed: state.isAuditInstructed,
    isPlanAuditPending: state.isPlanAuditPending
  })
}

function getBuildDenialFor(sprintGate, payload, state, input, isSubagent, role, isGitInstructed) {
  const manifest = input.manifest === undefined ? '' : sprintGate.getAbsolutePath(input.directory, input.manifest)
  const manifestText = manifest !== '' && fs.existsSync(manifest) ? fs.readFileSync(manifest, 'utf8') : ''
  const gitDenial = sprintGate.getGitCallDenial({
    input,
    manifestText,
    isGitInstructed,
    isSubagent,
    isMachinistSession: !isSubagent && role === MACHINIST_ROLE,
  })
  if (gitDenial !== undefined) return gitDenial
  const isConductor = !isSubagent && role === DEFAULT_ROLE
  if (isConductor) addBriefPaths(sprintGate, payload, state)
  return sprintGate.getBuildDenial({
    input,
    manifestText,
    events: readSprintEvents(sprintGate, payload, state),
    isConductorSession: isConductor,
    isBuildGranted: state.isBuildGranted,
    isPlanAuditPending: state.isPlanAuditPending,
    unreadBriefPaths: isConductor ? getUnreadBriefPaths(state) : []
  })
}

function isLingActive(gate, payload) {
  const cwd = getWorkspaceDirectory(payload)
  const manifest = path.join(cwd, gate.LING_MANIFEST)
  return cwd !== '' && fs.existsSync(manifest) && gate.isLingIndexed(fs.readFileSync(manifest, 'utf8'), (relative) => fs.existsSync(path.join(cwd, relative)))
}

function isDiscoverySurface(gate, payload) {
  const cwd = getWorkspaceDirectory(payload)
  return cwd !== '' && (fs.existsSync(path.join(cwd, gate.LING_MANIFEST)) || fs.existsSync(path.join(cwd, gate.FRAMEWORK_MODULES_MANIFEST)))
}

function isPlanAuditor(sprintGate, meta) {
  return meta.agentName.toLowerCase() === AUDITOR_AGENT && meta.parentId !== '' && loadState(sprintGate, meta.parentId).isPlanAuditPending
}

function getPlanReadDenialFor(gate, sprintGate, payload, state, meta, targets) {
  return sprintGate.getPlanReadDenial({
    targets,
    isAuditor: meta.isSubagent,
    isPlanAuditPending: isPlanAuditor(sprintGate, meta),
    isDiscoverySurface: isDiscoverySurface(gate, payload),
    isSearchReady: state.isSearchReady
  })
}

function handlePreInvocation(sprintLog, sprintGate, payload, state, meta) {
  const userInput = String(payload.lastUserInput || '')
  const isNewUserInput = Boolean(userInput && userInput !== state.lastUserInput)
  let isStateDirty = false
  if (isNewUserInput) {
    state.lastUserInput = userInput
    if (NO_GATE_PATTERN.test(userInput)) {
      state.isNoGateArmed = true
      state.armedAtMs = Date.now()
    }
    if (sprintGate.GIT_INSTRUCTION_PATTERN.test(userInput)) state.isGitInstructed = true
    if (sprintGate.BUILD_GRANT_PATTERN.test(userInput)) state.isBuildGranted = true
    if (sprintGate.STOP_COMMAND_PATTERN.test(userInput)) {
      state.isNoGateArmed = false
      state.isPlanContractPending = false
      state.isPlanAuditPending = false
    }
    if (sprintGate.LOG_COMMAND_PATTERN.test(userInput) || sprintGate.GO_COMMAND_PATTERN.test(userInput)) {
      state.isPlanAuditPending = false
    }
    if (sprintGate.PLAN_COMMAND_PATTERN.test(userInput)) {
      state.isContractChecked = false
      state.isPlanContractPending = true
    }
    if (GOPLAN_COMMAND_PATTERN.test(userInput)) {
      state.isDiscoveryReady = false
      state.isPlanAuditPending = true
      clearAuditEvents(sprintGate, payload, state, sprintGate.PLAN_AUDIT_EVENT)
    }
    const isAudit = sprintGate.AUDIT_COMMAND_PATTERN.test(userInput)
    state.isAuditInstructed = isAudit
    if (isAudit) {
      state.isPlanAuditPending = false
      clearAuditEvents(sprintGate, payload, state)
    }
    const workersMatch = userInput.match(WORKERS_COMMAND_PATTERN)
    if (workersMatch) state.workerBackend = workersMatch[1].toLowerCase()
    isStateDirty = true
  }
  const injectSteps = []
  if (!isNewUserInput) {
    state.stepCount += 1
    isStateDirty = true
  }
  const role = getRole(meta)
  const isReminderAsked = isNewUserInput && sprintGate.HEY_COMMAND_PATTERN.test(userInput)
  const isDue = isReminderAsked || sprintGate.isReminderDue(state.stepCount, sprintGate.REMINDER_STEP_INTERVAL)
  if (isDue && !meta.isSubagent) {
    const contract = fs.readFileSync(path.join(CAROL_ROOT, CONTRACT_COMMAND_FILE), 'utf8').replace(FRONTMATTER_PATTERN, '').trim()
    injectSteps.push({ systemMessage: { systemMessage: sprintGate.getRoleReminder(role, contract) } })
  }
  if (userInput && !state.isSprintLogInjected) {
    state.isSprintLogInjected = true
    isStateDirty = true
    if (!meta.isSubagent) {
      if (!meta.agentName) {
        const rolePath = path.join(CAROL_ROOT, AGENTS_DIR, role.toLowerCase() + '.md')
        if (fs.existsSync(rolePath)) {
          const body = fs.readFileSync(rolePath, 'utf8').replace(FRONTMATTER_PATTERN, '').trim()
          if (body !== '') {
            injectSteps.push({ systemMessage: { systemMessage: body } })
          }
        }
      }
      if (role === DEFAULT_ROLE) {
        const cwd = getWorkspaceDirectory(payload)
        const logPath = cwd ? path.join(cwd, SPRINT_LOG) : ''
        if (logPath && fs.existsSync(logPath)) {
          const entry = sprintLog.extractLatestSprintEntry(fs.readFileSync(logPath, 'utf8'))
          if (entry !== undefined) {
            injectSteps.push({ systemMessage: { systemMessage: sprintLog.formatSprintLogContext(entry) } })
          }
        }
      }
    }
  }
  if (isNewUserInput && TRUTH_COMMAND_PATTERN.test(userInput)) {
    const truthPath = path.join(CAROL_ROOT, TRUTH_COMMAND_FILE)
    if (fs.existsSync(truthPath)) {
      const body = fs.readFileSync(truthPath, 'utf8').replace(FRONTMATTER_PATTERN, '').trim()
      if (body !== '') {
        injectSteps.push({ systemMessage: { systemMessage: body } })
      }
    }
  }
  if (isStateDirty) saveState(payload.conversationId, state)
  return injectSteps.length > 0 ? { injectSteps } : {}
}

async function handlePreToolUse(gate, sprintGate, payload, state, meta) {
  const toolName = payload.toolCall?.name || ''
  const args = payload.toolCall?.args || {}
  const role = getRole(meta)

  if (toolName === 'run_command') {
    const command = String(args.CommandLine || '')
    const denial = gate.getShellDenial(command, meta.isSubagent, canApply(gate, meta), SAW_MCP_TOOL) ?? sprintGate.getShellGitDenial(command, !meta.isSubagent && role === MACHINIST_ROLE)
    if (denial !== undefined) return { decision: 'deny', reason: denial }
    return getCommandOutput(gate, command, meta)
  }

  if (toolName === 'edit_file') return { decision: 'deny', reason: gate.getToolDenial('Edit', SAW_MCP_TOOL) }
  if (toolName === 'write_file') return { decision: 'deny', reason: gate.getToolDenial('Write', SAW_MCP_TOOL) }
  if (toolName === 'grep_search') return { decision: 'deny', reason: gate.getToolDenial('grep', SAW_MCP_TOOL) }
  if (toolName === 'read_file' || toolName === 'Read') {
    const targetPath = args.Path ?? args.file_path
    if (isAgyMcpSchemaPath(payload, targetPath)) return { decision: 'allow' }
    const denial = gate.getReadToolDenial(targetPath, SAW_MCP_TOOL)
    return denial === undefined ? { decision: 'allow' } : { decision: 'deny', reason: denial }
  }

  if (toolName === 'ask_question') {
    if (isNoGateActive(payload, state) && role === DEFAULT_ROLE) {
      return { decision: 'deny', reason: sprintGate.STEP_GATE }
    }
    if (!state.isContractChecked) {
      const loadDenial = sprintGate.getContractLoadDenial(state.contractReads, sprintGate.CONTRACT_GATE)
      if (loadDenial !== undefined) return { decision: 'deny', reason: loadDenial }
      setContractChecked(payload, state)
      return { decision: 'deny', reason: sprintGate.CONTRACT_GATE }
    }
    const sourceDenial = sprintGate.getQuestionSourceDenial({ questions: args, isConductorSession: isConductorSession(meta) })
    return sourceDenial === undefined ? { decision: 'allow' } : { decision: 'deny', reason: sourceDenial }
  }

  if (toolName === 'invoke_subagent') {
    const targetRole = String(args.TypeName || '').toLowerCase()
    if (!meta.isSubagent && HEADLESS_BACKENDS.includes(state.workerBackend) && SPECIALIST_AGENTS.includes(targetRole)) {
      return { decision: 'deny', reason: getHeadlessWorkerGate(state.workerBackend) }
    }
    if (!meta.isSubagent && role === MACHINIST_ROLE && targetRole === ENGINEER_AGENT) {
      return { decision: 'deny', reason: MACHINIST_ENGINEER_GATE }
    }
    const passedModel = String(args.Model || '')
    const pinnedModels = CLAUDE_MODEL_PATTERN.test(getActiveParentModel(payload.transcriptPath))
      ? AGY_CLAUDE_SUBAGENT_MODELS
      : AGY_SUBAGENT_MODELS
    const pinnedModel = pinnedModels[targetRole]
    const modelDenial = pinnedModel !== undefined
      ? (passedModel === pinnedModel ? undefined : AGY_PINNED_MODEL_GATE + ' ' + pinnedModel)
      : sprintGate.getSubagentModelDenial(getExpectedAgyModel(targetRole), passedModel)
    if (modelDenial !== undefined) return { decision: 'deny', reason: modelDenial }
    if (!meta.isSubagent) {
      const reuseDenial = sprintGate.getSubagentReuseDenial({ role: targetRole, liveSubagents: await getLiveSubagents(payload), isResume: false })
      if (reuseDenial !== undefined) return { decision: 'deny', reason: reuseDenial }
    }
    if (targetRole === AUDITOR_AGENT) {
      const scopeDenial = sprintGate.getAuditScopeDenial(args.Prompt, state.isPlanAuditPending)
      if (scopeDenial !== undefined) return { decision: 'deny', reason: scopeDenial }
    }
    const isConductorMain = !meta.isSubagent && role === DEFAULT_ROLE
    const denial = isConductorMain ? getDelegationDenial(sprintGate, payload, state, targetRole) : undefined
    if (denial !== undefined) return { decision: 'deny', reason: denial }
    if (isConductorMain && targetRole === ENGINEER_AGENT && state.isPlanAuditPending) {
      state.isPlanAuditPending = false
      saveState(payload.conversationId, state)
    }
    if (isConductorMain && targetRole === AUDITOR_AGENT) {
      addSprintEvent(sprintGate, payload, state, state.isPlanAuditPending ? sprintGate.PLAN_AUDIT_EVENT : sprintGate.AUDIT_EVENT)
    }
    return { decision: 'allow' }
  }
  const mcpCall = getMcpCall(toolName, args)
  if (mcpCall !== undefined) {
    const { serverName, mcpToolName, input } = mcpCall
    const { isSubagent } = meta
    if (SCOUT_SERVER_PATTERN.test(serverName)) {
      return { decision: 'deny', reason: SCOUT_GATE }
    }
    if (WHATDBG_SERVER_PATTERN.test(serverName)) {
      return { decision: 'deny', reason: WHATDBG_GATE }
    }
    if (LING_SERVER_PATTERN.test(serverName)) {
      state.lingFiles = [...new Set([...state.lingFiles, ...gate.getLingFiles(JSON.stringify(input))])]
      saveState(payload.conversationId, state)
    }
    if (CAROLINE_SERVER_PATTERN.test(serverName)) {
      const isGitInstructed = state.isGitInstructed || (meta.parentId !== '' && loadState(sprintGate, meta.parentId).isGitInstructed)
      const denial = getBuildDenialFor(sprintGate, payload, state, input, isSubagent, role, isGitInstructed)
      if (denial !== undefined) return { decision: 'deny', reason: denial }
    }
    if (WORKER_SERVER_PATTERN.test(serverName) && mcpToolName === WORKER_RUN_TOOL) {
      if (!HEADLESS_BACKENDS.includes(state.workerBackend)) {
        return { decision: 'deny', reason: WORKERS_NATIVE_GATE }
      }
      const passedBackend = String(input.backend ?? '').toLowerCase()
      if (passedBackend !== state.workerBackend) {
        return { decision: 'deny', reason: getBackendMismatchGate(state.workerBackend, passedBackend || 'default') }
      }
      const targetRole = String(input.role || '').toLowerCase()
      if (!isSubagent && role === MACHINIST_ROLE && targetRole === ENGINEER_AGENT) {
        return { decision: 'deny', reason: MACHINIST_ENGINEER_GATE }
      }
      if (targetRole === AUDITOR_AGENT) {
        const scopeDenial = sprintGate.getAuditScopeDenial(input.prompt, state.isPlanAuditPending)
        if (scopeDenial !== undefined) return { decision: 'deny', reason: scopeDenial }
      }
      const isConductorMain = !isSubagent && role === DEFAULT_ROLE
      const denial = isConductorMain ? getDelegationDenial(sprintGate, payload, state, targetRole) : undefined
      if (denial !== undefined) return { decision: 'deny', reason: denial }
      if (isConductorMain && targetRole === ENGINEER_AGENT && state.isPlanAuditPending) {
        state.isPlanAuditPending = false
        saveState(payload.conversationId, state)
      }
      if (isConductorMain && targetRole === AUDITOR_AGENT) {
        addSprintEvent(sprintGate, payload, state, state.isPlanAuditPending ? sprintGate.PLAN_AUDIT_EVENT : sprintGate.AUDIT_EVENT)
      }
      return { decision: 'allow' }
    }
    if (SAW_SERVER_PATTERN.test(serverName)) {
      const runArguments = input.arguments ?? []
      const isConductorMain = !isSubagent && role === DEFAULT_ROLE
      const lingFiles = isLingActive(gate, payload) ? state.lingFiles : undefined
      const denial = gate.getRunDenial(runArguments, input.directory, isSubagent, canApply(gate, meta), lingFiles !== undefined, isConductorMain, lingFiles) ?? getPlanReadDenialFor(gate, sprintGate, payload, state, meta, sprintGate.getRunTargets(runArguments, input.directory))
      if (denial !== undefined) return { decision: 'deny', reason: denial }
      const logDenial = sprintGate.getSprintLogDenial({ runArguments, directory: input.directory, stdin: input.stdin, isConductorSession: isConductorMain })
      if (logDenial !== undefined) return { decision: 'deny', reason: logDenial }
      if (isConductorMain && sprintGate.isPlanWrite(runArguments, input.directory) && !state.isContractChecked) {
        const loadDenial = sprintGate.getContractLoadDenial(state.contractReads, sprintGate.PLAN_CONTRACT_GATE)
        if (loadDenial !== undefined) return { decision: 'deny', reason: loadDenial }
        setContractChecked(payload, state)
        return { decision: 'deny', reason: sprintGate.PLAN_CONTRACT_GATE }
      }
      const planDenial = sprintGate.getPlanWriteDenial({
        runArguments,
        directory: input.directory,
        stdin: input.stdin,
        isConductorSession: isConductorMain,
        isDiscoverySurface: isDiscoverySurface(gate, payload),
        isDiscoveryReady: state.isDiscoveryReady,
        isContractChecked: state.isContractChecked
      })
      if (planDenial !== undefined) return { decision: 'deny', reason: planDenial }
    }
    return { decision: 'allow' }
  }

  return { decision: 'allow' }
}

function getMcpCall(toolName, args) {
  if (toolName === MCP_TOOL_NAME) {
    return {
      serverName: String(args.ServerName || ''),
      mcpToolName: String(args.ToolName || ''),
      input: args.Arguments ?? {}
    }
  }
  const match = DIRECT_MCP_TOOL_PATTERN.exec(toolName)
  if (!match) return undefined
  return {
    serverName: match[1],
    mcpToolName: match[2],
    input: args ?? {}
  }
}

function setContractChecked(payload, state) {
  state.isContractChecked = true
  state.isPlanContractPending = false
  saveState(payload.conversationId, state)
}

function addContractDocuments(sprintGate, payload, state, documents) {
  const unread = [...new Set(documents)].filter((document) => !state.contractReads.includes(document))
  if (unread.length === 0) return
  state.contractReads.push(...unread)
  saveState(payload.conversationId, state)
  if (state.contractReads.length >= sprintGate.CONTRACT_DOCUMENTS.length) setContractChecked(payload, state)
}

function handlePostToolUse(sprintGate, payload, state, meta) {
  const toolName = payload.toolCall?.name || ''
  const args = payload.toolCall?.args || {}
  const mcpCall = getMcpCall(toolName, args)

  if (toolName === 'ask_question') {
    state.isContractChecked = false
    saveState(payload.conversationId, state)
  } else if (toolName === 'invoke_subagent' && payload.error) {
    if (isConductorSession(meta) && String(args.TypeName || '').toLowerCase() === AUDITOR_AGENT) {
      removeLastAuditEvent(sprintGate, payload, state, state.isPlanAuditPending ? sprintGate.PLAN_AUDIT_EVENT : sprintGate.AUDIT_EVENT)
    }
  } else if (mcpCall !== undefined && payload.error) {
    const { serverName, mcpToolName, input } = mcpCall
    if (WORKER_SERVER_PATTERN.test(serverName) && mcpToolName === WORKER_RUN_TOOL) {
      if (isConductorSession(meta) && String(input.role || '').toLowerCase() === AUDITOR_AGENT) {
        removeLastAuditEvent(sprintGate, payload, state, state.isPlanAuditPending ? sprintGate.PLAN_AUDIT_EVENT : sprintGate.AUDIT_EVENT)
      }
    }
  } else if (mcpCall !== undefined && !payload.error) {
    const { serverName, input } = mcpCall
    if (SAW_SERVER_PATTERN.test(serverName)) {
      const runArguments = input.arguments ?? []
      const paths = sprintGate.getReadPaths(runArguments).map((target) => sprintGate.getAbsolutePath(input.directory, target))
      removeBriefPaths(sprintGate, payload, state, paths, meta)
      addContractDocuments(sprintGate, payload, state, sprintGate.getContractPageDocuments(runArguments, input.directory))
      if (isConductorSession(meta) && sprintGate.isPlanWrite(runArguments, input.directory) && runArguments.includes('--apply')) {
        state.isPlanAuditPending = true
        saveState(payload.conversationId, state)
      }
    } else if (meta.isSubagent && CAROLINE_SERVER_PATTERN.test(serverName) && sprintGate.isQueryCall(input)) {
      state.isSearchReady = true
      saveState(payload.conversationId, state)
    } else if (isConductorSession(meta) && CAROLINE_SERVER_PATTERN.test(serverName)) {
      const manifest = input.manifest === undefined ? '' : sprintGate.getAbsolutePath(input.directory, input.manifest)
      const manifestText = manifest !== '' && fs.existsSync(manifest) ? fs.readFileSync(manifest, 'utf8') : ''
      if (sprintGate.isSlotBuild(input, manifestText, state.isBuildGranted)) addSprintEvent(sprintGate, payload, state, sprintGate.BUILD_EVENT)
      if (sprintGate.isDiscoveryCall(input, manifestText)) {
        state.isDiscoveryReady = true
        saveState(payload.conversationId, state)
      }
    }
  }

  return {}
}

function getTranscriptEntries(transcriptPath) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return []
  return fs.readFileSync(transcriptPath, 'utf8').trim().split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line)]
    } catch {}
    return []
  })
}

function getLastAssistantMessage(transcriptPath) {
  const entry = getTranscriptEntries(transcriptPath).findLast((candidate) => candidate.type === ASSISTANT_TYPE && typeof candidate.content === 'string')
  return entry?.content ?? ''
}

function getActiveParentModel(transcriptPath) {
  const entry = getTranscriptEntries(transcriptPath).findLast((candidate) => candidate.type === ASSISTANT_TYPE && typeof candidate.model === 'string')
  return entry?.model ?? ''
}

function handleStop(sprintGate, payload, state, meta) {
  const isTurnComplete = payload.terminationReason === TURN_COMPLETE_REASON
  const isStopHookActive = payload.continuationActive === true
  const planStopBlock = isTurnComplete
    ? sprintGate.getPlanStopBlock({
        isConductorSession: isConductorSession(meta),
        isPlanContractPending: state.isPlanContractPending,
        isStopHookActive
      })
    : undefined
  if (planStopBlock !== undefined) {
    const loadDenial = sprintGate.getContractLoadDenial(state.contractReads, planStopBlock)
    if (loadDenial !== undefined) return { decision: 'continue', reason: loadDenial }
    setContractChecked(payload, state)
    return { decision: 'continue', reason: planStopBlock }
  }
  if (!isTurnComplete) return {}
  const lastAssistantMessage = getLastAssistantMessage(payload.transcriptPath)
  const skippedReadBlock = sprintGate.getSkippedReadBlock({ lastAssistantMessage, isStopHookActive })
  if (skippedReadBlock !== undefined) return { decision: 'continue', reason: skippedReadBlock }
  const verdictBlock = sprintGate.getPlanVerdictBlock({ lastAssistantMessage, isAuditor: meta.isSubagent, isPlanAuditPending: isPlanAuditor(sprintGate, meta), isStopHookActive })
  if (verdictBlock !== undefined) return { decision: 'continue', reason: verdictBlock }
  const questionStopBlock = sprintGate.getQuestionStopBlock({
    lastAssistantMessage,
    isConductorSession: isConductorSession(meta),
    isNoGateArmed: isNoGateActive(payload, state),
    isStopHookActive
  })
  if (questionStopBlock === undefined) return {}
  const loadDenial = sprintGate.getContractLoadDenial(state.contractReads, questionStopBlock)
  if (loadDenial === undefined) setContractChecked(payload, state)
  return { decision: 'continue', reason: loadDenial ?? questionStopBlock }
}

let raw = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => { raw += chunk })
process.stdin.on('end', async () => {
  try {
    const gate = await import('../../claude/hooks/saw-gate.mjs')
    const sprintLog = await import('../../claude/hooks/sprint-log.mjs')
    const sprintGate = await import('../../claude/hooks/sprint-gate.mjs')
    const payload = JSON.parse(raw || '{}')
    const state = loadState(sprintGate, payload.conversationId)
    const meta = getConversationMeta(payload)
    const event = payload.hookEventName || ''
    let output = {}

    if (event === 'PreInvocation') output = handlePreInvocation(sprintLog, sprintGate, payload, state, meta)
    else if (event === 'PreToolUse') output = await handlePreToolUse(gate, sprintGate, payload, state, meta)
    else if (event === 'PostToolUse') output = handlePostToolUse(sprintGate, payload, state, meta)
    else if (event === 'Stop') output = handleStop(sprintGate, payload, state, meta)
    process.stdout.write(JSON.stringify(output) + '\n')
  } catch (error) {
    process.stdout.write(JSON.stringify({ decision: 'deny', reason: 'CAROL gate failed (' + error.message + '), so this call was not run.' }) + '\n')
  }
})
