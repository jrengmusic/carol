import { expect, mock, test } from 'claude-code/testing'
import { LING_INDEX_FILES, LING_MANIFEST_TEXT, PLAN_AUDIT_PROMPT, getPlanText, getPortableTestPath } from './cases'

const ROOT = '/carol-root'
const WORK = '/work'
const NOW_MS = 1000
const OLD_LOG_MS = 500
const NEW_LOG_MS = 2000
const SPRINT_LOG = WORK + '/carol/SPRINT-LOG.md'
const SOURCE_FILE = WORK + '/Source/A.cpp'
const REPOSITORY_FOLDER = WORK + '/remote.git'
const MANIFEST = WORK + '/benchmark/job.md'
const ENGINEER_ID = 'eng1'
const AUDITOR_ID = 'aud1'
const FRAMEWORK_MANIFEST = WORK + '/modules.md'
const ENDPOINT_LINE = 'Implementation complete. Waiting for ARCHITECT runtime report.'

const CAST_STEP = { tool: 'cast', operation: 'cast/spell.md --debug' }
const BUILD = { tool: 'mcp__caroline__run', directory: WORK, preset: 'instrumentalist', slices: [{ slice: 'build', instruction: 'x', steps: [CAST_STEP] }] }
const MANIFEST_BUILD = { tool: 'mcp__caroline__run', directory: WORK, preset: 'instrumentalist', manifest: 'benchmark/job.md' }
const PROFILE = { tool: 'mcp__caroline__run', directory: WORK, preset: 'instrumentalist', profileManifest: WORK + '/benchmark/scout.md' }
const TRACE_WITH_BUILD = { tool: 'mcp__caroline__run', directory: WORK, preset: 'instrumentalist', traceProgram: WORK + '/app', traceBuildFlag: '--debug' }
const TRACE = { tool: 'mcp__caroline__run', directory: WORK, preset: 'instrumentalist', traceProgram: WORK + '/app' }
const QUERY = { tool: 'mcp__caroline__run', directory: WORK, preset: 'housekeeper', query: 'x' }
const AUDITOR = { tool: 'Agent', subagent_type: 'Auditor', model: 'opus' }
const ENGINEER = { tool: 'Agent', subagent_type: 'Engineer', model: 'sonnet' }
const ENGINEER_MESSAGE = { tool: 'SendMessage', to: ENGINEER_ID, message: 'next step' }
const BRIEF = 'BRIEF:\n- Files: `Source/A.cpp` lines 1-9, `Source/Missing.cpp`\n- Changes: `outcome.isError` is read.\n- Needs: none'
const BARE_BRIEF = '```\nBRIEF:\n- Files:\n  - /work/Source/A.cpp (1-9, 12)\n  - Source/Missing.cpp:4-6\n- Changes: Operators.h reads the text.\n- Needs: none\n```'
const FOLDER_BRIEF = 'BRIEF:\n- Files: `remote.git`\n- Needs: none'
const FAILED_READ = { isError: true, result: 'error', text: 'File does not exist.' }
const FAILED_BUILD = { isError: true, result: 'error', text: '{"status":"failed"}' }

function getFiles() {
  return new Map<string, string>([
    [ROOT + '/agents/engineer.md', '---\nname: Engineer\nmodel: sonnet\n---\n'],
    [ROOT + '/agents/auditor.md', '---\nname: Auditor\nmodel: opus\n---\n'],
    [SOURCE_FILE, 'int a;\n'],
    [REPOSITORY_FOLDER, ''],
    [MANIFEST, '## steps\n\n| slice | tool | operation | arguments |\n| :--- | :--- | :--- | :--- |\n| build | cast | cast/spell.md --debug | |\n'],
  ])
}

