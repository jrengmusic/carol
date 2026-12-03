const SESSION_TOOLS = ['sed', 'gsed', 'awk', 'gawk', 'mawk', 'nawk', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack', 'jq', 'cat', 'bat', 'head', 'tail', 'cut', 'wc', 'sort', 'diff', 'saw']
const SCRIPT_TOOLS = ['python', 'python3', 'lua', 'luajit']
const SUBAGENT_TOOLS = [...SESSION_TOOLS, ...SCRIPT_TOOLS, 'perl', 'ruby', 'node']

const COMMAND_START = '(?:^|[;&|\\n(`{]|-exec(?:dir)?\\s|(?:^|[\\s;])(?:if|then|elif|else|do|while|until|!)\\s)\\s*'
const XARGS = 'xargs(?:\\s+-\\S+(?:\\s+(?:\\d+|\\{\\}))?)*'
const COMMAND_PREFIX = '(?:(?:\\w+=\\S*|sudo|exec|time|nohup|nice|command|builtin|env|timeout\\s+\\S+|' + XARGS + ')\\s+)*'
const COMMAND_HEAD = COMMAND_START + COMMAND_PREFIX + '(?:\\S*/)?'
const COMMAND_END = '(?=[\\s;&|)`}]|$)'
const PERL_IN_PLACE_PATTERN = new RegExp(COMMAND_HEAD + 'perl\\s+(?:[^|;&]*\\s)?-[A-Za-z0-9]*i[A-Za-z.]*(?:[\\s=]|$)')
const PERL_STREAM_PATTERN = new RegExp(COMMAND_HEAD + 'perl\\s+(?:[^|;&]*\\s)?-[A-Za-z0-9]*[np][A-Za-z0-9.]*(?:[\\s=]|$)')
const PYTHON_COMMAND_PATTERN = new RegExp(COMMAND_HEAD + 'python3?\\s+(?:[^|;&]*\\s)?-c(?:\\s|$)')
const NODE_EVAL_PATTERN = new RegExp(COMMAND_HEAD + 'node\\s+(?:[^|;&]*\\s)?(?:-e|--eval|-p|--print)(?:\\s|$)')
const STREAM_PATTERNS = [['perl', PERL_IN_PLACE_PATTERN], ['perl', PERL_STREAM_PATTERN], ['python', PYTHON_COMMAND_PATTERN], ['node', NODE_EVAL_PATTERN]]
const TAIL_FOLLOW_PATTERN = /\btail\s+(?:[^|;&\n]*\s)?(?:-[A-Za-z0-9]*[fF][A-Za-z0-9]*|--follow\S*)(?=\s|$)/g
const NESTED_SHELL_PATTERN = new RegExp(COMMAND_HEAD + '(?:bash|sh|zsh|dash)(?:\\s+(?:-\\w*[cs]\\b|<<)|\\s*(?:$|[;&|\\n]))')
const TEE_PATTERN = new RegExp(COMMAND_HEAD + 'tee\\s+([^;&|\\n]*)', 'g')
const REDIRECT_PATTERN = /(?<![-=<>])(?:\d|&)?>{1,2}\|?\s*(?![&(>])([^\s;&|()<>]+)/g
const HEREDOC_PATTERN = /<<-?\s*(["']?)([A-Za-z_]\w*)\1([^\n]*)\n(?:[\s\S]*?\n)?[ \t]*\2[ \t]*(?=\n|$)/g
const QUOTED_PATTERN = /'[^']*'|"(?:\\[\s\S]|[^"\\])*"|\\[\s\S]|(?<=^|\s)#[^\n]*/g
const REDIRECT_BEFORE_PATTERN = />\|?\s*$/
const SUBSTITUTION_PATTERN = /\$\(|`/
const ASSIGNMENT_PATTERN = /(?:^|[\s;&])([A-Za-z_]\w*)=(\$\(mktemp[^)]*\)|[^\s;&|]+)/g
const VARIABLE_PATTERN = /\$\{?([A-Za-z_]\w*)\}?/g
const DIRECTORY_PATTERN = /(?:^|[;&|\n(]\s*)cd\s+([^\s;&|)]+)/g
const TEMPORARY_PATTERN = /^(?:\/dev\/|\/(?:private\/)?tmp(?:\/|$)|\/(?:private\/)?var\/folders\/|\$\(mktemp|\$\{?(?:TMPDIR|TEMP|TMP)\b)|[\\/]scratchpad(?:[\\/]|$)|[\\/]AppData[\\/]Local[\\/]Temp(?:[\\/]|$)/
const ABSOLUTE_PATTERN = /^(?:[\\/~]|[A-Za-z]:)/

const APPLY_AGENT = 'engineer'
const DENIAL_EXIT = 2

const SAW_ROWS = [
  [['sed', 'gsed', 'Edit'], '["replace", "<find>", "<with>", "<path>"], then "--apply", "--expect", "<N>" (also ["lines", ...] and ["patch"])'],
  [['awk', 'gawk', 'mawk', 'nawk', 'cut'], '["fields", "<spec>", "<path>"]'],
  [['grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack'], '["find", "<pattern>", "<path>"] ("-r" for regex)'],
  [['jq'], '["json", "<filter>", "<file>"]'],
  [['cat', 'bat'], '["page", "<path>"]'],
  [['head'], '["page", "-r", ":<N>", "<path>"]'],
  [['tail'], '["page", "-r", "-<N>:", "<path>"]'],
  [['wc'], '["count", "<path>"]'],
  [['sort'], '["sort", "<path>"]'],
  [['diff'], '["diff", "<fileA>", "<fileB>"]'],
  [['write', 'Write'], '["write", "<path>", "--apply", "--expect", "1"], the text in stdin'],
  [['saw'], '["<verb>", ...] — CLI saw is denied; use the saw MCP tool exclusively'],
  [['python', 'lua', 'perl', 'ruby', 'node', 'bash'], '["find", "<pattern>", "<path>"], ["json", "<filter>", "<file>"], ["fields", "<spec>", "<path>"], ["page", "<path>"]'],
]
const SAW_CALLS = new Map(SAW_ROWS.flatMap(([tools, mcp]) => tools.map((tool) => [tool, mcp])))
export const APPLY_GATE = 'This subagent does not edit files. Only Engineer runs saw with --apply among specialist subagents (Housekeeper commits Doxygen and compliance patches through caroline --mcp). Report what must change.'
const USER_MODULES_INFO_PATTERN = /(?:^|[/\\=])user-modules-info\.md(?::\d+(?:-\d+)?)?$/
const USER_MODULES_INFO_VERBS = new Set(['read', 'find', 'excerpt', 'page', 'lines', 'count', 'json'])
export const USER_MODULES_INFO_GATE = 'Direct reads of user-modules-info.md are denied. Use Housekeeper (mcp__caroline__run with query, indexPath: user-modules-index.md, playbookPath: ~/.carol/playbook/jam.md) instead.'

function getPattern(tools) {
  return new RegExp(COMMAND_HEAD + '(' + tools.join('|') + ')' + COMMAND_END)
}

const SESSION_PATTERN = getPattern(SESSION_TOOLS)
const SUBAGENT_PATTERN = getPattern(SUBAGENT_TOOLS)
const SCRIPT_PATTERN = getPattern(SCRIPT_TOOLS)

export function getUnquoted(command) {
  const withoutHeredocs = command.replace(HEREDOC_PATTERN, '<<$2$3')
  return withoutHeredocs.replace(QUOTED_PATTERN, (quoted, offset, text) => {
    if (quoted.startsWith('#')) return ''
    if (quoted.startsWith('\\')) return quoted === '\\\n' ? ' ' : '_'
    if (REDIRECT_BEFORE_PATTERN.test(text.slice(0, offset))) return quoted.slice(1, -1).replace(/\s/g, '_')
    return quoted.startsWith('"') && SUBSTITUTION_PATTERN.test(quoted) ? quoted : '""'
  })
}

function getExpanded(text, assignments) {
  return text.replace(/^["']|["']$/g, '').replace(VARIABLE_PATTERN, (variable, name) => assignments.get(name) ?? variable)
}

export function isTemporaryPath(target) {
  return TEMPORARY_PATTERN.test(target)
}

function hasProjectRedirect(unquoted) {
  const assignments = new Map([...unquoted.matchAll(ASSIGNMENT_PATTERN)].map((match) => [match[1], match[2]]))
  const directory = getExpanded([...unquoted.matchAll(DIRECTORY_PATTERN)].at(-1)?.[1] ?? '', assignments)
  const redirects = [...unquoted.matchAll(REDIRECT_PATTERN)].map((match) => match[1])
  const tees = [...unquoted.matchAll(TEE_PATTERN)].flatMap((match) => match[1].split(/\s+/).filter((word) => word !== '' && !/^[-<>\d]/.test(word)))
  return [...redirects, ...tees]
    .map((target) => getExpanded(target, assignments))
    .some((target) => !isTemporaryPath(target) && (ABSOLUTE_PATTERN.test(target) || !isTemporaryPath(directory)))
}

export function isApplyAgent(agentType) {
  return String(agentType ?? '').toLowerCase() === APPLY_AGENT
}

function getDeniedTool(unquoted, isSubagent) {
  const masked = unquoted.replace(TAIL_FOLLOW_PATTERN, ' ')
  const stream = STREAM_PATTERNS.find(([, pattern]) => pattern.test(masked))
  if (stream !== undefined) return stream[0]
  return (isSubagent ? SUBAGENT_PATTERN : SESSION_PATTERN).exec(masked)?.[1]
}

export function getToolDenial(tool, mcpToolName) {
  const mcp = SAW_CALLS.get(tool)
  return tool + ' is denied (CAROL.md Destructive-Edit Discipline). Use saw MCP (' + mcpToolName + '): ' + mcp + '. Help: arguments ["<verb>", "--help"].'
}

export function getScriptDenial(mcpToolName) {
  return "A python or lua script needs ARCHITECT's approval (CAROL.md Destructive-Edit Discipline). " + getToolDenial('python', mcpToolName)
}

export function getShellDenial(command, isSubagent, canApply, mcpToolName) {
  const unquoted = getUnquoted(command)
  const tool = getDeniedTool(unquoted, isSubagent)
  if (tool !== undefined) return getToolDenial(tool, mcpToolName)
  if (isSubagent && NESTED_SHELL_PATTERN.test(unquoted)) return getToolDenial('bash', mcpToolName)
  if (hasProjectRedirect(unquoted)) return getToolDenial('write', mcpToolName)
  return undefined
}

export function isScriptRun(command) {
  return SCRIPT_PATTERN.test(getUnquoted(command))
}

export function getGuardedCommand(command, isSubagent) {
  const unquoted = getUnquoted(command).replace(TAIL_FOLLOW_PATTERN, ' ')
  const named = (isSubagent ? SUBAGENT_TOOLS : SESSION_TOOLS).filter((tool) => new RegExp('\\b' + tool + '\\b').test(unquoted))
  const functions = named.map((tool) => 'function ' + tool + " { echo 'CAROL: " + tool + " is denied, use the saw MCP tool' >&2; return " + DENIAL_EXIT + '; }; ')
  return functions.join('') + command
}

export function getReadDenial(filePath) {
  return USER_MODULES_INFO_PATTERN.test(String(filePath ?? '')) ? USER_MODULES_INFO_GATE : undefined
}

export function getRunDenial(args, isSubagent, canApply) {
  const list = Array.isArray(args) ? args.map(String) : []
  if (USER_MODULES_INFO_VERBS.has(list[0]) && list.slice(1).some((arg) => USER_MODULES_INFO_PATTERN.test(arg))) {
    return USER_MODULES_INFO_GATE
  }
  return isSubagent && !canApply && list.includes('--apply') ? APPLY_GATE : undefined
}
