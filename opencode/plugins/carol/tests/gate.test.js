import { expect, test } from 'bun:test'
import cases, { SOURCED_QUESTIONS } from '../../../../claude/hooks/tests/cases.ts'
import { makeCarol } from './harness.js'

const MODEL_REFERENCES = {
  haiku: 'anthropic/claude-haiku-5-5',
  sonnet: 'anthropic/claude-sonnet-5-6',
  opus: 'anthropic/claude-opus-5-6',
}
const CONTRACT_GATED_TOOL = 'AskUserQuestion'
const QUESTION_TOOLS = [CONTRACT_GATED_TOOL, 'EnterPlanMode', 'ExitPlanMode']
const USER_ORIGIN_KIND = 'composer'
const CONTEXT_SEPARATOR = '\n\n'
const NO_COUNTERPART_TOOLS = ['Monitor', 'mcp__worker__run']
const CASE_ROOT = '/carol-root'
const RULINGS = {
  'agent missing model denied': 'allow',
}

function getAnswers(result) {
  if (typeof result !== 'object' || result === null) return []
  return [...Object.values(result.answers ?? {}).map((answer) => [answer]), ...(result.response === undefined ? [] : [[result.response]])]
}

function getOutcome(outcome) {
  if (outcome?.isError === true) return { status: 'error', error: { message: outcome.text ?? '' } }
  return { status: 'completed', result: { output: { answers: getAnswers(outcome?.result) } } }
}

async function readFiles(carol, reads) {
  for (const filePath of reads) await carol.finishTool('read', { input: { path: filePath }, status: 'completed' })
}

const CALLS = {
  Bash: ({ command, background, subagent }) => ['shell', { command, ...(background ? { background: true } : {}) }, { isSubagent: subagent === true }],
  Bash: ({ command, background, subagent }) => ['shell', { command, ...(background ? { background: true } : {}) }, { isSubagent: subagent === true }],
  Agent: ({ subagentType, model }) => ['subagent', { agent: subagentType.toLowerCase(), ...(model ? { model: MODEL_REFERENCES[model] } : {}) }],
  Write: ({ filePath, subagent }, carol) => ['write', { path: filePath.replace(CASE_ROOT, carol.root), content: '' }, { isSubagent: subagent === true }],
  mcp__saw__run: ({ arguments: args, subagent }) => ['saw_run', { arguments: args, directory: CASE_ROOT }, { isSubagent: subagent === true }],
  Read: ({ filePath, limit, subagent }) => ['read', { path: filePath, ...(limit ? { offset: 1, limit } : {}) }, { isSubagent: subagent === true }],
  mcp__scout__run: ({ subagent }) => ['scout_run', {}, { isSubagent: subagent === true }],
  mcp__whatdbg__launch: ({ subagent }) => ['whatdbg_launch', {}, { isSubagent: subagent === true }],
  mcp__whatdbg__launch: ({ subagent }) => ['whatdbg_launch', {}, { isSubagent: subagent === true }],
}

async function callTool(carol, testCase) {
  const getCall = CALLS[testCase.tool] ?? (() => ['question', { questions: testCase.questions ?? SOURCED_QUESTIONS }])
  return carol.callTool(...getCall(testCase, carol))
}
async function openContractGate(carol) {
  await carol.callTool('question', { questions: [] })
}

async function openContractGateForPlanTool(carol, tool) {
  if (tool !== CONTRACT_GATED_TOOL && QUESTION_TOOLS.includes(tool)) await openContractGate(carol)
}

async function sendPrompts(carol, prompts) {
  let lastText
  for (const prompt of prompts) {
    const isUserPrompt = typeof prompt === 'string' || prompt.origin === USER_ORIGIN_KIND
    if (isUserPrompt) lastText = await carol.prompt(typeof prompt === 'string' ? prompt : prompt.text)
  }
  return lastText
}
for (const testCase of cases.filter((candidate) => candidate.workerEnvRole === undefined && candidate.contextLinesOnResult === undefined && !NO_COUNTERPART_TOOLS.includes(candidate.tool) && !candidate.prompts.some((prompt) => typeof prompt === 'string' && prompt.startsWith('/workers ')))) {
  test(testCase.name, async () => {
    const rootAgent = (testCase.role ?? testCase.roleFile ?? testCase.agentType ?? '').toLowerCase() || undefined
    const carol = await makeCarol({ rootAgent, childAgent: (testCase.subagentType ?? 'Engineer').toLowerCase(), childTitle: testCase.subagentDescription, lingActive: testCase.lingActive === true, lingManifestOnly: testCase.lingManifestOnly === true })
    const lastText = await sendPrompts(carol, testCase.prompts)
    await readFiles(carol, testCase.reads ?? [])
    if (testCase.isContractChecked) await openContractGate(carol)
    await sendPrompts(carol, testCase.promptsAfterCheck ?? [])
    for (const priorTool of testCase.priorTools ?? []) {
      expect(QUESTION_TOOLS).toContain(priorTool)
      await carol.callTool('question', { questions: SOURCED_QUESTIONS })
      await carol.finishTool('question', getOutcome(testCase.toolOutcomes?.[priorTool]))
      await openContractGateForPlanTool(carol, priorTool)
    }
    await openContractGateForPlanTool(carol, testCase.tool)
    expect(await callTool(carol, testCase)).toBe(RULINGS[testCase.name] ?? testCase.expect)
    if (testCase.expectCommand !== undefined) expect(carol.lastInput.command).toBe(testCase.expectCommand)
    if (testCase.expectCommandStart !== undefined) expect(carol.lastInput.command).toStartWith(testCase.expectCommandStart)
    if (testCase.contextLinesOnLastPrompt !== undefined) {
      expect(lastText.split(CONTEXT_SEPARATOR).length - 1).toBe(testCase.contextLinesOnLastPrompt)
    }
    await carol.close()
  })
}