function arrange(on: any, role: string, files: Map<string, string>, clock: { logMs: number }, toolOutcomes: Record<string, any> = {}) {
  mock.clock(on, { now: NOW_MS })
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: role })
  on('fs.exists', ($: any, e: any) => ({ value: files.has(getPortableTestPath(e.path)) }))
  on('fs.read', ($: any, e: any) => ({ value: files.get(getPortableTestPath(e.path)) }))
  on('fs.stat', ($: any, e: any) => ({ value: { kind: getPortableTestPath(e.path) === REPOSITORY_FOLDER ? 'dir' : 'file', size: 1, mtimeMs: clock.logMs, isLink: false } }))
  on('session.cwd', () => ({ value: WORK }))
  on('agent.list', () => ({ value: [{ id: ENGINEER_ID, type: 'Engineer', description: '' }, { id: AUDITOR_ID, type: 'Auditor', description: '' }] }) as any)
  on('agent.report', ($: any, e: any) => ({ text: e.text }))
  on('classic.UserPromptSubmit', () => ({}))
  on('classic.Stop', () => ({}))
  on('classic.SubagentStop', () => ({}))
  on('prompt.submit', ($: any, e: any) => ({ text: e.text }))
  on('tool.call', ($: any, e: any) => toolOutcomes[e.tool] ?? { result: 'ALLOWED' })
}

async function submitPrompt($: any, text: string) {
  await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: text, agent_type: '' })
  await $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } })
}

async function getVerdict($: any, input: any) {
  const outcome: any = await $.tool.call(input)
  return outcome.deny === undefined ? 'allow' : 'deny'
}

async function stopWith($: any, message: string) {
  await $.classic.Stop({ session_id: 't', hook_event_name: 'Stop', cwd: WORK, stop_hook_active: false, last_assistant_message: message })
}

test('CONDUCTOR verification build: one before the audit, one after, no third', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, 'no gate')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('deny')
  expect(await getVerdict($, AUDITOR)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('deny')
  expect(await getVerdict($, AUDITOR)).toBe('deny')
})

test('a failed verification build gives its slot back, a denied build does not', async ($, on) => {
  const toolOutcomes: Record<string, any> = { [BUILD.tool]: FAILED_BUILD }
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 }, toolOutcomes)
  await submitPrompt($, 'hello')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, MANIFEST_BUILD)).toBe('allow')
  delete toolOutcomes[BUILD.tool]
  expect(await getVerdict($, BUILD)).toBe('allow')
  toolOutcomes[BUILD.tool] = FAILED_BUILD
  expect(await getVerdict($, BUILD)).toBe('deny')
  expect(await getVerdict($, BUILD)).toBe('deny')
})

test('framework manifest reads are denied outside CONDUCTOR, a file with the same name in another folder is allowed', async ($, on) => {
  arrange(on, 'MACHINIST', getFiles(), { logMs: 0 })
  await submitPrompt($, 'hello')
  expect(await getVerdict($, { tool: 'mcp__saw__run', directory: '/h/dev/jam', arguments: ['page', 'index.md'] })).toBe('deny')
  expect(await getVerdict($, { tool: 'Read', file_path: '/h/dev/jam/modules.md' })).toBe('deny')
  expect(await getVerdict($, { tool: 'mcp__saw__run', directory: '/h/lanes', arguments: ['page', 'index.md'] })).toBe('allow')
})

test('CONDUCTOR reads the framework manifests directly', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, 'hello')
  expect(await getVerdict($, { tool: 'mcp__saw__run', directory: '/h/dev/jam', arguments: ['page', 'index.md'] })).toBe('allow')
})

test('a new sprint log opens the build point again', async ($, on) => {
  const files = getFiles()
  files.set(SPRINT_LOG, '')
  const clock = { logMs: OLD_LOG_MS }
  arrange(on, 'CONDUCTOR', files, clock)
  await submitPrompt($, 'hello')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('deny')
  clock.logMs = NEW_LOG_MS
  expect(await getVerdict($, BUILD)).toBe('allow')
})

test('a manifest with a cast row is a verification build', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, 'hello')
  expect(await getVerdict($, MANIFEST_BUILD)).toBe('allow')
  expect(await getVerdict($, MANIFEST_BUILD)).toBe('deny')
})

test('scout profile, whatdbg debug build, and MACHINIST build have standing permission', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, 'debug crash')
  expect(await getVerdict($, PROFILE)).toBe('allow')
  expect(await getVerdict($, TRACE_WITH_BUILD)).toBe('allow')
  expect(await getVerdict($, TRACE_WITH_BUILD)).toBe('allow')
})

test('ARCHITECT build grant opens iterative builds, uses no slot, and stays open after /stop', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, 'build permission granted')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('allow')
  await submitPrompt($, '/stop')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('allow')
})

test('a new sprint log does not end the build grant', async ($, on) => {
  const files = getFiles()
  files.set(SPRINT_LOG, '')
  const clock = { logMs: OLD_LOG_MS }
  arrange(on, 'CONDUCTOR', files, clock)
  await submitPrompt($, 'build permission granted')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('allow')
  clock.logMs = NEW_LOG_MS
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('allow')
})

