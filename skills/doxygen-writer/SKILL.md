---
name: doxygen-writer
description: Writes doxygen blocks in C++ headers in the dedicated post-audit pass via Housekeeper (caroline --mcp templateName="doxygen") using ~/.config/caroline/templates/doxygen.md.
---

# Doxygen Writer

This skill governs the post-audit Doxygen pass.

- Do not copy the style of an earlier doxygen block.
- Do not guess. Write no rationale that a read of the code does not support.

## Contract

- **Writer:** Housekeeper (`caroline --mcp`, `templateName: "doxygen"`, `preset: "doxygen"`), invoked by CONDUCTOR with exact `targetFiles` and `hygieneCommand: "ninja doxygen"`. Formatting layout and escape rules live in `~/.config/caroline/templates/doxygen.md` (zero hardcode).
- **Validator:** CONDUCTOR validates every generated block against the header and `.cpp` code before accepting the pass.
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

1. Invoke `mcp__caroline__run` with `templateName: "doxygen"`, `targetFiles`, `ledgerPath`, `applyPatch: true`, `hygieneCommand: "ninja doxygen"`.
2. Confirm zero warnings and inspect the diff (`saw` or `git diff`).
3. Report the changed headers in chat; do not repeat the blocks in chat.
