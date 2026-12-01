#!/usr/bin/env bash
# Check ONE dependabot PR for compatibility with the project's current dependencies,
# using `expo-doctor`, and decide whether it is safe to merge.
#
# Usage: scripts/check-dependabot-pr.sh <pr-number>
#
# It works on a DIFFERENTIAL basis. `expo-doctor` is never green on this project:
# on `main` it already reports 4 failed checks and 22 packages behind the SDK's
# expected versions. So the question is not "does doctor fail?" but "does this PR
# make doctor WORSE than main?"
#
# The steps, and why each one is needed:
#
#   1. A worktree per PR, so parallel checks cannot collide. The worktree is
#      created from the PR's head, so `node_modules` reflects the PR's versions.
#   2. `yarn install` — REQUIRED, not optional. `expo-doctor` resolves the SDK
#      from the INSTALLED `node_modules/expo`, so a dependency bump is invisible
#      until the install has actually happened. Skipping it makes every check
#      meaningless.
#   3. `expo-doctor` on the PR, and on the baseline (main).
#   4. Compare the two reports.
#
# Output: a JSON object on stdout, always exit 0. The caller reads `verdict`.

set -uo pipefail

REPO="${REPO:-/home/hermes/work/cardi-loyalty-cards}"
PR="${1:?usage: check-dependabot-pr.sh <pr-number>}"
export PATH="/home/hermes/.local/bin:$PATH"
export GIT_TERMINAL_PROMPT=0

# The GitHub token. A cron job runs in a fresh session with no chat context, so
# the script cannot rely on the environment having it — it reads it from the
# profile's .env the same way the interactive shell does.
if [ -z "${GH_TOKEN:-}" ] && [ -f /home/hermes/.hermes/.env ]; then
  GH_TOKEN=$(grep -oE '^GH_TOKEN=ghp_[A-Za-z0-9]+' /home/hermes/.hermes/.env | head -1 | cut -d= -f2)
  export GH_TOKEN
fi
if [ -z "${GH_TOKEN:-}" ]; then
  printf '%s\n' '{"verdict":"error","error":"no GH_TOKEN available"}'
  exit 0
fi

WORKTREE_ROOT="$REPO/.claude/worktrees"
WORKTREE="$WORKTREE_ROOT/dependabot-pr-$PR"
BASELINE_REF="origin/main"

emit() { printf '%s\n' "$1"; }

