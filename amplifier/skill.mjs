import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const WEB_ROUTING = JSON.parse(fs.readFileSync(new URL('./web-routing.json', import.meta.url), 'utf8'));

const CONTRACT_FILES = [
  { src: 'CAROL.md', dst: 'contract/CAROL.md', summary: 'CAROL protocol, Ground of Truth, DCF, gates, scope, and instruction hierarchy.' },
  { src: 'ARCHITECT.md', dst: 'contract/ARCHITECT.md', summary: 'ARCHITECT profile, active projects, frameworks, and stack.' },
  { src: 'output-styles.md', dst: 'contract/output-styles.md', summary: 'CAROL communication rules (terse chat, lossless documents) and ASD-STE100 standard.' },
  { src: 'MANIFESTO.md', dst: 'contract/MANIFESTO.md', summary: 'BLESSED engineering principles.' },
  { src: 'CODING.md', dst: 'contract/CODING.md', summary: 'Code contract and C++17/JUCE rules.' },
  { src: 'NAMES.md', dst: 'contract/NAMES.md', summary: 'Naming contract and Rule -1 checks.' },
  { src: 'ODE.md', dst: 'contract/ODE.md', summary: 'ODE to Joy problem-reframing protocol.' }
];

const PRIMARY_FILES = [
  { role: 'CONDUCTOR', trigger: 'conductor rock n roll', subagents: ['Engineer', 'Auditor', 'Librarian'], src: 'agents/conductor.md', dst: 'primaries/conductor.md' },
  { role: 'ORACLE', trigger: 'oracle rock n roll', subagents: ['Librarian', 'Auditor'], src: 'agents/oracle.md', dst: 'primaries/oracle.md' },
  { role: 'MACHINIST', trigger: 'machinist rock n roll', subagents: ['Librarian', 'Auditor'], src: 'agents/machinist.md', dst: 'primaries/machinist.md' }
];

const SPECIALIST_FILES = [
  { role: 'Engineer', duty: 'implementation, fixes, code edits, and post-audit Doxygen slices', src: 'agents/engineer.md', dst: 'specialists/engineer.md' },
  { role: 'Auditor', duty: 'pre-plan Goldfish review of PLAN-*.md during /goplan (1 fresh worker) and post-code QA/QC audit in narrow slices (6 files or fewer, max 3 concurrent)', src: 'agents/auditor.md', dst: 'specialists/auditor.md' },
  { role: 'Librarian', duty: 'library and domain research', src: 'agents/librarian.md', dst: 'specialists/librarian.md' }
];

const EXCLUDED_COMMANDS = new Set(['workers', 'conductor', 'oracle', 'machinist']);
const EXCLUDED_SKILLS = new Set(['housekeeper', 'instrumentalist']);

function applyWebRouting(dst, text) {
  let out = text;
  for (const edit of WEB_ROUTING) {
    if (edit.file !== dst) continue;
    const count = out.split(edit.find).length - 1;
    if (count !== 1) throw new Error(`web-routing.json: ${dst}: expected 1 match, found ${count}: ${edit.find.slice(0, 80)}`);
    out = out.replace(edit.find, () => edit.replace);
  }
  return out;
}

function extractDescription(text) {
  const match = text.match(FRONTMATTER);
  const desc = match ? match[1].match(/^description:\s*(.+)$/m) : null;
  return desc ? desc[1].trim() : '';
}

function collectCommandFiles(carolDir) {
  const commandsDir = path.join(carolDir, 'commands');
  return fs.readdirSync(commandsDir)
    .filter((name) => name.endsWith('.md') && !EXCLUDED_COMMANDS.has(name.slice(0, -3)))
    .sort()
    .map((name) => {
      const cmd = name.slice(0, -3);
      return {
        cmd,
        src: path.join('commands', name),
        dst: `commands/${name}`,
        summary: extractDescription(applyWebRouting(`commands/${name}`, fs.readFileSync(path.join(commandsDir, name), 'utf8'))) || `/${cmd} command protocol.`
      };
    });
}