test('/goplan unlocks 1 pre-plan Goldfish Auditor, blocks plan-phase builds, and keeps post-code slots intact', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/goplan')
  expect(await getVerdict($, { tool: 'mcp__saw__run', arguments: ['write', '--apply', '--expect', '1', 'PLAN-codec.md'], directory: WORK })).toBe('deny')
  expect(await getVerdict($, { tool: 'mcp__saw__run', arguments: ['write', '--apply', '--expect', '1', 'PLAN-codec.md'], directory: WORK })).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('deny')
  expect(await getVerdict($, { ...AUDITOR, prompt: PLAN_AUDIT_PROMPT })).toBe('allow')
  expect(await getVerdict($, { ...AUDITOR, prompt: PLAN_AUDIT_PROMPT })).toBe('deny')
  await submitPrompt($, '/go')
  expect(await getVerdict($, BUILD)).toBe('allow')
  await submitPrompt($, '/audit')
  expect(await getVerdict($, { ...AUDITOR, prompt: 'Audit Source/A.cpp' })).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('deny')
})

test('a plan-mode draft written by bare file name in ~/.claude/plans unlocks the pre-plan Auditor', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/goplan')
  const writeDraft = { tool: 'mcp__saw__run', arguments: ['write', 'rolling-snail.md', '--apply', '--expect', '1'], directory: '/home/a/.claude/plans' }
  expect(await getVerdict($, writeDraft)).toBe('deny')
  expect(await getVerdict($, writeDraft)).toBe('allow')
  expect(await getVerdict($, { ...AUDITOR, prompt: 'ARCHITECT: "split the codec". Review /home/a/.claude/plans/rolling-snail.md' })).toBe('allow')
})

test('/goplan opens the pre-plan Auditor for a plan revised in place, and a second /goplan opens one more', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/goplan update the plan')
  expect(await getVerdict($, { tool: 'mcp__saw__run', arguments: ['replace', 'a', 'b', 'PLAN-codec.md', '--apply', '--expect', '1'], directory: WORK })).toBe('allow')
  expect(await getVerdict($, { ...AUDITOR, prompt: PLAN_AUDIT_PROMPT })).toBe('allow')
  expect(await getVerdict($, { ...AUDITOR, prompt: PLAN_AUDIT_PROMPT })).toBe('deny')
  await submitPrompt($, '/goplan update the plan')
  expect(await getVerdict($, { ...AUDITOR, prompt: PLAN_AUDIT_PROMPT })).toBe('allow')
  expect(await getVerdict($, { ...AUDITOR, prompt: PLAN_AUDIT_PROMPT })).toBe('deny')
  await submitPrompt($, '/go')
  expect(await getVerdict($, { ...AUDITOR, prompt: PLAN_AUDIT_PROMPT })).toBe('deny')
  expect(await getVerdict($, BUILD)).toBe('allow')
})

test('a PLAN write needs an Inventory whose Absence rows name the nearest type and a cited reason', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles().set(FRAMEWORK_MANIFEST, ''), { logMs: 0 })
  await submitPrompt($, '/goplan')
  const getWrite = (row: string) => ({ tool: 'mcp__saw__run', arguments: ['write', '--apply', '--expect', '1', 'PLAN-codec.md'], directory: WORK, stdin: getPlanText(row) })
  expect(await getVerdict($, QUERY)).toBe('allow')
  expect(await getVerdict($, getWrite(''))).toBe('deny')
  expect(await getVerdict($, getWrite('| Tree | ling Rope | empty | `jam_Document.h:735` | it does not serve |'))).toBe('deny')
  expect(await getVerdict($, getWrite('| Tree | ling Rope | empty | `jam_Document.h:735` | "No object outlives its owner" |'))).toBe('allow')
})

