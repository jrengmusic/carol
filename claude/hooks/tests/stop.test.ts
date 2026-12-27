import { expect, mock, test } from 'claude-code/testing'

const ROOT = '/carol-root'
const ARMED_AT_MS = 1000
const NEWER_MS = 2000
const OLDER_MS = 500

const stopCases = [
  { name: 'armed, no sprint log: Stop stays passive', role: 'CONDUCTOR', prompt: 'no gate', hasLog: false, logMs: 0, active: false, expect: 'allow' },
  { name: 'armed, no sprint log: continuation Stop allowed', role: 'CONDUCTOR', prompt: 'no gate', hasLog: false, logMs: 0, active: true, expect: 'allow' },
  { name: 'armed, sprint log newer: Stop allowed', role: 'CONDUCTOR', prompt: 'no gate', hasLog: true, logMs: NEWER_MS, active: false, expect: 'allow' },
  { name: 'armed, sprint log older: Stop stays passive', role: 'CONDUCTOR', prompt: 'no gate', hasLog: true, logMs: OLDER_MS, active: false, expect: 'allow' },
  { name: 'armed, plain prompt follows, no sprint log: Stop stays passive', role: 'CONDUCTOR', prompt: 'no gate', laterPrompt: 'why', hasLog: false, logMs: 0, active: false, expect: 'allow' },
  { name: 'armed, plain prompt follows, sprint log newer: Stop allowed', role: 'CONDUCTOR', prompt: 'no gate', laterPrompt: 'why', hasLog: true, logMs: NEWER_MS, active: false, expect: 'allow' },
  { name: 'not armed: Stop allowed', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, expect: 'allow' },
  { name: 'armed but MACHINIST: Stop allowed', role: 'MACHINIST', prompt: 'no gate', hasLog: false, logMs: 0, active: false, expect: 'allow' },
  { name: 'normal prose with common phrases: Stop allowed', role: 'MACHINIST', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'Result not found. Worth noting: the cache is cold.', expect: 'allow' },
  { name: 'plain result: Stop allowed', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'Fixed. Operators.h:99 reads the expanded text.', expect: 'allow' },
  { name: 'armed, /stop follows: Stop allowed', role: 'CONDUCTOR', prompt: 'no gate', laterPrompt: '/stop', hasLog: false, logMs: 0, active: false, expect: 'allow' },
  { name: 'armed, user interrupt follows: Stop allowed', role: 'CONDUCTOR', prompt: 'no gate', interrupt: 'user', hasLog: false, logMs: 0, active: false, expect: 'allow' },
  { name: 'armed, system interrupt follows: Stop stays passive', role: 'CONDUCTOR', prompt: 'no gate', interrupt: 'system', hasLog: false, logMs: 0, active: false, expect: 'allow' },
  { name: 'skipped read "I have not read": Stop blocked', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'One gap remains: I have not read whether juce::FixedSizeFunction accepts a lambda.', expect: 'block' },
  { name: 'skipped read "I did not verify": Stop blocked', role: 'MACHINIST', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'I did not verify whether jam::LookupTable has .at(). Spec followed.', expect: 'block' },
  { name: 'skipped read "Not read yet" label: Stop blocked', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: '- **Not read yet:** how a component type maps to its sheet Identifier (jam_Registry.h:203).', expect: 'block' },
  { name: 'skipped read "Next read:": Stop blocked', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'Done. Next read: jam::Traits, which Registry uses to detect capabilities.', expect: 'block' },
  { name: 'skipped read "## Not read" heading: Stop blocked', role: 'ORACLE', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: '## Not read\n\n- The .cpp bodies of LookAndFeel_V1.', expect: 'block' },
  { name: 'skipped read "is not read.": Stop blocked', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'The declaration is at jam_String.h:172. The implementation is not read.', expect: 'block' },
  { name: 'skipped read "are not checked.": Stop blocked', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'The config path reaches every JAM app. Those apps are not checked.', expect: 'block' },
  { name: 'skipped read, continuation: Stop allowed', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: true, message: 'One gap remains: I have not read whether juce::FixedSizeFunction accepts a lambda.', expect: 'allow' },
  { name: 'code behavior "not read in place": Stop allowed', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'Colours are copied, not read in place.', expect: 'allow' },
  { name: 'scope report "was not read or modified": Stop allowed', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'Touched: nothing else. PLAN-stage-4b.md was not read or modified.', expect: 'allow' },
  { name: 'CONDUCTOR prose question: Stop blocked', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'Two findings remain. Should I fix them in this sprint?', expect: 'block' },
  { name: 'CONDUCTOR prose question under no gate: Stop blocked', role: 'CONDUCTOR', prompt: 'no gate', hasLog: false, logMs: 0, active: false, message: 'F3 needs your ruling.', expect: 'block' },
  { name: 'CONDUCTOR offer to continue: Stop blocked', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'I continue with step 4 unless ARCHITECT prefers otherwise.', expect: 'block' },
  { name: 'CONDUCTOR prose question, continuation: Stop allowed', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: true, message: 'Which format ships?', expect: 'allow' },
  { name: 'question mark in code and in a quote: Stop allowed', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'Per your ruling, `a ? b : c` is gone.\n> why is it slow?\n\nFixed at A.cpp:9.', expect: 'allow' },
  { name: 'runtime report endpoint: Stop allowed', role: 'CONDUCTOR', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'Implementation complete. Waiting for ARCHITECT runtime report.', expect: 'allow' },
  { name: 'MACHINIST prose question: Stop allowed', role: 'MACHINIST', prompt: 'hello', hasLog: false, logMs: 0, active: false, message: 'Which host?', expect: 'allow' },
]

