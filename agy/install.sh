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
       "$PLUGIN_DIR/agents" "$PLUGIN_DIR/hooks" "$PLUGIN_DIR/mcp" "$PLUGIN_DIR/rules" "$PLUGIN_DIR/skills"
mkdir -p "$PLUGIN_DIR/agents" "$PLUGIN_DIR/rules" "$GLOBAL_SKILLS_DIR" "$LOCAL_BIN"

ln -sfn "$AGY_ROOT/plugin.json" "$PLUGIN_DIR/plugin.json"
ln -sfn "$AGY_ROOT/hooks.json" "$PLUGIN_DIR/hooks.json"
ln -sfn "$AGY_ROOT/mcp_config.json" "$PLUGIN_DIR/mcp_config.json"
ln -sfn "$AGY_ROOT/hooks" "$PLUGIN_DIR/hooks"
ln -sfn "$CAROL_ROOT/skills" "$PLUGIN_DIR/skills"

# Rules link to the SSOT in ~/.carol/
ln -sfn "$CAROL_ROOT/CAROL.md" "$PLUGIN_DIR/rules/AGENTS.md"
ln -sfn "$CAROL_ROOT/output-styles.md" "$PLUGIN_DIR/rules/output-styles.md"
ln -sfn "$CAROL_ROOT/ARCHITECT.md" "$PLUGIN_DIR/rules/architect.md"

# Build custom agent definitions from ~/.carol/agents/*.md SSOT
CAROL_ROOT="$CAROL_ROOT" PLUGIN_DIR="$PLUGIN_DIR" node -e '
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
    agents: ["librarian.md"],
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
    model: "inherit",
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
    model: "flash_lite",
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

chmod +x "$AGY_ROOT/bin/agycarol" "$AGY_ROOT/bin/agyoracle" "$AGY_ROOT/bin/agymachine" "$AGY_ROOT/bin/agy-statusline.sh" "$AGY_ROOT/hooks/agy-gate.mjs"

ln -sf "$AGY_ROOT/bin/agycarol" "$LOCAL_BIN/agycarol"
ln -sf "$AGY_ROOT/bin/agyoracle" "$LOCAL_BIN/agyoracle"
ln -sf "$AGY_ROOT/bin/agymachine" "$LOCAL_BIN/agymachine"

# Configure cross-platform statusLine in agy settings
python3 -c '
import json, pathlib
settings_path = pathlib.Path.home() / ".gemini" / "antigravity-cli" / "settings.json"
settings_path.parent.mkdir(parents=True, exist_ok=True)
data = json.loads(settings_path.read_text(encoding="utf-8")) if settings_path.exists() else {}
data["statusLine"] = {
    "type": "command",
    "command": "bash ~/.carol/agy/bin/agy-statusline.sh",
}
settings_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
'

agy plugin validate "$PLUGIN_DIR"
