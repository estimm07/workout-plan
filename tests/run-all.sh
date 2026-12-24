#!/usr/bin/env bash
# Runs every FORGE test: the regression suite, all of swaps-timers (the t numbers are read from the file, so a new
# test is picked up by itself) and the two widget function tests. Used by .github/workflows/tests.yml on pull requests.
# Usage: bash tests/run-all.sh        JOBS=2 bash tests/run-all.sh   (browser tests at once; default 4)
# A browser test that fails is run once more on its own, because a few are timing-sensitive under load
# (docs/PROJECT_NOTES.md, Known gaps). One that passes only then is listed; one that fails twice fails the run.
set -uo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
failed=(); flaky=()

for t in "regression.js" "forge-status.mjs" "forge-workout.mjs"; do
  if node "tests/$t" > "$out/$t.log" 2>&1; then echo "pass  $t"; else echo "FAIL  $t"; cat "$out/$t.log"; failed+=("$t"); fi
done

names=$(grep -oE '^  async t[0-9]+\(' tests/swaps-timers.js | grep -oE 't[0-9]+')
count=$(echo "$names" | grep -c .)
if [ "$count" -eq 0 ]; then echo "FAIL  no tests found in swaps-timers.js"; failed+=("swaps-timers.js"); fi
export out
echo "$names" | xargs -r -P "${JOBS:-4}" -I{} sh -c 'node tests/swaps-timers.js {} > "$out/{}.log" 2>&1 && touch "$out/{}.ok"'
for t in $names; do
  [ -e "$out/$t.ok" ] && continue
  if node tests/swaps-timers.js "$t" > "$out/$t.retry.log" 2>&1; then
    flaky+=("$t"); echo "retry $t passed on the second try. The first:"; grep FAIL "$out/$t.log"
  else
    failed+=("$t"); echo "FAIL  $t"; cat "$out/$t.retry.log"
  fi
done

for t in ${flaky[@]+"${flaky[@]}"}; do rm "$out/$t.log"; done # count a retried test once
checks=$(cat "$out"/t*.log | grep -c '^  ok ')
echo "swaps-timers: $count tests, $checks checks passed, ${#flaky[@]} needed a second try ${flaky[*]:-}"
if [ "${#failed[@]}" -gt 0 ]; then echo "FAILED: ${failed[*]}"; exit 1; fi
echo "ALL PASS"
