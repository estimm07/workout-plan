# FORGE: heart rate and calories from the Watch

**Status: app and server code built, not switched on** (2026-12-31). Evan approved the mockup the same day. The function still has to be deployed and the shortcut changed; until then FORGE shows nothing new.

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
- Two test workouts a minute apart gave exactly the same three numbers, so the second one's samples had probably not reached the phone when the shortcut ran. That is why it waits before reading, and why the server refuses half a workout.

## Design (Claude's calls, not yet tested on the phone)

**Limiting the numbers to the workout.** The server does it, not the shortcut:

1. A new automation, workout *Is Started*, sends `{"event":"start"}`. The server notes the time.
2. The existing one, *Is Ended*, first sends `{"event":"end"}`, then the last day's heart rate and active energy samples (start dates and values, Watch readings only: the iPhone also writes energy, which would count twice).
3. The server keeps the samples between start and end, works out the three numbers, saves those and drops the samples.

Sending "end" separately means a run that finds Health closed can be repeated by hand within a day and still gets the right workout. Each run handles every workout of the last day, so it also makes up for an earlier run that failed.

A start or end that never arrived (no signal at the gym) is read from the samples: during a workout the Watch writes a heart rate every few seconds, otherwise every few minutes. If the start is missing, that only works once the workout is surely over, so the notification asks for another run about 10 minutes later. This is a fallback, not yet checked against real samples.

**Server.** A Supabase function, `forge-health`, POST only. It needs a secret that is kept in Supabase and in the shortcut, never in this repo. It answers with a sentence for the shortcut's notification: the three numbers, or what went wrong. It checks every field and limits the size. If the newest heart rate or calories are more than 5 minutes older than the workout's end, it saves nothing and asks to run the shortcut again; after an hour it takes what there is.

**Storage.** One `user_preferences` row per Watch workout, `hk:<start time>`: start, end, average, max, calories. Sending again overwrites the same row. The key is in backups; Sync Now sends a row only if the cloud has none.

**Matching.** The app shows a row on the workout if at least half of its ticked sets fall within the row's start and end. Half, because editing a set in the log gives it a new time. That works whichever of FORGE and the Watch is finished first, and with a walk on the same day. Deleting or discarding a workout leaves the row unused.

**Screens.** A *From your Watch* card under the four summary numbers, and a second row of numbers on the history card.

- Waiting: "Numbers show up here once you end the workout on your Watch." Once the Watch workout has ended: "Your Watch workout has ended. Its numbers are on the way." FORGE looks again for about 20 minutes and on coming back.
- The shortcut has never been heard from: no card.
- Nothing arrived: the history card has no Watch row.

## Setting it up on the iPhone

The address is `https://zvcpzvxngfijqzluwyxc.supabase.co/functions/v1/forge-health`. Every *Get Contents of URL* below uses it with Method POST, Request Body JSON, and one header: `x-forge-key` with the secret. Edit by hand: Apple's AI editor puts the broken date filter back.

**New automation:** Workout, Traditional Strength Training, *Is Started*, Run Immediately. One action: *Get Contents of URL* with `event` = `start`.

**"Workout Health Summary",** in this order:

1. *Get Contents of URL* with `event` = `end`.
2. *Wait* 60 seconds.
3. *Find Health Samples*: Heart Rate, Start Date is in the last 1 day, Source is the Watch, no limit.
4. *Text*: the samples from step 3, set to **Start Date**, date format **ISO 8601** with the time.
5. *Text*: the same samples, set to **Value**.
6. Steps 3 to 5 again for Active Energy.
7. *Get Contents of URL* with `event` = `samples`, `hrDates` and `hr` (the two heart rate texts), `calDates` and `cal` (the two energy texts).
8. *Get Dictionary Value* `message` from step 7, then *Show Notification* with it.

If the notification says to run it again, tap the shortcut a few minutes later. It still gets the right workout.

## Tasks

- [x] Evan approves the mockup
- [ ] Check on the phone that the shortcut can send sample dates and values as lists
- [x] `forge-health` and its tests
- [x] App: read, match, summary card, history row, backups, `t` tests
- [x] Verify, design critique, review
- [ ] Deploy the function and set its secret
- [ ] Shortcut changes on the iPhone, with the steps above
- [ ] One real workout, including the phone locked for over 10 minutes
- [x] `PROJECT_NOTES.md`

## Later

Progress trends, walks, distance.
