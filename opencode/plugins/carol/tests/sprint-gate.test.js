import { expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { CHILD_SESSION, makeCarol } from './harness.js'
import {
  AUDIT_CAP_GATE,
  AUDIT_COMMAND_PATTERN,
  AUDIT_EVENT,
  AUDIT_INSTRUCTION_GATE,
  AUDIT_ONCE_GATE,
  AUDIT_SCOPE_GATE,
  BUILD_EVENT,
  CONTRACT_GATE,
  CONTRACT_LOAD_GATE,
  PLAN_AUDIT_CAP_GATE,
  PLAN_AUDIT_EVENT,
  PLAN_AUDIT_PROMPT_GATE,
  PLAN_BUILD_GATE,
  PLAN_COMMAND_PATTERN,
  PLAN_CONTRACT_GATE,
  QUESTION_STOP_GATE,
  SPRINT_LOG_GATE,
  getOpenItems,
  getSprintLogDenial,
  SUBAGENT_CAP_GATE,
  SUBAGENT_MODEL_GATE,
  SUBAGENT_REUSE_GATE,
  getAuditDenial,
  getAuditScopeDenial,
  getAuditScopeFiles,
  getContractLoadDenial,
  getContractPageDocuments,
  getInventoryFailures,
  getPlanContractDenial,
  getPlanStopBlock,
  getPlanVerdictBlock,
  getSubagentModelDenial,
  getSubagentReuseDenial,
  isPlanWrite,
} from '../../../../claude/hooks/sprint-gate.mjs'
import { PLAN_AUDIT_PROMPT, getPlanText } from '../../../../claude/hooks/tests/cases.ts'

const ENDPOINT_LINE = 'Implementation complete. Waiting for ARCHITECT runtime report.'
const CAST_STEP = { tool: 'cast', operation: 'cast/spell.md --debug' }
const BRIEF = 'BRIEF:\n- Files:\n  - Source/A.cpp (1-9)\n  - Source/Missing.cpp:4-6\n- Changes: Operators.h reads the text.\n- Needs: none'
const FOLDER_BRIEF = 'BRIEF:\n- Files: `remote.git`\n- Needs: none'
const AUDITOR = { agent: 'auditor' }
const ENGINEER = { agent: 'engineer' }
const COMPLETED = 'completed'

function getBuild(carol) {
  return { directory: carol.work, preset: 'instrumentalist', slices: [{ slice: 'build', instruction: 'x', steps: [CAST_STEP] }] }
}

function getProfile(carol) {
  return { directory: carol.work, preset: 'instrumentalist', profileManifest: path.join(carol.work, 'scout.md') }
}

function writeSource(carol) {
  const source = path.join(carol.work, 'Source', 'A.cpp')
  mkdirSync(path.dirname(source), { recursive: true })
  writeFileSync(source, 'int a;\n')
  return source
}

test('CONDUCTOR verification build: one before the audit, one after, no third', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('no gate')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('deny')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('deny')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('deny')
  await carol.close()
})

test('a failed verification build gives its slot back, a denied build does not', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('hello')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  await carol.finishTool('caroline_run', { input: getBuild(carol), status: 'error' })
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  await carol.finishTool('caroline_run', { input: getBuild(carol), status: COMPLETED })
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('deny')
  await carol.finishTool('caroline_run', { input: getBuild(carol), status: 'error' })
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('deny')
  await carol.close()
})

test('scout profile, whatdbg debug build, and MACHINIST build have standing permission', async () => {
  const conductor = await makeCarol({ rootAgent: 'conductor' })
  const debug = { directory: conductor.work, preset: 'instrumentalist', traceProgram: path.join(conductor.work, 'app'), traceBuildFlag: '--debug' }
  await conductor.prompt('debug crash')
  expect(await conductor.callTool('caroline_run', getProfile(conductor))).toBe('allow')
  expect(await conductor.callTool('caroline_run', debug)).toBe('allow')
  expect(await conductor.callTool('caroline_run', debug)).toBe('allow')
  await conductor.close()

  const machinist = await makeCarol({ rootAgent: 'machinist' })
  await machinist.prompt('fix toolchain')
  expect(await machinist.callTool('caroline_run', getBuild(machinist))).toBe('allow')
  expect(await machinist.callTool('caroline_run', getBuild(machinist))).toBe('allow')
  await machinist.close()
})

