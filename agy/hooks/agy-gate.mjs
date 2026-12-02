#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DEFAULT_ROLE = 'CONDUCTOR'
const MACHINIST_ROLE = 'MACHINIST'
const ENGINEER_AGENT = 'engineer'
const ROLE_FILE = '.carol-role'
const SPRINT_LOG = 'carol/SPRINT-LOG.md'
const CONTRACT_DOCUMENTS = ['MANIFESTO', 'CODING', 'NAMES']

const NO_GATE_PATTERN = /no[ -]?gate/i
const GIT_INSTRUCTION_PATTERN = /\b(git|commit|push)\b/i

const COMMAND_START = '(?:^|(?<=[;&|\\n(`]|\\$\\(|-exec(?:dir)?))\\s*'
const COMMAND_PREFIX = '(?:(?:\\w+=\\S*|sudo|exec|time|nohup|command|env|xargs(?:\\s+-\\S+)*)\\s+)*'
const COMMAND_HEAD = COMMAND_START + COMMAND_PREFIX + '(?:\\S*/)?'
const GIT_OPTIONS = '(?:\\s+(?:-C\\s+\\S+|-c\\s+\\S+|--[a-z-]+(?:=\\S+)?))*\\s+'
const GIT_SUFFIX = '(?:[\\s;&|)]|$)'
const GIT_COMMAND_PATTERN = new RegExp(COMMAND_HEAD + 'git(?:\\s|$)', 'g')
const GIT_READ_ONLY_PATTERN = new RegExp(COMMAND_HEAD + 'git' + GIT_OPTIONS + '(?:status|log|diff|show)' + GIT_SUFFIX, 'g')
const GIT_SYNC_PATTERN = new RegExp(COMMAND_HEAD + 'git' + GIT_OPTIONS + '(?:push|pull)' + GIT_SUFFIX, 'g')
const CONTRACT_DOCUMENT_PATTERN = new RegExp('[\\\\/]\\.carol[\\\\/](' + CONTRACT_DOCUMENTS.join('|') + ')\\.md$')

