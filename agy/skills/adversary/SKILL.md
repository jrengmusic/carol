---
name: adversary
description: Hand the audit of the current sprint to independent AUDITOR and CONDUCTOR sessions - CONDUCTOR writes ADVERSARY-<subject>.md, format from the adversary-writer skill
---

Primary must be active (CONDUCTOR). The audit of this sprint moves to two independent sessions. An AUDITOR session audits and writes its findings into the brief. A CONDUCTOR session validates and resolves the findings, runs the post-audit build and the doxygen pass, and writes its report into the brief.

Load the `adversary-writer` skill. Follow it exactly. Write the brief, with the complete file scope of every repository that the sprint touched.

Then stop. Edit no file in the Audit Scope until the brief's **Status** is `Reported`. Run `/log` only after that.
