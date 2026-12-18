---
description: Comprehensive audit of the last N sprints via @Auditor — code smells, contract violations, dead code, refactors, stale docs, clean sweep, Housekeeper doxygen pass, then /log
argument-hint: [N sprints, default 1 | ADVERSARY-<subject>.md]
---

Primary must be active (CONDUCTOR). Invoke `@Auditor` for a comprehensive audit of the **last $ARGUMENTS sprint(s)** recorded in `carol/SPRINT-LOG.md`. If `$ARGUMENTS` is empty, default to the **last 1 sprint**. Read the log, identify the sprint range (latest entries first), and hand Auditor the explicit file scope tracked for those sprints.

**Adversary flow:** when ARCHITECT points to an `ADVERSARY-<subject>.md` brief, load the `adversary-writer` skill. In code mode, the Audit Scope of the brief replaces the sprint range of `carol/SPRINT-LOG.md`. An ORACLE session runs the audit and writes the findings into the brief. Any CONDUCTOR session, the main session included, validates and resolves them, runs the post-audit build and the doxygen pass, and writes the Adversary Report. The main session runs `/log` after the report.

**Audit rule:** the audit is independent and runs after ARCHITECT's runtime verification. `@Auditor` is the double check with no bias from the implementation work. Never give one `@Auditor` a broad scope (for example ~20 files). Always divide the tracked files into narrow slices of 6 files or fewer per worker (up to 6 slices per sprint, max 3 concurrent) so no worker hits the 10m agy timeout or 15m Claude Code watchdog. Never invoke `@Auditor` for one implementation step: each step is validated by CONDUCTOR's own read against CONTRACT and the PLAN.

**Scope rule:** initial scope is the files tracked in the selected sprint entries. Auditor may discover broader scope through entanglement (callers, callees, shared headers, coupled modules, reverse dependencies). **Any finding within the discovered scope — narrow or broad — must be resolved.** Entanglement is not an excuse to defer.

Audit scope — all of the following, no omissions:

- **Code smells** — find smell signatures: god objects, long functions, deep conditional chains, magic values, shadow state. Cite the MANIFESTO.md rule each smell breaks.
- **Refactoring opportunities** — find repetition and redundancy. Find SSOT contract violations. Collapse duplicate truth into one definition.
- **BLESSED compliance / design-by-contract adherence** against `~/.carol/MANIFESTO.md`, `~/.carol/CODING.md`, `~/.carol/NAMES.md` — **violations introduced in prior sprints are NEVER ignored.** If Auditor encounters them anywhere in the discovered scope, they are in scope and must be resolved.
- **Dead code removal** — unused code, garbage helpers, unnecessary forwarders/dispatchers, leftover diagnostics.
- **Stale documentation** — needs updating or adding: README, inline prose comments, non-doxygen documentation. Doxygen is never an Auditor finding — it is Housekeeper's dedicated pass, below.
- **Project root docs sync** — `DEBT.md`, `ARCHITECTURE.md`, `SPEC.md`, `README.md` must reflect current codebase state (codebase is SSOT). Classify each mismatch as **Missing implementation**, **Intentional deviation** (cite the ARCHITECT ruling or decision record), or **Unexplained deviation** (fix code or doc per SSOT). Update stale references, signatures, paths, component names, and data-flow descriptions; add missing documentation for new code; delete `PLAN-*.md` files whose objective is complete.
- **Clean sweep** — resolve every Auditor finding before the next sprint is logged. No deferral. No gate. No ratification needed to act on a confirmed finding. Check each finding and claim against BLESSED / Design by Contract before you accept it. Resolve a claim as a real violation only when it cites a contract clause.

Auditor reports findings to the active primary (CONDUCTOR), who processes and resolves them. Auditor never runs `/log` — that command belongs to CONDUCTOR only.

Once every finding is resolved, CONDUCTOR invokes Housekeeper (`mcp__caroline__run`, `templateName: "doxygen"`, `applyPatch: true`, `hygieneCommand: "ninja doxygen"`) over the audited headers, one header per call in a patient loop — never Auditor or Engineer. CONDUCTOR reads every generated block against the code, fixes any 1–2 line prose inaccuracies directly via `saw`, and unloads Housekeeper before accepting the pass (`doxygen-writer` skill).

Only after the doxygen pass is clean does the primary run `/log` to close the sprint. In the adversary flow, the resolving session writes the Adversary Report before `/log` (`adversary-writer` skill).