for (const stopCase of stopCases) {
  test(stopCase.name, async ($, on) => {
    mock.clock(on, { now: ARMED_AT_MS })
    mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: stopCase.role })
    on('fs.exists', () => ({ value: stopCase.hasLog }))
    on('fs.stat', () => ({ value: { kind: 'file', size: 1, mtimeMs: stopCase.logMs, isLink: false } }))
    on('session.cwd', () => ({ value: '/work' }))
    on('classic.Interrupt', () => ({}))
    on('classic.UserPromptSubmit', () => ({}))
    on('prompt.submit', ($, e) => ({ text: e.text }))
    on('classic.Stop', () => ({}))

    await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: stopCase.prompt, agent_type: '' })
    await $.prompt.submit({ text: stopCase.prompt, wait: false, origin: { kind: 'composer' } })
    if (stopCase.laterPrompt !== undefined) {
      await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: stopCase.laterPrompt, agent_type: '' })
      await $.prompt.submit({ text: stopCase.laterPrompt, wait: false, origin: { kind: 'composer' } })
    }
    if (stopCase.interrupt !== undefined) {
      await $.classic.Interrupt({ session_id: 't', hook_event_name: 'Interrupt', source: stopCase.interrupt, reason: 'stop' })
    }

    const outcome: any = await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: stopCase.active, last_assistant_message: stopCase.message ?? '' })
    expect(outcome.block === undefined ? 'allow' : 'block').toBe(stopCase.expect)
  })
}

async function presentPlan($: any) {
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Here is the plan.' })
}

const subagentStopCases = [
  { name: 'subagent skipped read: SubagentStop blocked', active: false, message: 'I did not check the runtime behavior of jam::String::fromLast.', expect: 'block' },
  { name: 'subagent skipped read, continuation: SubagentStop allowed', active: true, message: 'I did not check the runtime behavior of jam::String::fromLast.', expect: 'allow' },
  { name: 'subagent plain result: SubagentStop allowed', active: false, message: 'Done. register.js:105 reads the field.', expect: 'allow' },
]

for (const subagentStopCase of subagentStopCases) {
  test(subagentStopCase.name, async ($, on) => {
    mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
    on('classic.SubagentStop', () => ({}))
    const outcome: any = await $.classic.SubagentStop({ session_id: 't', hook_event_name: 'SubagentStop', cwd: '/work', stop_hook_active: subagentStopCase.active, agent_id: 'a1', agent_transcript_path: '/work/a1.jsonl', agent_type: 'engineer', last_assistant_message: subagentStopCase.message })
    expect(outcome.block === undefined ? 'allow' : 'block').toBe(subagentStopCase.expect)
  })
}

test('gated CONDUCTOR implementation complete triggers compact on idle', async ($, on) => {
  mock.clock(on, { now: ARMED_AT_MS })
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
  on('fs.exists', () => ({ value: false }))
  on('session.cwd', () => ({ value: '/work' }))
  on('classic.UserPromptSubmit', () => ({}))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('classic.Stop', () => ({}))
  on('session.state', ($, e) => ({ status: e.status }))
  on('tool.call', () => ({ result: 'ok' }))
  const compacts: any[] = []
  on('session.compact', ($, e) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })

  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: '/goplan', agent_type: '' })
  await $.prompt.submit({ text: '/goplan', wait: false, origin: { kind: 'composer' } })
  await presentPlan($)
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await $.session.state({ status: 'idle' })
  expect(compacts.length).toBe(1)
})

test('no-gate CONDUCTOR does not trigger auto-compact', async ($, on) => {
  mock.clock(on, { now: ARMED_AT_MS })
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
  on('fs.exists', () => ({ value: true }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 1, mtimeMs: NEWER_MS, isLink: false } }))
  on('session.cwd', () => ({ value: '/work' }))
  on('classic.UserPromptSubmit', () => ({}))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('classic.Stop', () => ({}))
  on('session.state', ($, e) => ({ status: e.status }))
  on('tool.call', () => ({ result: 'ok' }))
  const compacts: any[] = []
  on('session.compact', ($, e) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })

  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: 'no gate', agent_type: '' })
  await $.prompt.submit({ text: 'no gate', wait: false, origin: { kind: 'composer' } })
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await $.session.state({ status: 'idle' })
  expect(compacts.length).toBe(0)
})

