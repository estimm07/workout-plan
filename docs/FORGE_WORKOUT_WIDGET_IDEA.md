# Parked idea: a FORGE workout widget

Status: **parked** (2026-12-20). Not designed in full and not approved to build. The user is trying the current app at the gym first and will come back to this if they still want it.

## Why

Not having to open FORGE between every set. Inside the app a set is already one tap (weight and reps are pre-filled, ticking starts the rest timer, RPE is optional), so the cost is getting into the app each time, not the logging.

## What was agreed so far

- A **second Claude iPhone widget**, separate from "FORGE Daily Routines".
- **Home Screen** widget (the phone gets unlocked between sets; a Lock Screen widget isn't needed).
- **Logging:** a Done button that logs the set as FORGE would, plus **− / + for reps**. Reps are what usually change; weight changes are made in the app.

## Proposed, not yet confirmed

- **Start and finish in the app.** Starting a workout in FORGE publishes the day's session (lifts in order, sets, targets, suggested weights, with swaps, setup and week already applied) to the cloud; the widget reads that. After the last set the widget says "Open FORGE to finish": the cool-down, summary and recovery room stay in the app. Reason: copying the plan logic (week targets, swaps, setups, double progression) into the cloud function would mean a second copy of the plan to keep in step.
- **Shown:** day, current exercise, set n of m, target (reps @ weight), rest countdown, what's next.
- **Order** follows the app, supersets included.
- **Rest:** a countdown on the widget. It can't beep or buzz at zero like the app.
- **RPE** left out of the widget.
- **Timed holds** (planks etc.): − / + adjusts seconds; no hold timer on the widget.

```
┌──────────────────────────────┐
│ Day A · Incline DB Press     │
│ Set 2 of 3 · 8 @ 45 lb       │
│ Rest 1:12                    │
│ [ − ]   8 reps   [ + ]       │
│ [ ✓ Done ]                   │
│ Next: Chest-Supported Row    │
└──────────────────────────────┘
```

## What it would touch (from a look at the code)

- Sets are saved by `saveSet` in `index.html` to `wlog:w<week>:<day>:<ex>:s<n>` and to the `workout_sets` table (`user_id, week, day, exercise_id, set_index`). A widget tick would be written there through the `forge-status` function (or a sibling function), like the routine ticks.
- The app would need to pick up widget-logged sets when it comes back on screen, the same way `refreshRoutineDays` does for routine days (see `FORGE_WIDGET_SYNC.md`), so an app left open in the background doesn't overwrite them.
- Widgets can't take typed input, so anything beyond reps ± (weight, swaps, setup) stays in the app.

## Still open when this comes back

- Confirm the "proposed" items above.
- What happens if the app and the widget both log the same set.
- Whether the warm-up and core moves show on the widget or only the lifts.
- Then lay out the build approaches, write the design and plan as usual. Widget changes go through the iphone-widget-builder skill.