const GIT_GATE = "This git command needs ARCHITECT's instruction, and ARCHITECT's last prompt names no git command (CAROL.md Git). Read-only git is allowed in the main session and in Pathfinder, never in another subagent and never in a Pathfinder whose task description names doxygen, and the MACHINIST main session also runs push and pull. Do not retry. Read the working tree with the read_file tool, or report what you need."
const SCOUT_SERVER_PATTERN = /^(?:carol_)?scout$/
const WHATDBG_SERVER_PATTERN = /^(?:carol_)?whatdbg$/
const SAW_SERVER_PATTERN = /^(?:carol_)?saw$/
const WORKER_SERVER_PATTERN = /^(?:carol_)?worker$/
const SAW_MCP_TOOL = 'carol_saw'
const EXCERPT_TARGET_PATTERN = /^(.+:\d+-\d+) of \d+ sha256:/
const DOXYGEN_TASK_PATTERN = /doxygen/i
const DOXYGEN_DESCRIPTION = 'doxygen'
const PATHFINDER_AGENT = 'pathfinder'
const SCOUT_GATE = 'scout MCP is restricted to Instrumentalist (caroline --mcp profileManifest) only (CAROL.md Profiling). Write the manifest and invoke caroline --mcp with profileManifest.'
const WHATDBG_GATE = 'whatdbg MCP is restricted to Instrumentalist (caroline --mcp traceProgram) only (CAROL.md Debugging). Invoke caroline --mcp with traceProgram.'
const MACHINIST_ENGINEER_GATE = 'MACHINIST never delegates to Engineer (CAROL.md Roles).'
const CONTRACT_GATE = 'Before a question to ARCHITECT, read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again, in full, with read_file (conductor.md Options & Recommendations). Then filter each option against them. Delete each option that breaks CONTRACT: a revert to a past state, a patch that violates CONTRACT, and a question about a name (NAMES.md Rule -1). One option remains: execute it, because it is not a question. No option remains: research until one compliant solution exists. Ask only when two or more compliant options remain.'
const STEP_GATE = 'No gate until /log: this run ends at the sprint log. A text-only end of turn is a report, not the endpoint. Per CAROL.md Step Gate, a stop before the log is evidence that CONTRACT was not read at that point. Read ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md again with read_file, then read the implicated code at file:line. Correct course with the CONTRACT clause that covers it, and do the next step. Stop only for the closed stop set in CAROL.md Step Gate. If a subagent is still running, end the turn and wait for it.'
const READ_DIRECTIVE = "If your reasoning still leaves an open end to fill in, read again thoroughly with read_file. Find the answer as a citable fact from the codebase, checked against ~/.carol/MANIFESTO.md, ~/.carol/CODING.md and ~/.carol/NAMES.md, and from the agreed rulings in the RFC and the PLAN. Above all, use ARCHITECT's explicit discussion recorded in the chat history. Never fill in a gap. Never leave an open end that reading can answer. Respond only with a citable fact."
const OPEN_END_PATTERN = /\b(?:not read yet|(?:still )?needs? to (?:be )?verif(?:y|ied)|not yet verified|(?:have|has|had)(?: not|n't) (?:read|seen|checked|verified)|unread|do not know)\b/i

const CAROL_ROOT = process.env.CAROL_ROOT || path.join(os.homedir(), '.carol')
const STATE_DIR = path.join(CAROL_ROOT, '.tmp')
const SUMMARIES_DB = 'conversation_summaries.db'
const DEFAULT_AGY_DIR = path.join(os.homedir(), '.gemini', 'antigravity-cli')
const SQLITE_TIMEOUT_MS = 1000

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

function loadState(conversationId) {
  const statePath = getStatePath(conversationId)
  if (fs.existsSync(statePath)) {
    try {
      return JSON.parse(fs.readFileSync(statePath, 'utf8'))
    } catch {}
  }
  return {
    armedAtMs: 0,
    isNoGateArmed: false,
    isGitInstructed: false,
    lastUserInput: '',
    contractReads: [],
    isDoxygenDelegated: false,
    isReportReturned: false,
    isSprintLogInjected: false
  }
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

function canApply(gate, meta) {
  const description = meta.isSubagent && meta.parentId && loadState(meta.parentId).isDoxygenDelegated ? DOXYGEN_DESCRIPTION : ''
  return !meta.isSubagent || gate.isApplyAgent(meta.agentName, description)
}

function getSourceLines(gate, payload, header) {
  const target = header.match(EXCERPT_TARGET_PATTERN)?.[1] ?? ''
  const cwd = payload.workspacePaths?.[0] ?? process.cwd()
  const { stdout } = spawnSync('saw', ['excerpt', target], { cwd, encoding: 'utf8' })
  return gate.getExcerptBlocks(stdout ?? '')[header]
}

function getReportDenial(gate, payload, state, meta, message) {
  const isChecked = meta.isSubagent && gate.isExcerptAgent(meta.agentName) && !state.isReportReturned
  if (!isChecked) return undefined
  const denial = gate.getReportDenial(message, (header) => getSourceLines(gate, payload, header))
  if (denial !== undefined) {
    state.isReportReturned = true
    saveState(payload.conversationId, state)
  }
  return denial
}

function getCommandOutput(gate, command, meta) {
  const guarded = gate.getGuardedCommand(command, meta.isSubagent)
  const isRewritten = guarded !== command && process.platform !== 'win32'
  return isRewritten ? { decision: 'allow', overwrite: { CommandLine: guarded } } : { decision: 'allow' }
}

function isSprintLogNewer(cwd, armedAtMs) {
  const logPath = path.join(cwd, SPRINT_LOG)
  if (!fs.existsSync(logPath)) return false
  return fs.statSync(logPath).mtimeMs > armedAtMs
}

async function handlePreInvocation(sprintLog, payload, state) {
  const userInput = String(payload.lastUserInput || '')
  let isStateDirty = false
  if (userInput && userInput !== state.lastUserInput) {
    state.lastUserInput = userInput
    if (NO_GATE_PATTERN.test(userInput)) {
      state.isNoGateArmed = true
      state.armedAtMs = Date.now()
    }
    state.isGitInstructed = GIT_INSTRUCTION_PATTERN.test(userInput)
    state.isReportReturned = false
    isStateDirty = true
  }
  let output = {}
  if (userInput && !state.isSprintLogInjected) {
    state.isSprintLogInjected = true
    isStateDirty = true
    const meta = await getConversationMeta(payload)
    if (!meta.isSubagent && getRole() === DEFAULT_ROLE) {
      const cwd = payload.cwd || payload.workspacePaths?.[0] || ''
      const logPath = cwd ? path.join(cwd, SPRINT_LOG) : ''
      if (logPath && fs.existsSync(logPath)) {
        const entry = sprintLog.extractLatestSprintEntry(fs.readFileSync(logPath, 'utf8'))
        if (entry !== undefined) {
          output = { injectSteps: [{ systemMessage: { systemMessage: sprintLog.formatSprintLogContext(entry) } }] }
        }
      }
    }
  }
  if (isStateDirty) saveState(payload.conversationId, state)
  return output
}

async function handlePreToolUse(gate, payload, state) {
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
      const isReadOnlyPermitted = !meta.isSubagent || meta.agentName.toLowerCase() === PATHFINDER_AGENT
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
    const denial = gate.getReadDenial(args.Path ?? args.file_path)
    if (denial !== undefined) return { decision: 'deny', reason: denial }
    return { decision: 'allow' }
  }

  if (toolName === 'send_message') {
    const denial = getReportDenial(gate, payload, state, meta, String(args.Message || ''))
    return denial === undefined ? { decision: 'allow' } : { decision: 'deny', reason: denial }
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
    const typeName = String(args.TypeName || '')
    if (typeName.toLowerCase() === PATHFINDER_AGENT) {
      state.isDoxygenDelegated = DOXYGEN_TASK_PATTERN.test(String(args.Role || ''))
      saveState(payload.conversationId, state)
    }
    return { decision: 'allow' }
  }

  if (toolName === 'call_mcp_tool') {
    const serverName = String(args.ServerName || '')
    const { agentName, isSubagent } = meta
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
    }
    if (SAW_SERVER_PATTERN.test(serverName)) {
      const runArguments = args.Arguments?.arguments ?? []
      const denial = gate.getRunDenial(runArguments, isSubagent, canApply(gate, meta))
      if (denial !== undefined) return { decision: 'deny', reason: denial }
    }
    return { decision: 'allow' }
  }

  return { decision: 'allow' }
}

function handlePostToolUse(payload, state) {
  const toolName = payload.toolCall?.name || ''
  const args = payload.toolCall?.args || {}

  if (toolName === 'read_file' && !payload.error) {
    const match = String(args.Path || '').match(CONTRACT_DOCUMENT_PATTERN)
    const isFullRead = args.StartLine === undefined && args.EndLine === undefined
    if (match && isFullRead && !state.contractReads.includes(match[1])) {
      state.contractReads.push(match[1])
      saveState(payload.conversationId, state)
    }
  } else if (toolName === 'ask_question') {
    state.contractReads = []
    saveState(payload.conversationId, state)
  }

  return {}
}

function getLastAssistantMessage(transcriptPath) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return ''
  try {
    const lines = fs.readFileSync(transcriptPath, 'utf8').trim().split('\n')
    for (let i = lines.length - 1; i >= 0; --i) {
      const entry = JSON.parse(lines[i])
      if (entry.type === 'PLANNER_RESPONSE' && typeof entry.content === 'string') {
        return entry.content
      }
    }
  } catch {}
  return ''
}

