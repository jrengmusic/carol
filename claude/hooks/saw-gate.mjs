const INTERPRETER_TOOLS = ['python', 'python3', 'lua', 'luajit', 'perl', 'ruby', 'node', 'deno', 'nvim', 'vim', 'vi']
const SESSION_TOOLS = ['sed', 'gsed', 'awk', 'gawk', 'mawk', 'nawk', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack', 'find', 'fd', 'jq', 'cat', 'bat', 'head', 'tail', 'cut', 'wc', 'sort', 'diff', 'saw', ...INTERPRETER_TOOLS]
const SUBAGENT_TOOLS = [...SESSION_TOOLS, 'bun']
const RUNNER_TOOLS = [...INTERPRETER_TOOLS, 'bun', 'bash', 'sh', 'zsh']

const COMMAND_START = '(?:^|[;&|\\n(`{]|-exec(?:dir)?\\s|(?:^|[\\s;])(?:if|then|elif|else|do|while|until|!)\\s)\\s*'
const XARGS = 'xargs(?:\\s+-\\S+(?:\\s+(?:\\d+|\\{\\}))?)*'
const COMMAND_PREFIX = '(?:(?:\\w+=\\S*|sudo|exec|time|nohup|nice|command|builtin|env|timeout\\s+\\S+|' + XARGS + ')\\s+)*'
const COMMAND_HEAD = COMMAND_START + COMMAND_PREFIX + '(?:\\S*/)?'
const COMMAND_END = '(?=[\\s;&|)`}]|$)'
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
const SCRIPT_EXTENSION_PATTERN = /\.(?:[cm]?js|ts|py|lua|sh|bash|zsh|rb|pl)$/i
const FOREIGN_SCRIPT_EXTENSION_PATTERN = /\.(?:py|lua|sh|bash|zsh|rb|pl)$/i
const NVIM_LUA_PATTERN = /[\\/]\.config[\\/]nvim[\\/].*\.lua$/i
const RUNNER_PATTERN = new RegExp(COMMAND_HEAD + '(?:' + RUNNER_TOOLS.join('|') + ')\\s+([^;&|\\n]*)', 'g')
const TOOL_GLOB_PATTERN = /(?:^|[\s;&|(={}])(?:[^\s;&|()]*\/)?bin\/([^\s;&|()\/]*(?:[*?]|\[[^\]\s]+\])[^\s;&|()\/]*)/g
const GLOB_TOKEN_PATTERN = /\[[^\]]+\]|[^A-Za-z0-9]/g
const GLOB_TOKENS = new Map([['*', '.*'], ['?', '.']])

const APPLY_AGENT = 'engineer'
const DENIAL_EXIT = 2

