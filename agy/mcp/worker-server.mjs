#!/usr/bin/env node
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'

const PROTOCOL_VERSION = '2025-03-26'
const SERVER_INFO = { name: 'carol-worker', version: '0.3.0' }
const CAROL_ROOT = process.env.CAROL_ROOT || path.join(os.homedir(), '.carol')
const AGENTS_DIR = path.join(CAROL_ROOT, 'agents')
const OPENCODE_CONFIG_DIR = path.join(CAROL_ROOT, 'opencode')
const AGY_BIN = 'agy'
const OPENCODE_BIN = 'opencode'
const CLAUDE_BIN = 'claude'
const CLAUDE_PLUGIN_DIR = path.join(CAROL_ROOT, 'claude')
const DEFAULT_BACKEND = 'agy'
const DEFAULT_TIMEOUT_MS = 600_000
const DEFAULT_WAIT_MS = 120_000
const MIN_WAIT_MS = 1_000
const MAX_WAIT_MS = 150_000
const KILL_GRACE_MS = 3_000
const FINISHED_TTL_MS = 600_000
const MAX_OUTPUT_BYTES = 10 * 1024 * 1024
const FRONTMATTER_PATTERN = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/

const BACKEND_MODELS = Object.freeze({
  agy: Object.freeze({
    engineer: 'gemini-helium-medium',
    librarian: 'gemini-helium-medium',
    auditor: 'gemini-4-neon-high',
  }),
  opencode: Object.freeze({
    engineer: 'google-ai-plan/gemini-4-neon#low',
    librarian: 'google-ai-plan/gemini-4-neon#low',
    auditor: 'google-ai-plan/gemini-4-neon#high',
  }),
  claude: Object.freeze({
    engineer: 'haiku',
    librarian: 'haiku',
    auditor: 'opus',
  }),
})

const VALID_BACKENDS = Object.keys(BACKEND_MODELS)
const VALID_ROLES = Object.keys(BACKEND_MODELS.agy)

const TOOLS = [
  {
    name: 'run',
    description: 'Run or resume a headless CAROL specialist worker (engineer, librarian, auditor) via agy, opencode, or claude. Waits up to waitMs (default 120000ms); if still running, returns { status: "running", jobId, elapsedMs } for polling via wait.',
    inputSchema: {
      type: 'object',
      properties: {
        role: { type: 'string', enum: VALID_ROLES, description: 'Specialist role name.' },
        prompt: { type: 'string', description: 'Task prompt or follow-up delta for the worker.' },
        backend: { type: 'string', enum: VALID_BACKENDS, description: 'Worker backend: agy (default), opencode, or claude.' },
        cwd: { type: 'string', description: 'Working directory for the worker process.' },
        conversationId: { type: 'string', description: 'Existing conversationId/sessionID to resume a warm worker session.' },
        model: { type: 'string', description: 'Optional explicit model ID override for the active backend.' },
        waitMs: { type: 'integer', description: 'Max milliseconds to wait before returning running status (1000-150000, default 120000).' },
      },
      required: ['role', 'prompt'],
      additionalProperties: false,
    },
  },
  {
    name: 'wait',
    description: 'Wait up to waitMs (default 120000ms) for a running worker jobId and return either { status: "running", jobId, elapsedMs } or the final worker result.',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Job ID returned by run or a previous wait call.' },
        waitMs: { type: 'integer', description: 'Max milliseconds to wait before returning running status (1000-150000, default 120000).' },
      },
      required: ['jobId'],
      additionalProperties: false,
    },
  },
  {
    name: 'models',
    description: 'Return the active specialist role-to-model mapping per backend.',
    inputSchema: {
      type: 'object',
      properties: {
        backend: { type: 'string', enum: VALID_BACKENDS, description: 'Optional backend filter (agy, opencode, or claude).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'kill',
    description: 'Terminate an active worker jobId and/or remove a conversationId from the in-memory session map.',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Active job ID to terminate.' },
        conversationId: { type: 'string', description: 'Conversation ID to remove from the session map.' },
      },
      additionalProperties: false,
    },
  },
]

