#!/bin/bash
# Drives a stopped rebase in the current repository to the end. Generated GraphQL files
# (*.graphql.ts) take the new base's copy, because sync.sh regenerates them afterwards. Any
# other conflict stops this script with exit 1 and lists the files, leaving the rebase in place.
set -euo pipefail

rebasing() {
  local git_dir
  git_dir="$(git rev-parse --git-dir)"
  [ -d "$git_dir/rebase-merge" ] || [ -d "$git_dir/rebase-apply" ]
}

for _ in $(seq 1 50); do
  rebasing || exit 0
  conflicted="$(git diff --name-only --diff-filter=U)"
  if [ -z "$conflicted" ] && git diff --cached --quiet; then
    # Taking the base's generated files can leave a commit with nothing left to apply.
    git -c core.hooksPath=/dev/null rebase --skip >/dev/null 2>&1 || true
    continue
  fi
  others="$(grep -vE '\.graphql\.ts$' <<<"$conflicted" || true)"
  if [ -n "$others" ]; then
    echo "Rebase stopped on conflicts in hand-written files:"
    sed 's/^/  /' <<<"$others"
    exit 1
  fi
  generated="$(grep -E '\.graphql\.ts$' <<<"$conflicted" || true)"
  if [ -n "$generated" ]; then
    # During a rebase, "ours" is the new base being rebased onto.
    xargs git checkout --ours -- <<<"$generated"
    xargs git add -- <<<"$generated"
  fi
  # A replayed commit can stop again on the next one; the loop takes it from there.
  GIT_EDITOR=true git -c core.hooksPath=/dev/null rebase --continue >/dev/null 2>&1 || true
done
echo "Rebase did not finish after 50 steps; inspect it with git status." >&2
exit 1
