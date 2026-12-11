import { expect, test } from 'bun:test'
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { makeCarol } from './harness.js'

const LOG_OFFSET_S = 10
const CONTRACT = ['/h/.carol/MANIFESTO.md', '/h/.carol/CODING.md', '/h/.carol/NAMES.md']

async function readContract(carol) {
  for (const file of CONTRACT) {
    await carol.finishTool('read', { input: { path: file }, status: 'completed' })
  }
}

const stopCases = [
  { name: 'armed, no sprint log: Stop stays passive', role: 'CONDUCTOR', prompt: 'no gate', log: 'none', expect: 'allow' },
  { name: 'armed, sprint log newer: Stop stays passive', role: 'CONDUCTOR', prompt: 'no gate', log: 'newer', expect: 'allow' },
  { name: 'armed, sprint log older: Stop stays passive', role: 'CONDUCTOR', prompt: 'no gate', log: 'older', expect: 'allow' },
  { name: 'armed, plain prompt follows: Stop stays passive', role: 'CONDUCTOR', prompt: 'no gate', laterPrompt: 'why', log: 'none', expect: 'allow' },
  { name: 'not armed: Stop allowed', role: 'CONDUCTOR', prompt: 'hello', log: 'none', expect: 'allow' },
  { name: 'armed but MACHINIST: Stop allowed', role: 'MACHINIST', prompt: 'no gate', log: 'none', expect: 'allow' },
  { name: 'normal prose with common phrases: Stop allowed', role: 'MACHINIST', prompt: 'hello', log: 'none', message: 'Result not found. Worth noting: the cache is cold.', expect: 'allow' },
  { name: 'plain result: Stop allowed', role: 'ORACLE', prompt: 'hello', log: 'none', message: 'Done. register.js:105 reads the field.', expect: 'allow' },
]

function writeSprintLog(work, offsetS) {
  const sprintLog = path.join(work, 'carol', 'SPRINT-LOG.md')
  mkdirSync(path.dirname(sprintLog), { recursive: true })
  writeFileSync(sprintLog, '# log\n')
  const time = Date.now() / 1000 + offsetS
  utimesSync(sprintLog, time, time)
}

for (const stopCase of stopCases) {
  test(stopCase.name, async () => {
    const carol = await makeCarol({ rootAgent: stopCase.role.toLowerCase(), lastAssistantMessage: stopCase.message ?? '' })
    await carol.prompt(stopCase.prompt)
    if (stopCase.laterPrompt !== undefined) await carol.prompt(stopCase.laterPrompt)
    if (stopCase.log === 'newer') writeSprintLog(carol.work, LOG_OFFSET_S)
    if (stopCase.log === 'older') writeSprintLog(carol.work, -LOG_OFFSET_S)
    await carol.stop()
    expect(carol.synthetics.length).toBe(0)
    await carol.close()
  })
}

const skippedReadCases = [
  { name: 'skipped read "Not read yet" label: one synthetic reply', message: '- **Not read yet:** how a component type maps to its sheet Identifier (jam_Registry.h:203).', expect: 1 },
  { name: 'skipped read "I have not read": one synthetic reply', message: 'One gap remains: I have not read whether juce::FixedSizeFunction accepts a lambda.', expect: 1 },
  { name: 'code behavior "not read in place": no synthetic reply', message: 'Colours are copied, not read in place.', expect: 0 },
]

for (const skippedReadCase of skippedReadCases) {
  test(skippedReadCase.name, async () => {
    const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: skippedReadCase.message })
    await carol.prompt('hello')
    await carol.stop()
    expect(carol.synthetics.length).toBe(skippedReadCase.expect)
    await carol.close()
  })
}

test('skipped read: continuation Stop sends no second synthetic reply', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: 'I did not verify whether jam::LookupTable has .at().' })
  await carol.prompt('hello')
  await carol.stop()
  await carol.stop()
  expect(carol.synthetics.length).toBe(1)
  await carol.close()
})

test('newer sprint log disarms no gate on Stop without synthetic reply', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('no gate')
  writeSprintLog(carol.work, LOG_OFFSET_S)
  await carol.stop()
  expect(carol.synthetics.length).toBe(0)
  expect(await carol.callTool('subagent', { agent: 'auditor' })).toBe('deny')
  await carol.close()
})

test('gated CONDUCTOR implementation complete triggers compact', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await carol.prompt('/goplan')
  await readContract(carol)
  await carol.stop()
  expect(carol.compacts.length).toBe(1)
  await carol.close()
})

test('MACHINIST does not trigger auto-compact', async () => {
  const carol = await makeCarol({ rootAgent: 'machinist', lastAssistantMessage: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await carol.prompt('hello')
  await carol.stop()
  expect(carol.compacts.length).toBe(0)
  await carol.close()
})

test('compiler-error follow-up does not re-trigger auto-compact', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await carol.prompt('/goplan')
  await readContract(carol)
  await carol.stop()
  expect(carol.compacts.length).toBe(1)
  await carol.prompt('compiler error in Foo.cpp')
  await carol.stop()
  expect(carol.compacts.length).toBe(1)
  await carol.close()
})

test('loose runtime report phrase without Implementation complete does not trigger auto-compact', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: 'Fixed. Waiting for ARCHITECT runtime report.' })
  await carol.prompt('/goplan')
  await readContract(carol)
  await carol.stop()
  expect(carol.compacts.length).toBe(0)
  await carol.close()
})

test('without /goplan in session auto-compact does not trigger', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await carol.prompt('fix the bug /go')
  await carol.stop()
  expect(carol.compacts.length).toBe(0)
  await carol.close()
})

test('next /goplan re-arms one-shot auto-compact', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: 'Implementation complete. Waiting for ARCHITECT runtime report.' })
  await carol.prompt('/goplan')
  await readContract(carol)
  await carol.prompt('/go')
  await carol.stop()
  expect(carol.compacts.length).toBe(1)
  await carol.prompt('/goplan')
  await readContract(carol)
  await carol.stop()
  expect(carol.compacts.length).toBe(2)
  await carol.close()
})