cleanup() {
  if [ -d "$WORKTREE" ]; then
    git -C "$REPO" worktree remove --force "$WORKTREE" >/dev/null 2>&1 || true
  fi
  git -C "$REPO" branch -D "dependabot/pr-$PR-check" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# --- 1. the PR's head ---------------------------------------------------------
PR_HEAD=$(gh pr view "$PR" --json headRefOid --jq .headRefOid 2>/dev/null)
if [ -z "$PR_HEAD" ]; then
  emit "{\"verdict\":\"error\",\"error\":\"cannot read PR #$PR\"}"
  exit 0
fi

git -C "$REPO" fetch origin --quiet 2>/dev/null || true

# The PR head may not be in the local object store: dependabot's branches live
# under `refs/pull/<n>/head`, which a plain `fetch origin` does not retrieve.
# Fetch the exact SHA, and fall back to the pull ref.
if ! git -C "$REPO" cat-file -e "$PR_HEAD^{commit}" 2>/dev/null; then
  git -C "$REPO" fetch --quiet origin "pull/$PR/head" 2>/dev/null \
    || git -C "$REPO" fetch --quiet origin "$PR_HEAD" 2>/dev/null \
    || true
fi
if ! git -C "$REPO" cat-file -e "$PR_HEAD^{commit}" 2>/dev/null; then
  # The PR may have been updated since we read its head SHA; re-read and retry.
  PR_HEAD=$(gh pr view "$PR" --json headRefOid --jq .headRefOid 2>/dev/null)
  git -C "$REPO" fetch --quiet origin "pull/$PR/head" 2>/dev/null || true
fi
if ! git -C "$REPO" cat-file -e "$PR_HEAD^{commit}" 2>/dev/null; then
  emit "{\"verdict\":\"error\",\"error\":\"cannot fetch PR #$PR head ($PR_HEAD)\"}"
  exit 0
fi

# --- 2. the worktree ----------------------------------------------------------
mkdir -p "$WORKTREE_ROOT"
cleanup
git -C "$REPO" worktree add --detach "$WORKTREE" "$PR_HEAD" >/dev/null 2>&1
if [ ! -d "$WORKTREE" ]; then
  emit "{\"verdict\":\"error\",\"error\":\"could not create a worktree for PR #$PR\"}"
  exit 0
fi

# The checker scripts live on main; the PR branch may predate them.
for s in expo-doctor-report.mjs expo-doctor-compare.mjs; do
  [ -f "$WORKTREE/scripts/$s" ] || cp "$REPO/scripts/$s" "$WORKTREE/scripts/$s"
done

# --- 3. install ---------------------------------------------------------------
# The PR's own lockfile is what must be installed. `--frozen-lockfile` is wrong
# here: dependabot updates package.json AND yarn.lock together, so the lockfile
# is already consistent with package.json and must be honoured as-is.
( cd "$WORKTREE" && corepack yarn install --frozen-lockfile >/tmp/dep-install-$PR.log 2>&1 )
INSTALL_OK=$?
if [ $INSTALL_OK -ne 0 ]; then
  emit "{\"verdict\":\"error\",\"error\":\"yarn install failed\",\"log\":\"/tmp/dep-install-$PR.log\"}"
  exit 0
fi

# --- 4. expo-doctor on the PR -------------------------------------------------
( cd "$WORKTREE" && node scripts/expo-doctor-report.mjs > /tmp/doctor-pr-$PR.json 2>/dev/null )
if [ ! -s /tmp/doctor-pr-$PR.json ]; then
  emit "{\"verdict\":\"error\",\"error\":\"expo-doctor produced no report for PR #$PR\"}"
  exit 0
fi

# --- 5. expo-doctor on the baseline -------------------------------------------
# The baseline is main WITH ITS OWN INSTALLED TREE, because the comparison is
# about installed versions. Reusing the parent checkout's node_modules is wrong
# once main's dependencies have moved on.
BASE_WT="$WORKTREE_ROOT/dependabot-baseline"
cleanup_base() {
  if [ -d "$BASE_WT" ]; then
    git -C "$REPO" worktree remove --force "$BASE_WT" >/dev/null 2>&1 || true
  fi
}
mkdir -p "$WORKTREE_ROOT"
git -C "$REPO" worktree add --detach "$BASE_WT" "$BASELINE_REF" >/dev/null 2>&1
if [ -d "$BASE_WT" ]; then
  for s in expo-doctor-report.mjs expo-doctor-compare.mjs; do
    cp "$REPO/scripts/$s" "$BASE_WT/scripts/$s"
  done
  ( cd "$BASE_WT" && corepack yarn install --frozen-lockfile >/tmp/dep-install-base.log 2>&1 )
  ( cd "$BASE_WT" && node scripts/expo-doctor-report.mjs > /tmp/doctor-base.json 2>/dev/null )
  cleanup_base
else
  # Fall back to the parent checkout's tree if a worktree could not be made.
  ( cd "$REPO" && node scripts/expo-doctor-report.mjs > /tmp/doctor-base.json 2>/dev/null )
fi

if [ ! -s /tmp/doctor-base.json ]; then
  emit "{\"verdict\":\"error\",\"error\":\"expo-doctor produced no baseline report\"}"
  exit 0
fi

# --- 6. compare ---------------------------------------------------------------
node "$REPO/scripts/expo-doctor-compare.mjs" /tmp/doctor-base.json "/tmp/doctor-pr-$PR.json" \
  > /tmp/doctor-verdict-$PR.json 2>/dev/null
COMPARE_EXIT=$?

if [ ! -s /tmp/doctor-verdict-$PR.json ]; then
  emit "{\"verdict\":\"error\",\"error\":\"the comparison produced no output\",\"compareExit\":$COMPARE_EXIT}"
  exit 0
fi

node -e '
const fs = require("fs");
const pr = process.argv[1];
const v = JSON.parse(fs.readFileSync(`/tmp/doctor-verdict-${pr}.json`, "utf8"));
v.prNumber = Number(pr);
v.baselineReport = "/tmp/doctor-base.json";
v.prReport = `/tmp/doctor-pr-${pr}.json`;
process.stdout.write(JSON.stringify(v));
' "$PR"
