---
description: Hand the review of an unlocked PLAN or the audit of the current sprint to an independent ORACLE session - writes ADVERSARY-<subject>.md, format from the adversary-writer skill
argument-hint: [plan]
---

Arguments: `$ARGUMENTS`

Load the `adversary-writer` skill. Follow it exactly.

**`plan` — plan mode.** The author of the PLAN must be active (CONDUCTOR or ORACLE).

1. Write the brief with **Mode** `Plan`. Then stop.
2. An independent ORACLE session attacks the PLAN and writes its findings into the brief.
3. Do not edit the PLAN until **Status** is `Audited`. Then validate and resolve the findings in the PLAN, and present it again.

**No argument — code mode.** CONDUCTOR must be active.

1. Write the brief with **Mode** `Code`, and with the complete file scope of every repository that the sprint touched. Then stop.
2. An independent ORACLE session audits and writes its findings into the brief.
3. Any CONDUCTOR session, the main session included, validates and resolves the findings, runs the post-audit build and the doxygen pass, and writes its report into the brief.
4. Edit no file in the Audit Scope until **Status** is `Audited`. Run `/log` only after **Status** is `Reported`.
