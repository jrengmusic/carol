# PLAN: CAROLINE Engine Hardening, Pathfinder Retirement, and Multi-Harness Integration

**Status:** Pending ARCHITECT approval (`/goplan`)
**Scope:** Two repositories — `~/Documents/Poems/dev/caroline` (engine hardening + `~/.config/caroline/` externalization) and `~/.carol` (Pathfinder retirement, protocol/skill updates, multi-harness wiring for `cc` / `agy` / `opencode` / `amplifier`, GGUF pruning, end-to-end verification).
**Locked Model Architecture:** Single local GGUF `Qwen3.5-4B-Q4_K_M.gguf` (2.54 GiB VRAM) serving both **Housekeeper** (`reasoning = true`, `temp = 0.6`, `topP = 0.95`, `reasoningBudget = 1024–1536`) and **Instrumentalist** (`reasoning = false`, `temp = 0.0`, `topP = 1.0`, `unloadBeforeBuild = true`).

---

## Framework Inventory

### 1. API

| Need | Module | API | Source | Step |
| :--- | :--- | :--- | :--- | :--- |
| Watch `~/.config/caroline/` for hot-reload | `jam_core` | `jam::File::Watcher` (`coalesceMs = 300`) | `caroline/Source/CAROLINEModel.h` | 1 |
| Parse Markdown tables and fenced blocks | `jam_markdown` | `jam::MarkdownDocument::parse`, `getTables`, `getTableRows`, `getTableValue` | `caroline/Source/Manifest.cpp:192` | 1, 3 |
| Parse and emit JSON / JSON Schema | `jam_document` | `jam::JsonDocument::read`, `jam::JsonWriter` | `caroline/Source/ReformatRouter.cpp:17,229` | 3 |
| Compile JSON Schema to GBNF | `caroline` | `GbnfWriter::getText (const jam::Document&)` | `caroline/Source/GbnfWriter.h:19` | 2, 3 |
| Top-p nucleus sampling | `llama.cpp` | `llama_sampler_init_top_p (float p, size_t min_keep)` | `/opt/homebrew/include/llama.h:1519` | 2 |
| Post-`</think>` lazy grammar sampler | `llama.cpp` | `llama_sampler_init_grammar_lazy_patterns (vocab, grammar_str, grammar_root, trigger_patterns, num_trigger_patterns, trigger_tokens, num_trigger_tokens)` | `/opt/homebrew/include/llama.h:1574` | 2 |
| Upstream MCP (`saw`, `ling`, `whatdbg`, `scout`) & subprocess (`cast`, `git`, `ninja`) execution | `caroline` | `Toolchain::runStep` | `caroline/Source/Toolchain.h:35` | 3, 4 |
| Shared `saw` gate logic across `cc`, `agy`, `opencode` | `carol` | `getShellDenial`, `getReadDenial`, `getRunDenial`, `getToolDenial`, `isApplyAgent` | `~/.carol/claude/hooks/saw-gate.mjs:100-143` | 6 |

### 2. Pattern usage

| Pattern | Exemplar | Use sites | Step |
| :--- | :--- | :--- | :--- |
| Hot-reloaded Markdown config under `~/.config/caroline/` | `caroline/Source/CAROLINEModel.cpp` (`settings.md` `## models`) | `CAROLINEModel::getModelFile` | 1 |
| BinaryData default seed written only when user file absent | `caroline/project-info.md:208` (`Source/settings.md`) | `CAROLINEModel` init | 1 |
| Cast-generated identifier & string vocabulary (zero raw literals) | `caroline/cast/identifiers.md`, `caroline/cast/text.md` | `Source/Processor.cpp`, `Source/Manifest.cpp`, `Source/LlamaProcessor.cpp` | 1, 2, 3, 4 |
| Stateless `*Router` job synthesizer (`buildJob` -> `steps` + `slices`) | `caroline/Source/IndexRouter.h:15`, `Source/EvidenceRouter.h:5` | `Manifest::parseInline` (`Source/Manifest.cpp:228-360`) | 3 |
| Single shared `saw-gate.mjs` imported by all three JS harnesses | `~/.carol/claude/hooks/register.js:2-11` | `agy/hooks/agy-gate.mjs:238`, `opencode/plugins/carol/gate.js:1-5` | 6 |
| Fail-closed MCP tool gating (`scout`, `whatdbg`, `user-modules-info.md`) | `~/.carol/claude/hooks/register.js:44-47, 252-255` | `agy/hooks/agy-gate.mjs:201-206`, `opencode/plugins/carol/index.js` (missing — Step 6 adds) | 6 |

