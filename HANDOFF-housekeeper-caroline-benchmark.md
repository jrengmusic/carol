## Handoff: Housekeeper Local SLM Optimization & Mechanical Reformat State

**Date:** 2026-12-02
**Status:** Part 1 Housekeeper Complete, Audited & Shipped; CAROLINE Parts 2–5 Deferred; Ready for Next Local SLM Optimization Pass

### Current State Across Repositories

#### 1. `caroline` (`/Users/jreng/Documents/Poems/dev/caroline`) — Sprints 7–8 Complete, Audited, Doxygen-Clean, Built & Pushed
- **Portable Apple Silicon Build (`cast/cmake.cast`):** `GGML_OPENMP OFF`, `GGML_NATIVE OFF`, `GGML_CPU_ARM_ARCH "armv8.2-a+dotprod+fp16"` under `if(APPLE)` — 0 CMake warnings, 0 compiler warnings, 0 linker warnings, M1–M4 portable.
- **Native UMI Router (`Source/IndexRouter.{h,cpp}`):** Deterministic Lane 1 taxonomy pre-filter + Lane 2 GBNF closed-enum JSON Schema + `~/.carol/playbook/jam.md`, audited (`@Auditor` + `@Engineer`), header-only Doxygen (`@Pathfinder`, 0 warnings).
- **Native Mechanical Reformat Router + Phase 3 Apply (`Source/ReformatRouter.{h,cpp}`, `Source/Processor.{h,cpp}`, `Source/Manifest.cpp`, `Source/tools.json`):**
  - Opt-in `reformatFiles` + `ledgerPath` + `applyPatch` (default `false`).
  - Lane 1 pre-filter skips non-candidate files in `<5 ms`.
  - Retain-none per-file `qwen3.5:4b` GBNF structural locator (`{namespaces: [{name, openBraceLine, closeBraceLine}], leakDetectorLines: [int]}`).
  - Deterministic Allman `{` / `}` snap, line-bounds validation, direct `jam::JsonWriter` streaming -> `saw patch` dry-run -> atomic `saw patch --apply --expect N` -> per-file `tx-id` written to `ledgerPath`.
  - Audited (`@Auditor`: 6 DCF findings + 3 bugs resolved by `@Engineer`), header-only Doxygen (`@Pathfinder`, 0 warnings, `WARN_AS_ERROR = YES`).
- **Grand Scheme Tracker (`PLAN-Grand-Scheme.md`):** Part 1 marked **Done (Sprints 6–8)**; Parts 2–5 marked **Deferred** per ARCHITECT directive to focus on optimizing local SLM / Housekeeper.

#### 2. Local Model Footprint (`~/.carol/local/models/` & `~/.config/caroline/settings.md`) — Pruned
- Deleted 9 unused GGUFs (~28 GiB reclaimed).
- Single active model: `qwen3.5:4b` -> `~/.carol/local/models/Qwen3.5-4B-Q4_K_M.gguf` (2.6 GiB).

#### 3. Verified Benchmark Numbers (2026-12-02)
- **`ling` 2-Tier on `caroline`:** `workspaceSymbol` **6.4 ms**, `goToDefinition` **0.6 ms**, `impact` **0.8 ms** (`tier: "semantic"`, exact 2-hop callers).
- **5-Model 2B–4B (`caroline` + `ling`):** `qwen3.5:4b` won **10/10** (`impact` 8.2 s, `umi4` 37.3 s, `umi3` 27.9 s, 2.6 GiB) over `gemma4:e4b` (10/10, 4.6 GiB), `gemma4:e2b` (10/10, 2.9 GiB), `llama3.2:3b` (7/10), `phi4:mini` (6/10).
- **`cc` / `agy` Headless Comparison:** `ling` `impact` cuts `cc` turns/API time 50–56% and cache-read 68–80% across both harnesses; `caroline` Housekeeper saves 16–46% frontier tokens with 0 raw UMI bytes in frontier context.
- **50-File Mechanical Reformat Stress Test (`/tmp/housekeeper-stress-50/`):** **50 / 50 exact**, 67 edits across 25 files, 0 false edits on 25 clean/POD files, flat **466–655** prompt tokens, flat **2.54 GiB** VRAM, **13.9 s/file** avg, `unload` 42.1 ms (`vramBytes: 0`).
- **Native `caroline --mcp` 6-File Reformat Verification (`/tmp/housekeeper-native-test/`):** **6 / 6 exact** (0 diffs vs ground truth), 4 atomic `saw` `tx-id`s logged in `ledger.md`, **0 edits** on Pass 2 idempotency re-run.

#### 4. `~/.carol/` — Updated & Pushed
- `agents/conductor.md`: granted `mcp__caroline__*`, locked `user-modules-info.md` and bulk inventories exclusively to Housekeeper (`qwen3.5:4b`), freed `@Pathfinder` for surgical AST/`impact`, runtime/repo evidence, and Doxygen.
- `agents/pathfinder.md`, `skills/doxygen-protocol/SKILL.md`: banned `user-modules-info.md` scans; added `ling` `impact` (14 tools) with `tier == semantic` absence-proof rule.
- `CAROL.md`, `agents/housekeeper.md`, `skills/housekeeper/SKILL.md`: documented read-only default + opt-in `applyPatch: true` mechanical syntactic reformat mode and 50-file baseline.

#### 5. `jam` (`/Users/jreng/Documents/Poems/dev/jam`) — Untouched
- `user-modules-index.md` remains untracked; parallel `tit` session owns active `jam` commits.

### Next Focus (Local SLM / Housekeeper Optimization)
1. Expand `ReformatRouter` mechanical ruleset (e.g. `CODING.md` alt tokens `!`/`&&`/`||`, `NULL` -> `nullptr`, brace-init, blank lines before control statements) using the same proven pattern: GBNF structural locator + deterministic C++ compliance check + atomic `saw patch` + per-file ledger.
2. Optimize per-file throughput (e.g. KV system-prompt prefix caching across consecutive `ReformatRouter` slices and/or Lane 1 fast-path skipping already-compliant files before invoking `qwen3.5:4b`).
3. Trial `caroline` `reformatFiles` (`applyPatch: false` dry-run first, then `applyPatch: true`) on a real `jam` or `caroline` module.
