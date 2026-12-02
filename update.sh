#!/bin/bash
# Updates T3 Code (Queued) in one go: pulls the latest scripts, rebuilds the app (sync.sh), then
# installs it (install.sh asks before it quits T3 Code). Run it from Terminal, outside T3 Code.
#
#   ./update.sh [sync.sh options]
#
# The braces make bash read the whole file before the pull below can change it.
{
  set -euo pipefail
  source "$(dirname "$0")/config.sh"

  if inside_t3code; then
    echo "Run this from Terminal, outside T3 Code: installing quits T3 Code, which would stop it halfway." >&2
    exit 1
  fi

  if git -C "$TOOLS_DIR" rev-parse --abbrev-ref '@{upstream}' >/dev/null 2>&1; then
    git -C "$TOOLS_DIR" pull -q --ff-only || echo "Could not update the scripts; using these." >&2
  fi
  "$TOOLS_DIR/sync.sh" "$@"
  "$TOOLS_DIR/install.sh"
  exit
}
