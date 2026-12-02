#!/bin/bash
# GIT_SEQUENCE_EDITOR for sync.sh: removes the `pick` lines of the commits listed (full hashes,
# space-separated) in $DROP from the rebase todo file given as $1.
set -euo pipefail
todo="$1"
DROP="${DROP:-}" /usr/bin/awk '
  BEGIN { n = split(ENVIRON["DROP"], drop, " ") }
  {
    keep = 1
    if ($1 == "pick") for (i = 1; i <= n; i++) if (index(drop[i], $2) == 1) keep = 0
    if (keep) print
  }
' "$todo" >"$todo.tmp"
mv "$todo.tmp" "$todo"
