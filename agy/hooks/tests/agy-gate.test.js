import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PLAN_AUDIT_PROMPT, getPlanText } from '../../../claude/hooks/tests/cases.ts'

const GATE = path.join(import.meta.dir, '..', 'agy-gate.mjs')
const ROOT = 'root'
const CHILD = 'child'
const DENY = 'deny'
const ALLOW = 'allow'
const CONTINUE = 'continue'
const CONTRACT = ['MANIFESTO.md', 'CODING.md', 'NAMES.md'].map((file) => '/h/.carol/' + file)

function makeAgy() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'carol-agy-'))
  const work = mkdtempSync(path.join(os.tmpdir(), 'carol-agy-work-'))
  writeFileSync(path.join(work, 'modules.md'), '# modules\n')
  const db = new Database(path.join(root, 'conversation_summaries.db'))
  db.exec('CREATE TABLE conversation_summaries (conversation_id TEXT, agent_name TEXT, parent_conversation_id TEXT, nesting_depth INTEGER, not_fully_idle INTEGER, last_modified_time TEXT, killed INTEGER)')
  db.exec("INSERT INTO conversation_summaries VALUES ('" + CHILD + "', 'auditor', '" + ROOT + "', 1, 1, '', 0)")
  db.close()
  const { CAROL_WORKER_ROLE, ...environment } = process.env

  function runHook(conversationId, hookEventName, fields) {
    const payload = { conversationId, hookEventName, cwd: work, artifactDirectoryPath: path.join(root, 'brain', conversationId), ...fields }
    const { stdout } = Bun.spawnSync(['bun', GATE], { stdin: Buffer.from(JSON.stringify(payload)), env: { ...environment, CAROL_ROOT: root, CAROL_ROLE: 'CONDUCTOR' } })
    return JSON.parse(stdout.toString())
  }

  return {
    root,
    work,
    prompt: (lastUserInput) => runHook(ROOT, 'PreInvocation', { lastUserInput }),
    callTool: (conversationId, name, args, extra = {}) => runHook(conversationId, 'PreToolUse', { toolCall: { name, args }, ...extra }).decision,
    callToolResult: (conversationId, name, args, extra = {}) => runHook(conversationId, 'PreToolUse', { toolCall: { name, args }, ...extra }),
    finishTool: (conversationId, name, args) => runHook(conversationId, 'PostToolUse', { toolCall: { name, args } }),
    stop(conversationId, content) {
      const transcriptPath = path.join(root, 'transcript.jsonl')
      writeFileSync(transcriptPath, JSON.stringify({ type: 'PLANNER_RESPONSE', content }) + '\n')
      return runHook(conversationId, 'Stop', { terminationReason: 'NO_TOOL_CALL', transcriptPath }).decision
    },
    getMcp: (server, input) => ({ ServerName: server, ToolName: 'run', Arguments: { directory: work, ...input } }),
  }
}

test('/goplan opens one pre-plan Auditor whose prompt quotes ARCHITECT, and a second /goplan opens one more', () => {
  const agy = makeAgy()
  const callAuditor = (Prompt) => agy.callTool(ROOT, 'invoke_subagent', { TypeName: 'auditor', Prompt })
  agy.prompt('/goplan')
  expect(callAuditor('Review PLAN-codec.md')).toBe(DENY)
  expect(callAuditor(PLAN_AUDIT_PROMPT)).toBe(ALLOW)
  expect(callAuditor(PLAN_AUDIT_PROMPT)).toBe(DENY)
  agy.prompt('/goplan update the plan')
  expect(callAuditor(PLAN_AUDIT_PROMPT)).toBe(ALLOW)
  agy.prompt('/go')
  expect(callAuditor(PLAN_AUDIT_PROMPT)).toBe(DENY)
})

test('a PLAN write needs an Inventory whose Absence rows name the nearest type and a cited reason', () => {
  const agy = makeAgy()
  const callWrite = (row) => agy.callTool(ROOT, 'call_mcp_tool', agy.getMcp('saw', { arguments: ['write', 'PLAN-codec.md', '--apply', '--expect', '1'], stdin: getPlanText(row) }))
  agy.prompt('/goplan')
  CONTRACT.forEach((Path) => agy.finishTool(ROOT, 'call_mcp_tool', agy.getMcp('saw', { arguments: ['page', '--no-limit', Path] })))
  agy.finishTool(ROOT, 'call_mcp_tool', agy.getMcp('caroline', { query: 'UTF-8 codec API' }))
  expect(callWrite('| Tree | ling Rope | empty | `jam_Document.h:735` | it does not serve |')).toBe(DENY)
  expect(callWrite('| Tree | ling Rope | empty | `jam_Document.h:735` | "No object outlives its owner" |')).toBe(ALLOW)
})

