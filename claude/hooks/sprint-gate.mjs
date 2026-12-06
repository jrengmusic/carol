const CAST_TOOL = 'cast'
const MAX_EXTRACTION_SLICES = 6
const REASONING_PRESET = 'housekeeper'
const MAX_LIVE_SUBAGENTS = 3
const REUSABLE_ROLES = new Set(['engineer', 'librarian'])
const READ_VERBS = new Set(['page', 'excerpt'])
const OPTION_PATTERN = /^-/
const EXCERPT_LITERAL_SEPARATOR = ' ~ '
const LINE_RANGE_PATTERN = /:\d+(?:-\d+)?$/
const BRIEF_FILES_PATTERN = /-\s*Files:([\s\S]*?)(?=\n-\s*[A-Z][A-Za-z ]*:|$)/
const BRIEF_SEPARATOR_PATTERN = /[\s`'"()[\],]+/
const TRAILING_MARK_PATTERN = /[.:;]+$/
const FILE_PATH_PATTERN = /\.[A-Za-z0-9]+$/
const ABSOLUTE_PATTERN = /^(?:[\\/]|[A-Za-z]:)/
const MANIFEST_CAST_PATTERN = /^\|[^|\n]*\|\s*cast\s*\|/m

export const AUDIT_EVENT = 'audit'
export const BUILD_EVENT = 'build'
export const ENDPOINT_EVENT = 'endpoint'
export const REPORT_EVENT = 'report'
export const EMPTY_SPRINT = { logMs: 0, events: [] }

export const BUILD_GRANT_PATTERN = /build permission granted/i
export const STOP_COMMAND_PATTERN = /^\s*\/stop(?:\s|$)/i
export const AUDIT_COMMAND_PATTERN = /^\s*\/audit(?:\s|$)/i
export const GOBUILD_COMMAND_PATTERN = /^\s*\/gobuild(?:\s|$)/i
export const LOG_COMMAND_PATTERN = /^\s*\/log(?:\s|$)/i
export const ANSWER_SHAPE_PATTERN = /\b(?:worth noting|caveats?|to be fair|in fairness|keep in mind|bear in mind|it should be noted|out(?:side)? (?:of )?(?:this |the )?(?:pass|scope|sprint(?:'s|’s)? scope)|separate issue|(?:because|since) you (?:asked|told|said|stopped|granted|approved|instructed|directed)|and you stopped|you directed it|permission was granted)\b/i

export const BUILD_SLOT_GATE = 'A verification build has exactly two points in a sprint: one before the Auditor spawn and one after it (CAROL.md Build). The build for this point is already used. A build never validates code: validate each step by your own read of the files against CONTRACT and the PLAN. Do not retry.'
export const BUILD_GRANT_GATE = "This build needs ARCHITECT's grant. Run /gobuild or include \"build permission granted\" to unblock builds until /stop or /log (CAROL.md Build). Do not retry. Continue the work that needs no build."
export const AUDIT_ONCE_GATE = 'The Auditor runs once for each sprint, and this sprint already had its audit (CAROL.md Roles). Each step is validated by your own read against CONTRACT and the PLAN. Resolve the findings you hold. Do not retry.'
export const AUDIT_RUNTIME_GATE = "The audit comes after ARCHITECT's runtime verification (CAROL.md Step Gate). Finish every code step, validate each one by your own read, and end the turn with the line: Implementation complete. Waiting for ARCHITECT runtime report. The Auditor runs after ARCHITECT's report. Only explicit `no gate` runs the audit with no runtime verification."
export const BRIEF_READ_GATE = 'Read each file of the last Engineer brief before the next delegation (conductor.md Design by Contract Filter: "Read every file in the brief at the reported lines"). Files to read:'
export const SLICE_BATCH_GATE = 'A caroline slices call accepts at most 6 slices to stay under the 180s MCP timeout (housekeeper skill). Split the scope into sequential 4-5 slice batches.'
export const SLICE_PRESET_GATE = 'Multi-slice extraction uses preset "housekeeper-fast" (reasoning: false), not "housekeeper" (housekeeper skill). Reasoning on multiple slices hits the 180s MCP timeout.'
export const ANSWER_SHAPE_DIRECTIVE = "Rewrite the answer. State the agent's own failure first, as a fact with its file:line or its transcript line. Delete each sentence that puts the cause on ARCHITECT: ARCHITECT's words are direction, never the cause of a failure. Delete each caveat, each limit, and each scope remark. A limit that blocks the instruction is one fact with its citation."
export const SUBAGENT_REUSE_GATE = 'Reuse the live subagent to keep the prompt cache warm (CAROL.md Subagent Reuse). Message the idle session with send_message (agy), SendMessage (Claude Code), or subagent sessionID (OpenCode). Live idle session:'
export const SUBAGENT_CAP_GATE = 'Run at most 3 live subagents at once, and at most 3 per role (CAROL.md Subagent Reuse). Reuse or finish a live subagent before you spawn another.'
export const SUBAGENT_MODEL_GATE = 'Pass the model tier from the agent definition, or omit Model to inherit it (CAROL.md Subagent Model). Expected tier:'

export function getSprintEvents(sprint, sprintLogMs) {
  return sprint.logMs === sprintLogMs ? sprint.events : []
}

export function getSprintWith(sprint, sprintLogMs, event) {
  return { logMs: sprintLogMs, events: [...getSprintEvents(sprint, sprintLogMs), event] }
}

export function isRuntimeReportPending(events) {
  return events.lastIndexOf(ENDPOINT_EVENT) > events.lastIndexOf(REPORT_EVENT)
}

function isRuntimeReported(events) {
  return events.lastIndexOf(REPORT_EVENT) > events.lastIndexOf(ENDPOINT_EVENT)
}

function isBuildSlotOpen(events) {
  return !events.slice(events.lastIndexOf(AUDIT_EVENT) + 1).includes(BUILD_EVENT)
}

export function isVerificationBuild(input, manifestText) {
  const steps = (input.slices ?? []).flatMap((slice) => slice.steps ?? [])
  return steps.some((step) => step.tool === CAST_TOOL) || MANIFEST_CAST_PATTERN.test(manifestText)
}

export function getSliceBatchDenial(input) {
  if (!Array.isArray(input?.slices)) return undefined
  if (input.slices.length > MAX_EXTRACTION_SLICES) return SLICE_BATCH_GATE
  if (input.slices.length > 1 && input.preset === REASONING_PRESET) return SLICE_PRESET_GATE
  return undefined
}

export function getBuildDenial({ input, manifestText, events, isBuildGranted, isConductorSession }) {
  const sliceDenial = getSliceBatchDenial(input)
  if (sliceDenial !== undefined) return sliceDenial
  const isDebugBuild = input.traceBuildFlag !== undefined
  const isVerification = isVerificationBuild(input, manifestText)
  if (isDebugBuild || (isVerification && !isConductorSession)) return isBuildGranted ? undefined : BUILD_GRANT_GATE
  if (isVerification) return isBuildGranted || isBuildSlotOpen(events) ? undefined : BUILD_SLOT_GATE
  return undefined
}

export function getNextBuildGrant(isCurrentlyGranted, text) {
  if (STOP_COMMAND_PATTERN.test(text) || LOG_COMMAND_PATTERN.test(text)) return false
  if (GOBUILD_COMMAND_PATTERN.test(text) || BUILD_GRANT_PATTERN.test(text)) return true
  return isCurrentlyGranted
}

export function getAuditDenial({ events, isNoGateArmed, isAuditInstructed }) {
  if (isAuditInstructed) return undefined
  if (events.includes(AUDIT_EVENT)) return AUDIT_ONCE_GATE
  return isNoGateArmed || isRuntimeReported(events) ? undefined : AUDIT_RUNTIME_GATE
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
  return rest.filter((argument) => !OPTION_PATTERN.test(argument)).map((argument) => argument.split(EXCERPT_LITERAL_SEPARATOR)[0].replace(LINE_RANGE_PATTERN, ''))
}

export function getBriefReadDenial(unreadPaths) {
  return unreadPaths.length === 0 ? undefined : BRIEF_READ_GATE + ' ' + unreadPaths.join(', ')
}

export function getSubagentReuseDenial({ role, liveSubagents, isResume }) {
  if (isResume) return undefined
  const normalized = String(role ?? '').toLowerCase()
  if (!REUSABLE_ROLES.has(normalized)) return undefined
  const active = Array.isArray(liveSubagents) ? liveSubagents : []
  if (active.length >= MAX_LIVE_SUBAGENTS) return SUBAGENT_CAP_GATE
  const sameRole = active.filter((entry) => entry.role === normalized)
  if (sameRole.length >= MAX_LIVE_SUBAGENTS) return SUBAGENT_CAP_GATE
  const idle = sameRole.find((entry) => !entry.busy)
  return idle === undefined ? undefined : SUBAGENT_REUSE_GATE + ' ' + idle.id
}

export function getSubagentModelDenial(expectedModel, passedModel) {
  if (expectedModel === undefined || passedModel === '' || passedModel === expectedModel) return undefined
  return SUBAGENT_MODEL_GATE + ' ' + expectedModel
}
