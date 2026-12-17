# RFC — Git Through Housekeeper, and a JUCE-Free Project Locator
Date: 2026-12-17
Status: open
Author: CONDUCTOR (caroline session, after Sprint 17)
Targets: MACHINIST. Part A changes `~/.carol/`. Part B changes `~/.config/nvim/`.

## Problem Statement

ARCHITECT, 2026-12-17: *"Two MACHINIST tasks: cast.lua:28 still requires JUCE paths, and the hooks must send all git operations through Housekeeper."*

ARCHITECT, earlier in the same session: *"we just enforce all git ops including commit, push, amend, etc to housekeeper (previously git is instrumentalist job). my point is, caroline juce free only achieve its objective as canary when we could safely wire back toolchain to install and make it running as replacement to current binary + carol update protocol enforcement for tool calling."*

The JUCE-free `caroline` is installed since 2026-12-17. Two surfaces do not follow it yet.

- **Part A — git.** `caroline` has a `git` lane. The hooks do not know that lane. Git still runs in the shell, and a git write through `caroline` has no gate.
- **Part B — nvim.** The project locator rejects each project with no JUCE keys. `caroline` is the first such project.

## Research Summary

### Part A — Git

1. **The shell route is open.**
   - `claude/hooks/register.js:227` permits every git command when ARCHITECT's last prompt matches `GIT_INSTRUCTION_PATTERN`.
   - `register.js:214-219` permits `status`, `log`, `diff` and `show` in the main session with no instruction.
   - The same function permits `push` and `pull` in a MACHINIST main session.
   - `agy/hooks/agy-gate.mjs:389-398` and `opencode/plugins/carol/gate.js:46-59` hold the same rule.
2. **The `caroline` route has no git gate.**
   - `register.js:529-539` calls only `getBuildVerdict` for `mcp__caroline__run`.
   - `getBuildDenial` (`claude/hooks/sprint-gate.mjs:160-170`) reads slices, query width and builds. It does not read `lane`.
   - `agy-gate.mjs:463-466` and `opencode/plugins/carol/index.js:269-286` call the same function.
   - Thus a request with `lane: "git"` can commit and push with no instruction from ARCHITECT. This comes from a read of the hooks. It was not run.
3. **A subagent can use that route.** The Auditor definition lists `mcp__caroline__*` (`agents/auditor.md:7`). Engineer and Librarian do not have it (`agents/engineer.md:7`, `agents/librarian.md:7`).
4. **A manifest can also hold a git step.** `caroline/Source/toolchain.md:12` declares `git` as a subprocess tool. `caroline/Source/Toolchain.cpp:73` checks the `## commands` and `## forbidden` tables only when the lane has them. A job with no such lane goes to `runSubprocessStep` (`Toolchain.cpp:98-100`). This comes from a read. It was not run.
5. **The command line runs a manifest too.** `caroline <manifest.md>` runs a job on the daemon (`caroline/Source/HELP.md:17`).
6. **What the lanes supply today:**

| Lane | Operation | Git commands | Source |
| --- | --- | --- | --- |
| `evidenceCommand` | `git-status` | `status` | `caroline/Source/lanes/evidence.md` |
| `evidenceCommand` | `git-log` | `log` | `caroline/Source/lanes/evidence.md` |
| `evidenceCommand` | `git-show` | `show` | `caroline/Source/lanes/evidence.md` |
| `evidenceCommand` | `git-diff` | `diff` | `caroline/Source/lanes/evidence.md` |
| `git` | `commit-push` | `push --dry-run`, `add -A`, `commit`, `push` | `caroline/Source/lanes/git.md` |
| `git` | `amend` | `add -A`, `commit --amend` | `caroline/Source/lanes/git.md` |
| `git` | `force-push-lease` | `push --force-with-lease` | `caroline/Source/lanes/git.md` |
| `git` | `rm-cached` | `rm --cached` | `caroline/Source/lanes/git.md` |
| `git` | `gitignore` | none, a `saw patch` on `.gitignore` | `caroline/Source/lanes/git.md` |

7. **What no lane supplies.**
   - `pull`. MACHINIST runs it without instruction (`CAROL.md`, MACHINIST sync).
   - `push` without a commit, and `commit` without a push.
   - `blame`, `checkout`, `switch`, `reset`, `stash`, `clean`, `branch -D` and `restore`. CAROL.md puts these behind ARCHITECT's explicit instruction.
