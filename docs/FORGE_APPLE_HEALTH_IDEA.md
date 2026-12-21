# Idea: Apple Health workouts in FORGE

Status: **draft** (2026-12-21). Not designed in full and not approved to build. Captures the idea, what's feasible and what's still open.

## The idea (in Evan's words, summarized)

- Every workout is tracked on the Apple Watch, so it ends up in the Health app.
- It would be good if FORGE knew that data too: everything the Watch logs during a workout.

## Feasibility: yes, one way (Health → FORGE), through Apple Shortcuts

- **FORGE can't read Health on its own.** It's a web app (single `index.html` on GitHub Pages). Apple's Health data (HealthKit) is only open to native iPhone apps, and Safari / Home Screen web apps get no access. Making FORGE a native app would break the ground rules, so that's not the route.
- **Apple Shortcuts can read Health and send it on.** The *Find Health Samples* action can be set to type **Workouts**, filtered by start date. A shortcut can then send the results with *Get Contents of URL* to a Supabase Edge Function, like `forge-status`. A **personal automation** can run that shortcut on a schedule without asking each time.
- **One way only.** The Watch already writes each workout to Health, so FORGE writing its own workouts back to Health would add a duplicate. Health → FORGE is all that's needed.
- **Not per-set data.** The Watch records the session as a whole (type, times, calories, heart rate, distance), not sets and reps. FORGE stays the record of lifts; Health adds the numbers around them.

**Checked on the phone (2026-12-21, iOS 27):** *Find Health Samples* does **not** offer a Workouts type (the W–Z end of its Type list is Waist Circumference, Walking + Running Distance, Walking Asymmetry, Walking Heart Rate Average, Walking Speed, Walking Steadiness, Walking Step Length, Water, Water Temperature, Weight, Wheelchair Distance, Wheezing, Wrist Temperature, Zinc). The third-party guide that showed it was out of date for iOS 27. Searching actions for "Workout" finds only End Workout, Log Workout, Start Workout and Search Fitness+: none reads past workouts.

**But there is a Workout automation trigger** ("When I start a workout"). That allows a better design than a nightly run: on start, the shortcut records the start time; on end (if the trigger offers it), it reads Heart Rate, Active Energy and Walking + Running Distance from the start time to now and sends them. That restores exact start and end times, covers Watch-only workouts (walks, EGYM) and sends data right after each workout. Confirmed on iOS 27: the trigger offers **Is Started**, **Is Ended** and **Is Started or Ended**; it filters by workout type (for example Traditional Strength Training, Indoor Walk); and it runs on its own ("Automation" on, "Notify" off). Still to check on a real workout: whether Health is readable if the phone is locked when the workout ends, and what the trigger passes to the shortcut (workout type, start time). **Tested 2026-12-21 (phone unlocked, manual run): it works.** Find Health Samples (Heart Rate, Active Energy) → Calculate Statistics → Show Notification gave real values (avg HR 123.6, max 124, 1.963 kcal over the last 10 samples of a running workout). Findings: Find Health Samples **requires** a Start Date filter; the relative filter **"Start Date is in the last N hours/days"** works, while "is after [Adjusted Date]" (Current Date minus 1 hour, as the Shortcuts AI built it) returned nothing. During a workout the Watch writes a heart rate and an active energy sample every few seconds, so the shortcut should compute the totals on the phone and send FORGE only a few numbers, not the raw samples. Still to test: the same with the phone locked, run by the Is Ended trigger.

Each health sample exposes **Type, Value, Unit, Start Date, End Date, Duration, Source and Name** (Source allows keeping only Watch readings). Shortcuts' built-in AI ("Describe a shortcut") can draft the shortcut; check its action order (a date computed after the Find that uses it shows in red) and that each Calculate Statistics uses the right Find's **Value**. Test: Traditional Strength Training **Is Ended** → Find Health Samples (Heart Rate, last 1 hour) → Calculate Statistics (Average) → Show Notification, then a short Watch workout with the phone locked.

**Fallback if no action reads workouts:** read the raw samples instead (Heart Rate, Active Energy, Walking + Running Distance, all in the Type list). FORGE already knows each workout's start and finish, so it can total calories, average and max heart rate and distance over that window. Lost: the Watch's own workout record (type, exact start and end), so a Watch-only workout with no FORGE session (a walk, an EGYM visit) can only show as day totals. Heart rate during a workout is sampled every few seconds, so the shortcut should limit or average it rather than send a whole day of raw samples.

## What FORGE could get from each Watch workout

- Workout type (Traditional Strength Training, Walking, etc.), start and end time, duration.
- Active and total calories.
- Average and max heart rate.
- Distance, for walks.

## How it might work (tentative)

1. **Shortcut + automation on the iPhone.** Runs once a day in the evening (and could be run by hand). Finds Watch workouts from the last 2–3 days, then POSTs them to a new endpoint. Sending a few days each time covers a missed run; the function ignores workouts it already has.
2. **Edge Function** (a sibling of `forge-status`, or a new POST route on it). Checks a secret in the request, then stores each workout keyed by its start time so a re-send doesn't duplicate it. Deployed by hand from the Supabase dashboard, like `forge-status`.
3. **Storage.** A new key or table (for example `hk:YYYY-MM-DD`), never renaming existing keys or tables. The app reads it on start, Pull Latest and resume, like `refreshRoutineDays`.
4. **In the app.** Match a Watch workout to the FORGE workout on the same date, and show its duration, calories and heart rate in that day's summary and history. A Watch walk on a walk or rest day could show there too.

## Still open

- **The trigger.** Now likely the Workout automation (start / end) rather than a nightly run; see the feasibility notes above. If Health can't be read while the phone is locked, the end-of-workout run may need a fallback (a later run once unlocked).
- **What FORGE does with it.** Only show it, or also count a Watch walk as the day's walk, or show weekly totals?
- **Which workout types to import.** Everything, or only strength, walking and the like?
- **Matching.** What if there are two Watch workouts on one day (for example a strength session and a walk)?
- **Securing the endpoint.** `forge-status` runs with Verify JWT off and a fixed `FORGE_USER_ID`; a write endpoint needs at least a shared secret the shortcut sends.
- **Other Health data** (sleep, resting heart rate, body weight from a smart scale). Out of scope for now; the same shortcut route could carry them later.

Sources checked (Dec 2026): Apple's Shortcuts guide on Find actions (support.apple.com/guide/shortcuts/apd3c845e881/ios) and a third-party HealthKit-to-server shortcut guide (glama.ai, healthkit-mcp `docs/ios_shortcut.md`).