### 3. Names

| Family | Members | Intent | Step |
| :--- | :--- | :--- | :--- |
| `CAROLINEModel::get*` | `getModelFile` (`CAROLINEModel.h`), new `getPreset`, `getTemplateFile` | Return resolved config entity without mutating model | 1 |
| `*Router` | `IndexRouter`, `ProfileRouter`, `TraceRouter`, `EvidenceRouter`, new `TemplateRouter` (supersedes hardcoded `ReformatRouter`) | Stateless route builder turning MCP args + config into `job` `ValueTree` + deterministic post-step | 3 |
| `Id::*` vocabulary | `reasoning`, `temperature`, `maxTokens`, `contextLength`, `unloadBeforeBuild`, new `preset`, `presets`, `topP`, `reasoningBudget`, `templateName`, `templates`, `hygieneCommand`, `maxHygienePasses` | `juce::Identifier` keys in `cast/identifiers.md` | 1, 2, 3 |
| `text::Tokens::*` | `thinkMarker`, `noThinkSuffix`, `closeThinkSuffix`, new `thinkCloseTag`, `whatdbgSetBreakpointsHeading`, `whatdbgEventsHeading`, `whatdbgStackTraceHeading`, `whatdbgLocalsHeading`, `whatdbgEvaluateHeading` | Zero raw string literals in `Source/Processor.cpp` and `Source/LlamaProcessor.cpp` | 2, 4 |
| Hook agent constants | `ENGINEER_AGENT`, `SPECIALIST_AGENTS` (`['engineer', 'librarian', 'auditor']`) | Remove `READ_ONLY_GIT_AGENT`, `EXCERPT_AGENT`, `PATHFINDER_AGENT` | 6 |

### 4. Synthesis

| Rule | Established form | Exemplar |
| :--- | :--- | :--- |
| One object = one `.h` + one `.cpp` (`CODING.md`) | Every router owns one `.h` + one `.cpp`; `TemplateRouter.{h,cpp}` replaces `ReformatRouter.{h,cpp}` cleanly | `caroline/Source/IndexRouter.{h,cpp}` |
| Zero Raw String Literals in Logic (`CODING.md`) | All wire tokens, prompts, diagnostics, and headings live in `cast/text.md` or user config under `~/.config/caroline/` | `caroline/cast/text.md` |
| No hardcoded policy or templates (`MANIFESTO.md` **D**) | Presets, prompts, JSON schemas, formatting templates, banners, escaping rules, and hygiene commands live in `~/.config/caroline/` | `~/.config/caroline/settings.md` |
| No bail-out guards / single exit / `not`/`and`/`or` (`CODING.md`) | Compute boolean readiness before acting; use ISO operator keywords and brace init `{}` | `caroline/Source/LlamaProcessor.cpp:259-290` |
| No dead code or dual paths (`CODING.md`) | Retire `agents/pathfinder.md`, `ReformatRouter`, and all Pathfinder-only hook branches (`isPathfinderAgent`, `isExcerptAgent`, `FOREGROUND_GATE`, `isDoxygenDelegated`) in the same sprint | `claude/hooks/register.js:118-137` |

### 5. Absence

