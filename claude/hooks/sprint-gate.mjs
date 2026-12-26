import { extractLatestSprintEntry } from './sprint-log.mjs'

const CAST_TOOL = 'cast'
const MAX_QUERY_WORDS = 16
const MAX_QUERY_CHARS = 120
const MAX_QUERY_COMMAS = 1
const REASONING_PRESET = 'housekeeper'
const MAX_LIVE_SUBAGENTS = 3
const REUSABLE_ROLES = new Set(['engineer', 'librarian'])
const READ_VERBS = new Set(['page', 'excerpt'])
const OPTION_PATTERN = /^-/
const EXCERPT_LITERAL_SEPARATOR = ' ~ '
const LINE_RANGE_PATTERN = /:\d+(?:-\d+)?$/
const PAGE_VERB = 'page'
const PAGE_RANGE_PATTERN = /^(?:-r|--line-range)/
const PAGE_NO_LIMIT_OPTION = '--no-limit'
const BRIEF_FILES_PATTERN = /-\s*Files:([\s\S]*?)(?=\n-\s*[A-Z][A-Za-z ]*:|$)/
const BRIEF_SEPARATOR_PATTERN = /[\s`'"()[\],]+/
const TRAILING_MARK_PATTERN = /[.:;]+$/
const FILE_PATH_PATTERN = /\.[A-Za-z0-9]+$/
const AUDIT_FILE_EXTENSION_PATTERN = /[A-Za-z0-9_-]\.(?:h|hh|hpp|hxx|inl|ipp|c|cc|cpp|cxx|m|mm|js|mjs|cjs|ts|tsx|jsx|py|lua|sh|zsh|bash|json|jsonc|toml|yaml|yml|md|cmake|txt|xml|sql|css|html|rs|go|swift|kt|java)$/i
const AUDIT_META_FILE_PATTERN = /^(?:MANIFESTO|CODING|NAMES|CAROL|SPEC|ARCHITECTURE|DEBT|README|SPRINT-LOG|SKILL|auditor|PLAN(?:-[^/\\]+)?|RFC(?:-[^/\\]+)?|user-modules-info|modules|index|project-info)\.md$/i
const URL_PATTERN = /^https?:\/\//i
const ABSOLUTE_PATTERN = /^(?:[\\/]|[A-Za-z]:)/
const MANIFEST_CAST_PATTERN = /^\|[^|\n]*\|\s*cast\s*\|/m
const GIT_LANE = 'git'
const MANIFEST_GIT_PATTERN = /^\|[^|\n]*\|\s*git\s*\|/m
const EVIDENCE_GIT_COMMANDS = new Set(['git-status', 'git-log', 'git-show', 'git-diff'])
const SHELL_COMMAND_START = '(?:^|(?<=[;&|\\n(`]|\\$\\(|-exec(?:dir)?))\\s*'
const SHELL_COMMAND_PREFIX = '(?:(?:\\w+=\\S*|sudo|exec|time|nohup|command|env|xargs(?:\\s+-\\S+)*)\\s+)*'
const SHELL_COMMAND_HEAD = SHELL_COMMAND_START + SHELL_COMMAND_PREFIX + '(?:\\S*/)?'
const GIT_COMMAND_PATTERN = new RegExp(SHELL_COMMAND_HEAD + 'git(?:\\s|$)')
const MULTI_CONCERN_PATTERN = /[;\n]/
const PLAN_WRITE_PATTERN = /(?:^|[/\\])(?:PLAN(?:-[^/\\]+)?|implementation_plan|\.claude[/\\]plans[/\\][^/\\]+)\.md$/i
const WRITE_VERB = 'write'
const LINES_VERB = 'lines'
const PATCH_VERB = 'patch'
const APPEND_OPTION = '--append'
const INVENTORY_SECTION_PATTERN = /^## Framework Inventory\b[\s\S]*?(?=^## |$(?![\s\S]))/m
const ABSENCE_SECTION_PATTERN = /^#{3,} [^\n]*\bAbsence\b[\s\S]*?(?=^#{2,} |$(?![\s\S]))/m
const MANIFEST_CITATION_PATTERN = /\b(?:modules|index|user-modules-info)\.md\b/
const LOCATION_PATTERN = /[A-Za-z}`)]:\d+/
const REASON_PATTERN = /[A-Za-z}`)]:\d+|"[^"]+"|“[^”]+”/
const TABLE_ROW_PATTERN = /^\s*\|/
const TABLE_RULE_PATTERN = /^[\s|:+-]+$/
const TABLE_EDGE_PATTERN = /^\s*\||(?<!\\)\|\s*$/g
const TABLE_CELL_SEPARATOR = /(?<!\\)\|/
const NEAREST_TYPE_COLUMN = 'Nearest type'
const NO_EXTENSION_COLUMN = 'Why no extension'
const NO_TYPE_PATTERN = /^none\b/i
const ARCHITECT_QUOTE_PATTERN = /"[^"]+"|“[^”]+”|^[ \t]*>.*$/gm
const VERDICT_PATTERN = /\b(?:confirmed|wrong|unchecked)\b/i
const SPRINT_LOG_PATTERN = /[\\/]carol[\\/]SPRINT-LOG\.md$/
const HANDOFF_ENTRY_PATTERN = /^## Handoff\b/
const SECTION_PATTERN = /^### (.+?)[ \t]*$/
const BLANK_LINE_PATTERN = /^\s*(?:---\s*)?$/
const BULLET_PATTERN = /^[-*]\s/
const UNCHECKED_ITEM_PATTERN = /^\s*[-*] \[ \]/
const NOTHING_OPEN_PATTERN = /^\s*(?:[-*]\s+)?["“]?None(?: [—–-] sprint fully closed, nothing open)?\.?["”]?\s*$/i
const DEBT_ID_PATTERN = /\bDEBT-\d{8}T\d{6}\b/
const OPEN_ITEM_SECTIONS = new Map([
  ['State for Continuation', (line) => !NOTHING_OPEN_PATTERN.test(line)],
  ['Debts Deferred', (line) => BULLET_PATTERN.test(line) && !NOTHING_OPEN_PATTERN.test(line) && !DEBT_ID_PATTERN.test(line)],
])
const QUOTED_TEXT_PATTERN = /```[\s\S]*?(?:```|$(?![\s\S]))|`[^`\n]*`|"[^"\n]*"|“[^”\n]*”|^[ \t]*[>#|].*$/gm
const QUESTION_SOURCE_PATTERN = /\b(?:MANIFESTO|CODING|NAMES|CAROL|SPEC|ARCHITECTURE|PLAN[\w-]*)\.md\b/
const STOP_QUESTION_PATTERN = new RegExp([
  '\\?(?=[\\s*_)]|$)',
  '\\blet me know\\b',
  '\\bsay the word\\b',
  '\\b(?:do|would) you (?:want|prefer|like)\\b',
  '\\b(?:shall|should) I\\b',
  '\\bunless (?:you|ARCHITECT)\\b',
  "\\b(?:needs?|awaits?|awaiting|waiting for|pending|it is|it['’]s) (?:your|ARCHITECT(?:['’]s)?) (?:call|ruling|decision|choice|answer|confirmation|disposition)\\b",
  '\\bARCHITECT (?:decides|chooses)\\b',
].join('|'), 'im')

export const CONTRACT_DOCUMENTS = ['MANIFESTO', 'CODING', 'NAMES']
export const CONTRACT_DOCUMENT_PATTERN = new RegExp('[\\\\/]\\.carol[\\\\/](' + CONTRACT_DOCUMENTS.join('|') + ')\\.md$')
export const MAX_AUDIT_FILES_PER_SLICE = 6
export const MAX_AUDIT_SLICES_PER_SPRINT = 6
export const AUDIT_EVENT = 'audit'
export const PLAN_AUDIT_EVENT = 'plan_audit'
export const BUILD_EVENT = 'build'
export const EMPTY_SPRINT = { logMs: 0, events: [] }
export const REMINDER_STEP_INTERVAL = 10
export const REMINDER_PROMPT_INTERVAL = 10

export const STOP_COMMAND_PATTERN = /^\s*\/stop(?:\s|$)/i
export const GO_COMMAND_PATTERN = /^\s*\/go(?:\s|$)/i
export const PLAN_COMMAND_PATTERN = /(?:^|\s|])\/(?:go)?plan(?:\s|$)/i
export const AUDIT_COMMAND_PATTERN = /(?:^|\n)\s*(?:[-*]\s*)?(?:\[\s*\]\s*)?\/audit(?:\s|$)/i
export const LOG_COMMAND_PATTERN = /^\s*\/log(?:\s|$)/i
export const HEY_COMMAND_PATTERN = /^\s*\/hey(?:\s|$)/i
export const BUILD_GRANT_PATTERN = /\bbuild permission (?:is )?granted\b/i
export const GIT_INSTRUCTION_PATTERN = /\b(commit|push|amend|pull|restore|reset|checkout|switch|stash|clean|blame|revert)\b|rm\s+--cached|branch\s+-[dD]/i
export const SKIPPED_READ_PATTERN = new RegExp([
  "\\bI (?:have not|haven['’]t|did not|didn['’]t) (?:yet )?(?:read|open(?:ed)?|check(?:ed)?|verif(?:y|ied)|confirm(?:ed)?)\\b",
  '\\bnot yet (?:read|opened|checked|verified)\\b',
  '\\bnot (?:read|opened|checked|verified) yet\\b',
  '\\b(?:is|are|was|were) not (?:read|opened|checked)[.;:]',
  '^[\\s>#*-]*not read\\b',
  '\\bnext read:',
].join('|'), 'im')

export const BUILD_SLOT_GATE = 'A verification build has exactly two points in a sprint: one before the Auditor spawn and one after it (CAROL.md Build). The build for this point is already used. A build never validates code: validate each step by your own read of the files against CONTRACT and the PLAN. To debug, use traceProgram with traceBuildFlag. To profile, use profileManifest. Both build iteratively. Only the words "build permission granted" in the prompt of ARCHITECT open more cast builds. Do not retry.'
export const PLAN_BUILD_GATE = 'No verification build runs during PLAN phase (CAROL.md Build). Complete pre-plan review and execute code first. Do not retry.'
export const AUDIT_ONCE_GATE = 'The post-audit build already ran for this sprint (CAROL.md Roles). Start a new /audit only when ARCHITECT instructs it. Do not retry.'
export const AUDIT_CAP_GATE = 'At most 6 narrow Auditor slices run in one sprint (CAROL.md Roles). Do not retry.'
export const PLAN_AUDIT_CAP_GATE = 'At most 1 pre-plan Goldfish Auditor runs per /goplan (CAROL.md Roles). Present findings to ARCHITECT or lock the plan. Do not retry.'
export const AUDIT_SCOPE_GATE = 'Auditor scope is too broad (max 6 files per slice). Broad scopes hit the 10m timeout in agy and the 15m watchdog in Claude Code. Divide the audit into narrower slices of 6 files or fewer (CAROL.md Roles). Files in prompt:'
export const AUDIT_INSTRUCTION_GATE = 'CONDUCTOR cannot summon post-code Auditor before execution ends (CAROL.md Roles). It runs on /audit of ARCHITECT or under explicit no gate. The pre-plan Auditor runs once during /goplan, before the plan locks.'
export const CONTRACT_GATE = 'Before a question to ARCHITECT, do each read that can answer it (CAROL.md Ground of Truth: "Ask only what no read can answer"). Then filter each option against CONTRACT in your context: MANIFESTO.md, CODING.md and NAMES.md. Do not read them again: read a document from ~/.carol/ only when your context does not hold it. Delete each option that breaks CONTRACT: a revert to a past state, a patch that violates CONTRACT, and a question about a name (NAMES.md Rule -1). One option remains: execute it, because it is not a question. No option remains: research until one compliant solution exists. Ask only what no read answers. When the question holds options, ask only when two or more compliant options remain.'
export const QUESTION_STOP_GATE = 'Your turn ends with a question or an offer to ARCHITECT. ' + CONTRACT_GATE + ' When CONTRACT or a read gives the answer, do the work now, in this turn. A question that remains goes into the question tool.'
export const QUESTION_SOURCE_GATE = 'This question names no source (conductor.md No Disposition Requests: "No quote, no question"). Quote the line of CONTRACT or PROJECT DECISIONS that does not cover the case, with its file name. When that line answers the question, execute it. Do not ask.'
export const SPRINT_LOG_GATE = 'The sprint entry holds open items, so the sprint is not finished (CAROL.md Documentation). Resolve each item now. Then write "None — sprint fully closed, nothing open." under State for Continuation. Do not delete, reword or move an item to pass this gate. A fact that needs no work goes under Problems Solved. Only ARCHITECT defers an item: it then has its DEBT ID under Debts Deferred. Open items:'
export const PLAN_CONTRACT_GATE = 'Before you present or write a plan, validate 100% adherence to Design by Contract against CONTRACT in your context: MANIFESTO.md, CODING.md and NAMES.md. Do not read them again: read a document from ~/.carol/ only when your context does not hold it. Correct each step that breaks a clause. Then present or write the plan.'
export const CONTRACT_LOAD_GATE = 'CONTRACT is not in the context of this session. Read these documents in ~/.carol/ in full, one time, with the read tool or saw page --no-limit:'
export const STEP_GATE = 'No gate until /log: this run ends at the sprint log. A text-only end of turn is a report, not the endpoint. Per CAROL.md Step Gate, a stop before the log is evidence that CONTRACT was not applied at that point. Check the stop against CONTRACT in your context: MANIFESTO.md, CODING.md and NAMES.md. Do not read them again. Then read the implicated code at file:line. Correct course with the CONTRACT clause that covers it, and do the next step. Stop only for the closed stop set in CAROL.md Step Gate. If a subagent is still running, end the turn and wait for it.'
export const BRIEF_READ_GATE = 'Read each file of the last Engineer brief before the next delegation or verification build (conductor.md Design by Contract Filter: "Read every file in the brief at the reported lines"). Files to read:'
export const SLICE_PRESET_GATE = 'Multi-slice extraction uses preset "housekeeper-fast" (reasoning: false), not "housekeeper" (housekeeper skill). Reasoning spends the output limit of each slice, and one failed slice fails the whole call.'
export const QUERY_BREADTH_GATE = 'Keep each Housekeeper query to one narrow concern (16 words or fewer, 120 characters or fewer, no multi-item lists). Split broad discovery into sequential single-concern calls. Be patient; accuracy is non-negotiable (housekeeper skill).'
export const PLAN_DISCOVERY_GATE = 'Run Housekeeper discovery (caroline --mcp) and let it succeed before writing PLAN-*.md. A timeout requires narrowing the query and looping, never bypassing discovery (housekeeper skill).'
export const PLAN_INVENTORY_GATE = 'The Framework Inventory of this PLAN does not pass (inventory-protocol skill, Layer 6 and Layer 1). Each Absence row names the nearest existing type at file:line, and gives the reason why no extension is possible: a quoted CONTRACT clause or code at file:line. When no such reason exists, write a Layer 5 Extend / Extract row. Cite the header file:line or the compound XML, never modules.md or index.md. Correct these points, then write the PLAN again:'
export const PLAN_AUDIT_PROMPT_GATE = 'The pre-plan Auditor searches for itself (conductor.md, Pre-plan @Auditor prompt). Quote the words of ARCHITECT in double quotes. Give the PLAN path and the RFC path. Name no source file outside a quote. Correct these points:'
export const PLAN_SEARCH_GATE = 'Search before you open the PLAN (auditor.md, Pre-Plan Goldfish Review, check 2). List each need from the words of ARCHITECT and the RFC. Run one Housekeeper query (caroline run with query) for each need, and one ling query. The PLAN opens after the first query succeeds.'
export const PLAN_VERDICT_GATE = 'The brief gives no verdict for the Inventory rows (auditor.md, Pre-Plan Goldfish Review, check 2). List each PLAN Inventory row under Inventory as confirmed, wrong or unchecked, with your own file:line. Then send the complete BRIEF again.'
export const SUBAGENT_REUSE_GATE = 'Reuse the live subagent to keep the prompt cache warm (CAROL.md Subagent Reuse). Message the idle session with send_message (agy), SendMessage (Claude Code), or subagent sessionID (OpenCode). Live idle session:'
export const SUBAGENT_CAP_GATE = 'Run at most 3 live subagents at once, and at most 3 per role (CAROL.md Subagent Reuse). Reuse or finish a live subagent before you spawn another.'
export const SUBAGENT_MODEL_GATE = 'Pass the model tier from the agent definition, or omit Model to inherit it (CAROL.md Subagent Model). Expected tier:'
export const SKIPPED_READ_GATE = 'Your reply names a read that you did not do (CAROL.md Ground of Truth: "Unknown → say so, then research"). Do that read now. Then answer with its file:line.'
export const GIT_SHELL_GATE = 'Run all git commands through Housekeeper (caroline --mcp), never in the shell (CAROL.md Git). Use evidenceCommand (git-status, git-log, git-show, git-diff) for read-only git, or lane "git" for git operations. Do not retry.'
export const GIT_WRITE_GATE = "This git operation needs ARCHITECT's explicit instruction (CAROL.md Git). No prompt of ARCHITECT in this session names a git action, or this call comes from a specialist subagent. Do not retry. Report what you need."

export function getSprintEvents(sprint, sprintLogMs) {
  return sprint.logMs === sprintLogMs ? sprint.events : []
}

export function getSprintWith(sprint, sprintLogMs, event) {
  return { logMs: sprintLogMs, events: [...getSprintEvents(sprint, sprintLogMs), event] }
}

export function getSprintWithout(sprint, sprintLogMs, event) {
  return { logMs: sprintLogMs, events: getSprintEvents(sprint, sprintLogMs).filter((item) => item !== event) }
}

export function getSprintWithoutLast(sprint, sprintLogMs, event) {
  const events = getSprintEvents(sprint, sprintLogMs)
  const index = events.lastIndexOf(event)
  if (index === -1) return { logMs: sprintLogMs, events }
  return { logMs: sprintLogMs, events: [...events.slice(0, index), ...events.slice(index + 1)] }
}

function isBuildSlotOpen(events) {
  const firstAudit = events.indexOf(AUDIT_EVENT)
  return !events.slice(firstAudit + 1).includes(BUILD_EVENT)
}

export function isVerificationBuild(input, manifestText) {
  const steps = (input.slices ?? []).flatMap((slice) => slice.steps ?? [])
  return steps.some((step) => step.tool === CAST_TOOL) || MANIFEST_CAST_PATTERN.test(manifestText)
}

export function isSlotBuild(input, manifestText, isBuildGranted) {
  return isVerificationBuild(input, manifestText) && !isBuildGranted
}

export function isGitWrite(input, manifestText) {
  return input?.lane === GIT_LANE || MANIFEST_GIT_PATTERN.test(manifestText)
}

export function isGitEvidence(input) {
  return EVIDENCE_GIT_COMMANDS.has(input?.evidenceCommand)
}

export function getShellGitDenial(command) {
  return GIT_COMMAND_PATTERN.test(String(command ?? '')) ? GIT_SHELL_GATE : undefined
}

export function getGitCallDenial({ input, manifestText, isGitInstructed, isSubagent, isMachinistSession }) {
  if (isGitEvidence(input)) return isSubagent ? GIT_WRITE_GATE : undefined
  if (!isGitWrite(input, manifestText)) return undefined
  if (isSubagent) return GIT_WRITE_GATE
  if (isMachinistSession || isGitInstructed) return undefined
  return GIT_WRITE_GATE
}

export function isPlanWrite(runArguments, directory) {
  const list = Array.isArray(runArguments) ? runArguments.map(String) : []
  if (list[0] !== 'write') return false
  return list.slice(1).some((arg) => !OPTION_PATTERN.test(arg) && PLAN_WRITE_PATTERN.test(getAbsolutePath(directory, arg)))
}

function getTableRows(text) {
  return text.split(/\r?\n/)
    .filter((line) => TABLE_ROW_PATTERN.test(line) && !TABLE_RULE_PATTERN.test(line))
    .map((line) => line.replace(TABLE_EDGE_PATTERN, '').split(TABLE_CELL_SEPARATOR).map((cell) => cell.trim()))
}

function getAbsenceFailures(section) {
  const [header = [], ...rows] = getTableRows(section)
  const nearest = header.indexOf(NEAREST_TYPE_COLUMN)
  const reason = header.indexOf(NO_EXTENSION_COLUMN)
  if (nearest === -1 || reason === -1) return ['The Absence table needs the columns "' + NEAREST_TYPE_COLUMN + '" and "' + NO_EXTENSION_COLUMN + '".']
  const isProven = (row) => NO_TYPE_PATTERN.test(row[nearest] ?? '') || (LOCATION_PATTERN.test(row[nearest] ?? '') && REASON_PATTERN.test(row[reason] ?? ''))
  return rows.filter((row) => !isProven(row)).map((row) => 'Absence row with no nearest type or no cited reason: ' + row.join(' | '))
}

export function getInventoryFailures(text) {
  const inventory = text.match(INVENTORY_SECTION_PATTERN)?.[0]
  if (inventory === undefined) return ['The PLAN has no "## Framework Inventory" section.']
  const manifestRows = getTableRows(inventory).map((row) => row.join(' | ')).filter((row) => MANIFEST_CITATION_PATTERN.test(row)).map((row) => 'Row that cites a framework manifest: ' + row)
  const absence = inventory.match(ABSENCE_SECTION_PATTERN)?.[0]
  return [...manifestRows, ...(absence === undefined ? ['The Framework Inventory has no "### 6. Absence" table.'] : getAbsenceFailures(absence))]
}

function getPlanInventoryDenial(runArguments, stdin) {
  const failures = runArguments.includes(APPEND_OPTION) ? [] : getInventoryFailures(String(stdin ?? ''))
  return failures.length === 0 ? undefined : PLAN_INVENTORY_GATE + '\n' + failures.join('\n')
}

function getPathArguments(options) {
  return options
    .filter((argument) => !OPTION_PATTERN.test(argument))
    .map((argument) => argument.split(EXCERPT_LITERAL_SEPARATOR)[0].replace(LINE_RANGE_PATTERN, ''))
}

export function getRunTargets(runArguments, directory) {
  return getPathArguments(runArguments.map(String).slice(1)).map((target) => getAbsolutePath(directory, target))
}

export function getPlanReadDenial({ targets, isAuditor, isPlanAuditPending, isDiscoverySurface, isSearchReady }) {
  const isSearchDue = isAuditor && isPlanAuditPending && isDiscoverySurface && !isSearchReady
  return isSearchDue && targets.some((target) => PLAN_WRITE_PATTERN.test(target)) ? PLAN_SEARCH_GATE : undefined
}

export function getPlanVerdictBlock({ lastAssistantMessage, isAuditor, isPlanAuditPending, isStopHookActive }) {
  return isAuditor && isPlanAuditPending && !isStopHookActive && !VERDICT_PATTERN.test(lastAssistantMessage) ? PLAN_VERDICT_GATE : undefined
}

export function getSliceBatchDenial(input) {
  if (!Array.isArray(input?.slices)) return undefined
  if (input.slices.length > 1 && input.preset === REASONING_PRESET) return SLICE_PRESET_GATE
  return undefined
}

export function getQueryBreadthDenial(input) {
  if (typeof input?.query !== 'string') return undefined
  const query = input.query.trim()
  if (query === '') return undefined
  const words = query.split(/\s+/).length
  const commas = (query.match(/,/g) ?? []).length
  if (words > MAX_QUERY_WORDS || query.length > MAX_QUERY_CHARS || commas > MAX_QUERY_COMMAS || MULTI_CONCERN_PATTERN.test(query)) {
    return QUERY_BREADTH_GATE
  }
  return undefined
}

export function isQueryCall(input) {
  return typeof input?.query === 'string' && input.query.trim() !== ''
}

export function isDiscoveryCall(input, manifestText) {
  if (isQueryCall(input)) return true
  return Array.isArray(input?.slices) && input.slices.length > 0 && !isVerificationBuild(input, manifestText)
}

export function getContractPageDocuments(runArguments, directory) {
  const [verb, ...rest] = runArguments.map(String)
  const isFullPage = verb === PAGE_VERB && rest.includes(PAGE_NO_LIMIT_OPTION) && !rest.some((argument) => PAGE_RANGE_PATTERN.test(argument))
  if (!isFullPage) return []
  return rest
    .filter((argument) => !OPTION_PATTERN.test(argument))
    .map((argument) => getAbsolutePath(directory, argument).match(CONTRACT_DOCUMENT_PATTERN)?.[1])
    .filter((document) => document !== undefined)
}

const REMINDER_ROLE_RULES = {
  CONDUCTOR: [
    'A stop before the endpoint is evidence that CONTRACT was not applied at that point. It is not a decision point.',
    "The stop set is closed: ARCHITECT's /stop, two rulings that cannot both hold after the re-read, or a scope change.",
    'A name never stops a locked plan.',
    'CONDUCTOR is read-only for code. @Engineer implements. Pending work goes to the correct subagent at once.',
    'CONDUCTOR performs surgical discovery directly (ling + Doxygen XML + saw).',
    "Post-code @Auditor runs only on ARCHITECT's /audit command, or under explicit no gate.",
    'Before the plan locks, discuss undecided design points one at a time.',
    'Test, build, verify and operate procedures only when ARCHITECT asks.',
    'Writing comments pre-audit is strictly PROHIBITED.',
    'A build never validates code.',
    'No identifier latitude in delegation.',
    "Deferral is ARCHITECT's word only.",
    'Never log a sprint that has an open item. Resolve the item first.',
  ],
  ORACLE: [
    'Read the codebase. Never modify it.',
    'Claims rest on observed evidence: file:line, doc quote, compiler output, runtime signal, spec citation.',
    'Training priors, "usually," and "best practice" are not evidence.',
  ],
  MACHINIST: [
    'MACHINIST never delegates to Engineer and never touches project source code.',
    'All git runs through Housekeeper (caroline --mcp).',
    'Portability is verified against the actual scripts, never assumed.',
    'A diagnosis ends at a cause, cited at file:line or log line, and a fix or options.',
  ],
}
const REMINDER_PROTOCOL_RULES = [
  'Ask only what no read can answer.',
  'Lead with the answer.',
  'Address the user as ARCHITECT.',
]
const REMINDER_CONTRACT_RULES = [
  'No bail-out guards. Preconditions use an assert. Result returns are correct and preferred.',
  'Use not, and, or. Never !, &&, ||.',
  'Use brace initialization. Use .at() where the container provides it.',
  'No fake-carrier structs. No shadow state.',
  'apply takes a callable; a write is set.',
  'Use the framework API fully.',
  'Every defensive guard must name its specific threat.',
]
const REMINDER_RULE_SEPARATOR = '\n- '

function getRoleReminder(role) {
  const upperRole = role.toUpperCase()
  const header = 'CAROL reminder: you are ' + upperRole + '. Apply these rules, CAROL.md, your role definition and CONTRACT from memory. Never read them from disk. Correct course now. Then continue the task.'
  return [header, ...(REMINDER_ROLE_RULES[upperRole] ?? []), ...REMINDER_PROTOCOL_RULES, ...REMINDER_CONTRACT_RULES].join(REMINDER_RULE_SEPARATOR)
}

export function getReminder(role, count, interval) {
  return count > 0 && count % interval === 0 ? getRoleReminder(role) : undefined
}

export function getCommandReminder(role, prompt) {
  return HEY_COMMAND_PATTERN.test(prompt) ? getRoleReminder(role) : undefined
}

export function getContractLoadDenial(contractReads, gate) {
  const missing = CONTRACT_DOCUMENTS.filter((doc) => !contractReads.includes(doc)).map((doc) => doc + '.md')
  return missing.length === 0 ? undefined : CONTRACT_LOAD_GATE + ' ' + missing.join(', ') + '. ' + gate
}

export function getPlanContractDenial(isContractChecked) {
  return isContractChecked ? undefined : PLAN_CONTRACT_GATE
}

export function getPlanStopBlock({ isConductorSession, isPlanContractPending, isStopHookActive }) {
  return isConductorSession && isPlanContractPending && !isStopHookActive ? PLAN_CONTRACT_GATE : undefined
}

export function getPlanWriteDenial({ runArguments, directory, stdin, isConductorSession, isDiscoverySurface, isDiscoveryReady, isContractChecked }) {
  if (!isConductorSession || !isPlanWrite(runArguments, directory)) return undefined
  const contractDenial = getPlanContractDenial(isContractChecked)
  if (contractDenial !== undefined) return contractDenial
  if (!isDiscoverySurface) return undefined
  return isDiscoveryReady ? getPlanInventoryDenial(runArguments, stdin) : PLAN_DISCOVERY_GATE
}

export function getBuildDenial({ input, manifestText, events, isConductorSession, isBuildGranted, isPlanAuditPending = false, unreadBriefPaths = [] }) {
  const sliceDenial = getSliceBatchDenial(input)
  if (sliceDenial !== undefined) return sliceDenial
  const queryDenial = getQueryBreadthDenial(input)
  if (queryDenial !== undefined) return queryDenial
  if (!isConductorSession || !isVerificationBuild(input, manifestText) || isBuildGranted) return undefined
  const briefDenial = getBriefReadDenial(unreadBriefPaths)
  if (briefDenial !== undefined) return briefDenial
  if (isPlanAuditPending) return PLAN_BUILD_GATE
  return isBuildSlotOpen(events) ? undefined : BUILD_SLOT_GATE
}

export function getAuditScopeFiles(prompt) {
  if (typeof prompt !== 'string' || prompt.trim() === '') return []
  const tokens = prompt
    .split(BRIEF_SEPARATOR_PATTERN)
    .map((token) => token.replace(TRAILING_MARK_PATTERN, '').replace(LINE_RANGE_PATTERN, ''))
  const files = tokens.filter((token) => {
    if (URL_PATTERN.test(token) || !AUDIT_FILE_EXTENSION_PATTERN.test(token)) return false
    const base = token.split(/[/\\]/).at(-1) ?? token
    return !AUDIT_META_FILE_PATTERN.test(base)
  })
  return [...new Set(files)]
}

function getPlanAuditPromptDenial(prompt) {
  const text = String(prompt ?? '')
  const unquoted = text.replace(ARCHITECT_QUOTE_PATTERN, ' ')
  const isPlanNamed = text.split(BRIEF_SEPARATOR_PATTERN).some((token) => PLAN_WRITE_PATTERN.test(token.replace(TRAILING_MARK_PATTERN, '')))
  const files = getAuditScopeFiles(unquoted).filter((file) => !PLAN_WRITE_PATTERN.test(file))
  const failures = [
    ...(unquoted === text ? ['The prompt quotes no words of ARCHITECT.'] : []),
    ...(isPlanNamed ? [] : ['The prompt gives no PLAN path.']),
    ...(files.length === 0 ? [] : ['The prompt names source files: ' + files.join(', ')]),
  ]
  return failures.length === 0 ? undefined : PLAN_AUDIT_PROMPT_GATE + '\n' + failures.join('\n')
}

export function getAuditScopeDenial(prompt, isPlanAuditPending = false) {
  if (isPlanAuditPending) return getPlanAuditPromptDenial(prompt)
  const files = getAuditScopeFiles(prompt)
  if (files.length <= MAX_AUDIT_FILES_PER_SLICE) return undefined
  return AUDIT_SCOPE_GATE + ' ' + files.length + ' (' + files.join(', ') + ')'
}

export function getAuditDenial({ events, isNoGateArmed, isAuditInstructed, isPlanAuditPending = false }) {
  if (isPlanAuditPending) {
    return events.includes(PLAN_AUDIT_EVENT) ? PLAN_AUDIT_CAP_GATE : undefined
  }
  if (!isAuditInstructed && !isNoGateArmed) return AUDIT_INSTRUCTION_GATE
  const firstAudit = events.indexOf(AUDIT_EVENT)
  if (firstAudit !== -1 && events.slice(firstAudit + 1).includes(BUILD_EVENT)) return AUDIT_ONCE_GATE
  const auditCount = events.filter((event) => event === AUDIT_EVENT).length
  if (auditCount >= MAX_AUDIT_SLICES_PER_SPRINT) return AUDIT_CAP_GATE
  return undefined
}

export function getAbsolutePath(directory, target) {
  return ABSOLUTE_PATTERN.test(target) ? target : directory + '/' + target
}

export function getBriefPaths(text) {
  const files = text.match(BRIEF_FILES_PATTERN)?.[1] ?? text
  const tokens = files.split(BRIEF_SEPARATOR_PATTERN).map((token) => token.replace(TRAILING_MARK_PATTERN, '').replace(LINE_RANGE_PATTERN, ''))
  return [...new Set(tokens.filter((token) => FILE_PATH_PATTERN.test(token)))]
}

export function getReadPaths(runArguments) {
  const [verb, ...rest] = runArguments.map(String)
  if (!READ_VERBS.has(verb)) return []
  return getPathArguments(rest)
}

export function getBriefReadDenial(unreadPaths) {
  return unreadPaths.length === 0 ? undefined : BRIEF_READ_GATE + ' ' + unreadPaths.join(', ')
}

export function getSubagentReuseDenial({ role, liveSubagents, isResume }) {
  if (isResume) return undefined
  const normalized = String(role ?? '').toLowerCase()
  if (!REUSABLE_ROLES.has(normalized)) return undefined
  const active = Array.isArray(liveSubagents) ? liveSubagents : []
  const busy = active.filter((entry) => entry.busy)
  if (busy.length >= MAX_LIVE_SUBAGENTS) return SUBAGENT_CAP_GATE
  const sameRole = active.filter((entry) => entry.role === normalized)
  if (sameRole.filter((entry) => entry.busy).length >= MAX_LIVE_SUBAGENTS) return SUBAGENT_CAP_GATE
  const idle = sameRole.find((entry) => !entry.busy)
  return idle === undefined ? undefined : SUBAGENT_REUSE_GATE + ' ' + idle.id
}

export function getSubagentModelDenial(expectedModel, passedModel) {
  if (expectedModel === undefined || passedModel === '' || passedModel === expectedModel) return undefined
  return SUBAGENT_MODEL_GATE + ' ' + expectedModel
}

export function getSkippedReadBlock({ lastAssistantMessage, isStopHookActive }) {
  return !isStopHookActive && SKIPPED_READ_PATTERN.test(lastAssistantMessage) ? SKIPPED_READ_GATE : undefined
}

export function getQuestionStopBlock({ lastAssistantMessage, isConductorSession, isNoGateArmed, isStopHookActive }) {
  if (!isConductorSession || isStopHookActive) return undefined
  if (!STOP_QUESTION_PATTERN.test(lastAssistantMessage.replace(QUOTED_TEXT_PATTERN, ''))) return undefined
  return isNoGateArmed ? STEP_GATE : QUESTION_STOP_GATE
}

export function getQuestionSourceDenial({ questions, isConductorSession }) {
  return isConductorSession && !QUESTION_SOURCE_PATTERN.test(JSON.stringify(questions ?? '')) ? QUESTION_SOURCE_GATE : undefined
}

function isSprintLog(directory, target) {
  return SPRINT_LOG_PATTERN.test(getAbsolutePath(directory, String(target ?? '')))
}

function getPatchText(stdin, directory) {
  try {
    return JSON.parse(stdin).filter((edit) => isSprintLog(directory, edit.file)).map((edit) => String(edit.text ?? '')).join('\n')
  } catch {}
  return ''
}

function getSprintLogText(runArguments, directory, stdin) {
  const [verb, ...rest] = Array.isArray(runArguments) ? runArguments.map(String) : []
  if (verb === PATCH_VERB) return getPatchText(stdin, directory)
  const isLogWrite = [WRITE_VERB, LINES_VERB].includes(verb) && rest.some((argument) => isSprintLog(directory, argument))
  return isLogWrite ? [...rest, stdin].join('\n') : ''
}

export function getOpenItems(text) {
  const entry = extractLatestSprintEntry(text) ?? text
  if (HANDOFF_ENTRY_PATTERN.test(entry)) return []
  let section = ''
  return entry.split(/\r?\n/).filter((line) => {
    const heading = line.match(SECTION_PATTERN)?.[1]
    section = heading ?? section
    if (heading !== undefined || BLANK_LINE_PATTERN.test(line)) return false
    return UNCHECKED_ITEM_PATTERN.test(line) || OPEN_ITEM_SECTIONS.get(section)?.(line) === true
  }).map((line) => line.trim())
}

export function getSprintLogDenial({ runArguments, directory, stdin, isConductorSession }) {
  if (!isConductorSession) return undefined
  const openItems = getOpenItems(getSprintLogText(runArguments, directory, String(stdin ?? '')))
  return openItems.length === 0 ? undefined : SPRINT_LOG_GATE + '\n' + openItems.join('\n')
}
