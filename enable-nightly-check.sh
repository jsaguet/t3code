#!/bin/bash
# Installs (or with --disable, removes) the hourly launchd agent that runs check-nightly.sh.
set -euo pipefail
source "$(dirname "$0")/config.sh"

label="com.t3code-queued.nightly-check"
plist="$HOME/Library/LaunchAgents/$label.plist"

launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
if [ "${1:-}" = "--disable" ]; then
  rm -f "$plist"
  echo "Nightly check disabled."
  exit 0
fi

sed "s#__TOOLS_DIR__#$TOOLS_DIR#g" "$TOOLS_DIR/launchd/$label.plist" >"$plist"
launchctl bootstrap "gui/$(id -u)" "$plist"
echo "Nightly check runs hourly. Log: $STATE_DIR/check-nightly.log"
