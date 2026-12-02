import { expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { makeCarol } from './harness.js'

const SAMPLE_LOG = [
  '# SPRINT-LOG.md',
  '',
  '## SPRINT HISTORY',
  '',
  '## Sprint 8: Latest Objective ✅',
  '',
  '**Date:** 2026-12-02',
  '',
  '## Sprint 7: Older Objective ✅',
].join('\n')

function writeLog(work, content) {
  const file = path.join(work, 'carol', 'SPRINT-LOG.md')
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, content)
}

test('CONDUCTOR first prompt puts carol.sprint-log entry once', async () => {
  const carol = await makeCarol({ rootAgent: 'conductor' })
  writeLog(carol.work, SAMPLE_LOG)
  await carol.prompt('hello')
  await carol.prompt('next')
  const logEntries = carol.entries.filter((entry) => entry.key === 'carol.sprint-log')
  expect(logEntries.length).toBe(1)
  expect(logEntries[0].value).toContain('## Sprint 8: Latest Objective ✅')
  expect(logEntries[0].value).not.toContain('## Sprint 7')
  await carol.close()
})

test('MACHINIST first prompt does not put carol.sprint-log entry', async () => {
  const carol = await makeCarol({ rootAgent: 'machinist' })
  writeLog(carol.work, SAMPLE_LOG)
  await carol.prompt('hello')
  expect(carol.entries.some((entry) => entry.key === 'carol.sprint-log')).toBe(false)
  await carol.close()
})
