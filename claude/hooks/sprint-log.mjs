const HISTORY_HEADING_PATTERN = /^## SPRINT HISTORY[ \t]*$/m
const ANY_ENTRY_PATTERN = /^## [^\r\n]+/m
const FALLBACK_ENTRY_PATTERN = /^## (?:Sprint|Handoff)\b[^\r\n]*/m
const NEXT_SECTION_PATTERN = /\r?\n## /
const TEMPLATE_FOOTER_PATTERN = /\r?\n---\r?\n\r?\n\*\*End of SPRINT-LOG\.md Template\*\*/
const TRAILING_RULE_PATTERN = /\r?\n---[ \t]*$/
const CONTEXT_HEADER = 'Latest entry from carol/SPRINT-LOG.md (injected on first prompt):\n\n'

export function extractLatestSprintEntry(text) {
  if (typeof text !== 'string' || text.length === 0) return undefined
  const historyMatch = text.match(HISTORY_HEADING_PATTERN)
  const tail = historyMatch === null ? text : text.slice(historyMatch.index + historyMatch[0].length)
  const startMatch = tail.match(historyMatch === null ? FALLBACK_ENTRY_PATTERN : ANY_ENTRY_PATTERN)
  if (startMatch === null) return undefined
  const fromEntry = tail.slice(startMatch.index)
  const rest = fromEntry.slice(startMatch[0].length)
  const nextMatch = rest.match(NEXT_SECTION_PATTERN)
  const raw = nextMatch === null ? fromEntry : fromEntry.slice(0, startMatch[0].length + nextMatch.index)
  const footerMatch = raw.match(TEMPLATE_FOOTER_PATTERN)
  const bounded = footerMatch === null ? raw : raw.slice(0, footerMatch.index)
  const cleaned = bounded.trim().replace(TRAILING_RULE_PATTERN, '').trim()
  return cleaned.length > 0 ? cleaned : undefined
}

export function formatSprintLogContext(entry) {
  return CONTEXT_HEADER + entry
}
