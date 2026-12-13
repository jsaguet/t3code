# Shared settings for the T3 Code "Queued" fork tooling. Sourced by the other scripts.

UPSTREAM_REPO="pingdotgg/t3code"
UPSTREAM_URL="https://github.com/$UPSTREAM_REPO.git"
# The Apple team that signs upstream's macOS binaries.
UPSTREAM_TEAM_ID="ARK85ZXQ4Z"
FORK_URL="https://github.com/jsaguet/t3code.git"
FORK_BRANCH="queued"
# Upstream PRs the fork carries, one fork commit each (its message ends with "Carried-PR: <n>").
# When one lands in a nightly, the maintainer's sync.sh drops its commit.
#   54620  hide Merge when branch rules block it
#   28200  PR watches wait for required checks that have not started yet
CARRIED_PRS=(54620 28200)

TOOLS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Optional, not committed: local.sh can set ROLE=maintainer, REPO_DIR and FORK_PUSH_ACCOUNT.
[ -f "$TOOLS_DIR/local.sh" ] && source "$TOOLS_DIR/local.sh"
# A follower builds the branch the maintainer publishes; the maintainer rebases it onto each
# nightly and publishes it.
ROLE="${ROLE:-follower}"
# The T3 Code checkout the app is built from. Its own clone by default, so it never touches a
# t3code checkout you work in.
REPO_DIR="${REPO_DIR:-$TOOLS_DIR/t3code}"

STATE_DIR="$TOOLS_DIR/state"
STAGED_APP="$TOOLS_DIR/build/T3 Code (Queued).app"
INSTALLED_APP="/Applications/T3 Code (Queued).app"
OFFICIAL_APP="/Applications/T3 Code (Nightly).app"

# launchd and plain shells don't share PATH; keep tool lookups absolute-friendly.
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/share/vite-plus/bin:$HOME/.cargo/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

mkdir -p "$STATE_DIR"

notify() {
  # $1 title, $2 message
  /usr/bin/osascript - "$1" "$2" <<'OSA' >/dev/null 2>&1 || true
on run argv
  display notification (item 2 of argv) with title (item 1 of argv) sound name "Glass"
end run
OSA
}

# v0.1.14-nightly.20261202.5597 -> 0.1.14-preview.20261202.5597
preview_version_for_tag() {
  local tag="${1#v}"
  printf '%s\n' "${tag/-nightly./-preview.}"
}

# 0.1.14-preview.20261202.5597 -> v0.1.14-nightly.20261202.5597
nightly_tag_for_version() {
  printf 'v%s\n' "${1/-preview./-nightly.}"
}

latest_nightly_tag() {
  gh release list --repo "$UPSTREAM_REPO" --limit 30 --exclude-drafts \
    --json tagName --jq '[.[] | .tagName | select(test("^v[0-9.]+-nightly\\.[0-9]{8}\\.[0-9]+$"))][0] // empty'
}

app_version() {
  # Prints the CFBundleShortVersionString of the app at $1, or nothing.
  [ -d "$1" ] || return 0
  /usr/bin/defaults read "$1/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || true
}

# Prints "merged <sha>", "closed" or "open" for PR $1.
carried_pr_state() {
  gh pr view "$1" --repo "$UPSTREAM_REPO" --json state,mergeCommit \
    --jq 'if .state == "MERGED" then "merged \(.mergeCommit.oid)" elif .state == "CLOSED" then "closed" else "open" end'
}

# True when PR $1 has merged and its merge commit is in tag $2.
pr_shipped_in() {
  local state
  state="$(carried_pr_state "$1" 2>/dev/null || echo unknown)"
  [[ "$state" == merged\ * ]] && tag_contains_commit "${state#merged }" "$2"
}

# True when commit $1 is contained in tag $2 on GitHub.
tag_contains_commit() {
  local status
  status="$(gh api "repos/$UPSTREAM_REPO/compare/$1...$2" --jq .status 2>/dev/null || true)"
  [ "$status" = "ahead" ] || [ "$status" = "identical" ]
}

# Maintainer: pushes the fork branch with the fork owner's gh token. The token reaches git through
# the environment, so it never appears in a command line, and the active gh account stays as is.
publish_fork() {
  local account="${FORK_PUSH_ACCOUNT:?Set FORK_PUSH_ACCOUNT in local.sh}"
  FORK_TOKEN="$(gh auth token --user "$account")" || { echo "gh has no token for $account." >&2; return 1; }
  FORK_TOKEN="$FORK_TOKEN" git -C "$REPO_DIR" -c core.hooksPath=/dev/null -c credential.helper= \
    -c 'credential.helper=!f() { echo username=x-access-token; echo "password=$FORK_TOKEN"; }; f' \
    push "$@" --force-with-lease fork "$FORK_BRANCH"
}

# True when this script runs inside T3 Code (its terminal or an agent). install.sh quits T3 Code,
# which ends every process it started, so installing from there would stop halfway.
inside_t3code() {
  local pid=$$ command
  while [ -n "$pid" ] && [ "$pid" -gt 1 ]; do
    command="$(/bin/ps -o command= -p "$pid" 2>/dev/null)" || return 1
    case "$command" in
      "$OFFICIAL_APP/Contents/"* | "$INSTALLED_APP/Contents/"*) return 0 ;;
    esac
    pid="$(/bin/ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ')"
  done
  return 1
}
