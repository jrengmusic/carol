#!/usr/bin/env bash
set -euo pipefail

SOURCE="${BASH_SOURCE[0]}"
while [ -h "$SOURCE" ]; do
    DIR="$( cd -P "$( dirname "$SOURCE" )" >/dev/null 2>&1 && pwd )"
    SOURCE="$(readlink "$SOURCE")"
    [[ $SOURCE != /* ]] && SOURCE="$DIR/$SOURCE"
done
AGY_ROOT="$( cd -P "$( dirname "$SOURCE" )" >/dev/null 2>&1 && pwd )"
CAROL_ROOT="$( cd -P "$AGY_ROOT/.." >/dev/null 2>&1 && pwd )"
PLUGIN_DIR="$HOME/.gemini/config/plugins/carol"
GLOBAL_SKILLS_DIR="$HOME/.gemini/config/skills"
LOCAL_BIN="$HOME/.local/bin"

rm -rf "$PLUGIN_DIR/plugin.json" "$PLUGIN_DIR/hooks.json" "$PLUGIN_DIR/mcp_config.json" \
       "$PLUGIN_DIR/hooks" "$PLUGIN_DIR/mcp" "$PLUGIN_DIR/skills"
mkdir -p "$PLUGIN_DIR/agents" "$PLUGIN_DIR/rules" "$GLOBAL_SKILLS_DIR" "$LOCAL_BIN"
rm -rf "$PLUGIN_DIR/agents"/* "$PLUGIN_DIR/rules"/*

ln -sfn "$AGY_ROOT/plugin.json" "$PLUGIN_DIR/plugin.json"
ln -sfn "$AGY_ROOT/hooks.json" "$PLUGIN_DIR/hooks.json"
ln -sfn "$AGY_ROOT/mcp_config.json" "$PLUGIN_DIR/mcp_config.json"
ln -sfn "$AGY_ROOT/hooks" "$PLUGIN_DIR/hooks"
ln -sfn "$CAROL_ROOT/skills" "$PLUGIN_DIR/skills"

# Rules come from the SSOT in ~/.carol/. agy truncates a rule file over 24,000 bytes, so
# CAROL.md becomes two rule files, cut at the section rule nearest to its middle. agy applies
# AGENTS.md by its name. The second file needs the always_on trigger in its frontmatter.
rm -f "$PLUGIN_DIR/rules/AGENTS.md" "$PLUGIN_DIR/rules/AGENTS-2.md"
CAROL_ROOT="$CAROL_ROOT" PLUGIN_DIR="$PLUGIN_DIR" bun -e '
const fs = require("node:fs");
const RULE_BYTE_LIMIT = 24000;
const RULE_FILES = ["AGENTS.md", "AGENTS-2.md"];
const RULE_FRONTMATTERS = ["", "---\ntrigger: always_on\n---\n"];
const SECTION_RULE = "\n---\n";
const text = fs.readFileSync(process.env.CAROL_ROOT + "/CAROL.md", "utf8");
const middle = text.length / 2;
const cuts = [...text.matchAll(/\n---\n/g)].map((match) => match.index + SECTION_RULE.length);
const cut = cuts.reduce((nearest, index) => (Math.abs(index - middle) < Math.abs(nearest - middle) ? index : nearest));
[text.slice(0, cut), text.slice(cut)].forEach((part, index) => {
  if (Buffer.byteLength(part) > RULE_BYTE_LIMIT) throw new Error("CAROL.md part " + (index + 1) + " is over " + RULE_BYTE_LIMIT + " bytes");
  fs.writeFileSync(process.env.PLUGIN_DIR + "/rules/" + RULE_FILES[index], RULE_FRONTMATTERS[index] + part);
});
'
ln -sfn "$CAROL_ROOT/output-styles.md" "$PLUGIN_DIR/rules/output-styles.md"
ln -sfn "$CAROL_ROOT/ARCHITECT.md" "$PLUGIN_DIR/rules/architect.md"

# Build custom agent definitions from ~/.carol/agents/*.md SSOT
CAROL_ROOT="$CAROL_ROOT" PLUGIN_DIR="$PLUGIN_DIR" bun -e '
const fs = require("node:fs");
const path = require("node:path");

const carolRoot = process.env.CAROL_ROOT;
const pluginDir = process.env.PLUGIN_DIR;
const frontmatterRe = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

const AGENTS = [
  {
    file: "conductor.md",
    name: "CONDUCTOR",
    mainAgent: true,
    subagent: false,
    inheritMcp: true,
    agents: ["engineer.md", "librarian.md", "auditor.md"],
    tools: ["read_file", "invoke_subagent", "manage_subagents", "send_message", "ask_question"],
  },
  {
    file: "oracle.md",
    name: "ORACLE",
    mainAgent: true,
    subagent: false,
    inheritMcp: true,
    agents: ["librarian.md", "auditor.md"],
    tools: ["read_file", "run_command", "manage_task", "invoke_subagent", "manage_subagents", "send_message", "ask_question"],
  },
  {
    file: "machinist.md",
    name: "MACHINIST",
    mainAgent: true,
    subagent: false,
    inheritMcp: true,
    agents: ["librarian.md", "auditor.md"],
    tools: ["read_file", "run_command", "manage_task", "invoke_subagent", "manage_subagents", "send_message", "ask_question"],
  },
  {
    file: "engineer.md",
    name: "Engineer",
    subagent: true,
    mainAgent: false,
    inheritMcp: true,
    tools: ["read_file", "run_command", "manage_task"],
  },
  {
    file: "auditor.md",
    name: "Auditor",
    subagent: true,
    mainAgent: false,
    inheritMcp: true,
    model: "inherit",
    tools: ["read_file", "run_command", "manage_task"],
  },
  {
    file: "librarian.md",
    name: "Librarian",
    subagent: true,
    mainAgent: false,
    inheritMcp: true,
    tools: ["read_file", "run_command", "manage_task", "search_web"],
  },
];

for (const spec of AGENTS) {
  const raw = fs.readFileSync(path.join(carolRoot, "agents", spec.file), "utf8");
  const match = raw.match(frontmatterRe);
  const descMatch = match ? match[1].match(/^description:\s*(.+)$/m) : null;
  const description = descMatch ? descMatch[1].trim() : spec.name;
  const body = raw.replace(frontmatterRe, "").trimStart();

  const lines = [
    "---",
    `name: ${spec.name}`,
    `description: ${description}`,
    `mainAgent: ${spec.mainAgent}`,
    `subagent: ${spec.subagent}`,
    `inheritMcp: ${spec.inheritMcp}`,
  ];
  if (spec.model) lines.push(`model: ${spec.model}`);
  if (spec.agents) {
    lines.push("agents:");
    for (const a of spec.agents) lines.push(`  - ${a}`);
  }
  lines.push("tools:");
  for (const t of spec.tools) lines.push(`  - ${t}`);
  lines.push("---", "");

  fs.writeFileSync(path.join(pluginDir, "agents", spec.file), lines.join("\n") + body, "utf8");
}
'

# Command skills link into global skills for bare /<cmd> names
rm -rf "$GLOBAL_SKILLS_DIR/counselor"
for cmd_dir in "$AGY_ROOT/skills"/*/; do
    cmd_name="$(basename "$cmd_dir")"
    rm -rf "$GLOBAL_SKILLS_DIR/$cmd_name"
    ln -sfn "${cmd_dir%/}" "$GLOBAL_SKILLS_DIR/$cmd_name"
done

chmod +x "$AGY_ROOT/bin/agycarol" "$AGY_ROOT/hooks/agy-gate.mjs"

# carol, machine, and oracle launch agy (bin/carol launch_role); agy has no own launcher on PATH.
rm -f "$LOCAL_BIN/agycarol" "$LOCAL_BIN/agyoracle" "$LOCAL_BIN/agymachine"

# Configure cross-platform statusLine in agy settings
bun -e '
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const settingsPath = path.join(os.homedir(), ".gemini", "antigravity-cli", "settings.json");
fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
const data = fs.existsSync(settingsPath) ? JSON.parse(fs.readFileSync(settingsPath, "utf8")) : {};
const sq = String.fromCharCode(39); data.statusLine = { type: "command", command: `bun -e "await import(require(${sq}node:url${sq}).pathToFileURL(require(${sq}node:os${sq}).homedir()+${sq}/.carol/agy/bin/agy-statusline.mjs${sq}).href)"` };
fs.writeFileSync(settingsPath, JSON.stringify(data, null, 2) + "\n");
'

agy plugin validate "$PLUGIN_DIR"