const SAW_ROWS = [
  [['sed', 'gsed', 'Edit'], '["replace", "<find>", "<with>", "<path>"], then "--apply", "--expect", "<N>" (also ["lines", ...] and ["patch"])'],
  [['awk', 'gawk', 'mawk', 'nawk', 'cut'], '["fields", "<spec>", "<path>"]'],
  [['grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack'], '["find", "<pattern>", "<path>"] ("-r" for regex)'],
  [['find', 'fd'], '["find", "--files", "<path>"] ("--max-depth", "--type", "--include", "--exclude")'],
  [['jq'], '["json", "<filter>", "<file>"]'],
  [['cat', 'bat'], '["page", "<path>"]'],
  [['head'], '["page", "-r", ":<N>", "<path>"]'],
  [['tail'], '["page", "-r", "-<N>:", "<path>"]'],
  [['wc'], '["count", "<path>"]'],
  [['sort'], '["sort", "<path>"]'],
  [['diff'], '["diff", "<fileA>", "<fileB>"]'],
  [['write', 'Write'], '["write", "<path>", "--apply", "--expect", "1"], the text in stdin'],
  [['Read'], '["page", "<path>"] or ["excerpt", "<path>:<A>-<B>"] (the Read tool opens images and PDF files only)'],
  [['saw'], '["<verb>", ...] — CLI saw is denied; use the saw MCP tool exclusively'],
  [INTERPRETER_TOOLS, '["find", "<pattern>", "<path>"], ["json", "<filter>", "<file>"], ["fields", "<spec>", "<path>"], ["page", "<path>"]; for a script, a TypeScript file in the project, run by bun'],
  [['bun', 'bash'], '["find", "<pattern>", "<path>"], ["json", "<filter>", "<file>"], ["fields", "<spec>", "<path>"], ["page", "<path>"]'],
]
const SAW_CALLS = new Map(SAW_ROWS.flatMap(([tools, mcp]) => tools.map((tool) => [tool, mcp])))
export const APPLY_GATE = 'This subagent does not edit files. Only Engineer runs saw with --apply among specialist subagents (Housekeeper commits compliance patches through caroline --mcp). Report what must change.'
export const DISPOSABLE_SCRIPT_GATE = 'A disposable script is denied (CAROL.md Destructive-Edit Discipline). saw gives this result with no script. Read what saw can do, one time: call the saw MCP tool with ["--help"], then ["<verb>", "--help"] for the verb that you need. After that, use saw from your context. Do not ask for permission to write or run a script.'
export const SCRIPT_RUNTIME_GATE = 'This script language is denied (CAROL.md Runtime). Every script is TypeScript or JavaScript, run by bun: write a .ts file in the project. Edit an existing shell file with saw patch, replace, or lines. The Lua files of ~/.config/nvim stay open.'
const FRAMEWORK_MANIFEST_PATTERN = /[/\\](?:jam|user_modules)[/\\]+(?:\.[/\\]+)*(?:modules|index|user-modules-info)\.md(?::\d+(?:-\d+)?)?$/
const FRAMEWORK_MANIFEST_VERBS = new Set(['read', 'find', 'excerpt', 'page', 'lines', 'count', 'json'])
const LINES_MUTATE_FLAGS = new Set(['--delete', '--replace', '--insert-before', '--insert-after'])
export const FRAMEWORK_MANIFEST_GATE = 'Only CONDUCTOR reads the framework manifests (modules.md, index.md, user-modules-info.md) directly. Run Housekeeper (caroline --mcp with one focused query, indexPath: ~/Documents/Poems/dev/jam/index.md, playbookPath: ~/.carol/playbook/jam.md).'
const SPRINT_LOG_PATTERN = /(?:^|[/\\])carol[/\\]SPRINT-LOG\.md$/
export const SPRINT_LOG_READ_GATE = 'Direct whole-file reads of carol/SPRINT-LOG.md are denied (housekeeper skill). Read a line range with saw excerpt or run a housekeeper-fast slice.'
export const LING_MANIFEST = 'project-info.md'
export const FRAMEWORK_MODULES_MANIFEST = 'modules.md'
const DOXYGEN_INDEX = 'docs/xml/index.xml'
const COMPILER_MANIFEST = 'compile_commands.json'
const CMAKE_BUILD_DIRECTORY_PATTERN = /^\|[^|\n]*\|\s*cmake\s*\|[^|\n]*\s-B\s+([^\s|]+)/gm
const CPP_EXTENSION_PATTERN = /^(?:h|hh|hpp|hxx|inl|ipp|c|cc|cpp|cxx|m|mm)$/i
const MEDIA_FILE_PATTERN = /\.(?:png|jpe?g|gif|webp|bmp|pdf)$/i
const CPP_FILE_PATTERN = /\.(?:h|hh|hpp|hxx|inl|ipp|c|cc|cpp|cxx|m|mm)$/i
const LING_PATH_PATTERN = /[^\s"'`<>|,;()\[\]{}=*]+\.(?:h|hh|hpp|hxx|inl|ipp|cpp|cxx|cc|c|mm|m)(?!\w)/gi
const LING_URI_PATTERN = /^file:\/\/(?:\/(?=[A-Za-z]:))?/
const LINE_SUFFIX_PATTERN = /:[\d-]+$/
const PATH_SEPARATOR_PATTERN = /\\+/g
const CURRENT_PREFIX_PATTERN = /^(?:\.\/)+/
const CONTENT_VERBS = new Set(['page', 'excerpt', 'lines', 'fields', 'sort'])
const CONTEXT_OPTIONS = ['-C', '--context', '-A', '--after-context', '-B', '--before-context', '--after', '--lines']
export const LING_TOOL_PATTERN = /^(?:mcp__)?ling_/
export const LING_READ_GATE = 'Ask ling before you read C++ source (CAROL.md Doxygen). No ling call of this agent names this file. Call the ling MCP tool documentSymbol with the file, or workspaceSymbol with a name. Then read the lines that ling gives. The file is:'
const GLOB_BRACE_PATTERN = /[{},]/
const FOLDER_PATH_PATTERN = /(?:^|[\\/])(?:\.{1,2}|[^\\/.]+)[\\/]?$/
const SYMBOL_PATTERN = /^~?[A-Za-z_]\w*(?:::~?[A-Za-z_]\w*)*$/
const REGEX_SYNTAX_PATTERN = /\\[bBsSwWdDAzZ<>]|\\(?=\W)|[\^$*+?]/g
const EDGE_PUNCTUATION_PATTERN = /^(?:\.|->|::|[&*!\s])+|[\s(){};,&*]+$/g
const OPTION_PATTERN = /^-./
const PAGE_RANGE_PATTERN = /^(?:-r|--line-range)/
const EXCERPT_LITERAL_SEPARATOR = ' ~ '
const OPTIONS_END = '--'
const FILES_FLAG = '--files'
const REGEX_FLAGS = ['-r', '--regex']
const WALK_ROOT = '.'
const FIND_SKIPPED_OPTIONS = ['--exclude', '-C', '--context', '-A', '--after-context', '-B', '--before-context', '--after', '--lines', '--max-depth', '-d', '--type', '-t', '--size', '-S', '--changed-within', '--changed-before', '--sort']
const FIND_VALUE_OPTIONS = new Map([['-e', 'patterns'], ['--pattern', 'patterns'], ['--include', 'includes'], ...FIND_SKIPPED_OPTIONS.map((option) => [option, 'values'])])
export const LING_SEARCH_GATE = 'A name search on C++ source goes to ling, not to saw (doxygen-protocol skill). Ask the ling MCP tools: workspaceSymbol finds a name, goToDefinition gives its definition, findReferences gives its uses, impact gives the blast radius, and prepareCallHierarchy with incomingCalls or outgoingCalls gives the call paths. Then read the code at the file:line that ling gives, with saw excerpt <path>:<A>-<B>. saw find stays open for text that is not a name, such as "// TODO" or "#include". To search files that are not C++, add --include with their glob.'

function getPattern(tools) {
  return new RegExp(COMMAND_HEAD + '(' + tools.join('|') + ')' + COMMAND_END)
}

const SESSION_PATTERN = getPattern(SESSION_TOOLS)
const SUBAGENT_PATTERN = getPattern(SUBAGENT_TOOLS)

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

function getAssignments(unquoted) {
  return new Map([...unquoted.matchAll(ASSIGNMENT_PATTERN)].map((match) => [match[1], match[2]]))
}

function getDirectory(unquoted, assignments) {
  return getExpanded([...unquoted.matchAll(DIRECTORY_PATTERN)].at(-1)?.[1] ?? '', assignments)
}

function hasProjectRedirect(unquoted) {
  const assignments = getAssignments(unquoted)
  const directory = getDirectory(unquoted, assignments)
  const redirects = [...unquoted.matchAll(REDIRECT_PATTERN)].map((match) => match[1])
  const tees = [...unquoted.matchAll(TEE_PATTERN)].flatMap((match) => match[1].split(/\s+/).filter((word) => word !== '' && !/^[-<>\d]/.test(word)))
  return [...redirects, ...tees]
    .map((target) => getExpanded(target, assignments))
    .some((target) => !isTemporaryPath(target) && (ABSOLUTE_PATTERN.test(target) || !isTemporaryPath(directory)))
}

function isForeignScript(target) {
  return FOREIGN_SCRIPT_EXTENSION_PATTERN.test(target) && !NVIM_LUA_PATTERN.test(target)
}

function isDisposableScript(target, directory) {
  return isTemporaryPath(target) || (isTemporaryPath(directory) && !ABSOLUTE_PATTERN.test(target))
}

function hasDisposableScript(unquoted) {
  const assignments = getAssignments(unquoted)
  const directory = getDirectory(unquoted, assignments)
  const written = [...unquoted.matchAll(REDIRECT_PATTERN)].map((match) => getExpanded(match[1], assignments)).filter((target) => SCRIPT_EXTENSION_PATTERN.test(target))
  const run = [...unquoted.matchAll(RUNNER_PATTERN)]
    .map((match) => match[1].replace(REDIRECT_PATTERN, ' ').split(/\s+/).find((word) => word !== '' && !OPTION_PATTERN.test(word)))
    .filter((script) => script !== undefined)
    .map((script) => getExpanded(script, assignments))
  return [...written, ...run].some((target) => isDisposableScript(target, directory))
}

export function isApplyAgent(agentType) {
  return String(agentType ?? '').toLowerCase() === APPLY_AGENT
}

function getGlobTool(unquoted, tools) {
  const globs = [...unquoted.matchAll(TOOL_GLOB_PATTERN)].map((match) => match[1]).filter((glob) => /[A-Za-z]/.test(glob))
  const patterns = globs.map((glob) => new RegExp('^' + glob.replace(GLOB_TOKEN_PATTERN, (token) => GLOB_TOKENS.get(token) ?? (token.length > 1 ? token.replace('[!', '[^') : '\\' + token)) + '$'))
  return tools.find((tool) => patterns.some((pattern) => pattern.test(tool)))
}

function getDeniedTool(unquoted, isSubagent, canApply = false) {
  const masked = unquoted.replace(TAIL_FOLLOW_PATTERN, ' ')
  const isRestricted = isSubagent && !canApply
  return (isRestricted ? SUBAGENT_PATTERN : SESSION_PATTERN).exec(masked)?.[1] ?? getGlobTool(unquoted, isRestricted ? SUBAGENT_TOOLS : SESSION_TOOLS)
}

export function getToolDenial(tool, mcpToolName) {
  const mcp = SAW_CALLS.get(tool)
  return tool + ' is denied (CAROL.md Destructive-Edit Discipline). Call saw MCP (' + mcpToolName + ') with directory "<abs_path>" and arguments ' + mcp + '. Help: arguments ["<verb>", "--help"].'
}

export function getShellDenial(command, isSubagent, canApply, mcpToolName) {
  const unquoted = getUnquoted(command)
  const tool = getDeniedTool(unquoted, isSubagent, canApply)
  if (tool !== undefined) return getToolDenial(tool, mcpToolName)
  if (isSubagent && NESTED_SHELL_PATTERN.test(unquoted)) return getToolDenial('bash', mcpToolName)
  if (hasDisposableScript(unquoted)) return DISPOSABLE_SCRIPT_GATE
  if (hasProjectRedirect(unquoted)) return getToolDenial('write', mcpToolName)
  return undefined
}

export function getGuardedCommand(command, isSubagent, canApply = false) {
  const unquoted = getUnquoted(command).replace(TAIL_FOLLOW_PATTERN, ' ')
  const named = (isSubagent && !canApply ? SUBAGENT_TOOLS : SESSION_TOOLS).filter((tool) => new RegExp('\\b' + tool + '\\b').test(unquoted))
  const functions = named.map((tool) => 'function ' + tool + " { echo 'CAROL: " + tool + " is denied, use the saw MCP tool' >&2; return " + DENIAL_EXIT + '; }; ')
  return functions.join('') + command
}

function isCppSource(target) {
  return target.slice(target.lastIndexOf('.') + 1).split(GLOB_BRACE_PATTERN).some((extension) => CPP_EXTENSION_PATTERN.test(extension))
}

function isSymbol(pattern, isRegex) {
  const literal = isRegex ? pattern.replace(REGEX_SYNTAX_PATTERN, '') : pattern
  return SYMBOL_PATTERN.test(literal.replace(EDGE_PUNCTUATION_PATTERN, ''))
}

function isCppTarget(paths, includes) {
  if (includes.length > 0) return includes.some(isCppSource)
  return (paths.length > 0 ? paths : [WALK_ROOT]).some((target) => isCppSource(target) || FOLDER_PATH_PATTERN.test(target))
}

function getFindQuery(args) {
  const query = { patterns: [], includes: [], values: [], positionals: [], flags: new Set() }
  for (let index = 0; index < args.length; ++index) {
    const arg = args[index]
    if (query.flags.has(OPTIONS_END) || !OPTION_PATTERN.test(arg)) query.positionals.push(arg)
    else if (FIND_VALUE_OPTIONS.has(arg)) query[FIND_VALUE_OPTIONS.get(arg)].push(args[++index] ?? '')
    else query.flags.add(arg)
  }
  return query
}

function getFindDenial(args) {
  const { patterns, includes, positionals, flags } = getFindQuery(args)
  const isPatternOption = patterns.length > 0
  const searched = isPatternOption ? patterns : positionals.slice(0, 1)
  const paths = isPatternOption ? positionals : positionals.slice(1)
  const isRegex = REGEX_FLAGS.some((flag) => flags.has(flag))
  const isNameSearch = !flags.has(FILES_FLAG) && searched.some((pattern) => isSymbol(pattern, isRegex))
  return isNameSearch && isCppTarget(paths, includes) ? LING_SEARCH_GATE : undefined
}

function getExcerptDenial(args) {
  const isNameSearch = args.some((arg) => {
    const [file, literal] = arg.split(EXCERPT_LITERAL_SEPARATOR)
    return literal !== undefined && isCppSource(file) && isSymbol(literal, false)
  })
  return isNameSearch ? LING_SEARCH_GATE : undefined
}

const LING_DENIALS = new Map([['find', getFindDenial], ['excerpt', getExcerptDenial]])

function getPortablePath(target) {
  return target.replace(PATH_SEPARATOR_PATTERN, '/').replace(LING_URI_PATTERN, '').replace(CURRENT_PREFIX_PATTERN, '')
}

export function getLingFiles(evidence) {
  const text = String(evidence).replace(PATH_SEPARATOR_PATTERN, '/')
  return [...new Set([...text.matchAll(LING_PATH_PATTERN)].map(([target]) => getPortablePath(target)))]
}

function isSameFile(target, lingFile) {
  return target === lingFile || target.endsWith('/' + lingFile) || lingFile.endsWith('/' + target)
}

function getLingReadDenial(targets, lingFiles) {
  const unnamed = targets.map(getPortablePath).find((target) => CPP_FILE_PATTERN.test(target) && !lingFiles.some((lingFile) => isSameFile(target, lingFile)))
  return unnamed === undefined ? undefined : LING_READ_GATE + ' ' + unnamed
}

function getContentTargets(list, directory) {
  const isContextFind = list.at(0) === 'find' && list.some((arg) => CONTEXT_OPTIONS.includes(arg))
  const isReadVerb = CONTENT_VERBS.has(list.at(0)) && !list.some((arg) => LINES_MUTATE_FLAGS.has(arg))
  if (!isReadVerb && !isContextFind) return []
  return list
    .slice(1)
    .filter((arg) => !OPTION_PATTERN.test(arg) && !arg.includes('*'))
    .map((arg) => arg.split(EXCERPT_LITERAL_SEPARATOR).at(0).replace(LINE_SUFFIX_PATTERN, ''))
    .map((target) => (ABSOLUTE_PATTERN.test(target) ? target : String(directory ?? '') + '/' + target))
}
export function getLingIndexPaths(manifestText) {
  const compilerManifests = [...manifestText.matchAll(CMAKE_BUILD_DIRECTORY_PATTERN)].map(([, buildDirectory]) => buildDirectory + '/' + COMPILER_MANIFEST)
  return [DOXYGEN_INDEX, ...new Set(compilerManifests)]
}

export function isLingIndexed(manifestText, isPresent) {
  const [doxygenIndex, ...compilerManifests] = getLingIndexPaths(manifestText)
  return isPresent(doxygenIndex) && compilerManifests.some(isPresent)
}

export function getReadDenial(filePath, isFullRead, allowFrameworkManifest = false) {
  const target = String(filePath ?? '')
  if (!allowFrameworkManifest && FRAMEWORK_MANIFEST_PATTERN.test(target)) return FRAMEWORK_MANIFEST_GATE
  return isFullRead && SPRINT_LOG_PATTERN.test(target) ? SPRINT_LOG_READ_GATE : undefined
}

export function getReadToolDenial(filePath, mcpToolName) {
  return MEDIA_FILE_PATTERN.test(String(filePath ?? '')) ? undefined : getToolDenial('Read', mcpToolName)
}

export function getRunDenial(args, directory, isSubagent, canApply, isLingActive, allowFrameworkManifest = false, lingFiles = undefined) {
  const list = Array.isArray(args) ? args.map(String) : []
  const written = list[0] === 'write' ? list.slice(1).filter((arg) => !OPTION_PATTERN.test(arg)) : []
  if (written.some((arg) => SCRIPT_EXTENSION_PATTERN.test(arg) && isDisposableScript(arg, String(directory ?? '')))) return DISPOSABLE_SCRIPT_GATE
  if (written.some((arg) => isForeignScript(ABSOLUTE_PATTERN.test(arg) ? arg : String(directory ?? '') + '/' + arg))) return SCRIPT_RUNTIME_GATE
  const isLinesMutate = list[0] === 'lines' && list.slice(1).some((arg) => LINES_MUTATE_FLAGS.has(arg))
  const isFrameworkManifest = (arg) => FRAMEWORK_MANIFEST_PATTERN.test(directory + '/' + arg.slice(arg.lastIndexOf('=') + 1))
  if (!allowFrameworkManifest && !isLinesMutate && FRAMEWORK_MANIFEST_VERBS.has(list[0]) && list.slice(1).some(isFrameworkManifest)) {
    return FRAMEWORK_MANIFEST_GATE
  }
  if (list[0] === 'page' && !list.slice(1).some((arg) => PAGE_RANGE_PATTERN.test(arg)) && list.slice(1).some((arg) => SPRINT_LOG_PATTERN.test(arg))) {
    return SPRINT_LOG_READ_GATE
  }
  const lingDenial = isLingActive ? LING_DENIALS.get(list[0])?.(list.slice(1)) : undefined
  if (lingDenial !== undefined) return lingDenial
  const readDenial = isLingActive && lingFiles !== undefined ? getLingReadDenial(getContentTargets(list, directory), lingFiles) : undefined
  if (readDenial !== undefined) return readDenial
  return isSubagent && !canApply && list.includes('--apply') ? APPLY_GATE : undefined
}