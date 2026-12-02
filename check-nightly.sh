#!/bin/bash
# Signals (macOS notification) when there is something to rebuild. Never downloads or installs
# anything. Run by launchd every hour; safe to run by hand: `./check-nightly.sh --verbose`.
#   Follower: the maintainer published a new build of the fork.
#   Maintainer: a T3 Code nightly is newer than the fork's base, or a carried PR landed upstream.
set -euo pipefail
source "$(dirname "$0")/config.sh"

verbose=false
[ "${1:-}" = "--verbose" ] && verbose=true
say() { $verbose && echo "$@" || true; }

if [ "$ROLE" != maintainer ]; then
  published="$(git ls-remote "$FORK_URL" "refs/heads/$FORK_BRANCH" 2>/dev/null | cut -f1)"
  if [ -z "$published" ]; then
    say "Could not read the fork (offline?)."
    exit 0
  fi
  built="$(cat "$STATE_DIR/staged-commit" 2>/dev/null || true)"
  if [ "$published" = "$built" ]; then
    say "Up to date (${built:0:10})."
    exit 0
  fi
  say "New build published: ${published:0:10} (last built: ${built:0:10})."
  if [ "$(cat "$STATE_DIR/last-notified-commit" 2>/dev/null || true)" != "$published" ]; then
    notify "T3 Code Queued update" "A new build is published. Run t3code-queued/sync.sh, then install.sh."
    echo "$published" >"$STATE_DIR/last-notified-commit"
  fi
  exit 0
fi

latest="$(latest_nightly_tag)"
if [ -z "$latest" ]; then
  say "Could not read the latest nightly (offline or gh not signed in)."
  exit 0
fi

# The fork's version encodes the nightly it sits on: 0.1.14-preview.20261202.5597.
fork_version="$(app_version "$INSTALLED_APP")"
[ -n "$fork_version" ] || fork_version="$(app_version "$STAGED_APP")"
if [ -z "$fork_version" ]; then
  say "No Queued build found yet. Latest nightly: $latest"
  exit 0
fi
fork_base="$(nightly_tag_for_version "$fork_version")"
say "Fork is on $fork_base; latest nightly is $latest."

# 1. A carried PR landed upstream: its fork commit goes away on the next sync.
for pr in "${CARRIED_PRS[@]}"; do
  state="$(carried_pr_state "$pr" 2>/dev/null || echo unknown)"
  key=""
  if [[ "$state" == merged\ * ]] && tag_contains_commit "${state#merged }" "$latest"; then
    key="shipped"
    message="PR #$pr is in ${latest#v}. The next sync.sh drops it from the fork."
  elif [ "$state" = "closed" ]; then
    key="closed"
    message="PR #$pr was closed without merging. The fork keeps carrying it; check upstream for a replacement."
  fi
  say "PR #$pr: $state"
  if [ -n "$key" ] && [ "$(cat "$STATE_DIR/pr-$pr-notified" 2>/dev/null || true)" != "$key" ]; then
    notify "T3 Code: PR #$pr $key" "$message"
    echo "$key" >"$STATE_DIR/pr-$pr-notified"
  fi
done

# 2. A newer nightly exists: signal once per tag.
if [ "$latest" != "$fork_base" ]; then
  if [ "$(cat "$STATE_DIR/last-notified-tag" 2>/dev/null || true)" != "$latest" ]; then
    notify "T3 Code nightly available" \
      "$latest is out (Queued fork is on ${fork_base#v}). Run t3code-queued/sync.sh to rebuild."
    echo "$latest" >"$STATE_DIR/last-notified-tag"
  fi
  say "Newer nightly available."
else
  say "Fork is up to date."
fi
