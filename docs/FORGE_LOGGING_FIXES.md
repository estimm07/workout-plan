# FORGE: sets without signal, and weeks 7–8

**Status: built** (2026-12-24)

## Goal

Every set reaches the cloud, also when the gym's signal drops, and weeks 7–8 fill in and time what the plan asks for.

## Why

- A set ticked without signal stayed on the phone. FORGE ignored the failed upload, never tried again and didn't say so; only *Push All Data to Cloud* sent it.
- Week 7 filled in week 6's reps (12) though main lifts drop to 5–8, in FORGE and in the workout widget, so one tap logged reps that weren't done, and the next weight suggestion went by them.
- Main lifts rested 90 s in weeks 7–8; the plan says 2 minutes.

## Decisions made with Evan

- Both fixes first, before the backlog ideas (2026-12-24).
- Rest follows the plan: 2 minutes. Reps come from the new target.

Claude's calls, open to change: a drop fills the top of the new range (12 → 8), and reps already inside it are kept; the rest before the next exercise stays 90 s; the notice is one line at the top of the workout, only after an upload has failed.

## Tasks

- [x] 1. Waiting sets are kept on a list and sent when there is signal, with a line in the workout and on Sync Data
- [x] 2. Reps brought into the new phase's range, in FORGE and the widget
- [x] 3. 2 minutes of rest between sets of main lifts in weeks 7–8
- [x] 4. Tests t87 (1) and t88 (2, 3), docs

## Deferred

- Only sets wait for signal. Body weight, notes, swaps, workout length and rest-day marks changed offline are still not resent, and the cloud's older value can replace them at the next opening.
- Deleting logs without signal: the cloud keeps them, so they come back.
- Sets missed before this fix are not found automatically: tap *Push All Data to Cloud* once.
- Not tried on a real iPhone with the signal off.
