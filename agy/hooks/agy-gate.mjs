#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DEFAULT_ROLE = 'CONDUCTOR'
const MACHINIST_ROLE = 'MACHINIST'
const ENGINEER_AGENT = 'engineer'
const AUDITOR_AGENT = 'auditor'
const ROLE_FILE = '.carol-role'
const SPRINT_LOG = 'carol/SPRINT-LOG.md'
const CONTRACT_DOCUMENTS = ['MANIFESTO', 'CODING', 'NAMES']

const NO_GATE_PATTERN = /no[ -]?gate/i
const GIT_INSTRUCTION_PATTERN = /\b(git|commit|push)\b/i
const TRUTH_COMMAND_PATTERN = /^\s*\/truth(?:\s|$)/i
const FRONTMATTER_PATTERN = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/
const TRUTH_COMMAND_FILE = path.join('commands', 'truth.md')
const AGENTS_DIR = 'agents'

const COMMAND_START = '(?:^|(?<=[;&|\\n(`]|\\$\\(|-exec(?:dir)?))\\s*'
const COMMAND_PREFIX = '(?:(?:\\w+=\\S*|sudo|exec|time|nohup|command|env|xargs(?:\\s+-\\S+)*)\\s+)*'
const COMMAND_HEAD = COMMAND_START + COMMAND_PREFIX + '(?:\\S*/)?'
const GIT_OPTIONS = '(?:\\s+(?:-C\\s+\\S+|-c\\s+\\S+|--[a-z-]+(?:=\\S+)?))*\\s+'
const GIT_SUFFIX = '(?:[\\s;&|)]|$)'
const GIT_COMMAND_PATTERN = new RegExp(COMMAND_HEAD + 'git(?:\\s|$)', 'g')
const GIT_READ_ONLY_PATTERN = new RegExp(COMMAND_HEAD + 'git' + GIT_OPTIONS + '(?:status|log|diff|show)' + GIT_SUFFIX, 'g')
const GIT_SYNC_PATTERN = new RegExp(COMMAND_HEAD + 'git' + GIT_OPTIONS + '(?:push|pull)' + GIT_SUFFIX, 'g')
const CONTRACT_DOCUMENT_PATTERN = new RegExp('[\\\\/]\\.carol[\\\\/](' + CONTRACT_DOCUMENTS.join('|') + ')\\.md$')

