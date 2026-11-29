#!/usr/bin/env node
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'

const PROTOCOL_VERSION = '2025-03-26'
const SERVER_INFO = { name: 'carol-worker', version: '0.1.0' }
const CAROL_ROOT = process.env.CAROL_ROOT || path.join(os.homedir(), '.carol')
const AGENTS_DIR = path.join(CAROL_ROOT, 'agents')
const AGY_BIN = 'agy'
const DEFAULT_TIMEOUT_MS = 600_000
const KILL_GRACE_MS = 3_000
const MAX_OUTPUT_BYTES = 10 * 1024 * 1024
const FRONTMATTER_PATTERN = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/

const ROLE_MODELS = Object.freeze({
  engineer: 'gemini-4-hydrogen-medium',
  pathfinder: 'gemini-4-hydrogen-medium',
  librarian: 'gemini-4-hydrogen-medium',
  auditor: 'gemini-4-carbon-medium',
})

const VALID_ROLES = Object.keys(ROLE_MODELS)

const TOOLS = [
  {
    name: 'run',
    description: 'Run or resume a headless agy CAROL specialist worker (engineer, pathfinder, librarian, auditor) at 1x default-agent quota with zero --agent flag.',
    inputSchema: {
      type: 'object',
      properties: {
        role: { type: 'string', enum: VALID_ROLES, description: 'Specialist role name.' },
        prompt: { type: 'string', description: 'Task prompt or follow-up delta for the worker.' },
        cwd: { type: 'string', description: 'Working directory for the worker process.' },
        conversationId: { type: 'string', description: 'Existing conversationId to resume a warm worker session.' },
        model: { type: 'string', description: 'Optional explicit agy model ID override.' },
      },
      required: ['role', 'prompt'],
      additionalProperties: false,
    },
  },
  {
    name: 'models',
    description: 'Return the active specialist role-to-model mapping.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'kill',
    description: 'Remove a worker session entry from the in-memory session map.',
    inputSchema: {
      type: 'object',
      properties: {
        conversationId: { type: 'string', description: 'Conversation ID to remove.' },
      },
      required: ['conversationId'],
      additionalProperties: false,
    },
  },
]

const sessions = new Map()
const activeChildren = new Set()

function readRolePrompt(role) {
  const filePath = path.join(AGENTS_DIR, `${role}.md`)
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing role prompt: ${filePath}`)
  }
  const raw = fs.readFileSync(filePath, 'utf8')
  return raw.replace(FRONTMATTER_PATTERN, '').trim()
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

function runWorker({ role, prompt, cwd, conversationId, model }) {
  const normalizedRole = String(role || '').toLowerCase()
  if (!Object.hasOwn(ROLE_MODELS, normalizedRole)) {
    throw new Error(`Unsupported role "${role}". Valid roles: ${VALID_ROLES.join(', ')}`)
  }
  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    throw new Error('prompt must be a non-empty string')
  }

  const resolvedModel = typeof model === 'string' && model.trim().length > 0
    ? model.trim()
    : ROLE_MODELS[normalizedRole]
  const resolvedCwd = typeof cwd === 'string' && cwd.trim().length > 0
    ? cwd.trim()
    : process.cwd()
  const resumeId = typeof conversationId === 'string' && conversationId.trim().length > 0
    ? conversationId.trim()
    : ''

  const fullPrompt = resumeId.length > 0
    ? prompt
    : `${readRolePrompt(normalizedRole)}\n\n---\n\n${prompt}`

  const args = [
    '-p',
    fullPrompt,
    '--model',
    resolvedModel,
    '--output-format',
    'json',
    '--dangerously-skip-permissions',
  ]
  if (resumeId.length > 0) {
    args.push('-r', resumeId)
  }

  return new Promise((resolve, reject) => {
    const child = spawn(AGY_BIN, args, {
      cwd: resolvedCwd,
      env: {
        ...process.env,
        CAROL_ROOT,
        CAROL_WORKER_ROLE: normalizedRole,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    activeChildren.add(child)

    let stdoutBytes = 0
    let stderrBytes = 0
    const stdoutChunks = []
    const stderrChunks = []
    let timedOut = false
    let outputOverflow = false

    const timer = setTimeout(() => {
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

    child.on('error', (err) => {
      clearTimeout(timer)
      activeChildren.delete(child)
      reject(err)
    })

    child.on('close', (code) => {
      clearTimeout(timer)
      activeChildren.delete(child)

      const stdout = Buffer.concat(stdoutChunks).toString('utf8')
      const stderr = Buffer.concat(stderrChunks).toString('utf8')

      if (timedOut) {
        reject(new Error(`Worker timed out after ${DEFAULT_TIMEOUT_MS}ms`))
        return
      }
      if (outputOverflow) {
        reject(new Error(`Worker output exceeded ${MAX_OUTPUT_BYTES} bytes`))
        return
      }

      const parsed = parseAgyJson(stdout)
      if (!parsed) {
        const detail = stderr.trim() || stdout.trim() || `exit code ${code}`
        reject(new Error(`Worker returned non-JSON output: ${detail}`))
        return
      }

      const resolvedId = parsed.conversation_id || resumeId
      const status = parsed.status || (code === 0 ? 'SUCCESS' : 'ERROR')
      const responseText = typeof parsed.response === 'string' ? parsed.response : ''

      if (resolvedId) {
        sessions.set(resolvedId, {
          role: normalizedRole,
          model: resolvedModel,
          cwd: resolvedCwd,
        })
      }

      resolve({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              conversationId: resolvedId,
              role: normalizedRole,
              model: resolvedModel,
              status,
              response: responseText,
            }),
          },
        ],
        isError: code !== 0 || status !== 'SUCCESS',
      })
    })
  })
}

async function handleToolCall(name, args) {
  if (name === 'models') {
    return {
      content: [{ type: 'text', text: JSON.stringify(ROLE_MODELS) }],
    }
  }
  if (name === 'kill') {
    const conversationId = String(args?.conversationId || '').trim()
    const removed = conversationId.length > 0 && sessions.delete(conversationId)
    return {
      content: [{ type: 'text', text: JSON.stringify({ removed, conversationId }) }],
    }
  }
  if (name === 'run') {
    return runWorker(args || {})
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
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({ tools: TOOLS })
    case 'tools/call':
      try {
        const result = await handleToolCall(params?.name, params?.arguments || {})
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

rl.on('line', async (line) => {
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
  const response = await handleRpc(msg)
  if (response !== null) {
    process.stdout.write(`${JSON.stringify(response)}\n`)
  }
})
