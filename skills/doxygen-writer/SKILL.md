---
name: doxygen-writer
description: Writes doxygen blocks in C++ headers in the dedicated post-audit pass via Housekeeper (caroline --mcp templateName="doxygen") using ~/.config/caroline/templates/doxygen.md.
---

# Doxygen Writer

This skill governs the post-audit Doxygen pass.

- Do not copy the style of an earlier doxygen block.
- Do not guess. Write no rationale that a read of the code does not support.

## Contract

- **Writer:** Housekeeper (`caroline --mcp`, `templateName: "doxygen"`, `preset: "doxygen"`), invoked by CONDUCTOR with one header per call (`targetFiles: ["Source/Foo.h"]`) and `hygieneCommand: "ninja doxygen"`. Formatting layout and escape rules live in `~/.config/caroline/templates/doxygen.md` (zero hardcode).
- **Small-Slice Loop & Patience:** Run one header per call in a loop, wait for each run to finish, and validate before moving to the next header. Never batch many headers into one call. Never bypass Housekeeper to `@Engineer` or `@Auditor` because a run takes time or needs a second pass.
- **Validator & 1–2 Line Fix Authority:** CONDUCTOR reads every generated block against the header and `.cpp` implementation before accepting the pass. When a generated block has a 1–2 line prose inaccuracy, CONDUCTOR fixes those 1–2 lines directly via `saw` (dry-run → `--apply --expect N`). For missing blocks or major omissions, narrow the slice and re-run Housekeeper; if the pipeline itself breaks, fix `caroline` or `~/.config/caroline/templates/doxygen.md`.
- **Timing:** CAROL.md Code Hygiene (post-audit pass only).
- **Content:** CODING.md COMMENTS. The code is the source of truth. A block never excuses a contract violation — fix the code, not the prose.

## Tags & Mechanics

- `@brief`: one sentence — why the symbol exists.
- Body: domain/implementation rationale only when `@brief` does not cover it.
- `@param`: exact match to the C++ signature parameter names.
- `@return`: what the caller receives.
- **Zero warnings:** `hygieneCommand` (`ninja doxygen`) must finish with zero warnings/errors.
- **Header only:** Document in `.h` only (`headerOnly: true` in `templates/doxygen.md`).
- **Escape markup:** Handled deterministically by `## escapes` in `~/.config/caroline/templates/doxygen.md` (`\<`, `\>`, `\\x1b`, `@code`/`@endcode`).
- **No `@copydoc` to external targets.**

## Delivery

1. For each audited header, invoke `mcp__caroline__run` with `templateName: "doxygen"`, `targetFiles: ["<header>"]`, `ledgerPath`, `applyPatch: true`, and `hygieneCommand: "ninja doxygen"`.
2. Read every generated block against the header and `.cpp`, fix any 1–2 line prose inaccuracies directly via `saw`, and confirm zero Doxygen warnings.
3. Call `mcp__caroline__unload` when the pass completes.
4. Report the changed headers in chat; do not repeat the blocks in chat.