8. **The lanes are tested.** Each `git` operation and each refused command passed in a sandbox repository (`caroline/carol/SPRINT-LOG.md`, Sprint 17, Problems Solved). The pushes of `jam` `fd1729c92` and `caroline` `acf1a42` are on `dev`.
9. **One output difference.** `git-log` with `--oneline`, and `git-show` with `--name-status`, return `failed` (`caroline/carol/SPRINT-LOG.md`, Sprint 17). The lane sets the output format.
10. **The tool schema has the two arguments.** `lane` and `fields` are in `caroline/Source/tools.json:223-231`. A session that started before the new binary still shows the old schema. It needs a restart of the harness.
11. **The instruction pattern is wide.** `GIT_INSTRUCTION_PATTERN` is `/\b(git|commit|push)\b/i` (`register.js:68`). ARCHITECT's prompt that asked for this RFC contains the word "git". The hook therefore counted it as an instruction for every git command.
12. **Text that states the old rule:**

| File | Lines | Content |
| --- | --- | --- |
| `CAROL.md` | 121, 305-347 | Housekeeper duties, and the Git section |
| `agents/machinist.md` | 112-117 | Git in the shell, `push` and `pull` without instruction |
| `agents/engineer.md` | 40-57 | Git denial, and the instructed-command clause |
| `agents/conductor.md` | 75 | Housekeeper owns git evidence |
| `agents/conductor.md` | 147 | Instrumentalist owns git evidence. This contradicts line 75 |
| `agents/oracle.md` | 21, 67 | Housekeeper evidence |
| `skills/housekeeper/SKILL.md` | 3, 46-48 | Read-only git only. The `git` lane is absent |
| `skills/adversary-writer/SKILL.md` | 49-50 | `git status --porcelain`, `git diff --stat`, `git log --name-only` |
| `skills/takeover/SKILL.md` | 25, 81 | `git status --short`, `git diff --stat` |
| `skills/changelog-writer/SKILL.md` | 36-37 | `git log`, `git show` |
| `commands/log.md` | 12 | ARCHITECT commits, or instructs the commit |

13. **Tests that assert the old rule.** `claude/hooks/tests/cases.ts:5-8`, `:12`, `:21-22`, `:157`, `:169` and `:171` expect `allow` for git in the shell. `opencode/plugins/carol/tests/gate.test.js:139-145` expects `allow` for an instructed commit.

### Part B — Project locator

1. **The failure, observed.** Command, run in each project root:

   `nvim --headless -u NONE --cmd 'set rtp^=~/.config/nvim' -c "lua local a,f=require('core.project.cast').build(vim.fn.getcwd(),{}) …" -c qa`

| Project | Result |
| --- | --- |
| `caroline` | `ast=nil failure=project-info.md ## cmake has no jucePath row` |
| `cast` | `ast=table failure=nil product=…/cast/Builds/Debug/cast_artefacts/Debug/cast` |

2. **The cause.** `lua/core/project/cast.lua:28` lists `jucePath` and `juceTargetFunction` in `REQUIRED_CMAKE_KEYS`. `getCmake` (`:322-328`) rejects a manifest that misses one.
3. **The effect.** `lua/core/project.lua:190` returns the failure, and `:217` shows it as an error. The registry holds no state for the root (`:219`). Build, debug, LSP, doxygen and navigator all read that registry (`:5-7`).
4. **`caroline` has neither key.** Its `## cmake` table holds `userModulePath`, `targetName`, `productName` and `bundleIdentifier` (`caroline/project-info.md:53-65`). It has no `## juce module` table.
5. **The binary is in a different place.** The target comes from `add_executable` (`caroline/CMakeLists.txt:604`). The file is `Builds/Debug/caroline`. `cast.lua:60-67` knows only the JUCE folder `<targetName>_artefacts/<buildType>`.
6. **Each place in `cast.lua` that needs JUCE data:**

| Line | Use | With no JUCE |
| --- | --- | --- |
| 28 | required keys | rejects the manifest |
| 169 | `APPLICATION_LAYOUT[cmake.juceTargetFunction]` | an index with nil raises an error |
| 335 | `getPath (cmake.jucePath, …)` | `value:gsub` on nil raises an error (`:116`) |
| 365 | `dependencies.juce` | a table with no root |
| 266-275 | `juceHeaders` | an empty list |

