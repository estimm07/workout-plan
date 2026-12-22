# Shorter Workouts & One-Card Supersets — Design

Status: approved by Evan, Dec 22 2026 · Plan: Full Body 3x / Week (`full-body` in `index.html`) · Plan content: `docs/full-body-plan.md` · Earlier decisions: `docs/PROJECT_NOTES.md`

## Why

Evan usually has about an hour. In week 4 the plan went from 2 sets to 3 on everything, which adds an estimated 14 minutes to Day A, and the cool-down and recovery room can add 30 or more after that. He wants a good workout in less time without cutting corners. Three smaller problems came up with it:

- Supersets jump between two cards, twice a round.
- FORGE suggested more weight in the same week it added a third set.
- On lifting days he was doing hip work in the workout and again as Daily Hips.

## Goals

- A normal workout (Medium) takes about 45–50 minutes, from the start of the warm-up to the end of the cool-down, plus slack for setup and busy machines.
- A superset is logged on one card, top to bottom.
- Evan can choose the length per workout, change it midway, and skip a set, with weight suggestions still working.
- On a lifting day the workout can cover both Daily Hips and Daily Posture.

## Non-goals

- No change to the exercises, rep ranges, warm-up, superset pairs, or the Phases table.
- No new accessory supersets. That's the next step if Medium still runs over after a week or two.
- No change to other plans (`forge-ul`): no length picker, cool-down as today. They have no superset pairs.
- No weekday schedule. FORGE still doesn't know which days Evan plans to lift.
- The main lifts' rest stays 90 s. The plan text says 2 min in weeks 7–8 but workout mode uses 90 s; that's an existing mismatch to settle separately.

## Must not happen

- A logged set disappears because the length changed or a set was skipped.
- A past workout looks different or becomes unfinished.
- Hips or posture is marked done for work that wasn't done.

---

## 1. One card per superset

Applies to all three pairs, in every week, and to swapped lifts (pairs follow the slot, as now).

```
SUPERSET · Exercises 2–3 of 8
A  Incline DB Press        ℹ ↗ ⇄
   3 × 8–12 · Stay at 35 lbs ...
B  Diverging seated row    ℹ ↗ ⇄
   3 × 8–12 · Stay at 70 lbs ...

        LAST WK   REPS   WEIGHT
Round 1
A        35lb      12      35     ✓
B        70lb      12      70     ✓
Round 2
A        35lb      12      35     ✓
B        70lb      12      70     ○   ← next
Round 3 ...
[Skip last round]
```

- **Header:** each exercise keeps its own info, history and swap buttons, target and weight suggestion. The rest shown is the longer of the two, as now.
- **Order:** tick A, then B is highlighted with no rest. Tick B and the rest timer starts, naming the next round. After the last round, the normal rest before the next exercise runs.
- **Out of order is fine:** any row can be ticked at any time. "Next" is always the first unticked row. Rest starts when both rows of a round are ticked, whichever came second.
- **RPE chips** appear under the row just ticked, as now.
- **Navigation:** the pair has one pill ("Incline DB Press + Diverging seated row"), done when both are done. Arrows and *Up next* treat the pair as one stop. The "Superset · next" jump strip goes away.
- **Timed holds:** if a swap puts a timed hold in a pair, its rows show the hold timer inside the round.
- **Rounds** equal the larger set count of the two. A row that one exercise doesn't have is left out.
- Sets are stored exactly as today, per exercise.

## 2. Workout length

A picker next to Home / Home + KB / Gym on the Start Workout screen, Full Body plan only.

| Length | Main lifts (first 3 slots) | Accessories and core | Ending |
|---|---|---|---|
| Full | 3 | 3 | Full cool-down, then recovery room |
| **Medium** | 3 | 2 | Short cool-down |
| Short | 2 | 2 | Short cool-down |

- **Default:** Medium the first time, then the last one used.
- **Weeks 1–3:** everything is already 2 sets, so the picker offers Full and Medium only, and they differ only in the ending. If the last used was Short, Medium is preselected.
- **Full means the plan's own number.** Where an exercise's target has its own set count, Full uses that and the other lengths never go above it. This also fixes an existing mismatch: the 45° Back Extension reads "2 × 10" in weeks 4–6 but shows 3 set rows.
- **The target text follows the length:** "2 × 10–12", not "3 × 10–12", on the plan page, *Up next* and the card.
- **Mid-workout:** tapping the length label at the top of the workout opens a sheet with the same choices. Going shorter never hides a ticked set; those rows stay and count.
- **Recorded per workout** when it starts, like the equipment setup.
- **Past workouts** with logged sets and no recorded length count as Full, so nothing about them changes.

## 3. Skipping

- **"Skip last set"** sits under the set rows, and **"Skip last round"** on a superset (it takes the last row from both). It removes the last unticked row and leaves **Undo** in its place.
- It can be used again, down to one set. To leave out a whole exercise, move on and finish; FORGE asks about the sets left, as now.
- A skipped set isn't done, isn't "left" at Finish, and isn't in volume, history or records.
- Unavailable once the last row is ticked.
- The skip belongs to that workout only. Changing the length clears that workout's skips.

## 4. Weight suggestions

Checked in this order:

1. Last time fell short of the rep range, or was close to a max effort: repeat or drop, as now.
2. **New:** more sets today than last time, and this lift has never been done for that many sets: "Stay at 35 lbs — you're adding a 3rd set this week". This comes before both the "reps drop this phase" and the "at 55 lb, add reps" suggestions.
3. Everything else as now, including going heavier in week 7, when the reps drop.

- **"Every set hit the top" uses the sets chosen that day**, after length and skips. Hitting the top on both sets of a 2-set day earns +5.
- **Later sets fill in the weight just used.** Once a set is ticked or typed today, the rows below it take that weight instead of the suggestion. The first row still shows the suggestion.
- A set ticked with 0 reps and 0 weight stays ignored by suggestions, as now.