| Need | Query | Result |
| :--- | :--- | :--- |
| Configurable inference presets (`reasoning`, `reasoningBudget`, `temperature`, `topP`) in `caroline` | `saw page Source/Processor.cpp` (lines 279–281) | Absent — `Processor::runNextSlice` hardcodes `temperature = 0.0`, `reasoning = false`, and omits `topP` and `reasoningBudget`. |
| Post-`</think>` lazy GBNF grammar + thinking budget cutoff in `LlamaProcessor` | `saw page Source/LlamaProcessor.cpp` (lines 382–495) | Absent — `createSampler` uses eager `llama_sampler_init_grammar` (incompatible with `<think>`); `runDecodeLoop` has no `reasoningBudget` cutoff or `<think>...</think>` stripping. |
| User-configurable template engine for Doxygen & syntactic compliance | `saw page Source/ReformatRouter.cpp` | Absent — banners, slice instruction, and locator schema are hardcoded in C++ and `cast/text.md`; no Doxygen or general compliance template engine exists. |
| `caroline` MCP server + `scout`/`whatdbg`/`user-modules-info.md` gates in OpenCode | `saw page opencode/opencode.jsonc`, `opencode/plugins/carol/index.js` | Absent — `opencode.jsonc` lacks `caroline` MCP and still points `housekeeper` at legacy `127.0.0.1:9931`; `index.js` does not block `scout`, `whatdbg`, or `user-modules-info.md`. |

---

## Empirical Basis (Locked Benchmark Results)

| Role & Task | Model & Preset | Score / Parity | Latency / VRAM |
| :--- | :--- | :--- | :--- |
| Housekeeper — UMI module discovery (`jam/user-modules-index.md`) | `Qwen3.5-4B` (`reasoning=true`, `temp=0.6`, `topP=0.95`, `budget=1536`) | **9.5/10** (0 fake modules, exact line ranges) | ~73 s/task, 2.54 GiB |
| Housekeeper — Hard Vulkan Doxygen pass (`jam_vulkan`, AST-driven excerpts) | `Qwen3.5-4B` (`reasoning=true`, `temp=0.6`, `topP=0.95`, `budget=1536`) | **8.7/10** (6/6 exact, 0 inversions, 0 hallucinations) | 2.54 GiB |
| Housekeeper — Syntactic compliance refactor (14 `CODING`/`NAMES` rules, 6 traps) | `Qwen3.5-4B` (`reasoning=true`, `temp=0.6`, `topP=0.95`, `budget=1024`) | **8.0/10** (4/4 valid JSON, 14/16 caught, **0 false positives**) | 2.54 GiB |
| Instrumentalist — Build (`cast`), Debug (`whatdbg`), Profile (`scout`), Evidence (`git`/log) | `Qwen3.5-4B` (`reasoning=false`, `temp=0.0`, `unloadBeforeBuild=true`) | **3/3 open-ended triage** + 100% deterministic C++ routers (`ProfileRouter`, `TraceRouter`, `EvidenceRouter`) | 2.54 GiB (unloaded before builds) |

---

## Incremental Execution Steps

### Step 1 — Externalize Presets and Template Discovery in `CAROLINEModel` (`~/.config/caroline/`)
**Repo:** `~/Documents/Poems/dev/caroline`
- Extend `cast/identifiers.md` with `preset`, `presets`, `topP`, `reasoningBudget`, `templateName`, `templates`, `hygieneCommand`, `maxHygienePasses`, `applyMode`, `targetFiles`, `symbolSpans`.
- Extend `~/.config/caroline/settings.md` (and `Source/settings.md` BinaryData seed) with:
  - `## models` pruned to `qwen3.5:4b` only.
  - `## presets` table (`name | model | reasoning | reasoningBudget | temperature | topP | maxTokens | contextLength | unloadBeforeBuild`) defining `housekeeper`, `housekeeper-fast`, `instrumentalist`, `doxygen`, and `compliance`.
