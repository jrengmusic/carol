# RFC — Diagnostics Contract Update and Doxygen Vendored-Directory Excludes
Date: 2026-12-12
Status: Ready for MACHINIST handoff
Author: CONDUCTOR
Targets: `~/.carol/CAROL.md`, `~/.carol/CODING.md`, `~/.carol/ODE.md`, `~/.config/nvim/lua/core/doxygen.lua`

## Problem Statement

JAM Sprint 211 replaced `jam::debug::Log` and JUCE's `Logger`/`FileLogger`/`DBG`/`jassert` with one cross-platform diagnostics SSOT: `jam::Logger`, `EXPECT` (`EXPECT_FALSE`, `EXPECT_QUIET`), and `LOG`. Sprint 211 also folded FreeType into `jam_graphics` and vendored zlib, libpng, HarfBuzz, and SheenBidi inside `jam_graphics`.

Two machine-level artifacts outside `jam/` now diverge from the codebase:

1. The CAROL contract files still mandate `debug::Log` and forbid `DBG` without naming `Logger`, `LOG`, or `EXPECT`.
2. The Neovim library Doxygen generator excludes `freetype` only. It scans the four newly vendored directories (`harfbuzz`, `sheenbidi`, `zlib`, `pnglib`) and emits hundreds of GTK-Doc warnings from HarfBuzz headers.

## Research Summary

### 1. Contract references to `debug::Log` and `DBG`

`saw find` across `~/.carol/` found every remaining reference:

- `~/.carol/CAROL.md:209-210`: `` `debug::Log` for diagnostics — each framework's own namespace; DBG never. ``
- `~/.carol/CAROL.md:479`: `` Then instrument implicated call sites with `debug::Log`, read the ephemeral log ``
- `~/.carol/CODING.md:1080`: `` - **No `DBG` for diagnostics** — use `debug::Log` exclusively. `DBG` is forbidden. ``
- `~/.carol/CODING.md:1106-1108`: `` **`DBG` is forbidden** for diagnostic instrumentation — it is a JUCE macro that bypasses the structured log channel and leaves no file-based trace. `` and `` **Use `debug::Log` exclusively** — each framework provides it in its own namespace. ``
- `~/.carol/ODE.md:150`: `` Use `debug::Log` exclusively — each framework provides it in its own namespace. `DBG` is forbidden ``

### 2. Landed JAM implementation (Sprint 211)

- `jam/jam_core/debug/jam_Logger.h` and `jam_Logger.cpp`: `class Logger : public Instance<Logger>` with `explicit Logger (const File&)`, `static void write (...)`, `static void outputDebugString (std::string_view)`, and `struct Timer`. `jam_Log.{h,cpp}` are deleted.
- `jam/jam_core/system/jam_PlatformDefs.h:47-91`: defines framework-neutral `EXPECT`, `EXPECT_FALSE`, `EXPECT_QUIET`, and `LOG` (synced to KANJUT and CIUM).
- `jam/jam_core/system/jam_PlatformDefs.h:186-202`: defines the JUCE-absent drop-in bridge mapping `DBG` to `LOG` and `jassert`/`jassertfalse`/`jassertquiet` to `EXPECT`/`EXPECT_FALSE`/`EXPECT_QUIET`.
- `jam/jam_core/debug/jam_LeakDetector.cpp:246-315`: routes leak and mismatch diagnostics through `jam::Logger::write` with a one-time `std::atexit` exit report.

### 3. Doxygen exclude list

- Observed run (`<leader>bd` in `jam`): Doxygen scanned `jam/jam_graphics/fonts/harfbuzz/*.h` and emitted hundreds of `Found unknown command '@...'` warnings on HarfBuzz GTK-Doc comments.
- `~/.config/nvim/scripts/build-doxygen.sh:52` runs `doxygen "$LIB_DOXYFILE"`.
- `~/.config/nvim/doxygen/Doxyfile.lib:31` sets `EXCLUDE_PATTERNS = __EXCLUDE_PATTERNS__`.
- `~/.config/nvim/lua/core/doxygen.lua:57-76` defines `VENDOR_DIR_NAMES` and expands each entry into `*/<name>/*`:
  `sdk`, `freetype`, `vma`, `glm`, `moltenVK`, `vulkan`, `spv`, `clap`.