test('ARCHITECT build grant opens iterative builds, uses no slot, and stays open after /stop', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('build permission granted, debug the crash')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  await carol.prompt('continue')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  await carol.prompt('/stop')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  await carol.close()
})

test('a question about build permission is not a grant', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('why do you ask for build permission?')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('deny')
  await carol.close()
})

test('the build grant opens a build while Engineer brief files are unread', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', childLastAssistantMessage: BRIEF })
  writeSource(carol)
  await carol.prompt('build permission granted')
  expect(await carol.callTool('subagent', ENGINEER)).toBe('allow')
  await carol.stop(CHILD_SESSION)
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  await carol.close()
})

test('a run with no build is never gated', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('hello')
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper', query: 'x' })).toBe('allow')
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper', query: 'x' })).toBe('allow')
  await carol.close()
})

test('/goplan unlocks 1 pre-plan Goldfish Auditor, blocks plan-phase builds, and keeps post-code slots intact', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  const writePlan = { directory: carol.work, arguments: ['write', '--apply', '--expect', '1', 'PLAN-codec.md'] }
  await carol.prompt('/goplan')
  expect(await carol.callTool('saw_run', writePlan)).toBe('deny')
  expect(await carol.callTool('saw_run', writePlan)).toBe('allow')
  await carol.finishTool('saw_run', { input: writePlan, status: COMPLETED })
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('deny')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: PLAN_AUDIT_PROMPT })).toBe('allow')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: PLAN_AUDIT_PROMPT })).toBe('deny')
  await carol.prompt('/go')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  await carol.prompt('/audit')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: 'Audit Source/A.cpp' })).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('deny')
  await carol.close()
})

test('a second /goplan opens one more pre-plan Auditor, and /go closes it', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('/goplan')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: 'Review PLAN-codec.md' })).toBe('deny')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: PLAN_AUDIT_PROMPT })).toBe('allow')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: PLAN_AUDIT_PROMPT })).toBe('deny')
  await carol.prompt('/goplan update the plan')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: PLAN_AUDIT_PROMPT })).toBe('allow')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: PLAN_AUDIT_PROMPT })).toBe('deny')
  await carol.prompt('/go')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: PLAN_AUDIT_PROMPT })).toBe('deny')
  await carol.close()
})

test('the pre-plan Auditor opens the PLAN only after its own Housekeeper query', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', childAgent: 'auditor' })
  const child = { isSubagent: true }
  const query = { directory: carol.work, preset: 'housekeeper', query: 'UTF-8 codec API' }
  const excerpt = { directory: carol.work, arguments: ['excerpt', 'PLAN-codec.md:1-20'] }
  writeFileSync(path.join(carol.work, 'modules.md'), '# modules\n')
  await carol.prompt('/goplan')
  expect(await carol.callTool('saw_run', { directory: carol.work, arguments: ['page', 'PLAN-codec.md'] }, child)).toBe('deny')
  expect(await carol.callTool('saw_run', excerpt, child)).toBe('deny')
  expect(await carol.callTool('saw_run', { directory: carol.work, arguments: ['page', 'RFC-codec.md'] }, child)).toBe('allow')
  await carol.finishTool('caroline_run', { input: query, status: COMPLETED })
  expect(await carol.callTool('saw_run', excerpt, child)).toBe('deny')
  await carol.finishTool('caroline_run', { input: query, status: COMPLETED }, child)
  expect(await carol.callTool('saw_run', excerpt, child)).toBe('allow')
  await carol.close()
})