test('compiler-error follow-up does not re-trigger auto-compact', async ($, on) => {
  mock.clock(on, { now: ARMED_AT_MS })
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
  on('fs.exists', () => ({ value: false }))
  on('session.cwd', () => ({ value: '/work' }))
  on('classic.UserPromptSubmit', () => ({}))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('classic.Stop', () => ({}))
  on('session.state', ($, e) => ({ status: e.status }))
  on('tool.call', () => ({ result: 'ok' }))
  const compacts: any[] = []
  on('session.compact', ($, e) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })

  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: '/goplan', agent_type: '' })
  await $.prompt.submit({ text: '/goplan', wait: false, origin: { kind: 'composer' } })
  await presentPlan($)
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await $.session.state({ status: 'idle' })
  expect(compacts.length).toBe(1)

  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: 'compiler error in Foo.cpp', agent_type: '' })
  await $.prompt.submit({ text: 'compiler error in Foo.cpp', wait: false, origin: { kind: 'composer' } })
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await $.session.state({ status: 'idle' })
  expect(compacts.length).toBe(1)
})

test('loose runtime report phrase without Implementation complete does not trigger auto-compact', async ($, on) => {
  mock.clock(on, { now: ARMED_AT_MS })
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
  on('fs.exists', () => ({ value: false }))
  on('session.cwd', () => ({ value: '/work' }))
  on('classic.UserPromptSubmit', () => ({}))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('classic.Stop', () => ({}))
  on('session.state', ($, e) => ({ status: e.status }))
  on('tool.call', () => ({ result: 'ok' }))
  const compacts: any[] = []
  on('session.compact', ($, e) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })

  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: '/goplan', agent_type: '' })
  await $.prompt.submit({ text: '/goplan', wait: false, origin: { kind: 'composer' } })
  await presentPlan($)
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Fixed. Waiting for ARCHITECT runtime report.' })
  await $.session.state({ status: 'idle' })
  expect(compacts.length).toBe(0)
})

test('without /goplan in session auto-compact does not trigger', async ($, on) => {
  mock.clock(on, { now: ARMED_AT_MS })
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
  on('fs.exists', () => ({ value: false }))
  on('session.cwd', () => ({ value: '/work' }))
  on('classic.UserPromptSubmit', () => ({}))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('classic.Stop', () => ({}))
  on('session.state', ($, e) => ({ status: e.status }))
  on('tool.call', () => ({ result: 'ok' }))
  const compacts: any[] = []
  on('session.compact', ($, e) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })

  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: 'fix the bug /go', agent_type: '' })
  await $.prompt.submit({ text: 'fix the bug /go', wait: false, origin: { kind: 'composer' } })
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await $.session.state({ status: 'idle' })
  expect(compacts.length).toBe(0)
})

test('next /goplan re-arms one-shot auto-compact', async ($, on) => {
  mock.clock(on, { now: ARMED_AT_MS })
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
  on('fs.exists', () => ({ value: false }))
  on('session.cwd', () => ({ value: '/work' }))
  on('classic.UserPromptSubmit', () => ({}))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('classic.Stop', () => ({}))
  on('session.state', ($, e) => ({ status: e.status }))
  on('tool.call', () => ({ result: 'ok' }))
  const compacts: any[] = []
  on('session.compact', ($, e) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })

  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: '/goplan', agent_type: '' })
  await $.prompt.submit({ text: '/goplan', wait: false, origin: { kind: 'composer' } })
  await presentPlan($)
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Plan ready for approval.' })
  await $.session.state({ status: 'idle' })
  expect(compacts.length).toBe(0)

  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: '/go', agent_type: '' })
  await $.prompt.submit({ text: '/go', wait: false, origin: { kind: 'composer' } })
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await $.session.state({ status: 'idle' })
  expect(compacts.length).toBe(1)

  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: '/goplan', agent_type: '' })
  await $.prompt.submit({ text: '/goplan', wait: false, origin: { kind: 'composer' } })
  await presentPlan($)
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: '/work', stop_hook_active: false, last_assistant_message: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await $.session.state({ status: 'idle' })
  expect(compacts.length).toBe(2)
})

test('a compaction of the main conversation gives the reminder on the next step', async ($, on) => {
  mock.clock(on, { now: ARMED_AT_MS })
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'MACHINIST' })
  on('fs.exists', () => ({ value: false }))
  on('fs.read', () => ({ value: 'Check the current work against CONTRACT.' }))
  on('session.cwd', () => ({ value: '/work' }))
  on('agent.list', () => ({ value: [] }) as any)
  on('tool.call', () => ({ result: 'ok' }))
  const compacts: any[] = []
  on('session.compact', ($, e) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })

  const before: any = await $.tool.call({ tool: 'TodoWrite', questions: [] })
  await $.session.compact({ trigger: 'auto', instructions: 'keep the plan', messages: [{ role: 'user', text: 'work', toolUses: [] }] } as any)
  const after: any = await $.tool.call({ tool: 'TodoWrite', questions: [] })
  expect((before.context ?? []).length).toBe(0)
  expect(compacts.length).toBe(1)
  expect(compacts.at(0).instructions.startsWith('keep the plan Preserve the active PLAN')).toBe(true)
  expect((after.context ?? []).length).toBe(1)
})
