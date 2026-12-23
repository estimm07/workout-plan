# FORGE: workout widget and Discard workout

Status: **built** (2026-12-23); logging tried on a real iPhone, Discard not yet. Design: `docs/superpowers/specs/2026-12-23-workout-widget-design.md`. Replaces the parked idea in `FORGE_WORKOUT_WIDGET_IDEA.md`.

## Goal

See the current exercise, set and rest countdown on the iPhone Lock Screen, and tick the set there. Try it without leaving a trace in the real history.

## Why

Not having to open FORGE between every set.

## Decisions made with Evan

- Log from the widget (Done), not glance-only. Lock Screen included (the December 20 idea was Home Screen only).
- Done logs the pre-filled reps and weight. Home Screen sizes add − / + for reps and undo.
- Start and finish in FORGE. Lifts and core, not the warm-up.
- A set logged in both places: the latest wins.
- The widget's address has no login, like the routines widget.
- Testing: a Discard workout button.

## Tasks

- [x] 1. App: publish the open workout, take over widget sets on return
- [x] 2. App: Discard workout (finish sheet and summary)
- [x] 3. `forge-workout` function, with tests, deployed
- [x] 4. Widget, checked and published
- [x] 5. Docs, full test run

## How to try it without leaving a trace

1. Start any workout in FORGE.
2. Tap the widget's refresh button once; the workout appears. Tap Done, wait for the countdown, try − / + and undo.
3. Open FORGE: the sets are ticked.
4. Finish → **Discard workout** (or the same button on the summary). Everything goes back to how it was before Start.

## Deferred

- Beep or buzz when the rest ends: a widget can't.
- Changing the weight on the widget.
- An instant widget update when a set is ticked in FORGE: tap refresh, or wait for iOS (15 to 60 minutes).

## After the first try on Evan's iPhone (2026-12-22, evening)

Done on the Lock Screen logged real sets and FORGE showed them. Discard was not there, because the phone had opened an old saved copy of FORGE. Three fixes, approved by Evan:

- [x] 6. A "New version, tap to reload" note when FORGE has opened an old copy (`checkVersion`)
- [x] 7. Start offers *Resume* when sets were logged in the widget and iOS closed FORGE at the warm-up, so Discard still removes them
- [x] 8. Discard on the summary moved up, right under the numbers

## Tests

- `tests/forge-workout.mjs`: what's next, supersets, rest, undo, stale taps, finished workouts.
- `tests/swaps-timers.js` t74 (publish), t75 (widget sets on return), t76 (discard), t77 (resume after widget sets), t78 (new version note).