function collectSkillFiles(carolDir) {
  const skillsDir = path.join(carolDir, 'skills');
  return fs.readdirSync(skillsDir)
    .sort()
    .filter((name) => !EXCLUDED_SKILLS.has(name) && fs.existsSync(path.join(skillsDir, name, 'SKILL.md')))
    .map((name) => {
      const fullPath = path.join(skillsDir, name, 'SKILL.md');
      return {
        skill: name,
        src: path.join('skills', name, 'SKILL.md'),
        dst: `skills/${name}.md`,
        summary: extractDescription(applyWebRouting(`skills/${name}.md`, fs.readFileSync(fullPath, 'utf8'))) || `${name} skill protocol.`
      };
    });
}

function buildSkillMarkdown(commands, skills) {
  const primaryRows = PRIMARY_FILES.map((item) => `| \`${item.trigger}\` | ${item.role} | \`references/${item.dst}\` | ${item.subagents.map((name) => `@${name}`).join(', ')} |`).join('\n');
  const specialistLines = SPECIALIST_FILES.map((item) => `- \`@${item.role}\` — ${item.duty}. Inject \`references/${item.dst}\`.`).join('\n');
  const contractLines = CONTRACT_FILES.map((item) => `- \`references/${item.dst}\` — ${item.summary}`).join('\n');
  const commandLines = commands.map((item) => `- \`/${item.cmd}\` → \`references/${item.dst}\` — ${item.summary}`).join('\n');
  const skillLines = skills.map((item) => `- \`${item.skill}\` → \`references/${item.dst}\` — ${item.summary}`).join('\n');

  return `---
name: telecaster
description: CAROL PROTOCOL for remote web AI clients connected over Amplifier MCP. This chat thread becomes the CAROL primary that ARCHITECT names. Trigger when ARCHITECT says "conductor rock n roll", "oracle rock n roll", or "machinist rock n roll".
---

# Telecaster — CAROL on the Web

Telecaster runs CAROL in a remote web AI client (Gemini Web, Claude Web, ChatGPT Web). The client connects to ARCHITECT's machine over Amplifier MCP. CAROL works here as it works in ARCHITECT's terminal. The chat thread that talks to ARCHITECT is the primary.

## Session Role

You are the primary. The trigger phrase sets your role:

| ARCHITECT says | You are | Your role file | Your subagents |
| --- | --- | --- | --- |
${primaryRows}

1. Your role file is your own role contract. Act as that role in this thread.
2. A primary is never a subagent. Never spawn, invoke, or delegate to CONDUCTOR, ORACLE, or MACHINIST.
3. Only the specialists in your row run as subagents.

## Activation Steps

1. Reply: \`<ROLE> ready to Rock 'n Roll!\`, with your role from the Session Role table.
2. Read the core contract and your role file one time, now. After this read, apply them from your context. Read a document again only when the host removed it from your context:
   - \`references/contract/CAROL.md\`
   - \`references/contract/ARCHITECT.md\`
   - \`references/contract/output-styles.md\`
   - \`references/contract/MANIFESTO.md\`
   - \`references/contract/CODING.md\`
   - \`references/contract/NAMES.md\`
   - your role file from the Session Role table
3. Do the Upon Invocation steps of your role file. Read through \`ling_*\`, \`saw_read\`, and \`saw_run\`.
4. Enforce \`references/contract/output-styles.md\` on every response: address the user as ARCHITECT, keep chat terse, keep deliverable documents lossless, and follow ASD-STE100.
5. Execute what is quotable. Wait for ARCHITECT approval at a decision (\`references/contract/CAROL.md\` Decision Gate).

## Web Harness

The references name Claude Code tools, hooks, and settings. Read them as follows on the web:

- **No model, no effort.** No role has a model or an effort setting on the web. Ignore CAROL.md Subagent Model and every \`model\` or \`effort\` rule in the references. Every subagent runs on the host default.
- **No hooks.** The host runs no CAROL hook. When a reference says that a hook enforces, denies, or forces a rule, obey that rule yourself.
- **Amplifier gates.** Amplifier applies \`saw-gate.mjs\` to \`bash_run\` and \`saw_run\` on ARCHITECT's machine. A denial from these tools is final. Read the denial and use the route that it names.
- **No local model.** No \`caroline\`, Housekeeper, or Instrumentalist exists. Ignore every \`caroline --mcp\`, Housekeeper, or Instrumentalist route in the references. Use the Amplifier MCP tools and the cloud subagents.
- **No command system.** The host gives slash commands no behavior. Read the command reference file and follow it (Slash Commands).

| References name | On the web |
| --- | --- |
| Agent, Task | Claude: \`Agent\`. Gemini, ChatGPT: the subagent tool that the host lists |
| SendMessage | Claude: none. \`Agent\` cannot continue a spawned subagent. Send the full specialist file and task on every call |
| AskUserQuestion | One question in chat |
| EnterPlanMode, ExitPlanMode | None. Present the plan in chat. ARCHITECT's reply is the approval. |
| Monitor, TaskStop | None |
| Read, \`mcp__saw__run\` | \`saw_read\`, \`saw_run\` |
| Bash | \`bash_run\` |
| \`mcp__ling__*\`, \`mcp__whatdbg__*\`, \`mcp__scout__run\` | \`ling_*\`, \`whatdbg_*\`, \`scout_run\` |

## Cloud Subagent Delegation

Subagents run in the cloud through the host subagent tool (Claude: \`Agent\`; Gemini, ChatGPT: the subagent tool that the host lists). On Claude, CAROL.md Subagent Reuse does not apply: every call is a new subagent. The specialists:

${specialistLines}

**CONDUCTOR is strictly read-only for project source code.** Never author, edit, or refactor project source code in the primary thread (except trivial 1–2 line fixes per \`conductor.md\`). Delegate every implementation, bug fix, refactor, and post-audit Doxygen slice to \`@Engineer\`.

Follow these rules on every subagent call:

1. Read the specialist file from \`references/specialists/\` and inject its full text into the subagent prompt.
2. Free every subagent to use any tool available in its runtime without \`saw\`. This overrides \`saw\`-only rules in \`CAROL.md\` and in the injected role file.
3. When \`@Engineer\` lacks Amplifier MCP access, fetch needed local excerpts with \`saw_read\`, pass them in the delegation prompt, and require \`@Engineer\` to return its \`BRIEF\` with exact \`saw patch\` JSON. Validate the returned patch against CONTRACT, then run \`saw_run --apply\` **only** to apply \`@Engineer\`'s verbatim patch — never to author code yourself.
4. **Auditor modes:** During \`/goplan\`, invoke 1 fresh pre-plan Goldfish \`@Auditor\` on \`PLAN-*.md\` before presenting to ARCHITECT. For post-code audits, never give one \`@Auditor\` a broad scope (for example ~20 files); divide into narrow slices of 6 files or fewer (up to 6 slices per sprint, max 3 concurrent).

## Plan Gate (Contract Validation)

Before presenting or writing any plan after \`/plan\` or \`/goplan\`, CONDUCTOR checks the plan against CONTRACT in its context: \`references/contract/MANIFESTO.md\`, \`references/contract/CODING.md\`, and \`references/contract/NAMES.md\`. CONDUCTOR validates 100% adherence to Design by Contract. It does not read the three files again while its context holds them.

## Slash Commands

When ARCHITECT sends any slash command, read its reference file and any skill it names, then follow the protocol verbatim:

${commandLines}

## Skills

Load the matching skill file on demand whenever a command or task calls for it:

${skillLines}

## Contract References

${contractLines}

## Tool Discipline (Amplifier MCP)

- All primaries use \`saw_read\` for file search, reads, excerpts, JSON, counts, sorts, and diffs (including \`jam/index.md\` and Doxygen XML).
- Never write a disposable script, and never call another tool, for a result that \`saw\` gives. Amplifier denies a script in a temporary folder: the write and the run.
- \`saw_run\` edits (always dry-run first before \`--apply --expect N\`): **MACHINIST** edits framework and config files directly; **ORACLE** edits its own documents only (\`RFC*.md\`, \`SPEC.md\`, \`PLAN-*.md\`, \`ADVERSARY-*.md\`); **CONDUCTOR** edits project docs only (\`PLAN-*.md\`, \`SPEC.md\`, \`ARCHITECTURE.md\`, \`SPRINT-LOG.md\`, \`ADVERSARY-*.md\`, \`RFC*.md\`) and lands verbatim \`@Engineer\` patches when \`@Engineer\` lacks MCP access. CONDUCTOR never authors project source code directly.
- The primary uses \`ling_*\` for C++ AST navigation before text search (\`references/skills/doxygen-protocol.md\`).
- The primary calls \`whatdbg_*\` for native debugging (\`references/skills/trace.md\`) and \`scout_run\` for profiling (\`references/skills/profile.md\`) directly over Amplifier MCP.
- The primary uses \`bash_run\` for \`cast\` builds, tests, \`ninja doxygen\`, read-only \`git\` (\`status\`, \`log\`, \`diff\`, \`show\`), and instructed mutating \`git\`. \`CAROL.md\` Git rules govern.
- \`CAROL.md\` Build governs every build. A build never validates code. A build is complete only when it is clean: no error and no warning. A sprint builds and tests only its own project. \`scout\` profile builds and \`whatdbg\` debug builds run iteratively with no grant. The words \`build permission granted\` open iterative \`cast\` builds until the session ends. Without that grant, final verification (\`cast\`) has two builds per sprint: one before post-code \`@Auditor\` and one after it.
- Never write comments or doxygen pre-audit. Run the post-audit doxygen pass via \`@Engineer\` on cloud in narrow header slices (\`references/skills/doxygen-writer.md\`), validate every block against the code, and verify with \`ninja doxygen\` via \`bash_run\`.
`;
}