- Extend `CAROLINEModel` (`Source/CAROLINEModel.{h,cpp}`) to:
  - Parse `## presets` into `model.state` on load and on `jam::File::Watcher` hot-reload.
  - Provide `getPreset (const juce::String& name)` returning the resolved `ValueTree` (falling back to explicit safe defaults only when a preset field is omitted, never hardcoding role names in C++).
  - Provide `getTemplateFile (const juce::String& name)` resolving `~/.config/caroline/templates/<name>.md` (and seeding initial `templates/{doxygen,compliance,reformat}.md` from BinaryData only when `~/.config/caroline/templates/` does not exist).
- **Verify:** `cast cast/spell.md --debug` compiles cleanly with 0 warnings; hot-editing `~/.config/caroline/settings.md` updates `presets` in `CAROLINEModel`.

### Step 2 — Harden `LlamaProcessor` (`topP`, `reasoningBudget`, Lazy Post-`</think>` GBNF, Think Stripping)
**Repo:** `~/Documents/Poems/dev/caroline`
- Update `LlamaProcessor::Engine::createSampler` (`Source/LlamaProcessor.cpp`):
  - Read `topP` (default `1.0f`) and `reasoning` from `request`.
  - When `temperature > 0.0f`, add `llama_sampler_init_top_p (topP, 1)` before `llama_sampler_init_temp (temperature)` and `llama_sampler_init_dist`.
  - When `grammar` is non-empty AND `reasoning == true`, initialize `llama_sampler_init_grammar_lazy_patterns` triggered on `</think>` (`text::Tokens::thinkCloseTag`) so the model reasons freely inside `<think>...</think>` and is strictly GBNF-constrained immediately after `</think>`.
  - When `grammar` is non-empty AND `reasoning == false`, keep eager `llama_sampler_init_grammar`.
- Update `LlamaProcessor::Engine::runDecodeLoop`:
  - Track thinking-token count while inside `<think>...</think>`.
  - When `reasoningBudget > 0` and thinking tokens reach `reasoningBudget` without emitting `</think>`, deterministically inject the `</think>\n\n` token sequence via `decodeNextToken` and `llama_sampler_accept` so the lazy grammar activates cleanly without rambling or truncation.
  - Strip the `<think>...</think>` prefix from the user-facing slice output (preserving clean JSON/Markdown for downstream routers) while recording total generated tokens in telemetry.
- Update `Processor::runNextSlice` (`Source/Processor.cpp:274-286`) to read `model`, `reasoning`, `reasoningBudget`, `temperature`, `topP`, `maxTokens`, `contextLength`, and `unloadBeforeBuild` from the job's resolved `preset` (with per-job inline overrides allowed), eliminating hardcoded `0.0` / `false`.
- **Verify:** Live `caroline --mcp` test with `preset: "housekeeper"` (`reasoning: true`, `budget: 1024`, GBNF JSON schema) returns valid JSON with 0 `<think>` leakage; `preset: "instrumentalist"` (`reasoning: false`, `temp: 0.0`) runs greedy with 0 thinking tokens.