7. **`juceHeaders` has no reader.** A search of `~/.config` for `juceHeaders` in `*.lua`, `*.md`, `*.zsh` and `*.sh` finds only `cast.lua`.
8. **Two other files read the JUCE root:**
   - `lua/core/navigator.lua:75` indexes `project.dependencies.juce.root`.
   - `lua/core/doxygen.lua:100` does the same in `get_juce`. `M.build` (`:366`), `get_watch_dirs` (`:384`) and `build_stale` (`:393`) use the result.
9. **The library documents use the JUCE Doxyfile as their base.** `make_lib_doxyfile` inserts the text of JUCE's own Doxyfile (`doxygen.lua:203-204`) and a JUCE tag file (`:197`). Thus the `jam` documents need a JUCE checkout today.
10. **The other projects still have both keys:** `cast`, `end`, `eve`, `ggwp`, `ling`, `saw`, `scout`, `tit` and `whatdbg` (each `project-info.md`). They must keep the current behaviour.

## Principles and Rationale

### Part A

- **SSOT.** One route runs git. The lane tables hold the permitted commands. A second route in the shell is a second truth.
- **SSOT of the gate.** `carol-update-protocol` section 3 puts shared gate logic in `saw-gate.mjs` or `sprint-gate.mjs`. The three harness files stay thin.
- **Explicit.** A git write needs ARCHITECT's instruction on each route. Today one route has the check and the other does not.
- **Considered and rejected: deny the shell route only.** The `caroline` route would stay without a gate (finding A2). An agent could then commit with no instruction.
- **Considered and rejected: put the git check in the `caroline` engine.** ARCHITECT: *"NO HARDCODING git logic into caroline engine. caroline engine is ops agnostic, not hardcoded any cli logic. all must be config driven"*. The engine also cannot see ARCHITECT's prompt.

### Part B

- **Explicit.** The locator states which keys every project needs. A JUCE key is needed only by a JUCE project.
- **Encapsulation.** `cast.lua` is the only file that knows the manifest. The other files read the project state.
- **Lean.** `juceHeaders` has no reader (finding B7). It is dead code.
- **Considered and rejected: put JUCE keys back in `caroline/project-info.md`.** The table would hold a path that the project does not use.

## Scaffold

The code below is not in the files and was not run.

### Part A — shared gate in `claude/hooks/sprint-gate.mjs`

The sibling is `MANIFEST_CAST_PATTERN` (`sprint-gate.mjs:24`) with `isVerificationBuild` (`:93-96`).

```js
const GIT_LANE = 'git'
const MANIFEST_GIT_PATTERN = /^\|[^|\n]*\|\s*git\s*\|/m

export function isGitWrite(input, manifestText) {
  return input?.lane === GIT_LANE || MANIFEST_GIT_PATTERN.test(manifestText)
}

export function getGitWriteDenial({ input, manifestText, isGitInstructed, isSubagent }) {
  if (!isGitWrite(input, manifestText)) return undefined
  return isGitInstructed && !isSubagent ? undefined : GIT_WRITE_GATE
}
```

Each harness calls it beside `getBuildDenial`:

- `claude/hooks/register.js:331` (`getBuildVerdict`)
- `agy/hooks/agy-gate.mjs:463`
- `opencode/plugins/carol/index.js:269`

The text of `GIT_WRITE_GATE` is Open Question 5.

### Part A — shell route in `claude/hooks/register.js:226-228`

```js
  const invocations = countMatches(GIT_COMMAND_PATTERN, command)
  return invocations === 0 ? undefined : { deny: GIT_GATE }
```

This form denies every git command in the shell. `GIT_READ_ONLY_PATTERN`, `GIT_SYNC_PATTERN` and `getPermittedInvocations` then have no use. Delete them in all three harnesses. Open Questions 1 and 2 decide whether an exception stays.

### Part A — requests that replace the shell commands

```json
{ "directory": "<repo>", "evidenceCommand": "git-status" }
{ "directory": "<repo>", "evidenceCommand": "git-diff", "reportPath": "<report>" }
{ "directory": "<repo>", "lane": "git", "fields": { "operation": "commit-push", "message": "<text>" } }
{ "directory": "<repo>", "lane": "git", "fields": { "operation": "amend", "message": "<text>" } }
```

### Part B — `lua/core/project/cast.lua`

```lua
local REQUIRED_CMAKE_KEYS = { 'userModulePath', 'targetName', 'productName', 'bundleIdentifier' }

-- A target that CMake's own add_executable creates: the product is in the
-- build directory.
local EXECUTABLE_LAYOUT = { type = 'executable', mac = '{buildDir}/{name}', win = '{buildDir}/{name}.exe' }
```

