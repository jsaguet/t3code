#!/bin/bash
# Builds a self-contained "T3 Code (Queued).app" into build/ from the fork's queued branch. It
# never touches the running app or /Applications; run ./install.sh afterwards to switch.
#
# Follower (default): fetches the branch the maintainer published, checks it and builds it.
# Maintainer (ROLE=maintainer in local.sh): rebases the branch onto a nightly, checks it, builds
# it, then publishes it to the fork for the followers.
#
#   ./sync.sh                 # follower: the published branch; maintainer: the latest nightly
#   ./sync.sh v0.1.14-nightly.20261202.5597   # maintainer only
#   ./sync.sh --skip-checks   # skip tests and typecheck (faster; the maintainer won't publish)
set -euo pipefail
source "$(dirname "$0")/config.sh"

step() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }

tag=""
skip_checks=false
for arg in "$@"; do
  case "$arg" in
    --skip-checks) skip_checks=true ;;
    v*-nightly.*) tag="$arg" ;;
    *) die "Unknown argument: $arg" ;;
  esac
done
maintainer=false
[ "$ROLE" = maintainer ] && maintainer=true
[ -z "$tag" ] || $maintainer || die "Only the maintainer picks the nightly; run ./sync.sh without a tag."

# vp manages the Node and pnpm versions pinned by the repo.
[ -f "$HOME/.config/vite-plus/env" ] && source "$HOME/.config/vite-plus/env"
command -v vp >/dev/null || die "vp (Vite+) is not installed: curl -fsSL https://vite.plus | bash"

if [ ! -d "$REPO_DIR/.git" ]; then
  step "Cloning T3 Code into $REPO_DIR"
  # Commits and trees only; file contents download on demand.
  git clone --filter=blob:none "$UPSTREAM_URL" "$REPO_DIR"
fi
cd "$REPO_DIR"
# origin is upstream (nightly tags); fork is where the queued branch is published.
git remote get-url fork >/dev/null 2>&1 || git remote add fork "$FORK_URL"
[ -z "$(git status --porcelain --untracked-files=no)" ] || die "$REPO_DIR has uncommitted changes."

if $maintainer; then
  # Replay conflict resolutions recorded in earlier rebases, and stage them so the rebase can go on.
  git config rerere.enabled true
  git config rerere.autoupdate true
  [ "$(git rev-parse --abbrev-ref HEAD)" = "$FORK_BRANCH" ] || git checkout -q "$FORK_BRANCH"
  # The published branch, so the push below only replaces what this Mac last saw.
  git fetch -q fork "$FORK_BRANCH" 2>/dev/null || true

  step "Resolving the nightly"
  [ -n "$tag" ] || tag="$(latest_nightly_tag)"
  [ -n "$tag" ] || die "Could not read the latest nightly tag."
  git fetch -q --no-tags origin "refs/tags/$tag:refs/tags/$tag"
  echo "Target: $tag ($(git rev-parse --short "$tag^{commit}"))"

  old_base="$(git describe --tags --abbrev=0 --match 'v*-nightly.*' "$FORK_BRANCH")"
  echo "Fork is on: $old_base"

  # A carried PR that shipped in the target nightly no longer needs its fork commit.
  drop=""
  # The ${…+…} form keeps an empty list working under `set -u` in macOS bash 3.2.
  for pr in ${CARRIED_PRS[@]+"${CARRIED_PRS[@]}"}; do
    pr_shipped_in "$pr" "$tag" || continue
    sha="$(git log --format=%H --grep "^Carried-PR: $pr\$" "$old_base..$FORK_BRANCH")"
    [ -n "$sha" ] || continue
    echo "PR #$pr shipped in $tag: dropping \"$(git log -1 --format=%s "$sha")\""
    drop="$drop $sha"
  done

  if [ "$old_base" != "$tag" ] || [ -n "$drop" ]; then
    step "Rebasing $FORK_BRANCH onto $tag"
    # The todo editor removes the dropped commits; with nothing to drop it keeps the list as is.
    if ! DROP="$drop" GIT_SEQUENCE_EDITOR="$TOOLS_DIR/drop-commits-editor.sh" \
      git -c core.hooksPath=/dev/null rebase -i --onto "$tag" "$old_base" "$FORK_BRANCH"; then
      if ! "$TOOLS_DIR/finish-rebase.sh"; then
        echo
        echo "Resolve them in $REPO_DIR (keep upstream's code and re-apply the merge-queue additions),"
        echo "then run: git add -A && $TOOLS_DIR/finish-rebase.sh && $0 $tag"
        notify "T3 Code Queued: rebase needs you" "Conflicts rebasing onto $tag. See the terminal."
        exit 1
      fi
    fi
  fi