test('the pre-plan Auditor searches before it opens the PLAN, and its brief gives row verdicts', () => {
  const agy = makeAgy()
  const readPlan = () => agy.callTool(CHILD, 'call_mcp_tool', agy.getMcp('saw', { arguments: ['page', 'PLAN-codec.md'] }))
  const excerptPlan = () => agy.callTool(CHILD, 'call_mcp_tool', agy.getMcp('saw', { arguments: ['excerpt', 'PLAN-codec.md:1-20'] }))
  agy.prompt('/goplan')
  expect(readPlan()).toBe(DENY)
  expect(excerptPlan()).toBe(DENY)
  agy.finishTool(CHILD, 'call_mcp_tool', agy.getMcp('caroline', { query: 'UTF-8 codec API' }))
  expect(readPlan()).toBe(ALLOW)
  expect(excerptPlan()).toBe(ALLOW)
  expect(agy.stop(CHILD, 'BRIEF:\n- Status: PASS')).toBe(CONTINUE)
  expect(agy.stop(CHILD, 'BRIEF:\n- Inventory: 1.1 confirmed (jam_String.h:172)')).toBeUndefined()
})

test('direct mcp_<server>_<tool> calls record contract reads and enforce PreToolUse gates', () => {
  const agy = makeAgy()
  const ask = () => agy.callTool(ROOT, 'ask_question', { questions: [{ question: 'Pick one?', options: ['A (MANIFESTO.md)', 'B (CODING.md)'] }] })
  expect(ask()).toBe(DENY)
  CONTRACT.forEach((Path) => agy.finishTool(ROOT, 'mcp_carol_saw_run', { directory: agy.work, arguments: ['page', Path, '--no-limit'] }))
  expect(ask()).toBe(ALLOW)
  expect(agy.callTool(ROOT, 'mcp_carol_scout_run', { directory: agy.work })).toBe(DENY)
  expect(agy.callTool(ROOT, 'mcp_carol_whatdbg_launch', { directory: agy.work })).toBe(DENY)
})

test('the PreToolUse and PostToolUse matchers name each tool that the gate handles', async () => {
  const hooks = await Bun.file(path.join(import.meta.dir, '..', '..', 'hooks.json')).json()
  const preTools = ['run_command', 'write_file', 'edit_file', 'grep_search', 'read_file', 'ask_question', 'invoke_subagent', 'call_mcp_tool', 'mcp_.*']
  const postTools = ['ask_question', 'invoke_subagent', 'call_mcp_tool', 'mcp_.*']
  const preMatcher = hooks['carol-protocol-gates'].PreToolUse[0].matcher.split('|')
  const postMatcher = hooks['carol-protocol-gates'].PostToolUse[0].matcher.split('|')
  expect(preTools.filter((tool) => !preMatcher.includes(tool))).toEqual([])
  expect(postTools.filter((tool) => !postMatcher.includes(tool))).toEqual([])
})

test('read_file allows agy MCP tool schemas and denies other text files with directory in the message', () => {
  const agy = makeAgy()
  const schemaJson = path.join(agy.root, 'mcp', 'carol_saw', 'run.json')
  const schemaDocs = path.join(agy.root, 'mcp', 'carol_saw', 'instructions.md')
  const escaped = path.join(agy.root, 'mcp', '..', 'settings.json')
  const projectFile = path.join(agy.work, 'SPEC.md')
  expect(agy.callTool(ROOT, 'read_file', { Path: schemaJson })).toBe(ALLOW)
  expect(agy.callTool(ROOT, 'read_file', { Path: schemaDocs })).toBe(ALLOW)
  expect(agy.callTool(ROOT, 'read_file', { Path: escaped })).toBe(DENY)
  const denied = agy.callToolResult(ROOT, 'read_file', { Path: projectFile })
  expect(denied.decision).toBe(DENY)
  expect(denied.reason).toContain('directory "<abs_path>"')
})

test('invoke_subagent pins Claude parents to flash and Gemini parents to Gemini Helium (Medium)', () => {
  const agy = makeAgy()
  const claudeTranscript = path.join(agy.root, 'claude-transcript.jsonl')
  const geminiTranscript = path.join(agy.root, 'gemini-transcript.jsonl')
  writeFileSync(claudeTranscript, JSON.stringify({ type: 'PLANNER_RESPONSE', model: 'claude-opus-5-5-high' }) + '\n')
  writeFileSync(geminiTranscript, JSON.stringify({ type: 'PLANNER_RESPONSE', model: 'gemini-4-neon-high' }) + '\n')
  expect(agy.callTool(ROOT, 'invoke_subagent', { TypeName: 'Librarian', Model: 'flash', Prompt: 'Check docs' }, { transcriptPath: claudeTranscript })).toBe(ALLOW)
  expect(agy.callTool(ROOT, 'invoke_subagent', { TypeName: 'Librarian', Model: 'Gemini Helium (Medium)', Prompt: 'Check docs' }, { transcriptPath: claudeTranscript })).toBe(DENY)
  expect(agy.callTool(ROOT, 'invoke_subagent', { TypeName: 'Librarian', Model: 'Gemini Helium (Medium)', Prompt: 'Check docs' }, { transcriptPath: geminiTranscript })).toBe(ALLOW)
  expect(agy.callTool(ROOT, 'invoke_subagent', { TypeName: 'Librarian', Model: 'flash', Prompt: 'Check docs' }, { transcriptPath: geminiTranscript })).toBe(DENY)
})