test('getInventoryFailures: an Absence row needs a nearest type at file:line and a cited reason, and no row cites a manifest', () => {
  const getFailures = (row) => getInventoryFailures(getPlanText(row))
  expect(getFailures('| Tree | ling Rope | empty | `jam_Document.h:735` | "No object outlives its owner" |')).toEqual([])
  expect(getFailures('| Tree | ling Rope | empty | `jam_X.{h,cpp}:12` | `jam_Document.cpp:640` holds one version |')).toEqual([])
  expect(getFailures('| Tree | ling Rope | empty | none | |')).toEqual([])
  expect(getFailures('| Tree | ling Rope | empty | `jam_Document.h:735` | it does not serve as it is |').length).toBe(1)
  expect(getFailures('| Tree | ling Rope | empty | | |').length).toBe(1)
  expect(getFailures('| Tree | ling Rope | `modules.md:750` | none | |').length).toBe(1)
  expect(getInventoryFailures(getPlanText('').replace('Nearest type', 'Type')).length).toBe(1)
  expect(getInventoryFailures('# PLAN\n\n## Steps\n').length).toBe(1)
  expect(getInventoryFailures(getPlanText('') + '\n| Scope | `modules.md:401` |\n')).toEqual([])
})

test('getPlanVerdictBlock blocks a pre-plan brief with no row verdict one time', () => {
  const state = { isAuditor: true, isPlanAuditPending: true, isStopHookActive: false }
  expect(getPlanVerdictBlock({ ...state, lastAssistantMessage: 'BRIEF:\n- Status: PASS' })).toBeDefined()
  expect(getPlanVerdictBlock({ ...state, lastAssistantMessage: 'BRIEF:\n- Inventory: 1.1 confirmed (a.h:3)' })).toBeUndefined()
  expect(getPlanVerdictBlock({ ...state, isStopHookActive: true, lastAssistantMessage: 'BRIEF' })).toBeUndefined()
  expect(getPlanVerdictBlock({ ...state, isPlanAuditPending: false, lastAssistantMessage: 'BRIEF' })).toBeUndefined()
})

test('verification build waits for a read of each Engineer brief file', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', childLastAssistantMessage: BRIEF })
  const source = writeSource(carol)
  await carol.prompt('/go')
  expect(await carol.callTool('subagent', ENGINEER)).toBe('allow')
  await carol.stop(CHILD_SESSION)
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('deny')
  await carol.finishTool('saw_run', { input: { arguments: ['page', source], directory: carol.work }, status: COMPLETED })
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('allow')
  await carol.close()
})

test('default path: CONDUCTOR cannot summon Auditor without /audit or no gate', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: ENDPOINT_LINE })
  await carol.prompt('/go')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('deny')
  await carol.stop()
  await carol.prompt('runtime is good')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('deny')
  await carol.prompt('/audit 2')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  await carol.prompt('continue')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('deny')
  await carol.close()
})
test('MACHINIST Auditor is not gated', async () => {
  const carol = await makeCarol({ rootAgent: 'machinist' })
  await carol.prompt('hello')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  await carol.close()
})

test('Engineer delegation waits for a read of each brief file', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', childLastAssistantMessage: BRIEF })
  const source = writeSource(carol)
  await carol.prompt('/go')
  expect(await carol.callTool('subagent', ENGINEER)).toBe('allow')
  await carol.stop(CHILD_SESSION)
  expect(await carol.callTool('subagent', ENGINEER)).toBe('deny')
  expect(await carol.callTool('subagent', { sessionID: CHILD_SESSION })).toBe('deny')
  await carol.finishTool('saw_run', { input: { arguments: ['excerpt', source + ':1-9'], directory: carol.work }, status: COMPLETED })
  expect(await carol.callTool('subagent', ENGINEER)).toBe('allow')
  expect(await carol.callTool('subagent', { sessionID: CHILD_SESSION })).toBe('allow')
  await carol.close()
})

test('a saw excerpt of the brief file opens the Engineer delegation', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', childLastAssistantMessage: BRIEF })
  writeSource(carol)
  await carol.prompt('/go')
  await carol.stop(CHILD_SESSION)
  expect(await carol.callTool('subagent', ENGINEER)).toBe('deny')
  await carol.finishTool('saw_run', { input: { arguments: ['excerpt', 'Source/A.cpp:1-9'], directory: carol.work }, status: COMPLETED })
  expect(await carol.callTool('subagent', ENGINEER)).toBe('allow')
  await carol.close()
})