else
  step "Fetching the published build"
  git fetch -q --tags origin
  git fetch -q fork "$FORK_BRANCH"
  git checkout -q -B "$FORK_BRANCH" FETCH_HEAD
  tag="$(git describe --tags --abbrev=0 --match 'v*-nightly.*' HEAD)"
  echo "Published: $(git log -1 --format='%h %s' HEAD)"
  echo "Built on: $tag"
fi

step "Installing dependencies"
vp i

if $maintainer; then
  step "Regenerating GraphQL types"
  (cd packages/source-control-github && vp run generate)
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    git add -A packages/source-control-github
    git commit -q --amend --no-edit
    echo "Regenerated files folded into the fork commit."
  fi
fi

if ! $skip_checks; then
  step "Testing the carried patch"
  (cd packages/source-control-github &&
    vp test run --config ../../vite.config.ts \
      src/server/GitHubPullRequestApi.test.ts src/server/gitHubPullRequestJson.test.ts \
      src/server/GitHubPullRequestProvider.test.ts src/server/gitHubMergeQueue.test.ts)
  (cd packages/client-runtime && vp test run src/state/pullRequests.test.ts src/threadPullRequests.test.ts \
    src/pullRequestQuery.test.ts)
  (cd apps/server && vp test run src/mcp/toolkits/pullRequests/handlers.test.ts \
    src/orchestration-v2/pullRequestWatch.test.ts src/orchestration-v2/PullRequestSyncReactor.test.ts)
  (cd apps/web && vp test run src/components/ThreadStatusIndicators.test.ts src/state/pullRequests.test.ts \
    src/components/pullRequest/pullRequestPresentation.test.ts \
    src/components/pullRequest/pullRequestDetail.logic.test.ts \
    src/components/pullRequest/pullRequestList.logic.test.ts \
    src/components/sidebar/queuedForkUpdate.logic.test.ts \
    src/components/pullRequest/MergeQueueBadge.browser.test.tsx)
  # Upstream's one static check (format, lint, type errors), without its Astro check of the
  # marketing site, which the fork does not touch.
  echo "check (format, lint, types)"
  vp exec effect-tsgo vp check
fi

step "Building the app"
version="$(preview_version_for_tag "$tag")"
echo "Version: $version (a preview version ships without an update feed)"
restore_versions() { git -C "$REPO_DIR" checkout -q -- . 2>/dev/null || true; }
trap restore_versions EXIT
node scripts/update-release-package-versions.ts "$version" >/dev/null
# Public T3 Connect identifiers (Clerk publishable key, relay URL), as upstream's preview builds do.
[ -f .env ] || cp .env.example .env

