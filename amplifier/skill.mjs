import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CONTRACT_FILES = [
  { src: 'CAROL.md', dst: 'contract/CAROL.md', summary: 'CAROL protocol, Ground of Truth, DCF, gates, scope, and instruction hierarchy.' },
  { src: 'ARCHITECT.md', dst: 'contract/ARCHITECT.md', summary: 'ARCHITECT profile, active projects, frameworks, and stack.' },
  { src: 'output-styles.md', dst: 'contract/output-styles.md', summary: 'CAROL communication rules (terse chat, lossless documents) and ASD-STE100 standard.' },
  { src: 'MANIFESTO.md', dst: 'contract/MANIFESTO.md', summary: 'BLESSED engineering principles.' },
  { src: 'CODING.md', dst: 'contract/CODING.md', summary: 'Code contract and C++17/JUCE rules.' },
  { src: 'NAMES.md', dst: 'contract/NAMES.md', summary: 'Naming contract and Rule -1 checks.' },
  { src: 'ODE.md', dst: 'contract/ODE.md', summary: 'ODE to Joy problem-reframing protocol.' }
];

const AGENT_FILES = [
  { src: 'agents/conductor.md', dst: 'agents/conductor.md', summary: 'CONDUCTOR primary lifecycle, Design by Contract Filter, delegation, and completion.' },
  { src: 'agents/engineer.md', dst: 'agents/engineer.md', summary: 'Engineer specialist (API-First, Fix Discipline, BLESSED implementation) — inject into @Engineer prompts.' },
  { src: 'agents/auditor.md', dst: 'agents/auditor.md', summary: 'Auditor specialist (QA/QC, Finding Validity, Lean 300/30/3) — inject into @Auditor prompts.' },
  { src: 'agents/librarian.md', dst: 'agents/librarian.md', summary: 'Librarian specialist (library-mode and domain-mode research) — inject into @Librarian prompts.' }
];

const EXCLUDED_COMMANDS = new Set(['workers']);
const EXCLUDED_SKILLS = new Set(['housekeeper', 'instrumentalist']);

function extractDescription(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return '';
  const desc = match[1].match(/^description:\s*(.+)$/m);
  return desc ? desc[1].trim() : '';
}

function collectCommandFiles(carolDir) {
  const commandsDir = path.join(carolDir, 'commands');
  if (!fs.existsSync(commandsDir)) return [];
  return fs.readdirSync(commandsDir)
    .filter((name) => name.endsWith('.md') && !EXCLUDED_COMMANDS.has(name.slice(0, -3)))
    .sort()
    .map((name) => {
      const cmd = name.slice(0, -3);
      const fullPath = path.join(commandsDir, name);
      return {
        cmd,
        src: path.join('commands', name),
        dst: `commands/${name}`,
        summary: extractDescription(fullPath) || `/${cmd} command protocol.`
      };
    });
}

function collectSkillFiles(carolDir) {
  const skillsDir = path.join(carolDir, 'skills');
  if (!fs.existsSync(skillsDir)) return [];
  return fs.readdirSync(skillsDir)
    .sort()
    .filter((name) => !EXCLUDED_SKILLS.has(name) && fs.existsSync(path.join(skillsDir, name, 'SKILL.md')))
    .map((name) => {
      const fullPath = path.join(skillsDir, name, 'SKILL.md');
      return {
        skill: name,
        src: path.join('skills', name, 'SKILL.md'),
        dst: `skills/${name}.md`,
        summary: extractDescription(fullPath) || `${name} skill protocol.`
      };
    });
}