test('a folder in the brief does not gate the Engineer delegation', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', childLastAssistantMessage: FOLDER_BRIEF })
  mkdirSync(path.join(carol.work, 'remote.git'), { recursive: true })
  await carol.prompt('/go')
  await carol.stop(CHILD_SESSION)
  expect(await carol.callTool('subagent', ENGINEER)).toBe('allow')
  await carol.close()
})

test('a failed read does not open the Engineer delegation', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', childLastAssistantMessage: BRIEF })
  const source = writeSource(carol)
  await carol.prompt('/go')
  await carol.stop(CHILD_SESSION)
  await carol.finishTool('saw_run', { input: { arguments: ['page', source], directory: carol.work }, status: 'error' })
  expect(await carol.callTool('subagent', ENGINEER)).toBe('deny')
  await carol.close()
})

test('a user interrupt disarms no gate', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('no gate')
  await carol.interrupt('user')
  await carol.stop()
  expect(carol.synthetics.length).toBe(0)
  expect(await carol.callTool('subagent', AUDITOR)).toBe('deny')
  await carol.close()
})

test('a shutdown interrupt keeps no gate armed', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('no gate')
  await carol.interrupt('shutdown')
  await carol.stop()
  expect(carol.synthetics.length).toBe(0)
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  await carol.close()
})

test('/stop disarms no gate', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('no gate')
  await carol.prompt('/stop')
  await carol.stop()
  expect(carol.synthetics.length).toBe(0)
  expect(await carol.callTool('subagent', AUDITOR)).toBe('deny')
  await carol.close()
})

test('caroline slices: one call with many housekeeper-fast slices allowed', async () => {
  const carol = await makeCarol()
  const makeSlices = (count) => Array.from({ length: count }, (_, i) => ({ slice: 's' + i, instruction: 'x', steps: [] }))
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper-fast', slices: makeSlices(30) })).toBe('allow')
  await carol.close()
})

test('caroline slices: multi-slice with reasoning preset housekeeper denied, single slice allowed', async () => {
  const carol = await makeCarol()
  const makeSlices = (count) => Array.from({ length: count }, (_, i) => ({ slice: 's' + i, instruction: 'x', steps: [] }))
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper', slices: makeSlices(2) })).toBe('deny')
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper', slices: makeSlices(1) })).toBe('allow')
  await carol.close()
})

test('SPRINT-LOG.md whole-file read denied, ranged read allowed', async () => {
  const carol = await makeCarol()
  const logPath = carol.work + '/carol/SPRINT-LOG.md'
  expect(await carol.callTool('read', { path: logPath })).toBe('deny')
  expect(await carol.callTool('read', { path: logPath, offset: 1, limit: 50 })).toBe('deny')
  expect(await carol.callTool('saw_run', { directory: carol.work, arguments: ['page', 'carol/SPRINT-LOG.md'] })).toBe('deny')
  expect(await carol.callTool('saw_run', { directory: carol.work, arguments: ['page', '-r', '1:50', 'carol/SPRINT-LOG.md'] })).toBe('allow')
  await carol.close()
})

test('subagent reuse gate: idle Engineer blocks fresh spawn and allows resume', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('/go')
  expect(await carol.callTool('subagent', ENGINEER)).toBe('allow')
  await carol.finishTool('subagent', { input: ENGINEER, result: { output: { sessionID: CHILD_SESSION } }, status: COMPLETED })
  expect(await carol.callTool('subagent', ENGINEER)).toBe('deny')
  expect(await carol.callTool('subagent', { sessionID: CHILD_SESSION })).toBe('allow')
  await carol.close()
})

