import { expect, test } from 'bun:test'
import { mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import plugin from '../index.ts'

const AGENT_TOOL = 'carol_agent'
const SAW_TOOL = 'mcp__saw__run'
const READ_TOOL = 'Read'
const ALLOW = 'allow'
const REJECT = 'reject-and-continue'
const COMPLETED = 'done'
const CONTRACT = ['/h/.carol/MANIFESTO.md', '/h/.carol/CODING.md', '/h/.carol/NAMES.md']
const NARROW_AUDIT = 'Audit Source/A.h Source/A.cpp'
const BROAD_AUDIT = 'Audit a.h a.cpp b.h b.cpp c.h c.cpp d.h'

async function makeAmp(role) {
  const events = {}
  const modes = []
  const work = mkdtempSync(path.join(os.tmpdir(), 'carol-amp-'))
  await plugin({
    system: { workspaceRoot: work },
    helpers: { filePathFromURI: (uri) => uri },
    createAgent: (definition) => ({ definition }),
    registerAgentMode: (mode) => modes.push(mode.key),
    registerTool: () => {},
    on: (name, callback) => { events[name] = callback },
  })
  const thread = {
    id: 'T-root',
    agent: async () => ({ definition: { kind: 'agent-definition', name: role } }),
    parentThreadID: async () => null,
  }
  const callTool = async (tool, input) => (await events['tool.call']({ tool, toolUseID: tool, input }, { thread })).action
  const finishTool = (tool, input) => events['tool.result']({ tool, toolUseID: tool, input, status: COMPLETED, output: '' }, { thread })
  return {
    modes,
    callTool,
    finishTool,
    callAgent: (specialist, prompt = NARROW_AUDIT) => callTool(AGENT_TOOL, { role: specialist, prompt }),
    prompt: async (message) => (await events['agent.start']({ message }, { thread })).message?.content ?? '',
    getWrite: (file) => ({ directory: work, arguments: ['write', file, '--apply', '--expect', '1'] }),
  }
}

test('the plugin registers one mode for each primary', async () => {
  const { modes } = await makeAmp('ORACLE')
  expect(modes).toEqual(['carol-conductor', 'carol-oracle', 'carol-machinist'])
})

test('ORACLE adversary session: narrow Auditor slices allowed, broad slice and Engineer denied', async () => {
  const amp = await makeAmp('ORACLE')
  expect(await amp.callAgent('auditor')).toBe(ALLOW)
  expect(await amp.callAgent('auditor')).toBe(ALLOW)
  expect(await amp.callAgent('auditor', BROAD_AUDIT)).toBe(REJECT)
  expect(await amp.callAgent('engineer')).toBe(REJECT)
})

test('ORACLE writes an adversary brief', async () => {
  const amp = await makeAmp('ORACLE')
  expect(await amp.callTool(SAW_TOOL, amp.getWrite('ADVERSARY-codec.md'))).toBe(ALLOW)
})

test('/adversary injects its command text with the argument', async () => {
  const oracle = await makeAmp('ORACLE')
  expect(await oracle.prompt('/adversary plan')).toContain('Arguments: `plan`')
  const conductor = await makeAmp('CONDUCTOR')
  expect(await conductor.prompt('/adversary')).toContain('Arguments: ``')
})

test('CONDUCTOR spawns a post-code Auditor only after /audit', async () => {
  const amp = await makeAmp('CONDUCTOR')
  await amp.prompt('hello')
  expect(await amp.callAgent('auditor')).toBe(REJECT)
  await amp.prompt('/audit')
  expect(await amp.callAgent('auditor')).toBe(ALLOW)
})

test('/goplan: the PLAN write needs the contract reads, then unlocks one pre-plan Auditor', async () => {
  const amp = await makeAmp('CONDUCTOR')
  const write = amp.getWrite('PLAN-codec.md')
  await amp.prompt('/goplan')
  expect(await amp.callTool(SAW_TOOL, write)).toBe(REJECT)
  for (const file of CONTRACT) await amp.finishTool(READ_TOOL, { path: file })
  expect(await amp.callTool(SAW_TOOL, write)).toBe(ALLOW)
  await amp.finishTool(SAW_TOOL, write)
  expect(await amp.callAgent('auditor', 'Review PLAN-codec.md')).toBe(ALLOW)
  expect(await amp.callAgent('auditor', 'Second review')).toBe(REJECT)
})

test('direct scout and whatdbg calls are denied', async () => {
  const amp = await makeAmp('CONDUCTOR')
  expect(await amp.callTool('mcp__scout__run', {})).toBe(REJECT)
  expect(await amp.callTool('mcp__whatdbg__launch', {})).toBe(REJECT)
})

test('shell git is denied and caroline git lane gates by role and instruction', async () => {
  const conductor = await makeAmp('CONDUCTOR')
  const gitWrite = { directory: '/tmp', lane: 'git', fields: { operation: 'commit-push', message: 'x' } }
  await conductor.prompt('hello')
  expect(await conductor.callTool('shell_command', { command: 'git status' })).toBe(REJECT)
  expect(await conductor.callTool('mcp__caroline__run', gitWrite)).toBe(REJECT)
  expect(await conductor.callTool('mcp__caroline__run', { directory: '/tmp', evidenceCommand: 'git-status' })).toBe(ALLOW)
  await conductor.prompt('discuss git')
  expect(await conductor.callTool('mcp__caroline__run', gitWrite)).toBe(REJECT)
  await conductor.prompt('commit and push')
  expect(await conductor.callTool('mcp__caroline__run', gitWrite)).toBe(ALLOW)

  const machinist = await makeAmp('MACHINIST')
  await machinist.prompt('hello')
  expect(await machinist.callTool('shell_command', { command: 'git push' })).toBe(REJECT)
  expect(await machinist.callTool('mcp__caroline__run', gitWrite)).toBe(ALLOW)
})