const sessions = new Map()
const jobs = new Map()
const activeChildren = new Set()
const inFlightRequests = new Map()

function readRolePrompt(role) {
  const filePath = path.join(AGENTS_DIR, `${role}.md`)
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing role prompt: ${filePath}`)
  }
  const raw = fs.readFileSync(filePath, 'utf8')
  return raw.replace(FRONTMATTER_PATTERN, '').trim()
}

function resolveWaitMs(rawWaitMs) {
  if (rawWaitMs === undefined || rawWaitMs === null) {
    return DEFAULT_WAIT_MS
  }
  const parsed = Number(rawWaitMs)
  if (!Number.isFinite(parsed)) {
    return DEFAULT_WAIT_MS
  }
  return Math.max(MIN_WAIT_MS, Math.min(MAX_WAIT_MS, Math.trunc(parsed)))
}

function parseAgyJson(stdout) {
  const trimmed = stdout.trim()
  if (trimmed.length === 0) {
    return null
  }
  try {
    return JSON.parse(trimmed)
  } catch {
    const lines = trimmed.split(/\r?\n/)
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const candidate = lines[i].trim()
      if (candidate.startsWith('{') && candidate.endsWith('}')) {
        try {
          return JSON.parse(candidate)
        } catch {
          continue
        }
      }
    }
    return null
  }
}

function parseOpencodeJsonl(stdout) {
  const trimmed = stdout.trim()
  if (trimmed.length === 0) {
    return null
  }
  const lines = trimmed.split(/\r?\n/)
  let sessionId = ''
  const textParts = []
  let errorMessage = ''
  let parsedAny = false
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line.startsWith('{')) {
      continue
    }
    try {
      const event = JSON.parse(line)
      parsedAny = true
      if (typeof event.sessionID === 'string' && event.sessionID.length > 0) {
        sessionId = event.sessionID
      }
      if (event.type === 'text' && typeof event.part?.text === 'string') {
        textParts.push(event.part.text)
      } else if (event.type === 'error') {
        errorMessage = event.error?.message || JSON.stringify(event.error || 'Unknown opencode error')
      }
    } catch {
      continue
    }
  }
  if (!parsedAny) {
    return null
  }
  return {
    conversation_id: sessionId,
    status: errorMessage.length > 0 ? 'ERROR' : 'SUCCESS',
    response: errorMessage.length > 0 ? errorMessage : textParts.join(''),
  }
}

function parseClaudeJson(stdout) {
  const parsed = parseAgyJson(stdout)
  if (!parsed) {
    return null
  }
  return {
    conversation_id: typeof parsed.session_id === 'string' ? parsed.session_id : '',
    status: parsed.is_error === true || (parsed.subtype && parsed.subtype !== 'success') ? 'ERROR' : 'SUCCESS',
    response: typeof parsed.result === 'string' ? parsed.result : '',
  }
}

const BACKEND_DRIVERS = Object.freeze({
  agy: {
    bin: AGY_BIN,
    buildArgs({ role, prompt, model, resumeId }) {
      const fullPrompt = resumeId.length > 0
        ? prompt
        : `${readRolePrompt(role)}\n\n---\n\n${prompt}`
      const args = [
        '-p',
        fullPrompt,
        '--model',
        model,
        '--output-format',
        'json',
        '--dangerously-skip-permissions',
      ]
      if (resumeId.length > 0) {
        args.push('-r', resumeId)
      }
      return args
    },
    buildEnv({ cwd, role }) {
      return {
        ...process.env,
        PWD: cwd,
        CAROL_ROOT,
        CAROL_WORKER_ROLE: role,
      }
    },
    parseOutput: parseAgyJson,
  },
  opencode: {
    bin: OPENCODE_BIN,
    buildArgs({ role, prompt, model, resumeId }) {
      const args = [
        'run',
        '--standalone',
        '--format',
        'json',
        '--auto',
        '--archived',
        '--agent',
        role,
        '--model',
        model,
      ]
      if (resumeId.length > 0) {
        args.push('--session', resumeId)
      }
      args.push(prompt)
      return args
    },
    buildEnv({ cwd, role }) {
      return {
        ...process.env,
        PWD: cwd,
        CAROL_ROOT,
        CAROL_WORKER_ROLE: role,
        OPENCODE_CONFIG_DIR,
      }
    },
    parseOutput: parseOpencodeJsonl,
  },
  claude: {
    bin: CLAUDE_BIN,
    buildArgs({ role, prompt, model, resumeId }) {
      const args = [
        '-p',
        prompt,
        '--model',
        model,
        '--output-format',
        'json',
        '--dangerously-skip-permissions',
        '--plugin-dir',
        CLAUDE_PLUGIN_DIR,
        '--append-system-prompt',
        readRolePrompt(role),
      ]
      if (resumeId.length > 0) {
        args.push('-r', resumeId)
      }
      return args
    },
    buildEnv({ cwd, role }) {
      return {
        ...process.env,
        PWD: cwd,
        CAROL_ROOT,
        CAROL_WORKER_ROLE: role,
      }
    },
    parseOutput: parseClaudeJson,
  },
})

function terminateChild(child) {
  if (child.killed || child.exitCode !== null) {
    return
  }
  child.kill('SIGTERM')
  const forceTimer = setTimeout(() => {
    if (child.exitCode === null) {
      child.kill('SIGKILL')
    }
  }, KILL_GRACE_MS)
  forceTimer.unref()
}

function cleanupChildren() {
  for (const child of activeChildren) {
    terminateChild(child)
  }
  activeChildren.clear()
}

process.on('SIGTERM', () => {
  cleanupChildren()
  process.exit(0)
})

process.on('SIGINT', () => {
  cleanupChildren()
  process.exit(0)
})

process.on('exit', cleanupChildren)

function startWorkerJob({ role, prompt, cwd, conversationId, model, backend }) {
  const normalizedBackend = String(backend || DEFAULT_BACKEND).toLowerCase()
  if (!Object.hasOwn(BACKEND_MODELS, normalizedBackend)) {
    throw new Error(`Unsupported backend "${backend}". Valid backends: ${VALID_BACKENDS.join(', ')}`)
  }
  const roleModels = BACKEND_MODELS[normalizedBackend]
  const driver = BACKEND_DRIVERS[normalizedBackend]
  const normalizedRole = String(role || '').toLowerCase()
  if (!Object.hasOwn(roleModels, normalizedRole)) {
    throw new Error(`Unsupported role "${role}". Valid roles: ${VALID_ROLES.join(', ')}`)
  }
  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    throw new Error('prompt must be a non-empty string')
  }

  const resolvedModel = typeof model === 'string' && model.trim().length > 0
    ? model.trim()
    : roleModels[normalizedRole]
  const resolvedCwd = typeof cwd === 'string' && cwd.trim().length > 0
    ? cwd.trim()
    : process.cwd()
  const resumeId = typeof conversationId === 'string' && conversationId.trim().length > 0
    ? conversationId.trim()
    : ''

  const args = driver.buildArgs({
    role: normalizedRole,
    prompt,
    model: resolvedModel,
    resumeId,
  })

  const child = spawn(driver.bin, args, {
    cwd: resolvedCwd,
    env: driver.buildEnv({ cwd: resolvedCwd, role: normalizedRole }),
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  activeChildren.add(child)

  const jobId = crypto.randomUUID()
  const job = {
    jobId,
    backend: normalizedBackend,
    role: normalizedRole,
    model: resolvedModel,
    cwd: resolvedCwd,
    resumeId,
    startedAt: Date.now(),
    child,
    done: false,
    cancelled: false,
    result: null,
    error: null,
    promise: null,
    pruneTimer: null,
  }

  let stdoutBytes = 0
  let stderrBytes = 0
  const stdoutChunks = []
  const stderrChunks = []
  let timedOut = false
  let outputOverflow = false

  const hardTimer = setTimeout(() => {
    timedOut = true
    terminateChild(child)
  }, DEFAULT_TIMEOUT_MS)

  child.stdout.on('data', (chunk) => {
    stdoutBytes += chunk.length
    if (stdoutBytes > MAX_OUTPUT_BYTES) {
      outputOverflow = true
      terminateChild(child)
      return
    }
    stdoutChunks.push(chunk)
  })

  child.stderr.on('data', (chunk) => {
    stderrBytes += chunk.length
    if (stderrBytes <= MAX_OUTPUT_BYTES) {
      stderrChunks.push(chunk)
    }
  })

  function finishJob(result, error) {
    if (job.done) {
      return
    }
    clearTimeout(hardTimer)
    activeChildren.delete(child)
    job.done = true
    job.result = result
    job.error = error
    job.pruneTimer = setTimeout(() => {
      jobs.delete(jobId)
    }, FINISHED_TTL_MS)
    job.pruneTimer.unref()
  }

  job.promise = new Promise((resolve) => {
    child.on('error', (err) => {
      finishJob(null, err)
      resolve()
    })

    child.on('close', (code) => {
      const stdout = Buffer.concat(stdoutChunks).toString('utf8')
      const stderr = Buffer.concat(stderrChunks).toString('utf8')

      if (job.cancelled) {
        finishJob(null, new Error(`Worker job ${jobId} was cancelled`))
        resolve()
        return
      }
      if (timedOut) {
        finishJob(null, new Error(`Worker timed out after ${DEFAULT_TIMEOUT_MS}ms`))
        resolve()
        return
      }
      if (outputOverflow) {
        finishJob(null, new Error(`Worker output exceeded ${MAX_OUTPUT_BYTES} bytes`))
        resolve()
        return
      }

      const parsed = driver.parseOutput(stdout)
      if (!parsed) {
        const detail = stderr.trim() || stdout.trim() || `exit code ${code}`
        finishJob(null, new Error(`Worker returned non-JSON output: ${detail}`))
        resolve()
        return
      }

      const resolvedId = parsed.conversation_id || resumeId
      const status = parsed.status || (code === 0 ? 'SUCCESS' : 'ERROR')
      const responseText = typeof parsed.response === 'string' ? parsed.response : ''

      if (resolvedId) {
        sessions.set(resolvedId, {
          backend: normalizedBackend,
          role: normalizedRole,
          model: resolvedModel,
          cwd: resolvedCwd,
        })
      }

      finishJob(
        {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                conversationId: resolvedId,
                backend: normalizedBackend,
                role: normalizedRole,
                model: resolvedModel,
                status,
                response: responseText,
              }),
            },
          ],
          isError: code !== 0 || status !== 'SUCCESS',
        },
        null,
      )
      resolve()
    })
  })

  jobs.set(jobId, job)
  return job
}

function consumeCompletedJob(job) {
  if (job.pruneTimer) {
    clearTimeout(job.pruneTimer)
  }
  jobs.delete(job.jobId)
  if (job.error) {
    throw job.error
  }
  return job.result
}

function cancelJob(job) {
  job.cancelled = true
  terminateChild(job.child)
  if (job.pruneTimer) {
    clearTimeout(job.pruneTimer)
  }
  jobs.delete(job.jobId)
}

async function waitForJob(job, waitMs, requestId) {
  if (job.done) {
    return consumeCompletedJob(job)
  }

  let sliceTimer = null
  const slicePromise = new Promise((resolve) => {
    sliceTimer = setTimeout(() => resolve('slice'), waitMs)
  })

  if (requestId !== undefined) {
    inFlightRequests.set(requestId, {
      cancel: () => {
        if (sliceTimer) {
          clearTimeout(sliceTimer)
        }
        cancelJob(job)
      },
    })
  }

  try {
    await Promise.race([job.promise, slicePromise])
  } finally {
    if (sliceTimer) {
      clearTimeout(sliceTimer)
    }
    if (requestId !== undefined) {
      inFlightRequests.delete(requestId)
    }
  }

  if (job.done) {
    return consumeCompletedJob(job)
  }

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify({
          jobId: job.jobId,
          backend: job.backend,
          role: job.role,
          model: job.model,
          status: 'running',
          elapsedMs: Date.now() - job.startedAt,
        }),
      },
    ],
    isError: false,
  }
}

async function handleToolCall(name, args, requestId) {
  if (name === 'models') {
    const requestedBackend = typeof args?.backend === 'string' ? args.backend.trim().toLowerCase() : ''
    if (requestedBackend.length > 0 && !Object.hasOwn(BACKEND_MODELS, requestedBackend)) {
      throw new Error(`Unsupported backend "${args.backend}". Valid backends: ${VALID_BACKENDS.join(', ')}`)
    }
    const payload = requestedBackend.length > 0 ? BACKEND_MODELS[requestedBackend] : BACKEND_MODELS
    return {
      content: [{ type: 'text', text: JSON.stringify(payload) }],
    }
  }
  if (name === 'kill') {
    const jobId = String(args?.jobId || '').trim()
    const conversationId = String(args?.conversationId || '').trim()
    let killedJob = false
    if (jobId.length > 0 && jobs.has(jobId)) {
      cancelJob(jobs.get(jobId))
      killedJob = true
    }
    const removedSession = conversationId.length > 0 && sessions.delete(conversationId)
    if (conversationId.length > 0) {
      for (const job of jobs.values()) {
        if (job.resumeId === conversationId) {
          cancelJob(job)
          killedJob = true
        }
      }
    }
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ killedJob, removedSession, jobId, conversationId }),
        },
      ],
    }
  }
  if (name === 'run') {
    const waitMs = resolveWaitMs(args?.waitMs)
    const job = startWorkerJob(args || {})
    return waitForJob(job, waitMs, requestId)
  }
  if (name === 'wait') {
    const jobId = String(args?.jobId || '').trim()
    if (jobId.length === 0 || !jobs.has(jobId)) {
      throw new Error(`Unknown jobId: ${jobId}`)
    }
    const waitMs = resolveWaitMs(args?.waitMs)
    return waitForJob(jobs.get(jobId), waitMs, requestId)
  }
  throw new Error(`Unknown tool: ${name}`)
}

async function handleRpc(msg) {
  const { id, method, params } = msg || {}
  const reply = (result) => ({ jsonrpc: '2.0', id, result })
  const fail = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } })

  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      })
    case 'notifications/initialized':
      return null
    case 'notifications/cancelled': {
      const target = inFlightRequests.get(params?.requestId)
      if (target) {
        target.cancel()
      }
      return null
    }
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({ tools: TOOLS })
    case 'tools/call':
      try {
        const result = await handleToolCall(params?.name, params?.arguments || {}, id)
        return reply(result)
      } catch (err) {
        return reply({
          content: [{ type: 'text', text: `Error: ${err.message}` }],
          isError: true,
        })
      }
    default:
      return id === undefined ? null : fail(-32601, `Method not found: ${method}`)
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })

rl.on('line', (line) => {
  const trimmed = line.trim()
  if (trimmed.length === 0) {
    return
  }
  let msg
  try {
    msg = JSON.parse(trimmed)
  } catch {
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`)
    return
  }
  handleRpc(msg).then((response) => {
    if (response !== null) {
      process.stdout.write(`${JSON.stringify(response)}\n`)
    }
  })
})