test('subagent reuse gate: parallel fan-out allowed while busy, capped at 3', () => {
  const busyOne = [{ id: 'e1', role: 'engineer', busy: true }]
  const busyThree = [
    { id: 'e1', role: 'engineer', busy: true },
    { id: 'e2', role: 'engineer', busy: true },
    { id: 'l1', role: 'librarian', busy: true },
  ]
  const idleOne = [{ id: 'e1', role: 'engineer', busy: false }]
  expect(getSubagentReuseDenial({ role: 'engineer', liveSubagents: busyOne, isResume: false })).toBeUndefined()
  expect(getSubagentReuseDenial({ role: 'engineer', liveSubagents: busyThree, isResume: false })).toBe(SUBAGENT_CAP_GATE)
  expect(getSubagentReuseDenial({ role: 'engineer', liveSubagents: idleOne, isResume: false })).toBe(SUBAGENT_REUSE_GATE + ' e1')
  expect(getSubagentReuseDenial({ role: 'engineer', liveSubagents: idleOne, isResume: true })).toBeUndefined()
  expect(getSubagentReuseDenial({ role: 'auditor', liveSubagents: idleOne, isResume: false })).toBeUndefined()
})

test('subagent cap counts busy agents only: idle auditors do not block', () => {
  const idleThree = [
    { id: 'a1', role: 'auditor', busy: false },
    { id: 'a2', role: 'auditor', busy: false },
    { id: 'a3', role: 'auditor', busy: false },
  ]
  expect(getSubagentReuseDenial({ role: 'engineer', liveSubagents: idleThree, isResume: false })).toBeUndefined()
})

test('subagent model gate: omitted or matching tier allowed, mismatch denied', () => {
  expect(getSubagentModelDenial('inherit', '')).toBeUndefined()
  expect(getSubagentModelDenial('inherit', 'inherit')).toBeUndefined()
  expect(getSubagentModelDenial('inherit', 'flash')).toBe(SUBAGENT_MODEL_GATE + ' inherit')
})

test('caroline query breadth: one-shot multi-concern query denied, narrow single-concern query allowed', async () => {
  const carol = await makeCarol()
  const broadList = 'Consolidate UTF-8, UTF-16, ASCII, Base64, Hex, Percent, Unicode, and Binary codecs under jam::Codec'
  const semicolon = 'Find UTF-8 helpers; also inspect UnicodeProperty case folding'
  const narrow = 'UTF-8 byte to codepoint encoding and validation'
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper', query: broadList })).toBe('deny')
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper', query: semicolon })).toBe('deny')
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper', query: narrow })).toBe('allow')
  await carol.close()
})

test('PLAN-*.md write is denied one time by the contract gate, needs Housekeeper discovery, and resets on /goplan', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  writeFileSync(path.join(carol.work, 'modules.md'), '# modules\n')
  const writePlan = { directory: carol.work, arguments: ['write', '--apply', '--expect', '1', 'PLAN-codec.md'] }
  const writeOther = { directory: carol.work, arguments: ['write', '--apply', '--expect', '1', 'README.md'] }
  const discovery = { directory: carol.work, preset: 'housekeeper', query: 'UTF-8 codec API' }
  expect(await carol.callTool('saw_run', writePlan)).toBe('deny')
  expect(await carol.callTool('saw_run', writeOther)).toBe('allow')
  expect(await carol.callTool('caroline_run', discovery)).toBe('allow')
  await carol.finishTool('caroline_run', { input: discovery, status: 'error' })
  expect(await carol.callTool('saw_run', writePlan)).toBe('deny')
  await carol.finishTool('caroline_run', { input: discovery, status: COMPLETED })
  expect(await carol.callTool('saw_run', writePlan)).toBe('deny')
  expect(await carol.callTool('saw_run', { ...writePlan, stdin: getPlanText('') })).toBe('allow')
  await carol.prompt('/goplan')
  expect(await carol.callTool('saw_run', writePlan)).toBe('deny')
  await carol.close()
})

