---
name: doxygen-writer
description: The post-audit Doxygen pass that CONDUCTOR writes itself at the end of a sprint. Gives the content rules (why, how, when, example), the tags, the escapes, and the verification for C++ header documentation.
---

# Doxygen Writer

This skill governs the post-audit Doxygen pass.

## Writer and timing

- CONDUCTOR writes each block itself, with `saw`. It never gives the pass to Housekeeper, `@Engineer`, or `@Auditor`.
- The pass runs at the end of a sprint. It runs after the audit fixes and before `/log` (CAROL.md Code Hygiene).

## Quality

- Be thorough and comprehensive. Document each declaration in each audited header.
- Write prose that is equal to the JUCE documentation or better.
- Never write what the code does. The code must explain itself. Delete a sentence that a reader gets from the declaration.
- Document the rationale:
  - **Why:** the problem that the symbol solves, and the constraint that gives it this shape.
  - **How:** the order of calls, ownership, lifetime, threads, and preconditions.
  - **When:** the case that needs the symbol, the case that does not, and the sibling to use then.
- Give an example. Each class, and each function with a call order that is not obvious, has a `@code{.cpp}` block. The example uses the real API.
- Content: CODING.md COMMENTS. The code is the source of truth. A block never excuses a contract violation: fix the code, not the prose.
- Do not guess. Write no rationale that a read does not support.

## Established pattern

Read these blocks before you write. They are in `~/Documents/Poems/dev/jam/`.

| File | Shows |
| :--- | :--- |
| `jam_data_structures/model/jam_Model.h` (class block) | Why the class exists, when to use it, an example with threads. |
| `jam_core/containers/jam_StateExchange.h` (class block) | Mechanism rationale, concurrency invariants, an example. |
| `jam_core/text/jam_String.h` (class block) | When to use a sibling type, preconditions, an example. |

A one-line block that only repeats its declaration is not the pattern. Replace such a block in an audited header.

## Tags and mechanics

- `@brief`: one sentence. It says why the symbol exists.
- Body: the why, how, and when.
- `@param`: the exact signature name. Give the contract that the type cannot give: unit, range, ownership, lifetime.
- `@return`: what the caller can rely on, and in which condition.
- `@pre`, `@see`: the precondition, and the sibling.
- **Header only:** document in `.h` only.
- **Escapes** outside `@code`: `\<`, `\>`, `\\x1b`.
- **No `@copydoc` to external targets.**
- **Zero warnings:** `ninja doxygen` finishes with no warning and no error.

## Procedure

1. List the audited headers.
2. For one header, read the header, its `.cpp`, and the call sites (`ling` `findReferences`).
3. Write the blocks of that header.
4. Do steps 2 and 3 for each next header.
5. Run `ninja doxygen`. Fix each warning. Run it again until it is clean.
6. Report the changed headers in chat. Do not repeat the blocks in chat.
