#!/usr/bin/env bash
# CAROL build script — SSOT version renderer + sync (powered by saw).
#
# Usage:
#   ./build.sh              Re-render templates using current VERSION file
#   ./build.sh v0.0.33      Bump VERSION to 0.0.33, render templates, sync all hardcoded refs
#   ./build.sh 0.0.33       Same (leading 'v' is optional)
#
# Two passes:
#   1. Render every *.tmpl by substituting {{VERSION}} with VERSION file contents
#   2. Sync all hardcoded old_version -> new_version across the repo in one atomic saw transaction
#
# VERSION file is the single source of truth. No file may carry an older hardcoded version.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

old_version=""
if [ -f VERSION ]; then
    old_version="$(saw page VERSION | tr -d '[:space:]')"
fi

if [ $# -gt 0 ]; then
    new_version="${1#v}"
    if ! [[ "$new_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        echo "error: version must be X.Y.Z (got '$1')" >&2
        exit 1
    fi
    printf '%s\n' "$new_version" | saw write VERSION --apply --expect 1 > /dev/null
    echo "VERSION -> $new_version"
fi

if [ ! -f VERSION ]; then
    echo "error: VERSION file missing" >&2
    exit 1
fi

version="$(saw page VERSION | tr -d '[:space:]')"
if [ -z "$version" ]; then
    echo "error: VERSION file is empty" >&2
    exit 1
fi

# Pass 1: render *.tmpl files
rendered=0
while IFS= read -r tmpl; do
    [ -n "$tmpl" ] || continue
    out="${tmpl%.tmpl}"
    saw page "$tmpl" | saw write "$out" --apply --expect 1 > /dev/null
    count="$(saw find -o --no-line-number -- '{{VERSION}}' "$out" | saw count -l | tr -d '[:space:]')"
    if [ "$count" -gt 0 ]; then
        saw replace --apply --expect "$count" -- '{{VERSION}}' "$version" "$out" > /dev/null
    fi
    echo "  rendered $out"
    rendered=$((rendered + 1))
done < <(saw find --files --hidden . | saw find --no-line-number -r '\.tmpl$' || true)

# Pass 2: sync all hardcoded old_version -> version atomically across the repo
synced=0
if [ -n "$old_version" ] && [ "$old_version" != "$version" ] \
   && [[ "$old_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] \
   && [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    total="$( (saw find --hidden -o --no-line-number -- "$old_version" . || true) | saw count -l | tr -d '[:space:]')"
    if [ "$total" -gt 0 ]; then
        saw replace --hidden --apply --expect "$total" -- "$old_version" "$version" .
        synced="$total"
    fi
fi

echo "built $rendered template(s) at version $version, synced $synced occurrence(s)"