test('getContractPageDocuments counts saw page --no-limit as a full contract read; a limited or ranged page does not', () => {
  const page = (args) => getContractPageDocuments(['page', ...args], '/h/.carol')
  expect(page(['MANIFESTO.md', 'CODING.md', 'NAMES.md'])).toEqual([])
  expect(page(['-r', '1:900', '--no-limit', 'MANIFESTO.md', 'CODING.md', 'NAMES.md'])).toEqual([])
  expect(page(['--no-limit', 'MANIFESTO.md', '/h/.carol/CODING.md'])).toEqual(['MANIFESTO', 'CODING'])
  expect(page(['/h/.carol/NAMES.md', '--no-limit'])).toEqual(['NAMES'])
})

test('audit command and plan command patterns match expected forms', () => {
  expect(AUDIT_COMMAND_PATTERN.test('/audit')).toBe(true)
  expect(AUDIT_COMMAND_PATTERN.test('[] /audit use worker, individual auditor per repo')).toBe(true)
  expect(AUDIT_COMMAND_PATTERN.test('- [ ] /audit each repo')).toBe(true)
  expect(AUDIT_COMMAND_PATTERN.test('do not run /audit yet')).toBe(false)
  expect(PLAN_COMMAND_PATTERN.test('/plan')).toBe(true)
  expect(PLAN_COMMAND_PATTERN.test('/goplan no RFC')).toBe(true)
  expect(PLAN_COMMAND_PATTERN.test('validate contract @[NAMES.md]/plan')).toBe(true)
  expect(PLAN_COMMAND_PATTERN.test('read skills/plan-writer/SKILL.md')).toBe(false)
})

test('getAuditScopeFiles and getAuditScopeDenial enforce max 6 target files per slice', () => {
  const narrowPrompt = 'Audit Source/A.h Source/A.cpp Source/B.h Source/B.cpp Source/C.h Source/C.cpp against ~/.carol/MANIFESTO.md ~/.carol/CODING.md ~/.carol/NAMES.md PLAN-codec.md SPEC.md ARCHITECTURE.md carol/SPRINT-LOG.md'
  expect(getAuditScopeFiles(narrowPrompt).length).toBe(6)
  expect(getAuditScopeDenial(narrowPrompt)).toBeUndefined()
  const broadPrompt = Array.from({ length: 20 }, (_, i) => `Source/File${i}.cpp`).join(' ')
  expect(getAuditScopeFiles(broadPrompt).length).toBe(20)
  expect(getAuditScopeDenial(broadPrompt)).toStartWith(AUDIT_SCOPE_GATE)
  expect(getAuditScopeDenial(broadPrompt, true)).toStartWith(PLAN_AUDIT_PROMPT_GATE)
  expect(getAuditScopeDenial(PLAN_AUDIT_PROMPT, true)).toBeUndefined()
  expect(getAuditScopeDenial(PLAN_AUDIT_PROMPT + '\nFiles: jam_Document.h', true)).toStartWith(PLAN_AUDIT_PROMPT_GATE)
  expect(getAuditScopeDenial('ARCHITECT: "fix Json.cpp". Review /h/.claude/plans/rolling-snail.md.', true)).toBeUndefined()
  expect(isPlanWrite(['write', '/home/a/.claude/plans/rolling-snail.md'], '/w')).toBe(true)
  expect(isPlanWrite(['write', 'rolling-snail.md', '--apply', '--expect', '1'], '/home/a/.claude/plans')).toBe(true)
  expect(isPlanWrite(['write', 'README.md', '--apply', '--expect', '1'], '/w')).toBe(false)
})