`getLayouts` (`:169`):

```lua
  local layout = cmake.juceTargetFunction and APPLICATION_LAYOUT[cmake.juceTargetFunction] or EXECUTABLE_LAYOUT
  return { { name = cmake.productName, layout = layout } }
```

`getVariables` (`:335`) and `dependencies` (`:365`):

```lua
  variables.CAST_JUCE_PATH = cmake.jucePath and getPath(cmake.jucePath, variables) or nil
```

```lua
      juce = cmake.jucePath and { root = variables.CAST_JUCE_PATH, modules = getColumn(getRows(byHeading, 'juce module'), 'value') } or nil,
```

Delete `juceHeaders` (`:266-270`, `:274`).

The scaffold has one weak point. A wrong value in `juceTargetFunction` gives `EXECUTABLE_LAYOUT` with no error. Open Question 6 decides how the manifest declares the target type.

### Part B — readers of the JUCE root

`navigator.lua:75`:

```lua
  local juce = project and project.dependencies.juce
  return juce and juce.root or nil
```

`doxygen.lua` needs Open Question 7 first.

### Checks after the change

1. Part A: the three checks of `carol-update-protocol` section 5, with new cases for the `git` lane. Include one case for a manifest with a git step, one for a subagent, and one for a prompt with no instruction.
2. Part B: run the command of finding B1 in `caroline`. Expect a table with the product `Builds/Debug/caroline`.
3. Part B: run it in each project of finding B10. Expect the same result before and after the change.

## BLESSED Compliance Checklist
- [x] Bounds — each gate has one owner, `sprint-gate.mjs`. The locator owns the project state.
- [x] Lean — Part A deletes three patterns and one function per harness. Part B deletes `juceHeaders`.
- [ ] Explicit — open until Question 6 is settled.
- [x] SSOT — one git route, one permitted-command table.
- [x] Stateless — no new state. Both gates read the existing `isGitInstructed`.
- [x] Encapsulation — `caroline` stays free of git logic.
- [ ] Deterministic — open until Question 4 is settled.

## Open Questions

ARCHITECT settles each one.

1. **Git commands with no lane** (finding A7). Options:
   - Add operations to `caroline/Source/lanes/git.md`. This is a table change with no C++ change. CONDUCTOR does it in `caroline`.
   - Keep the shell route for these commands only, behind the same instruction gate.
2. **MACHINIST sync.** MACHINIST runs `push` and `pull` without instruction today. Options:
   - Keep the exception, and move it to the `caroline` route. It needs `pull` and a plain `push` in the lane.
   - End the exception. Each sync then needs ARCHITECT's word.
3. **No daemon.** Git has no route when `caroline` does not run, for example on a new machine. Options:
   - ARCHITECT runs git by hand in that case.
   - The shell route opens when the daemon is not available.
4. **The instruction pattern** (finding A11). Options:
   - Keep the three words.
   - Match an instruction form only, for example a prompt line that starts with the command.
5. **The text of `GIT_GATE` and `GIT_WRITE_GATE`.** Both must name the `caroline` request that replaces the command.
6. **Target type of a JUCE-free project.** `caroline/project-info.md` declares no target type. Options:
   - A manifest with no `juceTargetFunction` is a console executable.
   - A new `## cmake` row states the type. It applies to each later JUCE-free app and plugin. `cast` templates do not need it today.
7. **Base Doxyfile with no JUCE** (finding B9). Options:
   - The `nvim` config supplies its own base Doxyfile for a JUCE-free project.
   - The framework supplies the base Doxyfile, in `jam`.

## Handoff Notes

- The role rule gives both parts to MACHINIST. CONDUCTOR changed no file in `~/.carol/` except this RFC, and no file in `~/.config/nvim/`.
- Load `carol-update-protocol` before Part A.
- Do Part A in this order: the gate on the `caroline` route, then the denial of the shell route, then the text. The first step closes the open route of finding A2 and needs no answer to Questions 1 to 3.
- Housekeeper owns git, by ARCHITECT's word. `agents/conductor.md:147` still names Instrumentalist.
- `lane: "git"` uses `directory` for the repository. A job in two repositories needs two requests.
- `commit-push` runs `push --dry-run` first. A refused push thus makes no commit (`caroline/Source/lanes/git.md`, step `commit-push`).
- The JUCE projects of finding B10 move to the JUCE-free form later. Part B must support both forms at the same time.