test('no session has an edit, patch, grep and write tool, a subagent has no question tool', async () => {
  const carol = await makeCarol()
  expect(await carol.getTools({ isSubagent: true })).toEqual(['read'])
  expect(await carol.getTools()).toEqual(['question', 'read'])
  await carol.close()
})

for (const tool of ['edit', 'patch', 'grep', 'write']) {
  test('subagent and main session ' + tool + ' denied', async () => {
    const carol = await makeCarol()
    expect(await carol.callTool(tool, {}, { isSubagent: true })).toBe('deny')
    expect(await carol.callTool(tool, {})).toBe('deny')
    await carol.close()
  })
}
test('subagent model with a variant other than the definition denied', async () => {
  const carol = await makeCarol()
  expect(await carol.callTool('subagent', { agent: 'librarian', model: 'anthropic/claude-haiku-5-5#low' })).toBe('deny')
  await carol.close()
})

test('OpenCode config model overrides the frontmatter model in the gate', async () => {
  const carol = await makeCarol({ configModels: { librarian: { providerID: 'openai', id: 'gpt-6.1-sol', variant: 'low' } } })
  expect(await carol.callTool('subagent', { agent: 'librarian', model: 'openai/gpt-6.1-sol#low' })).toBe('allow')
  expect(await carol.callTool('subagent', { agent: 'librarian', model: MODEL_REFERENCES.haiku })).toBe('deny')
  expect(await carol.callTool('subagent', { agent: 'librarian' })).toBe('allow')
  await carol.close()
})

test('direct scout and whatdbg calls are denied', async () => {
  const carol = await makeCarol()
  expect(await carol.callTool('scout_run', {})).toBe('deny')
  expect(await carol.callTool('whatdbg_launch', {})).toBe('deny')
  await carol.close()
})

test('framework manifest reads are denied outside CONDUCTOR, line edits and other files with the same name are allowed', async () => {
  const carol = await makeCarol({ rootAgent: 'machinist' })
  const jam = carol.work + '/jam'
  const run = (directory, ...args) => carol.callTool('saw_run', { directory, arguments: args })
  for (const file of ['modules.md', 'index.md']) {
    expect(await carol.callTool('read', { path: jam + '/' + file })).toBe('deny')
    expect(await run(jam, 'page', file)).toBe('deny')
    expect(await run(jam, 'page', './' + file)).toBe('deny')
    expect(await run(jam, 'excerpt', file + ':1-9')).toBe('deny')
    expect(await run(jam, 'find', 'codec', '--include=' + file)).toBe('deny')
    expect(await run(carol.work, 'page', 'jam/' + file)).toBe('deny')
    expect(await run(carol.work, 'page', jam + '/' + file)).toBe('deny')
    expect(await run(jam, 'lines', '1:10', file)).toBe('deny')
    expect(await run(jam, 'lines', '1:10', '--replace', 'x', file)).toBe('allow')
    expect(await run(jam, 'lines', '1', '--insert-after', 'x', file)).toBe('allow')
    expect(await run(carol.work + '/lanes', 'page', file)).toBe('allow')
    expect(await carol.callTool('read', { path: carol.work + '/lanes/' + file })).toBe('allow')
  }
  for (const file of ['user-modules-info.md', 'modules.md', 'index.md']) expect(await run('/h/kuassa/user_modules', 'page', file)).toBe('deny')
  await carol.close()
})

test('CONDUCTOR reads the framework manifests directly', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  const jam = carol.work + '/jam'
  for (const file of ['modules.md', 'index.md']) {
    expect(await carol.callTool('read', { path: jam + '/' + file })).toBe('allow')
    expect(await carol.callTool('saw_run', { directory: jam, arguments: ['page', file] })).toBe('allow')
  }
  await carol.close()
})
test('slash command body naming commit does not instruct git', async () => {
  const carol = await makeCarol()
  const { readFileSync } = await import('node:fs')
  const { splitFrontmatter } = await import('../source.js')
  const body = splitFrontmatter(readFileSync(new URL('../../../../commands/log.md', import.meta.url), 'utf8')).body.trim()
  await carol.prompt(body)
  expect(await carol.callTool('shell', { command: 'git commit -m x' })).toBe('deny')
  await carol.close()
})

