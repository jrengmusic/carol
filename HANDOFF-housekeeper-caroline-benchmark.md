## Handoff: Housekeeper + CAROLINE + CC/AGY Benchmark & Harness Hardening (with Instant LING)

**Date:** 2026-12-02
**Status:** Ready to resume benchmark & harness hardening

### Read First
1. `/Users/jreng/Documents/Poems/dev/ling/carol/SPRINT-LOG.md` — Sprint 26 (Layer-1 syntactic indexing buffer, atomic Layer-2 semantic promotion, and 1-call `impact` MCP tool).
2. `/Users/jreng/Documents/Poems/dev/caroline/Source/IndexRouter.h` and `Source/IndexRouter.cpp` — native C++ Lane 1 + GBNF Lane 2 UMI router.
3. `/Users/jreng/Documents/Poems/dev/jam/user-modules-index.md` — 14-tag Base Taxonomy for JAM (`process`/`ipc` split, `replaces` bans, exact `module_lines`/`submodule_lines` for all 28 modules).
4. `/Users/jreng/.carol/playbook/jam.md` — Hermes-style auto-write policy and sibling disambiguation contrast cards.
5. `/Users/jreng/.carol/CAROL.md`, `/Users/jreng/.carol/MANIFESTO.md`, `/Users/jreng/.carol/CODING.md`, `/Users/jreng/.carol/NAMES.md`.

### Current State Across Repositories

#### 1. `ling` (`/Users/jreng/Documents/Poems/dev/ling`) — Sprint 26 Complete, Built & Pushed
- **Architecture:** Single unified `SymbolDocument` / `Index` store with `SymbolDocument::Tier` (`none=0`, `syntactic=1`, `semantic=2`; `Header::tier`, format v3).
  - `LibraryLanguage::getSymbols()` + `LibraryLanguage::parse()` emit `Tier::syntactic` buffers in a single pass over `jam::LanguageDocument` with `SyntacticGroup::symbol` vs `SyntacticGroup::callable` Wyhash disambiguation (constructors never shadow classes/structs).
  - `Index::addBindings()` enforces monotonic promotion (`addSyntacticBindings` never downgrades `Tier::semantic`; `addSemanticBindings` atomically replaces `Tier::syntactic` and drops superseded single-file buffers).
  - `Processor::isRequestReady()` splits fast-lane (`Id::isParsed`: `workspaceSymbol`, `documentSymbol`, `goToDefinition`, `findReferences`, `goToImplementation`, `prepareCallHierarchy`, `incomingCalls`, `outgoingCalls`, `hover`, `impact`, etc.) from strict-lane (`Id::isIndexed`: `rename`, `codeAction`, `diagnostics`, `publishDiagnostics`, `inlayHint`, `completion`, `typeDefinition`), while still queuing background `IndexJob`s.
  - 1-call `impact` MCP tool (`Query::impact`): bounded 2-hop transitive BFS over `Index::references` (max 64 affected declarations), returning `{tier, affected}` with `tier` driven by SSOT `files[Id::isIndexed]`.
- **Verified Numbers:**
  - `cast cast/spell.md --no-sign`: exit `0`, 0 compiler warnings, 0 linker warnings.
  - `nvim --headless -l test/mcp.lua`: `PASS` (14 tools).
  - Cold stale-index on `ling`: `goToDefinition` **97.1 ms**, `impact` **16.0 ms** (`tier="syntactic"`), background promotion to `tier="semantic"` in **6.0 s** (**8.9 ms** query, 0 duplicate declarations).

#### 2. `caroline` (`/Users/jreng/Documents/Poems/dev/caroline`) — Uncommitted, Built & Verified
- Native C++ Lane 1 + GBNF Lane 2 router (`Source/IndexRouter.{h,cpp}`), wired `query`/`indexPath`/`playbookPath`/`schema` in `Manifest.cpp`, `Processor.cpp`, `tools.json`, `cast/identifiers.md`, `cast/text.md`.
- Fixed `<think>` closing-tag suffix in `LlamaProcessor.cpp`, fixed dangling `std::string` lifetime in `Processor.cpp`, ensured `buildJobResultJson` always returns telemetry on `isError: true`.
- 16 GiB M4 RAM hardening: `LlamaProcessor::defaultContextLength = 8192`, `CAROLINEModel::defaultIdleUnloadMs = 30000` (30 s), `defaultIdleExitMs = 120000` (2 min).
- Verified end-to-end with `qwen3.5:4b`: **4/4 exact** on 4-target UMI in **39.1 s** cold (`3,797` prompt / `135` out tok, `0` truncated, 56% RAM free while loaded) and **3/3 exact** on sibling disambiguation (`LookupTable`, `Bimap`, `Owner`) in **19.6 s** warm.

#### 3. `jam` (`/Users/jreng/Documents/Poems/dev/jam`) — Uncommitted (Parallel `tit` Session Active)
- Our addition: `user-modules-index.md` (untracked).
- **Boundary:** `jam_gui/`, `jam_terminal/`, `jam_tui/`, `jam_markdown_graphics/`, `jam_plugin_bootstrap/`, `jam_core/concurrency/jam_Mailbox.h`, `jam_fuzzy/` are actively modified by the parallel `tit` session. Do not touch or commit them.

#### 4. `~/.carol/` — Hygiene Complete (Uncommitted)
- Deleted 9 completed/superseded `PLAN`/`RFC`/`HANDOFF` files.
- Active files remaining: `HANDOFF-housekeeper-caroline-benchmark.md` (this file), `playbook/jam.md`.
- **Held:** `~/.carol/agents/conductor.md` remains untouched until UMI + new `ling` + Housekeeper are proven end-to-end.

### Next Steps to Resume
1. **Rebuild `caroline`'s build tree if needed** (earlier `ling --mcp` probe on `caroline` noted missing `.ninja_deps` for `sdk/llama.cpp/vendor/hash/*` — rebuild via `cast cast/spell.md --no-sign` after `pkill -f caroline || true` so `ling` has clean dependency records on `caroline` too).
2. **Benchmark Housekeeper (`caroline`) + CC / AGY harness with the new 3-layer stack:**
   - Layer 1: `ling` instant syntactic lane (`<100 ms` `goToDefinition` / `impact` / `workspaceSymbol`).
   - Layer 2: `ling` background semantic promotion (`tier: "syntactic"` → `"semantic"`).
   - Layer 3: `saw` fallback when `ling` has no match or macro/build-edge gap.
   - Measure end-to-end latency, token budget, and accuracy on `jam` and `caroline` tasks across `caroline` (`qwen3.5:4b` / `gemma4:e4b`), Claude Code (`cc`), and Antigravity (`agy`).
3. **Harness hardening:**
   - Wire `ling`'s new `impact` tool and `tier` awareness into Housekeeper / Pathfinder workflows.
   - Once UMI + `ling` + Housekeeper pass end-to-end benchmarks, update `~/.carol/agents/conductor.md` and commit `caroline` and `~/.carol/`.

### Operational Guardrails
- **16 GiB M4 RAM hygiene:** Always run `pkill -f caroline || true` before any `cast` build so ThinLTO and Metal VRAM never collide.
- **Build tool:** Always build via `cast cast/spell.md --no-sign` — never invoke `ninja`/`cmake` directly.
- **Git:** Never commit or push without explicit ARCHITECT command.