test('the pre-plan Auditor searches before it opens the PLAN, and its brief gives row verdicts', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles().set(FRAMEWORK_MANIFEST, ''), { logMs: 0 })
  await submitPrompt($, '/goplan')
  const readPlan = { tool: 'mcp__saw__run', arguments: ['page', 'PLAN-codec.md'], directory: WORK, agentId: AUDITOR_ID }
  const excerptPlan = { tool: 'mcp__saw__run', arguments: ['excerpt', 'PLAN-codec.md:1-20'], directory: WORK, agentId: AUDITOR_ID }
  const stop = async (message: string) => ((await $.classic.SubagentStop({ session_id: 't', hook_event_name: 'SubagentStop', cwd: WORK, stop_hook_active: false, agent_id: AUDITOR_ID, agent_transcript_path: '/work/a.jsonl', agent_type: 'Auditor', last_assistant_message: message })) as any).block
  expect(await getVerdict($, readPlan)).toBe('deny')
  expect(await getVerdict($, excerptPlan)).toBe('deny')
  expect(await getVerdict($, { ...readPlan, agentId: ENGINEER_ID })).toBe('allow')
  expect(await getVerdict($, QUERY)).toBe('allow')
  expect(await getVerdict($, readPlan)).toBe('deny')
  expect(await getVerdict($, { ...QUERY, agentId: AUDITOR_ID })).toBe('allow')
  expect(await getVerdict($, readPlan)).toBe('allow')
  expect(await getVerdict($, excerptPlan)).toBe('allow')
  expect(await stop('BRIEF:\n- Status: PASS')).toBeDefined()
  expect(await stop('BRIEF:\n- Inventory: 1.1 confirmed (jam_String.h:172)')).toBeUndefined()
  await submitPrompt($, '/go')
  expect(await stop('BRIEF:\n- Status: PASS')).toBeUndefined()
})

test('ExitPlanMode is denied one time by the contract gate after /plan and broad Auditor scope is denied', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/plan')
  expect(await getVerdict($, { tool: 'ExitPlanMode', plan: 'x' })).toBe('deny')
  expect(await getVerdict($, { tool: 'ExitPlanMode', plan: 'x' })).toBe('allow')
  await submitPrompt($, '/audit')
  const broadPrompt = Array.from({ length: 12 }, (_, i) => `Source/F${i}.cpp`).join(' ')
  expect(await getVerdict($, { ...AUDITOR, prompt: broadPrompt })).toBe('deny')
  expect(await getVerdict($, { ...AUDITOR, prompt: 'Audit Source/F0.cpp Source/F1.cpp' })).toBe('allow')
})

test('a run with no build is never gated', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, 'hello')
  expect(await getVerdict($, QUERY)).toBe('allow')
  expect(await getVerdict($, TRACE)).toBe('allow')
  expect(await getVerdict($, QUERY)).toBe('allow')
})

test('MACHINIST verification build has standing permission', async ($, on) => {
  arrange(on, 'MACHINIST', getFiles(), { logMs: 0 })
  await submitPrompt($, 'fix toolchain')
  expect(await getVerdict($, BUILD)).toBe('allow')
  expect(await getVerdict($, BUILD)).toBe('allow')
})

test('default path: CONDUCTOR cannot summon Auditor without /audit or no gate', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/go')
  expect(await getVerdict($, AUDITOR)).toBe('deny')
  await stopWith($, ENDPOINT_LINE)
  await submitPrompt($, 'runtime is good')
  expect(await getVerdict($, AUDITOR)).toBe('deny')
  await submitPrompt($, '/audit 2')
  expect(await getVerdict($, AUDITOR)).toBe('allow')
  await submitPrompt($, 'continue')
  expect(await getVerdict($, AUDITOR)).toBe('deny')
})

test('MACHINIST Auditor is not gated', async ($, on) => {
  arrange(on, 'MACHINIST', getFiles(), { logMs: 0 })
  await submitPrompt($, 'hello')
  expect(await getVerdict($, AUDITOR)).toBe('allow')
  expect(await getVerdict($, AUDITOR)).toBe('allow')
})

test('Engineer delegation waits for a Read of each brief file', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/go')
  expect(await getVerdict($, ENGINEER)).toBe('allow')
  await $.agent.report({ agentId: ENGINEER_ID, subagentType: 'Engineer', provider: { plugin: 'engine', tier: 'core' }, status: 'completed', text: BRIEF })
  expect(await getVerdict($, ENGINEER_MESSAGE)).toBe('deny')
  await $.tool.call({ tool: 'mcp__saw__run', arguments: ['excerpt', 'Source/A.cpp:1-9'], directory: WORK })
  expect(await getVerdict($, ENGINEER_MESSAGE)).toBe('allow')
})