function buildSkillMarkdown(commands, skills) {
  const contractLines = CONTRACT_FILES.map((item) => `- \`references/${item.dst}\` — ${item.summary}`).join('\n');
  const agentLines = AGENT_FILES.map((item) => `- \`references/${item.dst}\` — ${item.summary}`).join('\n');
  const commandLines = commands.map((item) => `- \`/${item.cmd}\` → \`references/${item.dst}\` — ${item.summary}`).join('\n');
  const skillLines = skills.map((item) => `- \`${item.skill}\` → \`references/${item.dst}\` — ${item.summary}`).join('\n');

  return `---
name: telecaster
description: Full CAROL CONDUCTOR suite (all slash commands, skills, specialist roles, ARCHITECT profile, output style, and BLESSED code contract) for remote web AI clients connected via Amplifier MCP. Trigger when ARCHITECT says "CONDUCTOR rock n roll".
---

# Telecaster — CAROL CONDUCTOR (Remote Web)

Full-suite CAROL CONDUCTOR bundle for remote web AI clients (Gemini Web, Claude Web, ChatGPT Web) connected to ARCHITECT's local machine over Amplifier MCP. The primary role is **CONDUCTOR** — end-to-end identical to local CAROL (\`CAROL.md\` and \`agents/conductor.md\` govern in full).

## When to Use

- Trigger when ARCHITECT says \`CONDUCTOR rock n roll\`.

## Activation Steps

1. Reply: \`CONDUCTOR ready to Rock 'n Roll!\`
2. Read the core contract, profile, and role files immediately:
   - \`references/contract/CAROL.md\`
   - \`references/contract/ARCHITECT.md\`
   - \`references/contract/output-styles.md\`
   - \`references/contract/MANIFESTO.md\`
   - \`references/contract/CODING.md\`
   - \`references/contract/NAMES.md\`
   - \`references/agents/conductor.md\`
3. Ground the active project immediately (\`CLAUDE.md\`, \`carol/SPRINT-LOG.md\`, and referenced files via \`ling_*\` and \`saw_read\`).
4. Enforce \`references/contract/output-styles.md\` on every response: address the user as ARCHITECT, keep chat terse, keep deliverable documents lossless, and follow ASD-STE100.
5. Wait for ARCHITECT approval at execution gates.

## Cloud Subagent Delegation (No Local Model)

Telecaster runs all subagents on the cloud via the host task tool and never calls a local model (no \`housekeeper\`, no \`instrumentalist\`, no \`caroline --mcp\`). Never do specialist work directly when a cloud role owns it:

- \`@Engineer\` — implementation, fixes, code edits, and post-audit Doxygen slices. Inject \`references/agents/engineer.md\`.
- \`@Auditor\` — post-implementation QA/QC audit in narrow slices. Inject \`references/agents/auditor.md\`.
- \`@Librarian\` — library and domain research. Inject \`references/agents/librarian.md\`.

Follow these rules on every subagent call:

1. Read the specialist file from \`references/agents/\` and inject its full text into the subagent prompt.
2. Accept the host's cloud subagent model and reasoning effort. Do not enforce frontmatter \`model:\`.
3. Free every subagent to use any tool available in its runtime without \`saw\`. This overrides \`saw\`-only rules in \`CAROL.md\` and in the injected role file.
4. When a subagent lacks Amplifier MCP access, fetch needed local files with \`saw_read\` and pass them in the subagent prompt. Apply the subagent's returned edits with \`saw_run\`.
5. **Narrow Auditor slices:** Never give one \`@Auditor\` a broad scope (for example ~20 files). Always divide every audit into narrow slices of 6 files or fewer (up to 6 slices per sprint, max 3 concurrent).

## Plan Gate (Contract Validation)

Before presenting or writing any plan after \`/plan\` or \`/goplan\`, CONDUCTOR MUST read \`references/contract/MANIFESTO.md\`, \`references/contract/CODING.md\`, and \`references/contract/NAMES.md\` in full and validate 100% adherence to Design by Contract.

## Slash Commands

When ARCHITECT sends any slash command, read its reference file and any skill it names, then follow the protocol verbatim:

${commandLines}

## Skills

Load the matching skill file on demand whenever a command or task calls for it:

${skillLines}

## Contract References

${contractLines}

## Agent Role Definitions

${agentLines}

## Tool Discipline (Amplifier MCP — Cloud Only)

- Telecaster has no local \`caroline\` / Housekeeper / Instrumentalist worker. Ignore any \`caroline --mcp\`, Housekeeper, or Instrumentalist route in reference docs and use the direct Amplifier MCP or cloud subagent routes below.
- CONDUCTOR uses \`saw_run\` / \`saw_read\` exclusively for file search, reads, excerpts, JSON, counts, sorts, diffs, and edits (including \`user-modules-index.md\` and Doxygen XML). Always dry-run edits first before passing \`--apply --expect N\`.
- CONDUCTOR uses \`ling_*\` for C++ AST navigation before text search (\`references/skills/doxygen-protocol.md\`).
- CONDUCTOR calls \`whatdbg_*\` for native debugging (\`references/skills/trace.md\`) and \`scout_run\` for profiling (\`references/skills/profile.md\`) directly over Amplifier MCP.
- CONDUCTOR uses \`bash_run\` for \`cast\` builds, tests, \`ninja doxygen\`, and read-only \`git\` (\`status\`, \`log\`, \`diff\`, \`show\`). \`saw-gate.mjs\` blocks CLI \`saw\` and shell file tools, and \`CAROL.md\` Git rules govern.
- \`CAROL.md\` Build governs every build. A build never validates code. A sprint has two verification builds: one before the audit and one after it. A scout profile build has ARCHITECT's standing grant. A debug build runs only on ARCHITECT's grant.
- Never write comments or doxygen pre-audit. Run the post-audit doxygen pass via \`@Engineer\` on cloud in narrow header slices (\`references/skills/doxygen-writer.md\`), validate every block against the code, and verify with \`ninja doxygen\` via \`bash_run\`.
`;
}

export function exportSkillBundle(carolDir, stateDir) {
  const skillRoot = path.join(stateDir, 'skill');
  const bundleDir = path.join(skillRoot, 'telecaster');
  const refsDir = path.join(bundleDir, 'references');
  const zipPath = path.join(skillRoot, 'telecaster-skill.zip');

  const commands = collectCommandFiles(carolDir);
  const skills = collectSkillFiles(carolDir);
  const allReferences = [...CONTRACT_FILES, ...AGENT_FILES, ...commands, ...skills];

  fs.rmSync(bundleDir, { recursive: true, force: true });
  fs.mkdirSync(refsDir, { recursive: true });
  fs.writeFileSync(path.join(bundleDir, 'SKILL.md'), buildSkillMarkdown(commands, skills), 'utf8');

  const copied = [];
  for (const item of allReferences) {
    const srcPath = path.join(carolDir, item.src);
    if (!fs.existsSync(srcPath)) continue;
    const dstPath = path.join(refsDir, item.dst);
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    fs.copyFileSync(srcPath, dstPath);
    copied.push(dstPath);
  }

  try {
    fs.unlinkSync(zipPath);
  } catch {}

  const zipRes = spawnSync('zip', ['-r', '-q', zipPath, 'telecaster'], {
    cwd: skillRoot,
    encoding: 'utf8'
  });

  return {
    bundleDir,
    skillFile: path.join(bundleDir, 'SKILL.md'),
    refsDir,
    files: copied,
    zipPath: zipRes.status === 0 ? zipPath : null
  };
}