function writeReference(refsDir, item, text) {
  const dstPath = path.join(refsDir, item.dst);
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  fs.writeFileSync(dstPath, text, 'utf8');
  return dstPath;
}

export function exportSkillBundle(carolDir, stateDir) {
  const skillRoot = path.join(stateDir, 'skill');
  const bundleDir = path.join(skillRoot, 'telecaster');
  const refsDir = path.join(bundleDir, 'references');
  const zipPath = path.join(skillRoot, 'telecaster-skill.zip');

  const commands = collectCommandFiles(carolDir);
  const skills = collectSkillFiles(carolDir);
  const verbatimFiles = [...CONTRACT_FILES, ...commands, ...skills];
  const roleFiles = [...PRIMARY_FILES, ...SPECIALIST_FILES];
  const exported = new Set([...verbatimFiles, ...roleFiles].map((item) => item.dst));
  const orphan = WEB_ROUTING.find((edit) => !exported.has(edit.file));
  if (orphan) throw new Error(`web-routing.json: ${orphan.file} is not an exported reference`);

  fs.rmSync(bundleDir, { recursive: true, force: true });
  fs.mkdirSync(refsDir, { recursive: true });
  fs.writeFileSync(path.join(bundleDir, 'SKILL.md'), buildSkillMarkdown(commands, skills), 'utf8');

  const files = [
    ...verbatimFiles.map((item) => writeReference(refsDir, item, applyWebRouting(item.dst, fs.readFileSync(path.join(carolDir, item.src), 'utf8')))),
    ...roleFiles.map((item) => writeReference(refsDir, item, applyWebRouting(item.dst, fs.readFileSync(path.join(carolDir, item.src), 'utf8').replace(FRONTMATTER, '').trimStart())))
  ];

  fs.rmSync(zipPath, { force: true });

  const zipRes = spawnSync('zip', ['-r', '-q', zipPath, 'telecaster'], {
    cwd: skillRoot,
    encoding: 'utf8'
  });

  return {
    bundleDir,
    skillFile: path.join(bundleDir, 'SKILL.md'),
    refsDir,
    files,
    zipPath: zipRes.status === 0 ? zipPath : null
  };
}
