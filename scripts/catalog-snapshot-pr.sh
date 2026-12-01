#!/usr/bin/env bash
# Publishes the refreshed catalog snapshot as a pull request (called by
# .github/workflows/catalog-snapshot.yml after scripts/catalog-snapshot-from-live.mjs reported
# changed=true). Run from a checkout of main whose working tree holds the new snapshot files.
#
#   bash scripts/catalog-snapshot-pr.sh <summary.md>
#
# Branch chore/catalog-snapshot, base main, never merges, never pushes main.
# - An OPEN pull request from the branch exists: the new snapshot is committed on top of the
#   branch tip, so commits a reviewer pushed there (updated test constants) are kept; the PR
#   body is updated.
# - No open pull request (first run, or the last one was merged or closed): the branch restarts
#   from main and a new pull request is opened.
# Every push carries an explicit lease on the branch OID read at the start (or "must not exist"),
# so a push made by someone else in the meantime makes this script fail instead of being
# overwritten. The checkout may be shallow and has no remote-tracking ref for the branch.
# Needs: git, gh (GH_TOKEN). Exit: 0 done, non-zero on any failure.
set -euo pipefail

BRANCH=chore/catalog-snapshot
BASE=main
TITLE='chore: update catalog snapshot from live'
FILES=(src/data/catalog-snapshot.json src/data/catalog-snapshot.meta.json)
summary=${1:?usage: catalog-snapshot-pr.sh <summary.md>}
[[ -f $summary ]] || { echo "summary file not found: $summary" >&2; exit 2; }

git_id=(-c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com')

# Current branch tip on origin (empty when the branch does not exist).
remote_oid=''
if [[ -n $(git ls-remote --heads origin "refs/heads/$BRANCH") ]]; then
  git fetch --quiet --no-tags --depth=1 origin "+refs/heads/$BRANCH:refs/snapshot-pr/tip"
  remote_oid=$(git rev-parse refs/snapshot-pr/tip)
fi

pr_number=$(gh pr list --head "$BRANCH" --base "$BASE" --state open --json number --jq '.[0].number // empty')

if [[ -n $pr_number && -n $remote_oid ]]; then
  parent=$remote_oid # keep the reviewer's commits
else
  parent=$(git rev-parse HEAD) # main
fi

# Commit = parent's tree with the snapshot files replaced by the working-tree versions.
index=$(mktemp)
trap 'rm -f "$index"; git update-ref -d refs/snapshot-pr/tip 2>/dev/null || true' EXIT
GIT_INDEX_FILE=$index git read-tree "$parent"
for f in "${FILES[@]}"; do
  GIT_INDEX_FILE=$index git update-index --add --cacheinfo "100644,$(git hash-object -w -- "$f"),$f"
done
tree=$(GIT_INDEX_FILE=$index git write-tree)

if [[ $tree == "$(git rev-parse "$parent^{tree}")" && $parent == "$remote_oid" ]]; then
  echo "branch $BRANCH already holds this snapshot; no push"
else
  commit=$(git "${git_id[@]}" commit-tree "$tree" -p "$parent" -m "$TITLE")
  git push --quiet origin "$commit:refs/heads/$BRANCH" --force-with-lease="refs/heads/$BRANCH:$remote_oid"
  echo "pushed $commit to $BRANCH (parent $parent)"
fi

if [[ -n $pr_number ]]; then
  gh pr edit "$pr_number" --title "$TITLE" --body-file "$summary"
  echo "updated pull request #$pr_number"
else
  gh pr create --base "$BASE" --head "$BRANCH" --title "$TITLE" --body-file "$summary"
fi
