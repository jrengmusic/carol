import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import plugin from '../index.js'
import { LING_MANIFEST } from '../../../../claude/hooks/saw-gate.mjs'
import { LING_INDEX_FILES, LING_MANIFEST_TEXT } from '../../../../claude/hooks/tests/cases.ts'

const CAROL_ROOT = path.join(os.homedir(), '.carol')
const STATE_DIRECTORY = path.join(CAROL_ROOT, '.tmp')
const ROOT_SESSION = 'ses_root'
export const CHILD_SESSION = 'ses_child'
const directories = []

// A failed test does not reach close.
process.on('exit', () => directories.forEach((directory) => rmSync(directory, { recursive: true, force: true })))
const DEFINITIONS = {
  'librarian.md': '---\nname: Librarian\nmodel: haiku\ntools: Read, Bash\n---\n',
  'engineer.md': '---\nname: Engineer\nmodel: sonnet\ntools: Read, Bash\n---\n',
  'auditor.md': '---\nname: Auditor\nmodel: opus\ntools: Read, Bash\n---\n',
}

function makeEventStream() {
  const waiting = []
  let consumed
  return {
    push(event) {
      return new Promise((resolve) => {
        consumed = resolve
        waiting.shift()(event)
      })
    },
    subscribe() {
      return {
        [Symbol.asyncIterator]() {
          return {
            next() {
              consumed?.()
              return new Promise((resolve) => waiting.push((event) => resolve({ value: event, done: false })))
            },
            return() {
              return Promise.resolve({ done: true })
            },
          }
        },
      }
    },
  }
}

function makeAgentRegistry(configModels) {
  const agents = Object.fromEntries(Object.entries(configModels).map(([id, model]) => [id, { id, model, permissions: [] }]))
  return {
    transform: async (callback) => {
      callback({
        update: (id, update) => {
          agents[id] ??= { id, permissions: [] }
          update(agents[id])
        },
      })
      return { dispose: async () => {} }
    },
    get: async ({ agentID }) => ({ data: agents[agentID] }),
    reload: async () => {},
  }
}

export async function makeCarol({ rootAgent, childAgent = 'engineer', childTitle = '', lastAssistantMessage = '', childLastAssistantMessage = '', configModels = {}, lingActive = false, lingManifestOnly = false } = {}) {
  mkdirSync(STATE_DIRECTORY, { recursive: true })
  const root = mkdtempSync(path.join(STATE_DIRECTORY, 'opencode-root-'))
  const work = mkdtempSync(path.join(STATE_DIRECTORY, 'opencode-work-'))
  directories.push(root, work)
  if (lingActive || lingManifestOnly) writeFileSync(path.join(work, LING_MANIFEST), LING_MANIFEST_TEXT)
  if (lingActive) LING_INDEX_FILES.forEach((relative) => {
    mkdirSync(path.dirname(path.join(work, relative)), { recursive: true })
    writeFileSync(path.join(work, relative), '')
  })
  mkdirSync(path.join(root, 'agents'))
  Object.entries(DEFINITIONS).forEach(([file, text]) => writeFileSync(path.join(root, 'agents', file), text))
  for (const source of ['cast', 'commands', 'claude/.claude-plugin', 'output-styles.md']) {
    cpSync(path.join(CAROL_ROOT, source), path.join(root, source), { recursive: true })
  }

  const sessions = {
    [ROOT_SESSION]: { id: ROOT_SESSION, agent: rootAgent, location: { directory: work } },
    [CHILD_SESSION]: { id: CHILD_SESSION, parentID: ROOT_SESSION, agent: childAgent, title: childTitle, location: { directory: work } },
  }
  const hooks = {}
  const synthetics = []
  const entries = []
  const compacts = []
  const events = makeEventStream()
  const registration = { dispose: async () => {} }
  const ctx = {
    options: { root },
    location: { directory: work },
    agent: makeAgentRegistry(configModels),
    tool: {
      transform: async () => registration,
      hook: async (name, callback) => {
        hooks['tool.' + name] = callback
        return registration
      },
    },
    session: {
      hook: async (name, callback) => {
        hooks['session.' + name] = callback
        return registration
      },
      get: async ({ sessionID }) => sessions[sessionID],
      context: async ({ sessionID }) => [{ type: 'assistant', content: [{ type: 'text', text: sessionID === CHILD_SESSION ? childLastAssistantMessage : lastAssistantMessage }] }],
      synthetic: async (input) => synthetics.push(input),
      wait: async () => {},
      compact: async (input) => compacts.push(input),
      instructions: { entry: { put: async (input) => entries.push(input) } },
    },
    event: { subscribe: () => events.subscribe() },
    permission: { assert: async () => {} },
  }
  const cleanup = await plugin.setup(ctx)

  return {
    root,
    lastInput: undefined,
    work,
    synthetics,
    entries,
    compacts,
    async prompt(text) {
      const event = { sessionID: ROOT_SESSION, messageID: 'msg_1', prompt: { text }, delivery: 'steer' }
      await hooks['session.prompt'](event)
      return event.prompt.text
    },
    async callTool(tool, input, { isSubagent = false } = {}) {
      const sessionID = isSubagent ? CHILD_SESSION : ROOT_SESSION
      const agent = isSubagent ? childAgent : rootAgent
      const event = { tool, sessionID, agent, messageID: 'msg_1', id: 'call_1', input }
      try {
        await hooks['tool.execute.before'](event)
        this.lastInput = event.input
        return 'allow'
      } catch {
        return 'deny'
      }
    },
    async finishTool(tool, outcome, { isSubagent = false } = {}) {
      const sessionID = isSubagent ? CHILD_SESSION : ROOT_SESSION
      const agent = isSubagent ? childAgent : rootAgent
      const event = { tool, sessionID, agent, messageID: 'msg_1', id: 'call_1', input: {}, ...outcome }
      await hooks['tool.execute.after'](event)
      return event.result
    },
    async getTools({ isSubagent = false } = {}) {
      const event = { sessionID: isSubagent ? CHILD_SESSION : ROOT_SESSION, system: [], tools: { question: {}, edit: {}, patch: {}, grep: {}, write: {}, read: {} } }
      await hooks['session.context'](event)
      return Object.keys(event.tools)
    },
    async getSystem({ isSubagent = false } = {}) {
      const event = { sessionID: isSubagent ? CHILD_SESSION : ROOT_SESSION, system: [], tools: {} }
      await hooks['session.context'](event)
      return event.system.map((part) => part.text)
    },
    async stop(sessionID = ROOT_SESSION) {
      await events.push({ type: 'session.execution.succeeded', data: { sessionID } })
    },
    async interrupt(reason, sessionID = ROOT_SESSION) {
      await events.push({ type: 'session.execution.interrupted', data: { sessionID, reason } })
    },
    async close() {
      cleanup()
      for (const directory of [root, work]) {
        const index = directories.indexOf(directory)
        if (index !== -1) directories.splice(index, 1)
        rmSync(directory, { recursive: true, force: true })
      }
    },
  }
}