function handleStop(payload, state) {
  const isContinuation = payload.continuationActive === true || Number(payload.executionNum) > 0
  if (!process.env.CAROL_WORKER_ROLE && state.isNoGateArmed && getRole() === DEFAULT_ROLE) {
    if (isSprintLogNewer(payload.cwd || process.cwd(), state.armedAtMs)) {
      state.isNoGateArmed = false
      saveState(payload.conversationId, state)
    } else if (!isContinuation) {
      return { decision: 'continue', reason: STEP_GATE }
    }
  }
  if (!isContinuation && OPEN_END_PATTERN.test(getLastAssistantMessage(payload.transcriptPath))) {
    return { decision: 'continue', reason: READ_DIRECTIVE }
  }
  return {}
}

let raw = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => { raw += chunk })
process.stdin.on('end', async () => {
  try {
    const gate = await import('../../claude/hooks/saw-gate.mjs')
    const sprintLog = await import('../../claude/hooks/sprint-log.mjs')
    const payload = JSON.parse(raw || '{}')
    const state = loadState(payload.conversationId)
    const event = payload.hookEventName || ''
    let output = {}

    if (event === 'PreInvocation') output = await handlePreInvocation(sprintLog, payload, state)
    else if (event === 'PreToolUse') output = await handlePreToolUse(gate, payload, state)
    else if (event === 'PostToolUse') output = handlePostToolUse(payload, state)
    else if (event === 'Stop') output = handleStop(payload, state)

    process.stdout.write(JSON.stringify(output) + '\n')
  } catch (error) {
    process.stdout.write(JSON.stringify({ decision: 'deny', reason: 'CAROL gate failed (' + error.message + '), so this call was not run.' }) + '\n')
  }
})
