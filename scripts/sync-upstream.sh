#!/usr/bin/env bash
# Fork maintenance: bring upstream paperclipai/paperclip into the nam-moha fork
# and replay the i18n-vi commits on top.
#
# Usage: scripts/sync-upstream.sh [branch=i18n-vi]
# If the rebase stops on a conflict: fix the files, `git add` them,
# `git rebase --continue`, then run this script again.
set -euo pipefail

branch="${1:-i18n-vi}"

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree has uncommitted changes; commit or stash them first." >&2
  exit 1
fi

git fetch upstream master
git push origin "refs/remotes/upstream/master:refs/heads/master"

git switch "$branch"
if ! git merge-base --is-ancestor upstream/master HEAD; then
  git branch -f "$branch-before-sync" HEAD
  git rebase upstream/master
fi

echo
node scripts/i18n-missing.mjs vi >/dev/null
node scripts/i18n-missing.mjs vi --source >/dev/null
echo
echo "Next: translate missing keys (node scripts/i18n-missing.mjs vi --json, and again with --source),"
echo "run the UI tests, then: git push --force-with-lease origin $branch"