test('getAuditDenial allows up to 6 narrow slices before post-audit build, denies after build or on 7th slice', () => {
  expect(getAuditDenial({ events: [], isNoGateArmed: false, isAuditInstructed: false })).toBe(AUDIT_INSTRUCTION_GATE)
  expect(getAuditDenial({ events: [AUDIT_EVENT, AUDIT_EVENT, AUDIT_EVENT], isNoGateArmed: false, isAuditInstructed: true })).toBeUndefined()
  expect(getAuditDenial({ events: [BUILD_EVENT, AUDIT_EVENT, BUILD_EVENT], isNoGateArmed: true, isAuditInstructed: false })).toBe(AUDIT_ONCE_GATE)
  expect(getAuditDenial({ events: Array(6).fill(AUDIT_EVENT), isNoGateArmed: false, isAuditInstructed: true })).toBe(AUDIT_CAP_GATE)
  expect(getAuditDenial({ events: [], isNoGateArmed: false, isAuditInstructed: false, isPlanAuditPending: true })).toBeUndefined()
  expect(getAuditDenial({ events: [PLAN_AUDIT_EVENT], isNoGateArmed: false, isAuditInstructed: false, isPlanAuditPending: true })).toBe(PLAN_AUDIT_CAP_GATE)
})

test('sliced /audit allows up to 6 narrow slices, denies broad scope and 7th slice, and rolls back on error', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('/audit')
  const broad = { agent: 'auditor', prompt: Array.from({ length: 10 }, (_, i) => `Source/F${i}.cpp`).join(', ') }
  expect(await carol.callTool('subagent', broad)).toBe('deny')
  for (let i = 0; i < 6; ++i) {
    expect(await carol.callTool('subagent', { agent: 'auditor', prompt: `Audit Source/Slice${i}.cpp` })).toBe('allow')
  }
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: 'Audit Source/Slice6.cpp' })).toBe('deny')
  await carol.finishTool('subagent', { input: AUDITOR, status: 'error' })
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: 'Audit Source/Slice6.cpp' })).toBe('allow')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: 'Audit Source/Slice7.cpp' })).toBe('deny')
  await carol.close()
})

test('MACHINIST Auditor also enforces max 6 files per slice', async () => {
  const carol = await makeCarol({ rootAgent: 'machinist' })
  await carol.prompt('audit hooks')
  const broad = { agent: 'auditor', prompt: Array.from({ length: 8 }, (_, i) => `hooks/f${i}.mjs`).join(' ') }
  expect(await carol.callTool('subagent', broad)).toBe('deny')
  expect(await carol.callTool('subagent', { agent: 'auditor', prompt: 'Audit hooks/f1.mjs hooks/f2.mjs' })).toBe('allow')
  await carol.close()
})

test('/plan blocks the first CONDUCTOR Stop one time with the plan contract gate', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: 'Here is the plan.' })
  await carol.prompt('design codec /plan')
  await carol.stop()
  expect(carol.synthetics.length).toBe(1)
  expect(carol.synthetics[0].text).toBe(PLAN_CONTRACT_GATE)
  await carol.stop()
  await carol.stop()
  expect(carol.synthetics.length).toBe(1)
  await carol.close()
})

test('/stop clears pending plan contract gate and MACHINIST is not blocked by /plan', async () => {
  const conductor = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: 'Stopped.' })
  await conductor.prompt('/plan')
  await conductor.prompt('/stop')
  await conductor.stop()
  expect(conductor.synthetics.length).toBe(0)
  await conductor.close()

  const machinist = await makeCarol({ rootAgent: 'machinist', lastAssistantMessage: 'Plan ready.' })
  await machinist.prompt('/plan')
  await machinist.stop()
  expect(machinist.synthetics.length).toBe(0)
  await machinist.close()
})

test('getPlanContractDenial, getPlanStopBlock and getContractLoadDenial report the contract gates', () => {
  expect(getPlanContractDenial(false)).toBe(PLAN_CONTRACT_GATE)
  expect(getPlanContractDenial(true)).toBeUndefined()
  expect(getPlanStopBlock({ isConductorSession: true, isPlanContractPending: true, isStopHookActive: false })).toBe(PLAN_CONTRACT_GATE)
  expect(getPlanStopBlock({ isConductorSession: true, isPlanContractPending: true, isStopHookActive: true })).toBeUndefined()
  expect(getPlanStopBlock({ isConductorSession: false, isPlanContractPending: true, isStopHookActive: false })).toBeUndefined()
  expect(getContractLoadDenial([], CONTRACT_GATE)).toBe(CONTRACT_LOAD_GATE + ' MANIFESTO.md, CODING.md, NAMES.md. ' + CONTRACT_GATE)
  expect(getContractLoadDenial(['MANIFESTO', 'CODING'], CONTRACT_GATE)).toStartWith(CONTRACT_LOAD_GATE + ' NAMES.md. ')
  expect(getContractLoadDenial(['MANIFESTO', 'CODING', 'NAMES'], CONTRACT_GATE)).toBeUndefined()
})

