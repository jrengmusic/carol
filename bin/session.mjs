import { readFileSync } from 'node:fs'

const LABEL_LENGTH = 50
const MARKUP_PREFIX = '<'

function getRecords(sessionPath) {
  return readFileSync(sessionPath, 'utf8').split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line)]
    } catch {
      return []
    }
  })
}

function getUserText(content) {
  if (typeof content === 'string') return content
  return content.find((block) => typeof block?.text === 'string' && block.text !== '')?.text ?? ''
}

function getLabel(records) {
  const title = records.findLast((record) => record.type === 'custom-title')?.customTitle
  if (title) return title
  const text = records
    .filter((record) => record.type === 'user')
    .map((record) => getUserText(record.message?.content ?? '').trim())
    .find((candidate) => candidate !== '' && !candidate.startsWith(MARKUP_PREFIX)) ?? ''
  return text.split(/\s+/).join(' ').slice(0, LABEL_LENGTH)
}

const fields = {
  role: (records) => records.find((record) => record.type === 'agent-setting')?.agentSetting ?? '',
  label: getLabel,
  model: (records) => records.findLast((record) => record.type === 'assistant' && record.message?.model)?.message.model ?? '',
}

const [sessionPath, ...fieldNames] = process.argv.slice(2)
const records = getRecords(sessionPath)
console.log(fieldNames.map((name) => fields[name](records)).join('\n'))