## 5. Rest between exercises

Moving from one accessory or core exercise to another drops from 90 to 60 seconds. Moving to or from a main lift stays 90. Rest between sets doesn't change.

## 6. Shorter ending

- **Warm-up:** no change.
- **Short cool-down (Medium and Short):** Figure-4 (45 s per side + 45 s right) and Doorway Chest Stretch (30 s per side), about 3 minutes.
- **"If you have time":** closed until tapped, below the short cool-down. Holds the other stretches, foam rolling, Child's Pose, the Hip Hook if turned on, and at the Y the recovery room. Everything in it works as today, and it opens by itself if something in it was already ticked.
- **Full:** as today.
- The plan page keeps listing the full cool-down, with a line saying what Medium and Short keep.

## 7. Workouts count for hips and posture

| | Lifting days (3) | Other days (4) |
|---|---|---|
| Hips | Couch stretch (warm-up) + figure-4 (cool-down) = done | Daily Hips |
| Posture, set to Daily | Pulling lift + doorway chest stretch = done | Daily Posture |
| Posture, set to Maintenance | No change (Tue, Thu, Sat) | No change |

- **Hips:** both stretches must be finished in the workout, by timer or, in the warm-up, by its tick box. Only those two moves are ticked in Daily Hips, and the day is marked done. Finishing all four cool-down hip stretches still counts too. The warm-up alone never does.
- **Posture:** the pulling lift is the workout's second superset slot (row on A, pull-ups or pulldown on B, row on C), including swaps. All its chosen sets must be ticked. Only the chest stretch is ticked in Daily Posture, and the day is marked done.
- **It goes by the workout, not the weekday.** A missed workout leaves both routines to do.
- **Late workouts** count for the day they started, even if the cool-down ends after midnight.
- **What the cards say:**
  - Before a workout, on Mon, Wed and Fri: the usual card plus "Lifting today? Your workout covers this."
  - Once a workout has started: "Covered by today's workout", with what's left ("figure-4 to go").
  - Done: "Done · workout". The Daily Hips and Daily Posture pages stay open for anyone who wants more.
- **Unticking** a posture move on a day the workout covered doesn't undo the day.
- **Safety net:** the two-week hip recheck and posture check. If either gets worse, the dropped moves go back into lifting days. Chin tucks (10 reps) are suggested on lifting days if the last posture check flagged the head test, as a line on the posture card.

**iPhone widget:** it reads the same records, so a day covered by the workout shows as done. One case needs a change to its server function: ticking another posture move on the widget would currently undo the day. The fix ships in this work, but **Evan has to redeploy `forge-status` in the Supabase dashboard**. Until then, only that case is wrong.

---

## Approaches considered

**Supersets**
- **One card, ordered by round (picked):** work straight down the list and see the whole round.
- One card with two set tables: less rework, but still bouncing between tables.
- Two cards that switch by themselves: smallest change, but never shows the round.

**Fewer sets**
- **Length at the start plus skip (picked):** one tap covers most days; skip handles the rest.
- Skip only: many taps on every short day.
- A 2-or-3 question for all lifts: simple, but gives up the third set where it's worth most.

**Ending**
- **Tied to the length (picked):** one choice sets the whole workout.
- Always short: loses the full version on days with time.
- Cut the warm-up: rejected, since the hip work before squatting is what eases his back.

## For the builder

- **Set count:** one function answers "how many sets for this exercise, this week, this day" from plan count, length and skips. Everything that calls `setsFor` today (workout mode, plan page, day completion, sets left, suggestions) must go through it with the day. Row lists show that count or the last ticked set, whichever is larger.
- **New keys:** `wlen:w<week>:<day>` (`full` / `medium` / `short`), `lastLength`, and `wskip:w<week>:<day>` (JSON, slot → sets skipped). Synced like `wsetup:`, and added to Sync Now, the pull and backups.
- **Hips and posture days:** all writes go through `routineWrite`. `hips:` days gain `w:1` when the warm-up couch stretch is finished, so credit survives an app reload; `k:1` marks a day finished by the workout, now on `posture:` days too. Moves stay append-only.
- **`forge-status`:** for posture, keep `c` when `k` is set. Add the case to `tests/forge-status.mjs`.
- **Kind of exercise:** session exercises need to know whether they're a main lift, for lengths and for the 60 s rest.
- ES5 only, no browser dialogs, existing keys and ids unchanged.

## How we'll know it works

New tests from t63 in `tests/swaps-timers.js`:

- Each superset pair on one card: order, rest once per round, out-of-order ticks, swap, timed hold, last round, one pill.
- Set counts for each length in weeks 1–3, 4–6 and 7–8, including the back extension; default, remembered choice, and a mid-workout change with ticked sets.
- Past workouts with no recorded length: same rows, completion and history as before.
- Skip and undo, single and superset; Finish doesn't count skipped sets.
- Suggestions: stay on the first 3-set day, +5 after a full 2-set day, week 7 still goes heavier, later sets take today's weight.
- Hips and posture credit: each half alone doesn't count, both do, after midnight, after a reload, and Maintenance unchanged.
- New keys survive a sync pull and a backup restore.

Plus both full suites and the `forge-status` tests. Existing superset tests that expect two cards are updated in the same work.

## Calls made while writing this (approved with the design)

1. Weeks 1–3 offer Full and Medium only.
2. Changing the length mid-workout clears that workout's skips.
3. Skipping stops at one set per exercise.
4. The "Lifting today?" hint shows on Mon, Wed and Fri, because FORGE can't know the day's plan before a workout starts.
5. A late-night workout counts for the day it started.