### Step 3 — Replace Hardcoded `ReformatRouter` with Extensible `TemplateRouter` + User Templates
**Repo:** `~/Documents/Poems/dev/caroline`
- Author three visible, user-editable Markdown template specs under `~/.config/caroline/templates/` (and mirror as BinaryData seeds in `Source/templates/`):
  1. `templates/doxygen.md`:
     - `## meta`: `preset: doxygen`, `hygieneCommand: ninja doxygen`, `maxHygienePasses: 3`, `headerOnly: true`.
     - `## system` & `## instruction`: verbatim contract rules from `CODING.md` COMMENTS and `doxygen-writer` (no guessing, no `@copydoc` to external targets, `@param` matches signature, `@file` matches filename).
     - `## schema`: strict JSON Schema for per-symbol Doxygen entries (`symbol`, `line`, `brief`, `details`, `params[]`, `returns`).
     - `## format` & `## escape`: deterministic block layout (`/** ... */` single-line vs multi-line) and deterministic escape table (`<` -> `\<`, `>` -> `\>`, `\x1b` -> `\\x1b`, fenced backticks -> `@code`/`@endcode`) — zero hardcoded formatting strings in C++.
  2. `templates/compliance.md`:
     - `## meta`: `preset: compliance`, `applyMode: patch`.
     - `## system`, `## instruction`, `## schema`: syntactic `CODING.md` / `NAMES.md` / `BLESSED` compliance rules + exception traps + JSON `edits[]` schema (`startLine`, `endLine`, `original`, `replacement`, `rule`), verified against live file lines before `saw patch`.
  3. `templates/reformat.md`:
     - Externalizes the mechanical namespace open/close separator banners and `JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR` banner previously hardcoded in `cast/text.md` and `ReformatRouter.cpp`.
- Implement `TemplateRouter` (`Source/TemplateRouter.h` + `Source/TemplateRouter.cpp`):
  - Loads `~/.config/caroline/templates/<templateName>.md` via `CAROLINEModel::getTemplateFile`.
  - Uses `ling` `documentSymbol` (falling back to full-file `saw excerpt` when `ling` is unavailable) to derive exact AST symbol line spans so excerpts are never clipped mid-function.
  - Deterministically renders formatted blocks / validates line-anchored edits from the template's `## format` and `## escape` tables, builds the `saw patch` JSON payload, runs `saw patch` dry-run -> atomic `--apply --expect N`, records `tx-id` in `ledgerPath`.
  - When `hygieneCommand` is set (e.g., `ninja doxygen`) and `applyPatch == true`, runs the hygiene command in `directory`, parses any Doxygen warnings/errors, and loops up to `maxHygienePasses` until zero errors/warnings (or fails closed with verbatim warnings).
- Remove `Source/ReformatRouter.{h,cpp}` and remove hardcoded reformat banners/instructions from `cast/text.md` (keeping `reformatFiles` in `tools.json` mapped cleanly to `TemplateRouter` with `templateName: "reformat"` for backward compatibility, or unified `templateName` + `targetFiles` + `preset` in `tools.json`).
- **Verify:**
  - `caroline --mcp` with `templateName: "doxygen"` on a stripped test header produces zero-warning Doxygen blocks and passes `ninja doxygen` hygiene check.
  - `caroline --mcp` with `templateName: "compliance"` produces valid `saw patch` dry-run with 0 false positives on clean files.
  - Editing `~/.config/caroline/templates/doxygen.md` changes rendered output immediately without recompiling `caroline`.

### Step 4 — `Processor.cpp` & `tools.json` Contract Cleanup (Zero Raw Literals, Clean Dispatch)
**Repo:** `~/Documents/Poems/dev/caroline`
- Move all raw string literals in `Source/Processor.cpp` (`"### whatdbg setBreakpoints\n"`, `"### whatdbg events\n"`, `"### whatdbg stackTrace\n"`, `"### whatdbg locals\n"`, `"### whatdbg evaluate "`) to `cast/text.md` `## tokens`.
- Expose `preset`, `templateName`, and `targetFiles` in `Source/tools.json` and `Source/Manifest.cpp`; ensure `IndexRouter`, `ProfileRouter`, `TraceRouter`, and `EvidenceRouter` default to their corresponding preset (`housekeeper` / `instrumentalist`) when the caller omits `preset`, without hardcoding sampling numbers in C++.
- Build Release (`cast cast/spell.md --no-sign`) and install `~/.local/bin/caroline`.
- **Verify:** Zero compiler warnings; `caroline --version` and `caroline --mcp` `tools/list` + `status` succeed cleanly.

