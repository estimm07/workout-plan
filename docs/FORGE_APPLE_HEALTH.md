# FORGE: heart rate and calories from the Watch

**Status: planned** (2026-12-31). Mockup sent to Evan; nothing is built until he approves it.

## Goal

Each workout shows its average heart rate, max heart rate and active calories from the Apple Watch: on the workout summary and in the history (Progress, Log).

## Why

Evan tracks every workout on the Watch, but the numbers stay in Apple Health. FORGE is a web app and can't read Health, so an iPhone shortcut reads it and sends the numbers over. One way only: FORGE writes nothing to Health.

## Decided with Evan

- Per-workout numbers first. Trends on the Progress tab come later, after a few weeks of data (2026-12-31).
- The shortcut "Workout Health Summary" runs by itself when a strength workout ends on the Watch.

## What the phone tests showed (iOS 27)

- Shortcuts has no action that reads a past workout. It can read heart rate and active energy samples, each with a start date and a value.
- The *Start Date* filter works with "is in the last 1 day". It offers no hours, and "is after" a calculated date came back empty. So the shortcut can't cut the numbers down to the workout.
- It runs with the phone locked for a short time. **Not tested:** locked for more than about 10 minutes, when Apple closes access to Health.

## Design (Claude's calls, not yet tested on the phone)

**Limiting the numbers to the workout.** The server does it, not the shortcut:

1. A new automation, workout *Is Started*, sends `{"event":"start"}`. The server notes the time.
2. The existing one, *Is Ended*, first sends `{"event":"end"}`, then the last day's heart rate and active energy samples (start dates and values, Watch readings only: the iPhone also writes energy, which would count twice).
3. The server keeps the samples between start and end, works out the three numbers, saves those and drops the samples.

Sending "end" separately means a run that finds Health closed can be repeated by hand later that day and still gets the right workout. With no start time, it uses the time of the first set ticked in FORGE.

**Server.** A Supabase function, `forge-health`, POST only. It needs a secret that is kept in Supabase and in the shortcut, never in this repo. It answers ok or an error and returns no health data. It checks every field and limits the size.

**Storage.** One `user_preferences` row per Watch workout, `hk:<start time>`: start, end, average, max, calories. Sending again overwrites the same row. The key is synced and in backups.

**Matching.** The app shows a row on the workout whose ticked sets fall within its start and end. That works whichever of FORGE and the Watch is finished first, and with a walk on the same day. Deleting or discarding a workout leaves the row unused.

**Screens.** A *From your Watch* card under the four summary numbers, and a second row of numbers on the history card.

- Waiting: "Numbers show up here once you end the workout on your Watch." FORGE looks again for a few minutes and on coming back.
- Nothing arrived: the history card has no Watch row.

## Tasks

- [ ] Evan approves the mockup
- [ ] Check on the phone that the shortcut can send sample dates and values as lists
- [ ] `forge-health` and its tests
- [ ] App: read, match, summary card, history row, backups, `t` tests
- [ ] Verify, design critique, review
- [ ] Deploy the function and set its secret
- [ ] Shortcut changes on the iPhone, with steps for Evan
- [ ] One real workout, including the phone locked for over 10 minutes
- [ ] `PROJECT_NOTES.md`

## Later

Progress trends, walks, distance.
