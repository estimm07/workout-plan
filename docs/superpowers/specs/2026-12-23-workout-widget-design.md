# Workout widget and Discard workout: design

Approved by Evan on 2026-12-22 (widget) and 2026-12-23 (asked how to test without touching real workouts).

## Intent

Lock the phone between sets and still see the current exercise, the set and the rest countdown, and log the set without opening FORGE. Testing it must not leave anything in the real history.

## Goals

- Lock Screen: exercise, "Set 2 of 3 · 8 @ 45 lb", rest countdown, a Done button. Home Screen sizes add − / + for reps, undo and what's next.
- Start and finish in FORGE. Lifts and core only, in FORGE's order, supersets, swaps, length and skips included.
- Discard workout: everything goes back to how it was before Start.

## Non-goals

No beep or buzz at zero (widgets can't). No weight changes, RPE, warm-up, cool-down or hold timer on the widget. No instant update of the widget when a set is ticked in FORGE (iOS refreshes widgets on its own schedule); a tap on the widget brings it up to date.

## Approaches

1. **Widget with Done (picked).** The widget updates at once because the tap is on the widget.
2. Glance-only widget: would show an old set after every tick in FORGE. Rejected.
3. FORGE as a "Now Playing" entry: live, but likely stops music. Rejected for now.

For testing: a **Discard workout** button (picked) over a separate test mode, because it is also useful for a workout started by mistake and exercises the real path.

## How it works

- FORGE publishes the open workout to `user_preferences` key `widgetSession`: cards in order with rest times and pre-filled weight and reps per set, the current card, the rest end. Plan logic stays in the app only.
- A new Supabase function `forge-workout` joins that with `workout_sets`. GET answers what to do now. POST `{id, ex, s, reps, value, at}` logs or undoes one set and stores its rest in `widgetRest`. Only FORGE writes `widgetSession`, only the function writes `widgetRest`.
- A POST for another or finished workout, or for a set already done, changes nothing and answers the current state.
- Back in FORGE, sets newer than the local copy are taken over, the rest timer continues, and it opens the exercise you are on. Latest wins per set.
- Discard: `startSession` keeps a local copy of everything a workout can change. Discard restores it locally at once and in the cloud, retried at the next opening if offline. The cloud delete is bounded to sets written between Start and Discard.
- Access: like `forge-status`, the address has no login. It can only touch sets of the workout that is open.