### Step 5 — Retire Pathfinder & Align CAROL Protocol, Agents, Commands, Skills, and Templates
**Repo:** `~/.carol`
- Delete `agents/pathfinder.md`.
- Update core docs:
  - `CAROL.md`: Remove Pathfinder from Roles, Gates, Subagent Reuse, Git, Destructive-Edit Discipline, Debugging, Profiling, and Doxygen. Document the 3-way split explicitly:
    - **CONDUCTOR** owns surgical discovery (`BRIEF`: `saw` + `ling` AST + Doxygen XML + machine grounding).
    - **Instrumentalist** (`caroline --mcp`, `preset: instrumentalist`) owns `cast` builds, `whatdbg` tracing (`traceProgram`), `scout` profiling (`profileManifest`), and read-only `EVIDENCE` (`evidenceCommand`: `git status/log/diff/show`, `log-check`).
    - **Housekeeper** (`caroline --mcp`, `preset: housekeeper` / `doxygen` / `compliance`) owns framework module discovery (`IndexRouter`), post-audit Doxygen pass + XML hygiene loop (`templateName: doxygen`), and `CODING`/`NAMES`/`BLESSED` syntactic compliance refactor (`templateName: compliance`).
  - `CAST.md`, `README.md`, `templates/SPRINT-LOG.md`, `templates/config.yml`, `templates/config.yml.tmpl`.
- Update agent definitions:
  - `agents/conductor.md`: Absorb Pathfinder `BRIEF` protocol (surgical `saw` + `ling` + Doxygen XML discovery); delegate Doxygen & compliance to Housekeeper (`caroline --mcp`); delegate read-only `git`/log evidence, builds, traces, and profiles to Instrumentalist (`caroline --mcp`).
  - `agents/housekeeper.md`: Document `preset` (`housekeeper`, `doxygen`, `compliance`), `templateName` (`~/.config/caroline/templates/`), post-audit Doxygen + hygiene loop, and syntactic compliance refactor.
  - `agents/instrumentalist.md`: Add read-only `EVIDENCE` (`evidenceCommand`: `git-status`, `git-log`, `git-show`, `git-diff`, `log-check`) alongside `cast`, `whatdbg`, and `scout`.
  - `agents/machinist.md`, `agents/oracle.md`: Remove Pathfinder references; Machinist grounds unfamiliar machine surface directly via `saw` and read-only `git` / Instrumentalist `evidenceCommand`; Oracle uses `saw` + `ling` + Housekeeper (`IndexRouter`).
- Update commands & skills:
  - `commands/{audit,goplan,hey,workers}.md`
  - `skills/{doxygen-writer,doxygen-protocol,housekeeper,instrumentalist,inventory-protocol,plan-writer,profile,spec-writer,takeover,trace}/SKILL.md`
  - `agy/skills/{audit,conductor,goplan,hey}/SKILL.md`
- Update `bin/carol`: Remove `Pathfinder` from help text (`line 508`), remove `pathfinder.md` from `symlink_machinist_assets` (`line 898`), and `rm -f "$HOME/.claude/agents/pathfinder.md"` during symlink hygiene.
- **Verify:** `saw find -i pathfinder ~/.carol` returns **0 matches** across all protocol docs, agents, commands, skills, templates, and `bin/carol`.

### Step 6 — Wire All Harnesses (`cc`, `agy`, `opencode`, `amplifier`) & Update Hook Tests
**Repo:** `~/.carol`
- **Shared gate (`claude/hooks/saw-gate.mjs`):**
  - Remove `EXCERPT_AGENT = 'pathfinder'`, `DOXYGEN_TASK_PATTERN`, `isExcerptAgent`, `getExcerptBlocks`, `getReportDenial`, `EXCERPT_MISSING_GATE`, `EXCERPT_CHANGED_GATE`.
  - Simplify `isApplyAgent(agentType)` to `agentType.toLowerCase() === APPLY_AGENT` (`engineer` only). Update `APPLY_GATE` text (Housekeeper handles Doxygen/compliance via `caroline --mcp`, not a Claude subagent).