# Without Rust, reuse the resource monitor binary upstream ships: the installed official app's
# when its source matches this nightly, otherwise the one in the official release of this nightly.
if ! command -v cargo >/dev/null; then
  monitor="$OFFICIAL_APP/Contents/Resources/resource-monitor/t3-resource-monitor"
  if [ -f "$monitor" ]; then
    official_tag="v$(app_version "$OFFICIAL_APP")"
    if ! git fetch -q --no-tags origin "refs/tags/$official_tag:refs/tags/$official_tag" ||
      ! git diff --quiet "$official_tag" "$tag" -- native/resource-monitor; then
      echo "The resource monitor changed since $official_tag, the installed T3 Code (Nightly)."
      monitor=""
    fi
  else
    monitor=""
  fi
  if [ -z "$monitor" ]; then
    release_dir="$TOOLS_DIR/build/resource-monitor-$tag"
    monitor="$release_dir/t3-resource-monitor"
    if [ ! -f "$monitor" ]; then
      echo "Taking the resource monitor from the official $tag release."
      rm -rf "$TOOLS_DIR"/build/resource-monitor-*
      mkdir -p "$release_dir"
      archive="t3-${tag#v}-darwin-arm64"
      curl -fsSL "https://github.com/$UPSTREAM_REPO/releases/download/$tag/$archive.tar.gz" |
        tar -xzf - -C "$release_dir" --strip-components=3 \
          "$archive/resource-monitor/darwin-arm64/t3-resource-monitor" || {
        rm -rf "$release_dir"
        die "Could not download the resource monitor of $tag; install Rust (brew install rustup && rustup-init) to build it."
      }
    fi
    # Refuse a download that upstream's team didn't sign.
    team="$(codesign -dv "$monitor" 2>&1 | sed -n 's/^TeamIdentifier=//p')"
    if ! codesign --verify --strict "$monitor" || [ "$team" != "$UPSTREAM_TEAM_ID" ]; then
      rm -rf "$release_dir"
      die "The downloaded resource monitor isn't signed by T3 Code's team ($UPSTREAM_TEAM_ID)."
    fi
  fi
  target_dir="native/resource-monitor/target/aarch64-apple-darwin/release"
  mkdir -p "$target_dir"
  cp "$monitor" "$target_dir/t3-resource-monitor"
  export T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR=true
fi

# What the app's update button checks against (QueuedForkUpdate.tsx): the maintainer hears about
# newer nightlies, a follower about newer published builds, and both get this Mac's update.sh.
commit="$(git rev-parse HEAD)"
fork_repository="${FORK_URL#https://github.com/}"
export VITE_T3CODE_QUEUED_ROLE="$ROLE"
export VITE_T3CODE_QUEUED_BASE_TAG="$tag"
export VITE_T3CODE_QUEUED_COMMIT="$commit"
export VITE_T3CODE_QUEUED_FORK_REPOSITORY="${fork_repository%.git}"
export VITE_T3CODE_QUEUED_TOOLS_DIR="$TOOLS_DIR"

mkdir -p "$TOOLS_DIR/build"
out_dir="$(mktemp -d "$TOOLS_DIR/build/.out.XXXXXX")"
T3CODE_TELEMETRY_CHANNEL=dev vp run build:desktop
node scripts/build-desktop-artifact.ts --platform mac --target dir --arch arm64 \
  --build-version "$version" --skip-build --output-dir "$out_dir"
restore_versions
trap - EXIT

built_app="$(find "$out_dir" -maxdepth 3 -name '*.app' -type d | head -1)"
[ -n "$built_app" ] || die "No .app found in $out_dir."
[ ! -e "$built_app/Contents/Resources/app-update.yml" ] ||
  die "The build has an update feed (app-update.yml); refusing to stage a self-updating app."
# A build that missed the values above (a cached web bundle, say) would never, or always, ask
# for a rebuild.
LC_ALL=C grep -aqF "$commit" "$built_app/Contents/Resources/app.asar" ||
  die "The build doesn't carry commit $commit for its update button; rebuild without caches."

rm -rf "$STAGED_APP"
/usr/bin/ditto "$built_app" "$STAGED_APP"
rm -rf "$out_dir"
echo "$tag" >"$STATE_DIR/staged-tag"
git rev-parse HEAD >"$STATE_DIR/staged-commit"

if $maintainer; then
  if $skip_checks; then
    echo "Checks were skipped: not publishing. Run ./sync.sh without --skip-checks to publish."
  else
    step "Publishing $FORK_BRANCH to the fork"
    publish_fork
  fi
fi

step "Done"
echo "Staged: $STAGED_APP ($(app_version "$STAGED_APP"))"
echo "Switch to it with: $TOOLS_DIR/install.sh"
notify "T3 Code Queued build ready" "Built on ${tag#v}. Run install.sh to switch."