const GIT_GATE = "This git command needs ARCHITECT's instruction, and ARCHITECT's last prompt names no git command (CAROL.md Git). Read-only git is allowed in the main session and via Instrumentalist (caroline --mcp evidenceCommand), never in specialist subagents, and the MACHINIST main session also runs push and pull. Do not retry. Read the working tree with the read_file tool, or report what you need."
const SCOUT_SERVER_PATTERN = /^(?:carol_)?scout$/
const WHATDBG_SERVER_PATTERN = /^(?:carol_)?whatdbg$/
const SAW_SERVER_PATTERN = /^(?:carol_)?saw$/
const WORKER_SERVER_PATTERN = /^(?:carol_)?worker$/
const CAROLINE_SERVER_PATTERN = /^(?:carol_)?caroline$/
const SAW_MCP_TOOL = 'carol_saw'
const SCOUT_GATE = 'scout MCP is restricted to Instrumentalist (caroline --mcp profileManifest) only (CAROL.md Profiling). Write the manifest and invoke caroline --mcp with profileManifest.'
const WHATDBG_GATE = 'whatdbg MCP is restricted to Instrumentalist (caroline --mcp traceProgram) only (CAROL.md Debugging). Invoke caroline --mcp with traceProgram.'
const MACHINIST_ENGINEER_GATE = 'MACHINIST never delegates to Engineer (CAROL.md Roles).'
const CONTRACT_GATE = 'Before a question to ARCHITECT, read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again, in full, with read_file (conductor.md Options & Recommendations). Then filter each option against them. Delete each option that breaks CONTRACT: a revert to a past state, a patch that violates CONTRACT, and a question about a name (NAMES.md Rule -1). One option remains: execute it, because it is not a question. No option remains: research until one compliant solution exists. Ask only when two or more compliant options remain.'
const STEP_GATE = 'No gate until /log: this run ends at the sprint log. A text-only end of turn is a report, not the endpoint. Per CAROL.md Step Gate, a stop before the log is evidence that CONTRACT was not read at that point. Read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again with read_file, then read the implicated code at file:line. Correct course with the CONTRACT clause that covers it, and do the next step. Stop only for the closed stop set in CAROL.md Step Gate. If a subagent is still running, end the turn and wait for it.'
const READ_DIRECTIVE = "If your reasoning still leaves an open end to fill in, read again thoroughly with read_file. Find the answer as a citable fact from the codebase, checked against ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md, and from the agreed rulings in the RFC and the PLAN. Above all, use ARCHITECT's explicit discussion recorded in the chat history. Never fill in a gap. Never leave an open end that reading can answer. Respond only with a citable fact."
const OPEN_END_PATTERN = /\b(?:not (?:yet )?(?:read|seen|checked|verified)|(?:still )?needs? to (?:be )?verif(?:y|ied)|(?:have|has|had)(?: not|n['’]t) (?:read|seen|checked|verified)|unread|(?:(?:do|did|does|could|would)(?: not|n['’]t)|can(?: not|not|['’]t)) (?:know|read|check|find|identify|verify|determine|prove|confirm|give you)|not found|not identified)\b/i
const RUNTIME_REPORT_PATTERN = /Implementation complete\.\s*Waiting for ARCHITECT runtime report/i
const ENGINEER_RESULT_PATTERN = /^\{.*"role":"engineer".*\}$/m
const ASSISTANT_TYPE = 'PLANNER_RESPONSE'
const TOOL_RESULT_TYPE = 'GENERIC'
const USER_CANCELED_REASON = 'USER_CANCELED'

const CAROL_ROOT = process.env.CAROL_ROOT || path.join(os.homedir(), '.carol')
const STATE_DIR = path.join(CAROL_ROOT, '.tmp')
const SUMMARIES_DB = 'conversation_summaries.db'
const DEFAULT_AGY_DIR = path.join(os.homedir(), '.gemini', 'antigravity-cli')
const SQLITE_TIMEOUT_MS = 1000
const READ_RANGE_FIELDS = ['StartLine', 'EndLine', 'offset', 'limit']
const AGY_PLUGIN_AGENTS_DIR = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'carol', 'agents')
const MODEL_LINE_PATTERN = /^model:\s*(\S+)/m

function countMatches(pattern, text) {
  return (text.match(pattern) ?? []).length
}

function getRole() {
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
    isBuildGranted: false,
    isAuditInstructed: false,
    lastUserInput: '',
    contractReads: [],
    isSprintLogInjected: false,
    sprint: sprintGate.EMPTY_SPRINT,
    unreadBriefPaths: [],
    briefStepIndex: -1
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

async function getConversationMeta(payload) {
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
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(dbPath, { readOnly: true, timeout: SQLITE_TIMEOUT_MS })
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
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(dbPath, { readOnly: true, timeout: SQLITE_TIMEOUT_MS })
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
  const guarded = gate.getGuardedCommand(command, meta.isSubagent)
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

function isConductorSession() {
  return !process.env.CAROL_WORKER_ROLE && getRole() === DEFAULT_ROLE
}

function readSprintEvents(sprintGate, payload, state) {
  return sprintGate.getSprintEvents(state.sprint, getSprintLogMs(getWorkspaceDirectory(payload)))
}

function addSprintEvent(sprintGate, payload, state, event) {
  state.sprint = sprintGate.getSprintWith(state.sprint, getSprintLogMs(getWorkspaceDirectory(payload)), event)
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

function removeBriefPaths(sprintGate, payload, state, paths) {
  if (isConductorSession()) {
    addBriefPaths(sprintGate, payload, state)
    state.unreadBriefPaths = state.unreadBriefPaths.filter((target) => !paths.includes(target))
    saveState(payload.conversationId, state)
  }
}

function getDelegationDenial(sprintGate, payload, state, targetRole) {
  if (targetRole === ENGINEER_AGENT) {
    addBriefPaths(sprintGate, payload, state)
    return sprintGate.getBriefReadDenial(state.unreadBriefPaths.filter((target) => fs.existsSync(target)))
  }
  if (targetRole !== AUDITOR_AGENT) return undefined
  return sprintGate.getAuditDenial({ events: readSprintEvents(sprintGate, payload, state), isNoGateArmed: state.isNoGateArmed, isAuditInstructed: state.isAuditInstructed })
}

function getBuildDenialFor(sprintGate, payload, state, input, isConductor) {
  const manifest = input.manifest === undefined ? '' : sprintGate.getAbsolutePath(input.directory, input.manifest)
  const manifestText = manifest !== '' && fs.existsSync(manifest) ? fs.readFileSync(manifest, 'utf8') : ''
  return sprintGate.getBuildDenial({ input, manifestText, events: readSprintEvents(sprintGate, payload, state), isBuildGranted: state.isBuildGranted, isConductorSession: isConductor })
}

function isLingActive(gate, payload) {
  const cwd = getWorkspaceDirectory(payload)
  return cwd !== '' && fs.existsSync(path.join(cwd, gate.LING_MANIFEST))
}

async function handlePreInvocation(sprintLog, sprintGate, payload, state) {
  const userInput = String(payload.lastUserInput || '')
  const isNewUserInput = Boolean(userInput && userInput !== state.lastUserInput)
  let isStateDirty = false
  if (isNewUserInput) {
    state.lastUserInput = userInput
    if (NO_GATE_PATTERN.test(userInput)) {
      state.isNoGateArmed = true
      state.armedAtMs = Date.now()
    }
    state.isGitInstructed = GIT_INSTRUCTION_PATTERN.test(userInput)
    if (sprintGate.STOP_COMMAND_PATTERN.test(userInput)) state.isNoGateArmed = false
    state.isBuildGranted = sprintGate.getNextBuildGrant(state.isBuildGranted, userInput)
    state.isAuditInstructed = sprintGate.AUDIT_COMMAND_PATTERN.test(userInput)
    if (sprintGate.isRuntimeReportPending(readSprintEvents(sprintGate, payload, state))) addSprintEvent(sprintGate, payload, state, sprintGate.REPORT_EVENT)
    isStateDirty = true
  }
  const injectSteps = []
  if (userInput && !state.isSprintLogInjected) {
    state.isSprintLogInjected = true
    isStateDirty = true
    const meta = await getConversationMeta(payload)
    if (!meta.isSubagent) {
      if (!meta.agentName) {
        const rolePath = path.join(CAROL_ROOT, AGENTS_DIR, getRole().toLowerCase() + '.md')
        if (fs.existsSync(rolePath)) {
          const body = fs.readFileSync(rolePath, 'utf8').replace(FRONTMATTER_PATTERN, '').trim()
          if (body !== '') {
            injectSteps.push({ systemMessage: { systemMessage: body } })
          }
        }
      }
      if (getRole() === DEFAULT_ROLE) {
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

async function handlePreToolUse(gate, sprintGate, payload, state) {
  const toolName = payload.toolCall?.name || ''
  const args = payload.toolCall?.args || {}
  const role = getRole()
  const meta = await getConversationMeta(payload)

  if (toolName === 'run_command') {
    const command = String(args.CommandLine || '')
    const denial = gate.getShellDenial(command, meta.isSubagent, canApply(gate, meta), SAW_MCP_TOOL)
    if (denial !== undefined) return { decision: 'deny', reason: denial }
    const invocations = countMatches(GIT_COMMAND_PATTERN, command)
    if (invocations > 0 && !state.isGitInstructed) {
      const isReadOnlyPermitted = !meta.isSubagent
      const isSyncPermitted = !meta.isSubagent && role === MACHINIST_ROLE
      const readOnly = isReadOnlyPermitted ? countMatches(GIT_READ_ONLY_PATTERN, command) : 0
      const sync = isSyncPermitted ? countMatches(GIT_SYNC_PATTERN, command) : 0
      if (invocations !== readOnly + sync) {
        return { decision: 'deny', reason: GIT_GATE }
      }
    }
    if (gate.isScriptRun(command)) return { decision: 'force_ask', reason: gate.getScriptDenial(SAW_MCP_TOOL) }
    return getCommandOutput(gate, command, meta)
  }

  if (toolName === 'edit_file') return { decision: 'deny', reason: gate.getToolDenial('Edit', SAW_MCP_TOOL) }
  if (toolName === 'write_file') return { decision: 'deny', reason: gate.getToolDenial('Write', SAW_MCP_TOOL) }
  if (toolName === 'grep_search') return { decision: 'deny', reason: gate.getToolDenial('grep', SAW_MCP_TOOL) }
  if (toolName === 'read_file' || toolName === 'Read') {
    const isFullRead = READ_RANGE_FIELDS.every((field) => args[field] === undefined)
    const denial = gate.getReadDenial(args.Path ?? args.file_path, isFullRead, isLingActive(gate, payload))
    if (denial !== undefined) return { decision: 'deny', reason: denial }
    return { decision: 'allow' }
  }

  if (toolName === 'ask_question') {
    if (state.isNoGateArmed && role === DEFAULT_ROLE) {
      return { decision: 'deny', reason: STEP_GATE }
    }
    if (role === DEFAULT_ROLE && state.contractReads.length < CONTRACT_DOCUMENTS.length) {
      return { decision: 'deny', reason: CONTRACT_GATE }
    }
    return { decision: 'allow' }
  }

  if (toolName === 'invoke_subagent') {
    const targetRole = String(args.TypeName || '').toLowerCase()
    if (!meta.isSubagent && role === MACHINIST_ROLE && targetRole === ENGINEER_AGENT) {
      return { decision: 'deny', reason: MACHINIST_ENGINEER_GATE }
    }
    const modelDenial = sprintGate.getSubagentModelDenial(getExpectedAgyModel(targetRole), String(args.Model || ''))
    if (modelDenial !== undefined) return { decision: 'deny', reason: modelDenial }
    if (!meta.isSubagent) {
      const reuseDenial = sprintGate.getSubagentReuseDenial({ role: targetRole, liveSubagents: await getLiveSubagents(payload), isResume: false })
      if (reuseDenial !== undefined) return { decision: 'deny', reason: reuseDenial }
    }
    const denial = !meta.isSubagent && role === DEFAULT_ROLE ? getDelegationDenial(sprintGate, payload, state, targetRole) : undefined
    if (denial !== undefined) return { decision: 'deny', reason: denial }
    return { decision: 'allow' }
  }
  if (toolName === 'call_mcp_tool') {
    const serverName = String(args.ServerName || '')
    const { isSubagent } = meta
    if (SCOUT_SERVER_PATTERN.test(serverName)) {
      return { decision: 'deny', reason: SCOUT_GATE }
    }
    if (WHATDBG_SERVER_PATTERN.test(serverName)) {
      return { decision: 'deny', reason: WHATDBG_GATE }
    }
    if (WORKER_SERVER_PATTERN.test(serverName)) {
      const targetRole = String(args.Arguments?.role || '').toLowerCase()
      if (!isSubagent && role === MACHINIST_ROLE && targetRole === ENGINEER_AGENT) {
        return { decision: 'deny', reason: MACHINIST_ENGINEER_GATE }
      }
      const denial = !isSubagent && role === DEFAULT_ROLE ? getDelegationDenial(sprintGate, payload, state, targetRole) : undefined
      if (denial !== undefined) return { decision: 'deny', reason: denial }
    }
    if (CAROLINE_SERVER_PATTERN.test(serverName)) {
      const denial = getBuildDenialFor(sprintGate, payload, state, args.Arguments ?? {}, !isSubagent && role === DEFAULT_ROLE)
      if (denial !== undefined) return { decision: 'deny', reason: denial }
    }
    if (SAW_SERVER_PATTERN.test(serverName)) {
      const runArguments = args.Arguments?.arguments ?? []
      const denial = gate.getRunDenial(runArguments, isSubagent, canApply(gate, meta), isLingActive(gate, payload))
      if (denial !== undefined) return { decision: 'deny', reason: denial }
    }
    return { decision: 'allow' }
  }

  return { decision: 'allow' }
}

function handlePostToolUse(sprintGate, payload, state) {
  const toolName = payload.toolCall?.name || ''
  const args = payload.toolCall?.args || {}

  if (toolName === 'read_file' && !payload.error) {
    removeBriefPaths(sprintGate, payload, state, [String(args.Path || '')])
    const match = String(args.Path || '').match(CONTRACT_DOCUMENT_PATTERN)
    const isFullRead = args.StartLine === undefined && args.EndLine === undefined
    if (match && isFullRead && !state.contractReads.includes(match[1])) {
      state.contractReads.push(match[1])
      saveState(payload.conversationId, state)
    }
  } else if (toolName === 'ask_question') {
    state.contractReads = []
    saveState(payload.conversationId, state)
  } else if (toolName === 'invoke_subagent' && !payload.error) {
    if (isConductorSession() && String(args.TypeName || '').toLowerCase() === AUDITOR_AGENT) {
      addSprintEvent(sprintGate, payload, state, sprintGate.AUDIT_EVENT)
    }
  } else if (toolName === 'call_mcp_tool' && !payload.error) {
    const serverName = String(args.ServerName || '')
    if (SAW_SERVER_PATTERN.test(serverName)) {
      const paths = sprintGate.getReadPaths(args.Arguments?.arguments ?? []).map((target) => sprintGate.getAbsolutePath(args.Arguments?.directory, target))
      removeBriefPaths(sprintGate, payload, state, paths)
    } else if (isConductorSession() && WORKER_SERVER_PATTERN.test(serverName)) {
      const targetRole = String(args.Arguments?.role || '').toLowerCase()
      if (targetRole === AUDITOR_AGENT) addSprintEvent(sprintGate, payload, state, sprintGate.AUDIT_EVENT)
    } else if (isConductorSession() && CAROLINE_SERVER_PATTERN.test(serverName)) {
      const input = args.Arguments ?? {}
      const manifest = input.manifest === undefined ? '' : sprintGate.getAbsolutePath(input.directory, input.manifest)
      const manifestText = manifest !== '' && fs.existsSync(manifest) ? fs.readFileSync(manifest, 'utf8') : ''
      if (sprintGate.isVerificationBuild(input, manifestText)) addSprintEvent(sprintGate, payload, state, sprintGate.BUILD_EVENT)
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

function handleStop(sprintGate, payload, state) {
  const isContinuation = payload.continuationActive === true || Number(payload.executionNum) > 0
  if (payload.terminationReason === USER_CANCELED_REASON && state.isNoGateArmed) {
    state.isNoGateArmed = false
    saveState(payload.conversationId, state)
  }
  if (state.isNoGateArmed && isConductorSession()) {
    if (isSprintLogNewer(payload.cwd || process.cwd(), state.armedAtMs)) {
      state.isNoGateArmed = false
      saveState(payload.conversationId, state)
    } else if (!isContinuation) {
      return { decision: 'continue', reason: STEP_GATE }
    }
  }
  const lastAssistantMessage = getLastAssistantMessage(payload.transcriptPath)
  if (OPEN_END_PATTERN.test(lastAssistantMessage)) {
    return { decision: 'continue', reason: READ_DIRECTIVE }
  }
  if (!process.env.CAROL_WORKER_ROLE && sprintGate.ANSWER_SHAPE_PATTERN.test(lastAssistantMessage)) {
    return { decision: 'continue', reason: sprintGate.ANSWER_SHAPE_DIRECTIVE }
  }
  if (isConductorSession() && RUNTIME_REPORT_PATTERN.test(lastAssistantMessage)) addSprintEvent(sprintGate, payload, state, sprintGate.ENDPOINT_EVENT)
  return {}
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
    const event = payload.hookEventName || ''
    let output = {}

    if (event === 'PreInvocation') output = await handlePreInvocation(sprintLog, sprintGate, payload, state)
    else if (event === 'PreToolUse') output = await handlePreToolUse(gate, sprintGate, payload, state)
    else if (event === 'PostToolUse') output = handlePostToolUse(sprintGate, payload, state)
    else if (event === 'Stop') output = handleStop(sprintGate, payload, state)

    process.stdout.write(JSON.stringify(output) + '\n')
  } catch (error) {
    process.stdout.write(JSON.stringify({ decision: 'deny', reason: 'CAROL gate failed (' + error.message + '), so this call was not run.' }) + '\n')
  }
})
