# FORGE — Shorter workouts and one-card supersets (handoff / build plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** built. PR #69.

**Goal:** A normal Full Body workout fits in about 45–50 minutes, supersets are logged on one card, and lifting days cover Daily Hips and Daily Posture.

**Why:** Evan usually has about an hour. Week 4's third set and a 30-minute ending pushed past that, and he was doing hip work twice on lifting days.

**Architecture:** `setsFor(ex, w)` stays the one answer to "how many sets". Row-plan exercises now carry their `day` and `kind`, so it can apply that workout's length and skips. Nav positions stay one per exercise; a superset's second position redirects to its first, which draws both.

**Tech Stack:** single-file ES5 PWA (`index.html`), Playwright tests, `forge-status` Edge Function.

**Spec:** `docs/superpowers/specs/2026-12-22-shorter-workouts-design.md` (approved Dec 22 2026; decisions, exact copy and rejected options are there).

## Global Constraints

- Single `index.html`, ES5 only, no `alert` / `confirm` / `prompt`.
- Existing localStorage keys and ids unchanged. New: `wlen:w<w>:<day>`, `lastLength`, `wskip:w<w>:<day>`, all synced and in backups.
- Only the Full Body plan gets lengths; `forge-ul` behaves as before.
- A logged set never disappears. Past workouts with no recorded length count as Full.
- Before each commit: `node --check` on the inline script, `tests/regression.js`, `tests/swaps-timers.js t1 … tN`, `tests/forge-status.mjs`.

## Review Focus

1. A workout logged before this change, reopened or edited: still Full, same rows.
2. Going from Full to Short with a third set already ticked: the row stays and counts.
3. The chest stretch finished with a pulling set unticked: posture isn't done.
4. The cloud copy of a hips day lacks the warm-up mark (failed push): credit still lands.
5. Same exercise on two days: length and skips of one day don't affect the other.

## Tasks

### Task 1 — Lengths, skips and set counts (t63, t64)

- [x] `lengthFor(w, day)`, `setWorkoutLength(day, id, w)`, `lockWorkoutLength(w, day)`; `planSetsFor(ex, w)`, `setsFor(ex, w)`, `shownSets(ex, w)`
- [x] `skipCount(w, day, slot)`, `skipLastSet(slots)`, `undoSkip(slots)`
- [x] Length picker on the plan page; length button and sheet in the workout
- [x] Target text follows the count (fixes the back extension's 3 rows for "2 × 10")
- [x] Sync, Sync Now, migration and backup lists

### Task 2 — Weight suggestions (t65)

- [x] Stay at the weight the first time a lift gets that many sets
- [x] "Every set hit the top" uses that workout's own count
- [x] Later rows take the weight used today, live

### Task 3 — One card per superset, rest between exercises (t19 rewritten, t14, t66)

- [x] `ssFirstIdx(idx)`, card with rounds, next-row highlight, one pill, one stop
- [x] Rest once both sides of a round are ticked
- [x] 60 s between accessories and core, 90 s otherwise
- [x] Added 2026-12-26 (PR #85, t93): each round in its own box, *Now* on the current one, *Done* on finished ones
- [x] Added 2026-12-26 (PR #85, t19): 30 s to change over between A and B; before, there was no rest until the round was done

### Task 4 — Short ending, hips and posture credit (t67, t68)

- [x] Short cool-down with "If you have time"
- [x] Hips credit (warm-up couch stretch + figure-4), posture credit (pulling lift + chest stretch)
- [x] Card copy; `forge-status` keeps a day the workout covered

### Task 5 — Docs

- [x] `full-body-plan.md`, `PROJECT_NOTES.md`, this file

## Widget function

`forge-status` was redeployed on 2026-12-22 (version 4, Verify JWT off) through the Supabase connector, so a day
covered by the workout stays done when a posture move is ticked on the widget.

## Changed since

- 2026-12-26 (PR #84): finishing a workout with at least one set logged marks both routines done. The stretch and
  pulling-lift conditions in Task 4 no longer apply.

## Deferred

- Pairing two accessories as a superset, if Medium still runs over after a week or two.
- Rest and reps in weeks 7–8: done since, see `FORGE_LOGGING_FIXES.md`.
