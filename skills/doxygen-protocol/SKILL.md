---
name: doxygen-protocol
description: Symbol lookup for C++ work on every framework in the Index locations table. Doxygen XML gives what exists. The ling MCP server (ling --mcp project-info.md) gives definitions, references, implementations, and call hierarchy from the compiler AST. Use at the start of any task touching these codebases, before any text search. Provides the question-to-source table, the reading order, index locations, and regeneration commands.
---

# Doxygen Protocol

Two sources answer every symbol question. Text search answers none.

## Sources

| Question | Source |
|----------|--------|
| What exists: project or reference-project shortlist | Housekeeper Project Explorer (`mcp__caroline__run` with `directory`, `preset: "housekeeper"`, `query`) over `docs/xml/index.xml` |
| What exists: modules, classes, members, API prose | Doxygen XML |
| Where a symbol is defined | `ling` MCP `goToDefinition` |
| Who uses a symbol: direct references | `ling` MCP `findReferences` |
| Transitive 2-hop blast radius (callers and referencing declarations) | `ling` MCP `impact` (`{tier, affected}`) |
| Who calls a function, and what it calls | `ling` MCP `prepareCallHierarchy`, then `incomingCalls` or `outgoingCalls` |
| Which classes implement a virtual function | `ling` MCP `goToImplementation` |
| Where a name is, when only the name is known | `ling` MCP `workspaceSymbol`, with `query` set to the name |
| The symbols of one file | `ling` MCP `documentSymbol` |
| The type at a position | `ling` MCP `hover` |
| Counterpart header or source file | `ling` MCP `switchSourceHeader` |

The `ling` MCP server runs `ling --mcp project-info.md` from PATH, in the session folder.
ling reads the build of that manifest, so it reads the AST that the compiler reads.
Doxygen parses the source on its own and links calls by name. Doxygen gives no reference
evidence and no call evidence.

Doxygen prose can be stale. The code is the source of truth.

## Order

1. For project or reference-project exploration, run Housekeeper Project Explorer (`mcp__caroline__run` with `directory`, `preset: "housekeeper"`, `query` — no `indexPath`) over `docs/xml/index.xml` to shortlist candidate symbols and files.
2. Read `index.xml` / compound XML for the shortlisted symbols and active frameworks: members, bases, API prose.
3. Ask the `ling` MCP tools every question about a definition, a use, or a call path.
4. Read the code at each file:line that steps 1 to 3 give.

- Check each tool's schema (`ling --mcp` exposes 14 read-only AST tools: `goToDefinition`, `impact`,
  `findReferences`, `hover`, `completion`, `goToImplementation`, `prepareCallHierarchy`,
  `incomingCalls`, `outgoingCalls`, `documentSymbol`, `switchSourceHeader`, `inlayHint`,
  `diagnostics`, `workspaceSymbol`).
- `workspaceSymbol` needs a `query` that is not empty.
- An absence claim cites an empty `findReferences` or `workspaceSymbol` result, and the
  call that gave it.
- The `ling` MCP server is read-only. Ignore compiler/LSP diagnostics: CAROL.md Build Environment.
- `impact` returns `{tier, affected}`: an empty result proves absence only when `tier` is `semantic` (never while `tier` is `syntactic`).
- ling answers for the project whose `project-info.md` is in the session folder. A
  framework file (JAM, KANJUT, CIUM) gets an answer when a unit of that project
  compiles it. When a `ling` result on a framework file is empty or wrong, report it
  under `Needs`.

## Text search

Text search (`saw find`) on C++ source never proves absence. Text search never gives the blast radius.

The saw gate (`claude/hooks/saw-gate.mjs`) activates when three files exist in the session folder:

1. `project-info.md`.
2. `docs/xml/index.xml` (the doxygen index).
3. `compile_commands.json` in the `-B` folder of one `cmake` row of the `project-info.md`
   `## toolchain` table. ling reads this compile database.

Without all three, saw searches on C++ source stay open. When all three exist, the gate denies a
name search on C++ source, in every harness: `saw find` or `saw excerpt "<path> ~ <name>"` with a
pattern in the shape of a name. Ask `ling` instead. `saw find` stays open for text that is not a
name, such as `// TODO` or `#include`.

With the same three files, the gate also denies a read of a C++ file that no `ling` call of the
agent names. The rule applies to `saw` `page`, `excerpt`, `lines`, `fields`,
`sort`, and `find` with context lines. Ask `ling` first: `documentSymbol` on the file, or a tool
whose answer names the file. Then read the lines that `ling` gives. Antigravity reads only the
arguments of a `ling` call, so call `documentSymbol` on the file there.

## Index locations

| Library | Index |
|---------|-------|
| JAM | `~/Documents/Poems/dev/jam/docs/xml/index.xml` |
| KANJUT | `~/Documents/Poems/kuassa/user_modules/docs/xml/index.xml` |
| CIUM | `~/Documents/Poems/iqala/___cium___/docs/xml/index.xml` |
| JUCE | `~/Documents/Poems/JUCE/docs/xml/index.xml` |
| Project | `{project_root}/docs/xml/index.xml` |

Load the indexes for every framework active in the task AND the project index.

## Regeneration

- Library: `<leader>bd` in nvim
- Project: `ninja doxygen`

## Delegation rule

Every subagent prompt on these codebases carries this protocol explicitly. The
delegating agent writes into the prompt: the index paths, and the LSP operations for
the questions in scope.