- **Claude Code (`claude/hooks/register.js` + `claude/hooks/tests/{cases.ts,gate.test.ts,report.test.ts}`):**
  - Remove `READ_ONLY_GIT_AGENT`, `isPathfinderAgent`, `isReadOnlyGitAgent`, `addExcerptReceipts`, `excerptReceipts`, and Pathfinder `SubagentStop` excerpt check.
  - Update `SPECIALIST_AGENTS = ['engineer', 'librarian', 'auditor']`.
  - Update `GIT_GATE` wording (read-only git permitted in main session and via Instrumentalist `caroline --mcp` `evidenceCommand`; never in specialist subagents).
  - Verify `SCOUT_GATE`, `WHATDBG_GATE`, and `USER_MODULES_INFO_GATE` remain enforced.
  - Update and run `claude/hooks/tests/` test suite.
- **Antigravity (`agy/hooks/agy-gate.mjs` + `agy/mcp/worker-server.mjs`):**
  - Remove `pathfinder` from `ROLE_MODELS` in `worker-server.mjs` (leaving `engineer`, `librarian`, `auditor`).
  - Remove `PATHFINDER_AGENT`, `isDoxygenDelegated`, `getReportDenial`, `getSourceLines`, and Pathfinder `invoke_subagent`/`send_message` branches from `agy-gate.mjs`; update `GIT_GATE`.
  - Confirm `agy/mcp_config.json` has `caroline`, `saw`, `ling`, `whatdbg`, `scout`, `worker` wired cleanly.
- **OpenCode (`opencode/opencode.jsonc`, `opencode/HARNESS.md`, `opencode/plugins/carol/{gate.js,index.js,report.js}`, `opencode/plugins/carol/tests/*`):**
  - Add `"caroline": { "type": "local", "command": ["caroline", "--mcp"], "protocol": "2026-07-28" }` to `opencode/opencode.jsonc` `mcp.servers`.
  - Remove `pathfinder` from `opencode.jsonc` `agents`; remove legacy `http://127.0.0.1:9931/v1` `llama.cpp` provider block (superseded by `caroline --mcp`).
  - In `opencode/plugins/carol/gate.js` and `index.js`:
    - Remove `READ_ONLY_GIT_AGENT`, `isReadOnlyGitAgent`, `FOREGROUND_GATE`, and Pathfinder `isExcerptAgent` receipt checks.
    - Add `SCOUT_GATE`, `WHATDBG_GATE`, and `USER_MODULES_INFO_GATE` (`getReadDenial` on `read`) so OpenCode matches `cc` and `agy` 100%.
  - Update `opencode/HARNESS.md` and `opencode/plugins/carol/tests/*`.
- **Amplifier (`amplifier/skill.mjs`):**
  - Remove `agents/pathfinder.md` from `AGENT_FILES` and `@Pathfinder` from `buildSkillMarkdown`.
  - Add `agents/housekeeper.md` and `agents/instrumentalist.md` to `AGENT_FILES` and document `caroline` (`housekeeper` / `instrumentalist`) in Tool Discipline.
  - Re-export the Telecaster skill bundle if applicable.
- **Verify:** All hook/plugin unit tests pass in `claude/hooks/tests` and `opencode/plugins/carol/tests`, plus `agy/hooks/agy-gate.mjs` smoke test (stdin JSON -> expected `allow`/`deny`).