const CLOSED_ENTRY = '## Sprint 2: Codec ✅\n\n### Alignment Check\n- [x] NAMES.md adhered\n\n### State for Continuation\n- None — sprint fully closed, nothing open.\n\n### Debts Deferred\n- `DEBT-20261224T101010` — Windows build\n'
const OLD_ENTRY = '\n## Sprint 1: Old ✅\n\n### State for Continuation\n- Step 23 is open.\n'

test('getOpenItems reads the latest sprint entry only and skips a handoff', () => {
  expect(getOpenItems(CLOSED_ENTRY)).toEqual([])
  expect(getOpenItems(CLOSED_ENTRY + OLD_ENTRY)).toEqual([])
  expect(getOpenItems(OLD_ENTRY)).toEqual(['- Step 23 is open.'])
  expect(getOpenItems(CLOSED_ENTRY.replace('[x]', '[ ]'))).toEqual(['- [ ] NAMES.md adhered'])
  expect(getOpenItems(CLOSED_ENTRY.replace('nothing open.', 'nothing open. Note: F3 waits.')).length).toBe(1)
  expect(getOpenItems(CLOSED_ENTRY.replace('`DEBT-20261224T101010` — ', ''))).toEqual(['- Windows build'])
  expect(getOpenItems('## Handoff to CONDUCTOR: Codec\n\n### Remaining\n- [ ] Step 4\n' + OLD_ENTRY)).toEqual([])
})

test('getSprintLogDenial covers write, lines and patch, and names the open items', () => {
  const getDenial = (runArguments, stdin, directory = '/w') => getSprintLogDenial({ runArguments, directory, stdin, isConductorSession: true })
  expect(getDenial(['write', 'carol/SPRINT-LOG.md'], OLD_ENTRY)).toBe(SPRINT_LOG_GATE + '\n- Step 23 is open.')
  expect(getDenial(['write', 'SPRINT-LOG.md'], OLD_ENTRY, '/w/carol')).toStartWith(SPRINT_LOG_GATE)
  expect(getDenial(['lines', '3', '--insert-after', OLD_ENTRY, 'carol/SPRINT-LOG.md'])).toStartWith(SPRINT_LOG_GATE)
  expect(getDenial(['patch'], JSON.stringify([{ file: 'carol/SPRINT-LOG.md', insertAfter: 3, text: OLD_ENTRY }]))).toStartWith(SPRINT_LOG_GATE)
  expect(getDenial(['patch'], JSON.stringify([{ file: 'README.md', insertAfter: 3, text: OLD_ENTRY }]))).toBeUndefined()
  expect(getDenial(['write', 'carol/SPRINT-LOG.md'], CLOSED_ENTRY)).toBeUndefined()
  expect(getDenial(['page', '-r', '1:9', 'carol/SPRINT-LOG.md'])).toBeUndefined()
})

test('open items deny the sprint log and a prose question gets one synthetic reply', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', lastAssistantMessage: 'F3 remains. Fix it or defer it?' })
  const getLog = (stdin) => ({ directory: carol.work, arguments: ['write', 'carol/SPRINT-LOG.md', '--apply', '--expect', '1'], stdin })
  await carol.prompt('/log')
  expect(await carol.callTool('saw_run', getLog(OLD_ENTRY))).toBe('deny')
  expect(await carol.callTool('saw_run', getLog(CLOSED_ENTRY))).toBe('allow')
  await carol.stop()
  await carol.stop()
  expect(carol.synthetics.map((reply) => reply.text)).toEqual([QUESTION_STOP_GATE])
  await carol.close()
})