test('a saw excerpt of the brief file opens the Engineer delegation', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/go')
  await $.agent.report({ agentId: ENGINEER_ID, subagentType: 'Engineer', provider: { plugin: 'engine', tier: 'core' }, status: 'completed', text: BRIEF })
  expect(await getVerdict($, ENGINEER_MESSAGE)).toBe('deny')
  await $.tool.call({ tool: 'mcp__saw__run', arguments: ['excerpt', 'Source/A.cpp:1-9'], directory: WORK })
  expect(await getVerdict($, ENGINEER_MESSAGE)).toBe('allow')
})

test('a brief with bare paths gates the Engineer delegation', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/go')
  await $.agent.report({ agentId: ENGINEER_ID, subagentType: 'Engineer', provider: { plugin: 'engine', tier: 'core' }, status: 'completed', text: BARE_BRIEF })
  expect(await getVerdict($, ENGINEER_MESSAGE)).toBe('deny')
  await $.tool.call({ tool: 'mcp__saw__run', arguments: ['page', '-r', '1:12', '/work/Source/A.cpp'], directory: WORK })
  expect(await getVerdict($, ENGINEER_MESSAGE)).toBe('allow')
})

test('a folder in the brief does not gate the Engineer delegation', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/go')
  await $.agent.report({ agentId: ENGINEER_ID, subagentType: 'Engineer', provider: { plugin: 'engine', tier: 'core' }, status: 'completed', text: FOLDER_BRIEF })
  expect(await getVerdict($, ENGINEER_MESSAGE)).toBe('allow')
})

test('a failed read does not open the Engineer delegation', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 }, { mcp__saw__run: FAILED_READ })
  await submitPrompt($, '/go')
  await $.agent.report({ agentId: ENGINEER_ID, subagentType: 'Engineer', provider: { plugin: 'engine', tier: 'core' }, status: 'completed', text: BRIEF })
  await $.tool.call({ tool: 'mcp__saw__run', arguments: ['page', 'Source/A.cpp'], directory: WORK })
  expect(await getVerdict($, ENGINEER_MESSAGE)).toBe('deny')
})
test('a read by a subagent does not open the Engineer delegation', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/go')
  await $.agent.report({ agentId: ENGINEER_ID, subagentType: 'Engineer', provider: { plugin: 'engine', tier: 'core' }, status: 'completed', text: BRIEF })
  await $.tool.call({ tool: 'mcp__saw__run', arguments: ['page', 'Source/A.cpp'], directory: WORK, agentId: ENGINEER_ID })
  expect(await getVerdict($, ENGINEER_MESSAGE)).toBe('deny')
})

test('a sprint entry with an open item is denied for CONDUCTOR, a closed entry is allowed', async ($, on) => {
  arrange(on, 'CONDUCTOR', getFiles(), { logMs: 0 })
  await submitPrompt($, '/log')
  const getLog = (state: string) => ({ tool: 'mcp__saw__run', directory: WORK, arguments: ['write', 'carol/SPRINT-LOG.md', '--append', '--apply', '--expect', '1'], stdin: '## Sprint 2: Codec\n\n### State for Continuation\n- ' + state + '\n' })
  expect(await getVerdict($, getLog('The Windows half is not compiled.'))).toBe('deny')
  expect(await getVerdict($, getLog('None — sprint fully closed, nothing open.'))).toBe('allow')
})

test('a ling answer opens the C++ file that it names, for that agent only', async ($, on) => {
  const files = getFiles()
  files.set(WORK + '/project-info.md', LING_MANIFEST_TEXT)
  LING_INDEX_FILES.forEach((relative) => files.set(WORK + '/' + relative, ''))
  arrange(on, 'CONDUCTOR', files, { logMs: 0 }, { mcp__ling__workspaceSymbol: { result: 'ALLOWED', text: 'file://' + SOURCE_FILE + ':1:5' } })
  await submitPrompt($, 'hello')
  const read = { tool: 'mcp__saw__run', directory: WORK, arguments: ['excerpt', 'Source/A.cpp:1-1'] }
  expect(await getVerdict($, read)).toBe('deny')
  await $.tool.call({ tool: 'mcp__ling__workspaceSymbol', query: 'a' })
  expect(await getVerdict($, read)).toBe('allow')
  expect(await getVerdict($, { ...read, agentId: ENGINEER_ID })).toBe('deny')
})
