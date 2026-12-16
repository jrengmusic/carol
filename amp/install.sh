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
python3 -I - "$AMP_CONFIG/settings.json" "$AMP_ROOT/mcp.json" <<'PY'
import json, pathlib, sys
settings_path = pathlib.Path(sys.argv[1])
servers = json.loads(pathlib.Path(sys.argv[2]).read_text(encoding="utf-8"))
data = json.loads(settings_path.read_text(encoding="utf-8")) if settings_path.exists() else {}
data.setdefault("amp.mcpServers", {}).update(servers)
settings_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
PY