test('slash command with arguments naming commit instructs caroline git lane, never shell', async () => {
  const carol = await makeCarol()
  const { readFileSync } = await import('node:fs')
  const { splitFrontmatter } = await import('../source.js')
  const template = splitFrontmatter(readFileSync(new URL('../../../../commands/rfc.md', import.meta.url), 'utf8')).body.trim()
  await carol.prompt(template.replaceAll('$ARGUMENTS', 'commit flow'))
  expect(await carol.callTool('shell', { command: 'git commit -m x' })).toBe('deny')
  expect(await carol.callTool('caroline_run', { directory: carol.work, lane: 'git', fields: { operation: 'commit-push', message: 'x' } })).toBe('allow')
  await carol.close()
})

test('caroline git lane and evidence gates across roles, manifests, and subagents', async () => {
  const { writeFileSync } = await import('node:fs')
  const path = await import('node:path')
  const conductor = await makeCarol({ rootAgent: 'conductor' })
  const gitWrite = { directory: conductor.work, lane: 'git', fields: { operation: 'commit-push', message: 'x' } }
  const gitEvidence = { directory: conductor.work, evidenceCommand: 'git-status' }
  const manifestPath = path.join(conductor.work, 'job.md')
  writeFileSync(manifestPath, '| step | tool | operation |\n| --- | --- | --- |\n| s1 | git | push |\n')
  const manifestCall = { directory: conductor.work, manifest: 'job.md' }

  await conductor.prompt('hello')
  expect(await conductor.callTool('caroline_run', gitWrite)).toBe('deny')
  expect(await conductor.callTool('caroline_run', manifestCall)).toBe('deny')
  expect(await conductor.callTool('caroline_run', gitEvidence)).toBe('allow')
  expect(await conductor.callTool('caroline_run', gitEvidence, { isSubagent: true })).toBe('deny')

  await conductor.prompt('discuss git workflow')
  expect(await conductor.callTool('caroline_run', gitWrite)).toBe('deny')

  await conductor.prompt('commit and push')
  expect(await conductor.callTool('caroline_run', gitWrite)).toBe('allow')
  expect(await conductor.callTool('caroline_run', manifestCall)).toBe('allow')
  expect(await conductor.callTool('caroline_run', gitWrite, { isSubagent: true })).toBe('deny')
  await conductor.close()

  const machinist = await makeCarol({ rootAgent: 'machinist' })
  await machinist.prompt('hello')
  expect(await machinist.callTool('shell', { command: 'git push' })).toBe('deny')
  expect(await machinist.callTool('caroline_run', { directory: machinist.work, lane: 'git', fields: { operation: 'push' } })).toBe('allow')
  expect(await machinist.callTool('caroline_run', { directory: machinist.work, lane: 'git', fields: { operation: 'commit-push', message: 'x' } })).toBe('allow')
  await machinist.close()
})

test('first prompt puts the output style and session start entries', async () => {
  const carol = await makeCarol()
  await carol.prompt('hello')
  await carol.prompt('again')
  expect(carol.entries.map((entry) => entry.key).sort()).toEqual(['carol.output-style', 'carol.session-start'])
  expect(carol.entries.find((entry) => entry.key === 'carol.session-start').value).toStartWith('CAROL PROTOCOL ACTIVE')
  await carol.close()
})

test('the 10th model request of the main session carries the CAROL reminder', async () => {
  const carol = await makeCarol({ rootAgent: 'machinist', childAgent: 'engineer', lingActive: false })
  await carol.prompt('hello')
  for (let count = 1; count < 10; ++count) expect(await carol.getSystem()).toEqual([])
  expect(await carol.getSystem({ isSubagent: true })).toEqual([])
  expect((await carol.getSystem()).at(0)).toStartWith('CAROL reminder: you are MACHINIST.')
  for (let count = 11; count < 15; ++count) expect(await carol.getSystem()).toEqual([])
  await carol.prompt('again')
  for (let count = 15; count < 20; ++count) expect(await carol.getSystem()).toEqual([])
  expect((await carol.getSystem()).length).toBe(1)
  await carol.close()
})

test('/hey gives the CAROL reminder on the next model request', async () => {
  const carol = await makeCarol({ rootAgent: 'oracle' })
  await carol.prompt('hello')
  expect(await carol.getSystem()).toEqual([])
  await carol.prompt('/hey')
  expect((await carol.getSystem()).at(0)).toStartWith('CAROL reminder: you are ORACLE.')
  expect(await carol.getSystem()).toEqual([])
  await carol.close()
})
