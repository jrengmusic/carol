import { expect, mock, test } from 'claude-code/testing'
import { extractLatestSprintEntry } from '../sprint-log.mjs'
import { getPortableTestPath } from './cases'

const ROOT = '/carol-root'
const SAMPLE_LOG = [
  '# SPRINT-LOG.md',
  '',
  '## ⚠️ CRITICAL RULES',
  '- rule',
  '',
  '## SPRINT HISTORY',
  '',
  '## Sprint 8: Latest Objective ✅',
  '',
  '**Date:** 2026-12-02',
  '',
  '### State for Continuation',
  '- Build passes.',
  '',
  '---',
  '',
  '## Sprint 7: Older Objective ✅',
  '',
  '**Date:** 2026-12-01',
].join('\n')

const HANDOFF_LOG = [
  '## SPRINT HISTORY',
  '',
  '## Handoff to CONDUCTOR: Resume Refactor',
  '',
  '**From:** CONDUCTOR',
  '**Date:** 2026-12-02',
  '',
  '### Remaining',
  '- Run tests.',
  '',
  '## Sprint 7: Older Objective ✅',
].join('\n')

const EMPTY_TEMPLATE = [
  '## ⚠️ CRITICAL RULES',
  '- rule',
  '',
  '## SPRINT HISTORY',
  '',
  '---',
  '',
  '**End of SPRINT-LOG.md Template**',
].join('\n')

test('extractLatestSprintEntry returns only the top sprint entry', () => {
  const entry = extractLatestSprintEntry(SAMPLE_LOG)
  expect(entry).toContain('## Sprint 8: Latest Objective ✅')
  expect(entry).toContain('### State for Continuation')
  expect(entry).not.toContain('## Sprint 7')
  expect(entry).not.toContain('CRITICAL RULES')
})

test('extractLatestSprintEntry returns top handoff entry', () => {
  const entry = extractLatestSprintEntry(HANDOFF_LOG)
  expect(entry).toContain('## Handoff to CONDUCTOR: Resume Refactor')
  expect(entry).not.toContain('## Sprint 7')
})

test('extractLatestSprintEntry returns undefined for empty template', () => {
  expect(extractLatestSprintEntry(EMPTY_TEMPLATE)).toBeUndefined()
})

test('CONDUCTOR first prompt injects latest sprint entry once', async ($, on) => {
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
  on('fs.exists', ($, e) => ({ value: getPortableTestPath(e.path) === '/work/carol/SPRINT-LOG.md' }))
  on('fs.read', () => ({ value: SAMPLE_LOG }))
  on('classic.UserPromptSubmit', () => ({}))

  const first: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: 'hello', agent_type: '' })
  expect(first.additionalContext?.length).toBe(1)
  expect(first.additionalContext[0]).toContain('## Sprint 8: Latest Objective ✅')
  expect(first.additionalContext[0]).not.toContain('## Sprint 7')

  const second: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: 'next', agent_type: '' })
  expect(second.additionalContext).toBeUndefined()
})

test('MACHINIST first prompt does not inject sprint entry', async ($, on) => {
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'MACHINIST' })
  on('fs.exists', () => ({ value: true }))
  on('fs.read', () => ({ value: SAMPLE_LOG }))
  on('classic.UserPromptSubmit', () => ({}))

  const first: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: 'hello', agent_type: 'MACHINIST' })
  expect(first.additionalContext).toBeUndefined()
})

test('subagent prompt does not inject sprint entry', async ($, on) => {
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
  on('fs.exists', () => ({ value: true }))
  on('fs.read', () => ({ value: SAMPLE_LOG }))
  on('classic.UserPromptSubmit', () => ({}))

  const first: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: 'hello', agent_id: 'sub1', agent_type: 'engineer' })
  expect(first.additionalContext).toBeUndefined()
})

const SAMPLE_TRUTH = [
  '---',
  'description: Ground of truth',
  '---',
  '',
  'Ground every claim in a citation.',
].join('\n')

test('/truth injects truth.md body into additionalContext on every matching prompt', async ($, on) => {
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'CONDUCTOR' })
  on('fs.exists', ($, e) => ({ value: getPortableTestPath(e.path) === '/work/carol/SPRINT-LOG.md' || getPortableTestPath(e.path) === ROOT + '/commands/truth.md' }))
  on('fs.read', ($, e) => ({ value: getPortableTestPath(e.path) === ROOT + '/commands/truth.md' ? SAMPLE_TRUTH : SAMPLE_LOG }))
  on('classic.UserPromptSubmit', () => ({}))

  const first: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: '/truth check this', agent_type: '' })
  expect(first.additionalContext?.length).toBe(2)
  expect(first.additionalContext[0]).toContain('## Sprint 8: Latest Objective ✅')
  expect(first.additionalContext[1]).toBe('Ground every claim in a citation.')

  const second: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: '/truth', agent_type: '' })
  expect(second.additionalContext).toEqual(['Ground every claim in a citation.'])

  const third: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: '/truthful', agent_type: '' })
  expect(third.additionalContext).toBeUndefined()
})

test('/hey injects the CAROL reminder of the session role', async ($, on) => {
  mock.env(on, { CAROL_ROOT: ROOT, CAROL_ROLE: 'MACHINIST' })
  on('fs.exists', () => ({ value: false }))
  on('fs.read', () => ({ value: '---\ndescription: Contract\n---\n\nCheck the current work against CONTRACT.' }))
  on('classic.UserPromptSubmit', () => ({}))

  const first: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: '/hey', agent_type: 'MACHINIST' })
  expect(first.additionalContext?.length).toBe(1)
  expect(first.additionalContext[0]).toContain('CAROL reminder: you are MACHINIST.')
  expect(first.additionalContext[0]).toContain('Check the current work against CONTRACT.')

  const second: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: '/heyday', agent_type: 'MACHINIST' })
  expect(second.additionalContext).toBeUndefined()

  const third: any = await $.classic.UserPromptSubmit({ session_id: 't', hook_event_name: 'UserPromptSubmit', cwd: '/work', prompt: '/hey', agent_id: 'sub1', agent_type: 'engineer' })
  expect(third.additionalContext).toBeUndefined()
})
