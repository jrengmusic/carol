import { expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import plugin from '../index.ts'
import { PLAN_AUDIT_PROMPT } from '../../../../claude/hooks/tests/cases.ts'

const AGENT_TOOL = 'carol_agent'
const SAW_TOOL = 'mcp__saw__run'
const READ_TOOL = 'Read'
const ALLOW = 'allow'
const REJECT = 'reject-and-continue'
const COMPLETED = 'done'
const NARROW_AUDIT = 'Audit Source/A.h Source/A.cpp'
const BROAD_AUDIT = 'Audit a.h a.cpp b.h b.cpp c.h c.cpp d.h'
const SOURCED_QUESTION = { question: 'SPEC.md:12 names two output formats. Which one ships?' }
const OPEN_ENTRY = '## Sprint 2: Codec\n\n### State for Continuation\n- The Windows half is not compiled.\n'

async function makeAmp(role) {
  const events = {}
  const modes = []
  const commands = []
  const work = mkdtempSync(path.join(os.tmpdir(), 'carol-amp-'))
  await plugin({
    system: { workspaceRoot: work },
    helpers: { filePathFromURI: (uri) => uri },
    createAgent: (definition) => ({ definition }),
    registerAgentMode: (mode) => modes.push(mode.key),
    registerCommand: (id, options, handler) => commands.push({ id, options, handler }),
    registerTool: () => {},
    on: (name, callback) => { events[name] = callback },
  })
  const thread = {
    id: 'T-root',
    agent: async () => ({ definition: { kind: 'agent-definition', name: role } }),
    parentThreadID: async () => null,
  }
  const auditorThread = {
    id: 'T-auditor',
    agent: async () => ({ definition: { kind: 'agent-definition', name: 'Auditor' } }),
    parentThreadID: async () => thread.id,
  }
  const callTool = async (tool, input, caller = thread) => (await events['tool.call']({ tool, toolUseID: tool, input }, { thread: caller })).action
  const finishTool = (tool, input, status = COMPLETED, caller = thread) => events['tool.result']({ tool, toolUseID: tool, input, status, output: '' }, { thread: caller })
  return {
    modes,
    commands,
    work,
    thread,
    auditorThread,
    callTool,
    finishTool,
    callAgent: (specialist, prompt = NARROW_AUDIT) => callTool(AGENT_TOOL, { role: specialist, prompt }),
    prompt: async (message) => (await events['agent.start']({ message }, { thread })).message?.content ?? '',
    getWrite: (file, stdin) => ({ directory: work, arguments: ['write', file, '--apply', '--expect', '1'], stdin }),
    stop: (text) => events['agent.end']({ status: COMPLETED, messages: [{ role: 'assistant', content: [{ type: 'text', text }] }] }, { thread }),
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

test('/goplan: the PLAN write is denied one time by the contract gate, one pre-plan Auditor runs, and a second /goplan opens one more', async () => {
  const amp = await makeAmp('CONDUCTOR')
  const write = amp.getWrite('PLAN-codec.md')
  await amp.prompt('/goplan')
  expect(await amp.callTool(SAW_TOOL, write)).toBe(REJECT)
  expect(await amp.callTool(SAW_TOOL, write)).toBe(ALLOW)
  await amp.finishTool(SAW_TOOL, write)
  expect(await amp.callAgent('auditor', 'Review PLAN-codec.md')).toBe(REJECT)
  expect(await amp.callAgent('auditor', PLAN_AUDIT_PROMPT)).toBe(ALLOW)
  expect(await amp.callAgent('auditor', PLAN_AUDIT_PROMPT)).toBe(REJECT)
  await amp.prompt('/goplan update the plan')
  expect(await amp.callAgent('auditor', PLAN_AUDIT_PROMPT)).toBe(ALLOW)
  expect(await amp.callAgent('auditor', PLAN_AUDIT_PROMPT)).toBe(REJECT)
})

test('the pre-plan Auditor opens the PLAN only after its own Housekeeper query', async () => {
  const amp = await makeAmp('CONDUCTOR')
  const readPlan = { path: path.join(amp.work, 'PLAN-codec.md') }
  const query = { directory: amp.work, preset: 'housekeeper', query: 'UTF-8 codec API' }
  writeFileSync(path.join(amp.work, 'modules.md'), '# modules\n')
  await amp.prompt('/goplan')
  expect(await amp.callTool(READ_TOOL, readPlan, amp.auditorThread)).toBe(REJECT)
  await amp.finishTool('mcp__caroline__run', query)
  expect(await amp.callTool(READ_TOOL, readPlan, amp.auditorThread)).toBe(REJECT)
  await amp.finishTool('mcp__caroline__run', query, COMPLETED, amp.auditorThread)
  expect(await amp.callTool(READ_TOOL, readPlan, amp.auditorThread)).toBe(ALLOW)
})

test('the 10th prompt carries the CAROL reminder', async () => {
  const amp = await makeAmp('MACHINIST')
  for (let count = 1; count < 10; ++count) expect(await amp.prompt('hello')).toBe('')
  expect(await amp.prompt('hello')).toStartWith('CAROL reminder: you are MACHINIST.')
  expect(await amp.prompt('hello')).toBe('')
})

test('direct scout and whatdbg calls are denied', async () => {
  const amp = await makeAmp('CONDUCTOR')
  expect(await amp.callTool('mcp__scout__run', {})).toBe(REJECT)
  expect(await amp.callTool('mcp__whatdbg__launch', {})).toBe(REJECT)
})

test('framework manifest reads are denied outside CONDUCTOR, a file with the same name in another folder is allowed', async () => {
  const amp = await makeAmp('MACHINIST')
  expect(await amp.callTool(SAW_TOOL, { directory: '/h/dev/jam', arguments: ['page', 'index.md'] })).toBe(REJECT)
  expect(await amp.callTool(READ_TOOL, { path: '/h/dev/jam/modules.md' })).toBe(REJECT)
  expect(await amp.callTool(SAW_TOOL, { directory: '/h/lanes', arguments: ['page', 'index.md'] })).toBe(ALLOW)
})

test('CONDUCTOR reads the framework manifests directly', async () => {
  const amp = await makeAmp('CONDUCTOR')
  expect(await amp.callTool(SAW_TOOL, { directory: '/h/dev/jam', arguments: ['page', 'index.md'] })).toBe(ALLOW)
  expect(await amp.callTool(READ_TOOL, { path: '/h/dev/jam/modules.md' })).toBe(ALLOW)
})

test('a failed verification build gives its slot back', async () => {
  const amp = await makeAmp('CONDUCTOR')
  const build = { directory: '/tmp', preset: 'instrumentalist', slices: [{ slice: 'build', steps: [{ tool: 'cast', operation: 'cast/spell.md --debug' }] }] }
  await amp.prompt('hello')
  expect(await amp.callTool('mcp__caroline__run', build)).toBe(ALLOW)
  await amp.finishTool('mcp__caroline__run', build, 'error')
  expect(await amp.callTool('mcp__caroline__run', build)).toBe(ALLOW)
  await amp.finishTool('mcp__caroline__run', build)
  expect(await amp.callTool('mcp__caroline__run', build)).toBe(REJECT)
  await amp.finishTool('mcp__caroline__run', build, 'error')
  expect(await amp.callTool('mcp__caroline__run', build)).toBe(REJECT)
})

test('ARCHITECT build grant opens iterative builds and stays open after /stop', async () => {
  const amp = await makeAmp('CONDUCTOR')
  const build = { directory: '/tmp', preset: 'instrumentalist', slices: [{ slice: 'build', steps: [{ tool: 'cast', operation: 'cast/spell.md --debug' }] }] }
  await amp.prompt('build permission granted')
  expect(await amp.callTool('mcp__caroline__run', build)).toBe(ALLOW)
  expect(await amp.callTool('mcp__caroline__run', build)).toBe(ALLOW)
  await amp.prompt('/stop')
  expect(await amp.callTool('mcp__caroline__run', build)).toBe(ALLOW)
  expect(await amp.callTool('mcp__caroline__run', build)).toBe(ALLOW)
  expect(await amp.callTool('mcp__caroline__run', build)).toBe(ALLOW)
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

test('the plugin registers every CAROL command from commands/*.md', async () => {
  const amp = await makeAmp('CONDUCTOR')
  const byId = new Map(amp.commands.map((entry) => [entry.id, entry]))
  expect(byId.has('carol-workers')).toBe(true)
  expect(byId.has('carol-goplan')).toBe(true)
  expect(byId.has('carol-audit')).toBe(true)
  expect(byId.has('carol-log')).toBe(true)
  expect(byId.get('carol-workers').options).toMatchObject({ title: '/workers', category: 'CAROL' })
  expect(byId.get('carol-workers').options.description).toBeTruthy()

  const inserted = []
  const notified = []
  const appended = []
  const thread = { ...amp.thread, appendUserMessage: async (message) => appended.push(message.content) }
  const ui = {
    insertPromptText: async (text) => inserted.push(text),
    notify: async (text) => notified.push(text),
    select: async (options) => options.options[1],
  }

  await byId.get('carol-goplan').handler({ thread, ui })
  await byId.get('carol-audit').handler({ thread, ui })
  await byId.get('carol-workers').handler({ thread, ui })
  await byId.get('carol-log').handler({ thread: undefined, ui })

  expect(inserted).toEqual(['/goplan', '/audit '])
  expect(appended).toEqual(['/workers agy'])
  expect(notified).toEqual(['Open a thread to run /log.'])
})

test('/hey carries the CAROL reminder of the session role', async () => {
  const amp = await makeAmp('CONDUCTOR')
  const injected = await amp.prompt('/hey')
  expect(injected).toContain('ARCHITECT ran /hey.')
  expect(injected).toContain('CAROL reminder: you are CONDUCTOR.')
  expect(await amp.prompt('hello')).toBe('')
})

test('the first question of each primary is denied one time by the contract gate', async () => {
  for (const role of ['CONDUCTOR', 'ORACLE', 'MACHINIST']) {
    const amp = await makeAmp(role)
    expect(await amp.callTool('ask_user_choice', SOURCED_QUESTION)).toBe(REJECT)
    expect(await amp.callTool('ask_user_choice', SOURCED_QUESTION)).toBe(ALLOW)
  }
})

test('CONDUCTOR question with no source is denied, open items deny the sprint log, a prose question continues the turn one time', async () => {
  const amp = await makeAmp('CONDUCTOR')
  await amp.prompt('hello')
  expect(await amp.callTool(SAW_TOOL, amp.getWrite('carol/SPRINT-LOG.md', OPEN_ENTRY))).toBe(REJECT)
  expect(await amp.callTool(SAW_TOOL, amp.getWrite('carol/SPRINT-LOG.md', OPEN_ENTRY.replace('The Windows half is not compiled.', 'None')))).toBe(ALLOW)
  expect((await amp.stop('Should I fix it now?')).action).toBe('continue')
  expect(await amp.stop('Should I fix it now?')).toBeUndefined()
  expect(await amp.callTool('ask_user_choice', { question: 'Fix or defer?' })).toBe(REJECT)
  expect(await amp.callTool('ask_user_choice', SOURCED_QUESTION)).toBe(ALLOW)
})