### Step 7 — Prune Unused Local GGUF Models
**Location:** `~/.carol/local/models/`
- Keep only `Qwen3.5-4B-Q4_K_M.gguf` (2.6 GiB).
- Delete the 12 unused benchmark GGUFs (~42+ GiB reclaimed):
  `qwen2.5-coder-7b-instruct-q8_0.gguf`, `qwen2.5-coder-7b-instruct-q4_k_m.gguf`, `Mistral-7B-Instruct-v0.3.Q4_K_M.gguf`, `gemma-4-E4B-it-Q4_K_M.gguf`, `granite-3.3-8b-instruct-Q4_K_M.gguf`, `Mellum2.1-12B-A2.5B-Thinking-Q4_K_M.gguf`, `Phi-4-reasoning-Q4_K_M.gguf`, `Phi-4-mini-reasoning-Q4_K_M.gguf`, `granite-3.3-2b-instruct-Q4_K_M.gguf`, `LFM2.5-2.6B-QAD-Q4_0.gguf`, `qwen2.5-coder-3b-instruct-q4_k_m.gguf`, `qwen2.5-3b-instruct-q4_k_m.gguf`.
- Clean up temporary benchmark sandboxes in `/tmp/` (`/tmp/housekeeper-doxygen-sandbox`, `/tmp/vulkan-doxygen-sandbox`, `/tmp/hk-bench`, `/tmp/compliance-bench`, `/tmp/inst-bench`).
- **Verify:** Directory listing confirms only `Qwen3.5-4B-Q4_K_M.gguf` remains and matches `~/.config/caroline/settings.md`.

### Step 8 — End-to-End Cycle Verification Across All Harnesses
- **`caroline` Live MCP Cycle:**
  1. Housekeeper UMI discovery (`preset: housekeeper`, `IndexRouter` on `jam/user-modules-index.md`) -> valid JSON, exact modules.
  2. Housekeeper Doxygen pass (`templateName: doxygen`, `applyPatch: true` on sandbox header) -> zero-warning Doxygen blocks + hygiene pass clean + `tx-id` recorded.
  3. Housekeeper Compliance refactor (`templateName: compliance`, `applyPatch: false` dry-run on dirty + clean control files) -> catches violations, 0 false positives on clean file.
  4. Instrumentalist Evidence (`preset: instrumentalist`, `evidenceCommand: git-status` + `log-check`) -> exact deterministic counts + verbatim report.
  5. Instrumentalist Build/Trace/Profile (`cast` + `whatdbg` `traceProgram` + `scout` `profileManifest`) -> fails closed on error, unloads VRAM before build, returns `vramBytes: 0` after `unload`.
- **Harness Gate Verification:**
  1. `cc`: run `claude/hooks/tests/` suite -> 100% pass; confirm `~/.claude/agents/pathfinder.md` removed.
  2. `opencode`: run `opencode/plugins/carol/tests/` suite -> 100% pass; confirm `caroline` MCP + `scout`/`whatdbg`/`user-modules-info.md` gates active.
  3. `agy`: run `agy/hooks/agy-gate.mjs` and `agy/mcp/worker-server.mjs` (`tools/list`, `models`) smoke checks -> 0 `pathfinder` roles, all gates active.
  4. Repo-wide check: `saw find -i pathfinder ~/.carol` returns 0 matches; `caroline` Release build has 0 warnings.

---

## Risks & Open Questions

1. **Backward compatibility of `reformatFiles` in `caroline` `tools.json`:** Step 3 maps `reformatFiles` internally to `TemplateRouter` with `templateName: "reformat"` while adding the general `templateName` + `targetFiles` + `preset` interface. Confirm whether ARCHITECT wants `reformatFiles` kept as a convenience alias or removed cleanly in favor of `templateName` + `targetFiles` only.
2. **Legacy `llama.cpp` provider in `opencode/opencode.jsonc`:** Step 6 removes the unused `http://127.0.0.1:9931/v1` `llama.cpp` provider block and registers `caroline --mcp` instead. Confirm if any OpenCode workflow still uses standalone `llama-server` on port `9931`.
3. **Doxygen hygiene command per project:** `templates/doxygen.md` defaults `hygieneCommand` to `ninja doxygen` (matching `doxygen-protocol/SKILL.md`), with per-job override allowed in `mcp__caroline__run` for library repos that use a different build target.
