#!/usr/bin/env bash
set -euo pipefail

SOURCE="${BASH_SOURCE[0]}"
while [ -h "$SOURCE" ]; do
    DIR="$( cd -P "$( dirname "$SOURCE" )" >/dev/null 2>&1 && pwd )"
    SOURCE="$(readlink "$SOURCE")"
    [[ $SOURCE != /* ]] && SOURCE="$DIR/$SOURCE"
done
AMP_ROOT="$( cd -P "$( dirname "$SOURCE" )" >/dev/null 2>&1 && pwd )"
AMP_CONFIG="$HOME/.config/amp"
PLUGIN_DIR="$AMP_CONFIG/plugins"

mkdir -p "$PLUGIN_DIR"
rm -f "$PLUGIN_DIR/carol.ts" "$PLUGIN_DIR/carol"
ln -sfn "$AMP_ROOT/plugins/carol/index.ts" "$PLUGIN_DIR/carol.ts"
chmod +x "$AMP_ROOT/bin/ampcarol"

# Global guidance loader, the Amp counterpart of ~/.claude/CLAUDE.md (bin/carol cmd_install).
printf 'See @~/.carol/CAROL.md\nSee @~/.carol/ARCHITECT.md\nSee @~/.carol/MANIFESTO.md\nSee @~/.carol/NAMES.md\nSee @~/.carol/CODING.md\nSee @~/.carol/output-styles.md\nSee @~/.carol/amp/HARNESS.md\n' > "$AMP_CONFIG/AGENTS.md"

# The CAROL MCP servers merge into amp.mcpServers. Other settings and servers stay.
bun -e '
const fs = require("node:fs");
const [settingsPath, serversPath] = process.argv.slice(1);
const servers = JSON.parse(fs.readFileSync(serversPath, "utf8"));
const data = fs.existsSync(settingsPath) ? JSON.parse(fs.readFileSync(settingsPath, "utf8")) : {};
data["amp.mcpServers"] = { ...data["amp.mcpServers"], ...servers };
fs.writeFileSync(settingsPath, JSON.stringify(data, null, 2) + "\n");
' "$AMP_CONFIG/settings.json" "$AMP_ROOT/mcp.json"