- `harfbuzz`, `sheenbidi`, `zlib`, and `pnglib` are absent from `VENDOR_DIR_NAMES`.

### 4. ARCHITECT verbatim rulings (Sprint 211)

- Contract update: "Change CONTRACT: the SSOT is jam::Logger, with a DBG drop-in macro that routes through it. MACHINIST updates CODING.md:1080, CODING.md:1104-1110 and the AGENTS.md Code Contract to name the new SSOT."
- Macro names: "we need better name for JAM_DBG JAM_ASSERT possibly one word like juce, because this will be used a lot, netral word because this is will be synced to KANJUT and CIUM" -> "EXPECT" and "LOG".
- RFC request: "write RFC for machinist at ~/.carol/ to update CONTRACT and fix config".

## Principles and Rationale

- **S — Single Source of Truth:** Contract files and Doxygen config must match the landed codebase. Stale `debug::Log` rules cause agents to emit broken calls or reject valid `Logger` / `LOG` / `EXPECT` code.
- **E — Explicit:** Naming `Logger::write`, `LOG`, and `EXPECT` explicitly in `CAROL.md`, `CODING.md`, and `ODE.md` removes ambiguity across JAM, KANJUT, and CIUM.
- **L — Lean:** Adding four names to `VENDOR_DIR_NAMES` reuses the existing exclude generator in `doxygen.lua:71-76` with zero new logic.
- **Considered and rejected:** Editing third-party HarfBuzz comments to silence Doxygen warnings. Rejected because upstream vendored trees must stay unmodified (SSOT).

## Scaffold

### 1. `~/.config/nvim/lua/core/doxygen.lua:57-66`

```lua
local VENDOR_DIR_NAMES = {
  'sdk',
  'freetype',
  'harfbuzz',
  'sheenbidi',
  'zlib',
  'pnglib',
  'vma',
  'glm',
  'moltenVK',
  'vulkan',
  'spv',
  'clap',
}
```

### 2. `~/.carol/CAROL.md:209-210` and `:479`

- Line 209-210: replace `` `debug::Log` for diagnostics — each framework's own namespace; DBG never. `` with `` `Logger::write` for persistent diagnostics (each framework's own namespace), `LOG` for debug-only output, and `EXPECT` for assertions; JUCE `DBG` never. ``
- Line 479: replace `` `debug::Log` `` with `` `Logger::write` ``.

### 3. `~/.carol/CODING.md:1080` and `:1104-1110`

- Line 1080: replace `No DBG for diagnostics — use debug::Log exclusively` with `Use Logger::write for structured diagnostics, LOG for debug-only output, and EXPECT for assertions — raw JUCE DBG is forbidden`.
- Lines 1104-1110 (`## DIAGNOSTICS`): state that `Logger` (each framework's own namespace) is the diagnostics SSOT, `LOG` routes debug-only output through `Logger::outputDebugString`, `EXPECT` (`EXPECT_FALSE`, `EXPECT_QUIET`) handles assertions, and raw JUCE `DBG` is forbidden.

### 4. `~/.carol/ODE.md:150`

- Line 150: replace `` Use `debug::Log` exclusively `` with `` Use `Logger::write` exclusively ``.

## BLESSED Compliance Checklist
- [x] Bounds  - [x] Lean  - [x] Explicit  - [x] SSOT
- [x] Stateless  - [x] Encapsulation  - [x] Deterministic

## Open Questions

None. All contract updates and config changes trace directly to ARCHITECT's verbatim rulings and observed Doxygen output.

## Handoff Notes

- Follow the `carol-update-protocol` skill when editing `~/.carol/` so all harness copies (`AGENTS.md`, `CLAUDE.md`, plugins, skills) stay in sync.
- Run `<leader>bd` in `jam` after updating `doxygen.lua` to confirm zero warnings in `Building library docs...`.
- Note: KANJUT and CIUM still use `debug::Log` until synced from JAM; keep the contract wording framework-neutral (`Logger`, `LOG`, `EXPECT`).
