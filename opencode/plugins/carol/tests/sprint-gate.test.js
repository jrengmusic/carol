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
  MULTI_REPO_AUDIT_PATTERN,
  SUBAGENT_CAP_GATE,
  SUBAGENT_MODEL_GATE,
  SUBAGENT_REUSE_GATE,
  getAuditDenial,
  getAuditLimit,
  getSubagentModelDenial,
  getSubagentReuseDenial,
} from '../../../../claude/hooks/sprint-gate.mjs'

const ENDPOINT_LINE = 'Implementation complete. Waiting for ARCHITECT runtime report.'
const GRANT = 'build permission granted'
const CAST_STEP = { tool: 'cast', operation: 'cast/spell.md --debug' }
const BRIEF = 'BRIEF:\n- Files:\n  - Source/A.cpp (1-9)\n  - Source/Missing.cpp:4-6\n- Changes: Operators.h reads the text.\n- Needs: none'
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

test('/gobuild and grant stay active across prompts until /stop or /log, profile always runs', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  const debug = { directory: carol.work, preset: 'instrumentalist', traceProgram: path.join(carol.work, 'app'), traceBuildFlag: '--debug' }
  await carol.prompt('NO BUILD FOR EACH STEP')
  expect(await carol.callTool('caroline_run', getProfile(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', debug)).toBe('deny')
  await carol.prompt('/gobuild')
  expect(await carol.callTool('caroline_run', debug)).toBe('allow')
  await carol.prompt('continue')
  expect(await carol.callTool('caroline_run', debug)).toBe('allow')
  await carol.prompt('/stop')
  expect(await carol.callTool('caroline_run', debug)).toBe('deny')
  await carol.prompt(GRANT)
  expect(await carol.callTool('caroline_run', debug)).toBe('allow')
  await carol.prompt('continue')
  expect(await carol.callTool('caroline_run', debug)).toBe('allow')
  await carol.prompt('/log')
  expect(await carol.callTool('caroline_run', getProfile(carol))).toBe('allow')
  expect(await carol.callTool('caroline_run', debug)).toBe('deny')
  await carol.close()
})

test('a run with no build is never gated', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('hello')
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper', query: 'x' })).toBe('allow')
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper', query: 'x' })).toBe('allow')
  await carol.close()
})

test('MACHINIST verification build runs only on the grant', async () => {
  const carol = await makeCarol({ rootAgent: 'machinist' })
  await carol.prompt('hello')
  expect(await carol.callTool('caroline_run', getBuild(carol))).toBe('deny')
  await carol.prompt(GRANT)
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
  await carol.finishTool('read', { input: { path: source, offset: 1, limit: 9 }, status: COMPLETED })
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

test('a failed read does not open the Engineer delegation', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor', childLastAssistantMessage: BRIEF })
  const source = writeSource(carol)
  await carol.prompt('/go')
  await carol.stop(CHILD_SESSION)
  await carol.finishTool('read', { input: { path: source }, status: 'error' })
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

test('caroline slices: batch over 6 denied, 5 slices with housekeeper-fast allowed', async () => {
  const carol = await makeCarol()
  const makeSlices = (count) => Array.from({ length: count }, (_, i) => ({ slice: 's' + i, instruction: 'x', steps: [] }))
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper-fast', slices: makeSlices(7) })).toBe('deny')
  expect(await carol.callTool('caroline_run', { directory: carol.work, preset: 'housekeeper-fast', slices: makeSlices(5) })).toBe('allow')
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
  expect(await carol.callTool('read', { path: logPath, offset: 1, limit: 50 })).toBe('allow')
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

test('user-modules-index.md direct read denied via read and saw_run', async () => {
  const carol = await makeCarol()
  const indexPath = carol.work + '/user-modules-index.md'
  expect(await carol.callTool('read', { path: indexPath })).toBe('deny')
  expect(await carol.callTool('saw_run', { directory: carol.work, arguments: ['page', 'user-modules-index.md'] })).toBe('deny')
  await carol.close()
})

test('PLAN-*.md write requires succeeded Housekeeper discovery on discovery surface and resets on /goplan', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  writeFileSync(path.join(carol.work, 'user-modules-index.md'), '# index\n')
  const writePlan = { directory: carol.work, arguments: ['write', '--apply', '--expect', '1', 'PLAN-codec.md'] }
  const writeOther = { directory: carol.work, arguments: ['write', '--apply', '--expect', '1', 'README.md'] }
  const discovery = { directory: carol.work, preset: 'housekeeper', query: 'UTF-8 codec API' }
  expect(await carol.callTool('saw_run', writePlan)).toBe('deny')
  expect(await carol.callTool('saw_run', writeOther)).toBe('allow')
  expect(await carol.callTool('caroline_run', discovery)).toBe('allow')
  await carol.finishTool('caroline_run', { input: discovery, status: 'error' })
  expect(await carol.callTool('saw_run', writePlan)).toBe('deny')
  await carol.finishTool('caroline_run', { input: discovery, status: COMPLETED })
  expect(await carol.callTool('saw_run', writePlan)).toBe('allow')
  await carol.prompt('/goplan')
  expect(await carol.callTool('saw_run', writePlan)).toBe('deny')
  await carol.close()
})

test('audit command and multi-repo patterns match checklist lines and phrases', () => {
  expect(AUDIT_COMMAND_PATTERN.test('/audit')).toBe(true)
  expect(AUDIT_COMMAND_PATTERN.test('[] /audit use worker, individual auditor per repo')).toBe(true)
  expect(AUDIT_COMMAND_PATTERN.test('- [ ] /audit each repo')).toBe(true)
  expect(AUDIT_COMMAND_PATTERN.test('do not run /audit yet')).toBe(false)
  expect(MULTI_REPO_AUDIT_PATTERN.test('individual auditor per repo')).toBe(true)
  expect(MULTI_REPO_AUDIT_PATTERN.test('parallel auditors across multi-repo sprint')).toBe(true)
  expect(MULTI_REPO_AUDIT_PATTERN.test('/audit 2')).toBe(false)
})

test('getAuditLimit and getAuditDenial enforce default 1 and multi-repo 3 caps', () => {
  expect(getAuditLimit({ isAuditInstructed: true, isMultiRepoAuditInstructed: false })).toBe(1)
  expect(getAuditLimit({ isAuditInstructed: true, isMultiRepoAuditInstructed: true })).toBe(3)
  expect(getAuditDenial({ events: [], isNoGateArmed: false, isAuditInstructed: false })).toBe(AUDIT_INSTRUCTION_GATE)
  expect(getAuditDenial({ events: [AUDIT_EVENT], isNoGateArmed: false, isAuditInstructed: true, isMultiRepoAuditInstructed: false })).toBe(AUDIT_ONCE_GATE)
  expect(getAuditDenial({ events: [AUDIT_EVENT, AUDIT_EVENT], isNoGateArmed: false, isAuditInstructed: true, isMultiRepoAuditInstructed: true })).toBeUndefined()
  expect(getAuditDenial({ events: [AUDIT_EVENT, AUDIT_EVENT, AUDIT_EVENT], isNoGateArmed: false, isAuditInstructed: true, isMultiRepoAuditInstructed: true })).toBe(AUDIT_CAP_GATE)
})

test('multi-repo /audit allows up to 3 independent Auditors, denies 4th, and rolls back on error', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  await carol.prompt('/audit')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('deny')
  await carol.prompt('[] /audit use worker, individual auditor per repo changed in this sprint')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  await carol.finishTool('subagent', { input: AUDITOR, status: 'error' })
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('allow')
  expect(await carol.callTool('subagent', AUDITOR)).toBe('deny')
  await carol.close()
})
