import { expect, mock, test } from 'claude-code/testing'
import cases, { LING_INDEX_FILES, LING_MANIFEST_TEXT, SOURCED_QUESTIONS, getPortableTestPath } from './cases'
import { LING_MANIFEST } from '../saw-gate.mjs'

const ROOT = '/carol-root'
const ALLOWED_RESULT = 'ALLOWED'
const USER_ORIGIN_KIND = 'composer'
const ARMED_AT_MS = 1000
const ROLE_FILE = ROOT + '/.carol-role'
const SUBAGENT_ID = 'sub1'
const DEFAULT_SUBAGENT_TYPE = 'Engineer'

const definitions = new Map<string, string>([
  [ROOT + '/agents/librarian.md', '---\nname: Librarian\nmodel: haiku\n---\n'],
  [ROOT + '/agents/engineer.md', '---\nname: Engineer\nmodel: sonnet\n---\n'],
  [ROOT + '/agents/auditor.md', '---\nname: Auditor\nmodel: opus\n---\n'],
])

function getToolInput(testCase: any) {
  if (testCase.tool === 'Bash') {
    return {
      tool: 'Bash',
      command: testCase.command,
      ...(testCase.subagent ? { agentId: SUBAGENT_ID } : {}),
      ...(testCase.background ? { run_in_background: true } : {}),
    }
  }
  if (testCase.tool === 'Monitor') {
    return { tool: 'Monitor', command: testCase.command, ...(testCase.subagent ? { agentId: SUBAGENT_ID } : {}) }
  }
  if (testCase.tool === 'mcp__saw__run') {
    return { tool: 'mcp__saw__run', arguments: testCase.arguments, directory: ROOT, ...(testCase.subagent ? { agentId: SUBAGENT_ID } : {}) }
  }
  if (testCase.tool === 'Read') {
    return { tool: 'Read', file_path: testCase.filePath, ...(testCase.limit ? { offset: 1, limit: testCase.limit } : {}), ...(testCase.subagent ? { agentId: SUBAGENT_ID } : {}) }
  }
  if (testCase.tool === 'Write') {
    return { tool: 'Write', file_path: testCase.filePath, content: '', ...(testCase.subagent ? { agentId: SUBAGENT_ID } : {}) }
  }
  if (testCase.tool === 'Edit') {
    return { tool: 'Edit', file_path: testCase.filePath, old_string: 'a', new_string: 'b', ...(testCase.subagent ? { agentId: SUBAGENT_ID } : {}) }
  }
  if (testCase.tool === 'Agent') {
    return { tool: 'Agent', subagent_type: testCase.subagentType, ...(testCase.model ? { model: testCase.model } : {}) }
  }
  if (testCase.tool === 'mcp__worker__run') {
    return { tool: 'mcp__worker__run', role: testCase.workerRole ?? 'librarian', prompt: 'x', ...(testCase.workerBackend ? { backend: testCase.workerBackend } : {}) }
  }
  return { tool: testCase.tool, questions: testCase.questions ?? SOURCED_QUESTIONS }
}

for (const testCase of cases as any[]) {
  test(testCase.name, async ($, on) => {
    mock.clock(on, { now: ARMED_AT_MS })
    mock.env(on, { CAROL_ROOT: ROOT, ...(testCase.role ? { CAROL_ROLE: testCase.role } : {}), ...(testCase.workerEnvRole ? { CAROL_WORKER_ROLE: testCase.workerEnvRole } : {}) })
    const files = new Map(definitions)
    files.set(ROOT + '/commands/contract.md', 'Check the current work against CONTRACT.')
    if (testCase.roleFile !== undefined) files.set(ROLE_FILE, testCase.roleFile)
    if (testCase.lingActive || testCase.lingManifestOnly) files.set(ROOT + '/' + LING_MANIFEST, LING_MANIFEST_TEXT)
    if (testCase.lingActive) LING_INDEX_FILES.forEach((relative) => files.set(ROOT + '/' + relative, ''))
    on('fs.exists', ($, e) => ({ value: files.has(getPortableTestPath(e.path)) }))
    on('fs.read', ($, e) => ({ value: files.get(getPortableTestPath(e.path)) }))
    on('session.cwd', () => ({ value: ROOT }))
    on('classic.UserPromptSubmit', () => ({}))
    on('agent.list', () => ({ value: [{ id: SUBAGENT_ID, type: testCase.subagentType ?? DEFAULT_SUBAGENT_TYPE, description: testCase.subagentDescription ?? '' }] }) as any)
    let lastContext: string[] | undefined
    on('prompt.submit', ($, e) => {
      lastContext = e.context
      return { text: e.text }
    })
    let lastCommand: string | undefined
    on('tool.call', ($, e: any) => {
      lastCommand = e.command
      return testCase.toolOutcomes?.[e.tool] ?? { result: ALLOWED_RESULT }
    })

    const submitPrompt = async (prompt: any) => {
      const text = typeof prompt === 'string' ? prompt : prompt.text
      const originKind = typeof prompt === 'string' ? USER_ORIGIN_KIND : prompt.origin
      lastContext = undefined
      await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', prompt: text, agent_type: testCase.agentType ?? '' })
      await $.prompt.submit({ text, wait: false, origin: { kind: originKind } })
    }

    for (const prompt of testCase.prompts) {
      await submitPrompt(prompt)
    }

    for (const contractRead of testCase.reads ?? []) {
      await $.tool.call({ tool: 'Read', file_path: contractRead })
    }

    if (testCase.isContractChecked) await $.tool.call({ tool: 'AskUserQuestion', questions: [] })

    for (const prompt of testCase.promptsAfterCheck ?? []) {
      await submitPrompt(prompt)
    }

    for (const priorTool of testCase.priorTools ?? []) {
      await $.tool.call({ tool: priorTool, questions: SOURCED_QUESTIONS })
    }

    const outcome: any = await $.tool.call(getToolInput(testCase))
    expect(outcome.deny === undefined ? 'allow' : 'deny').toBe(testCase.expect)
    if (testCase.expectCommand !== undefined) expect(lastCommand).toBe(testCase.expectCommand)
    if (testCase.expectCommandStart !== undefined) expect(lastCommand?.startsWith(testCase.expectCommandStart)).toBe(true)
    if (testCase.contextLinesOnLastPrompt !== undefined) {
      expect((lastContext ?? []).length).toBe(testCase.contextLinesOnLastPrompt)
    }
    if (testCase.contextLinesOnResult !== undefined) {
      expect((outcome.context ?? []).length).toBe(testCase.contextLinesOnResult)
    }
  })
}
