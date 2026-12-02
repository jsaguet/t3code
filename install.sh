#!/bin/bash
# Switches this Mac to the staged Queued build. Quits T3 Code (Nightly) and any running Queued
# app, snapshots ~/.t3/userdata, then installs and opens "/Applications/T3 Code (Queued).app".
# The official Nightly app stays installed and untouched as a fallback (don't run both at once).
#
#   ./install.sh          # asks before quitting T3 Code
#   ./install.sh --yes
set -euo pipefail
source "$(dirname "$0")/config.sh"

if inside_t3code; then
  echo "Run this from Terminal, outside T3 Code: installing quits T3 Code, which would stop it halfway." >&2
  exit 1
fi
[ -d "$STAGED_APP" ] || { echo "Nothing staged. Run ./sync.sh first." >&2; exit 1; }
staged_version="$(app_version "$STAGED_APP")"
echo "Staged build: $staged_version"
echo "Installed:    $(app_version "$INSTALLED_APP")"

if [ "${1:-}" != "--yes" ]; then
  read -r -p "This quits T3 Code (running agents stop). Continue? [y/N] " answer
  [[ "$answer" =~ ^[Yy]$ ]] || exit 1
fi

# Fixed-string match: app paths contain parentheses, which pgrep would read as a regex group.
# The path goes through the environment so the matcher's own command line can't match itself.
running() {
  /bin/ps -axo command= |
    APP_PREFIX="$1/Contents/" /usr/bin/awk 'index($0, ENVIRON["APP_PREFIX"]) == 1 { found = 1 } END { exit !found }'
}
for app in "$OFFICIAL_APP" "$INSTALLED_APP"; do
  if running "$app"; then
    echo "Quitting $(basename "$app")..."
    /usr/bin/osascript -e "tell application \"$app\" to quit" >/dev/null 2>&1 || true
    for _ in $(seq 1 60); do running "$app" || break; sleep 1; done
    running "$app" && { echo "$(basename "$app") is still running; quit it and retry." >&2; exit 1; }
  fi
done

# Copy-on-write snapshot (APFS clone) of the shared state before a possibly newer schema opens it.
backup_root="$HOME/.t3/userdata-backups"
mkdir -p "$backup_root"
backup="$backup_root/$(date +%Y%m%d-%H%M%S)-before-$staged_version"
/bin/cp -cR "$HOME/.t3/userdata" "$backup"
echo "State snapshot: $backup"
# Keep the five newest snapshots.
ls -1d "$backup_root"/*/ 2>/dev/null | sort -r | tail -n +6 | while read -r old; do rm -rf "$old"; done

# Keep the previous build outside /Applications so Spotlight and Launchpad show one app.
previous="$TOOLS_DIR/build/T3 Code (Queued) previous.app"
rm -rf "$previous"
if [ -d "$INSTALLED_APP" ]; then mv "$INSTALLED_APP" "$previous"; fi
/usr/bin/ditto "$STAGED_APP" "$INSTALLED_APP"
echo "Installed $INSTALLED_APP"

open "$INSTALLED_APP"
