# Lift Swaps & Hold Timers — Design

Status: draft for approval · Plan: Full Body 3x / Week (`full-body` in `index.html`)

## Why

1. **Swaps.** The pull-up bar at home isn't working, and at the gym a station may be taken. Forge has
   no way to replace a single lift. The Home / Home + KB / Gym picker swaps the whole workout, and
   under Home, Pull-Ups stays Pull-Ups. The user wants 2–3 alternatives per lift that they can pick
   quickly, including **mid-workout without starting over**, and **a swap stays until they swap back**.
2. **Timers.** Timed exercises (Plank on Day A, Side Plank on Day B) show reps/lbs boxes in workout
   mode and have no timer. The user wants a timer on every timed exercise.

## Goals

- Every exercise slot in the Full Body plan (5 main + 2 core per day) has 2–3 alternatives.
- A ⇄ swap button sits next to the exercise name in the **plan view** and on the **workout-mode exercise screen**.
- A swap stays until it's changed back, and it's **remembered separately for each equipment setup**
  (a Home swap for the broken bar doesn't touch the Gym's Lat Pulldown, and the reverse holds too).
- Swapping mid-workout replaces the exercise in place: the nav pills, the "Up next" preview, and the
  rest timer keep working, and nothing else in the session resets.
- Every timed hold gets a per-set timer in workout mode. It runs left → 5 s switch → right for
  "/side" holds, checks the set off when it finishes, and starts rest.

## Non-goals

- The old Upper/Lower plan (`forge-ul`). No swaps or timers there.
- Picking any exercise from a full library (approach B). Swaps come from a curated list only.
- Changing the equipment picker itself.

## Anti-goals (would count as failure even if it works)

- Past logged workouts change what they show after a swap. History must keep showing the lift that
  was actually done.
- A swap merges two different movements' histories, or wipes sets already logged that day.
- An alternative that loads the lower back in ways the plan rules out: no conventional deadlifts, no
  swings, no unsupported standing overhead press, no bent-over unsupported rows as defaults.
- Swapping mid-set takes more than two taps.

## Approaches considered

- **A. Curated alternatives per slot (picked).** 2–3 alternatives for each slot, matched to its
  movement and back-safe, chosen from a small sheet behind ⇄. Fast mid-workout, and every option is
  sensible. The downside is a fixed list; more options can be added later.
- **B. Any exercise in Forge.** Full freedom, but there's a long list to scroll mid-workout, and it's
  easy to pick the wrong muscle or something back-unfriendly.
- **C. Both (curated + "more…").** Most flexible, but more to build and more clutter.

User picked **A**.

## How it works

### Data

- Each row gets `alts: [{ex, name, cue, setups, targets?, timed?}]`.
  - `setups` lists which of `home | kb | gym` the alternative fits (e.g. Lat Pulldown: gym only).
  - Main / accessory slots: the alternative uses the slot's sets, targets, rest and tempo.
  - Core slots: an alternative carries its own `targets` (e.g. Pallof → Plank needs seconds, not reps).
- Every alternative has its own `ex` id, so it keeps its own history and weight suggestions.
  Existing ids are reused where the movement matches (`one-arm-row`, `chest-row`, `bench-press`,
  `rev-lunge`, `skull-crusher`, `db-curl`, `face-pull`, `sl-hip-thrust`, `split-squat`, `lat-pulldown`,
  `machine-fly`, `kb-deadlift`, `dead-bug`, `bird-dog`, `plank`, `side-plank`, `pallof-press`, `pullups`).
- New ids get `EX_INFO` cues and `MUSCLE_MAP` entries, and go into `BW_EXERCISES` where weight doesn't
  apply (push-ups, band moves, holds). They also go into `plan.session.exercises` "all" lists, so
  history, progress and labels resolve them.

### Remembering swaps

- **Standing swap:** `swap:full-body:<setup>:<day>:<slotEx>` → alternative `ex` (missing = original).
  This is "what I do in this slot now with this equipment". Synced with `pushPrefToSupabase` and
  included in backups (add the `swap:` prefix to `BACKUP_PREFIXES`; it is also a pref key for sync).
- **Per-workout record:** `wswap:w<week>:<day>:<slotEx>` → the `ex` actually used. It's written when a
  workout starts (as `lockWorkoutSetup` does for setups) and whenever the user swaps during it.
- Resolving a slot for week *w* / day: use the per-workout record if there is one. Otherwise, if that
  workout already has logged sets (from before this feature), use the original. Otherwise use the
  standing swap for that workout's setup. This keeps past workouts unchanged.
- Setup versions resolve first (Home / KB / Gym), then the swap applies on top. The swap menu
  shows only alternatives whose `setups` include the workout's setup, plus "Original: <that setup's
  version>" to switch back.

### Swapping (plan view and workout mode)

- A ⇄ button next to the exercise name opens a small sheet with the slot name, the current lift
  marked, the original, and the 2–3 alternatives, each with a one-line cue. One tap swaps and closes it.
- A swap writes both the standing swap and the current workout's record, then re-renders
  (`applyPlanForWeek` → trackers / day view, or the session screen).
- **Mid-workout:** replace `session.exercises[idx]`, rebuild the nav pills, re-render the exercise
  screen. A rest timer that's running keeps running. Sets already logged on the original stay saved
  under the original's id and still appear in history. The swapped-in lift starts with empty sets,
  shows its own last-week values, and gets its own suggestion.

```
┌───────────────────────────────┐
│ Swap: Pull slot               │
│ ● Pull-Ups (original)         │
│ ○ One-Arm DB Row              │
│   Hand on bench, pull to hip  │
│ ○ Band Lat Pulldown           │
│   Band anchored high, kneel   │
│ ○ Chest-Supported Row         │
│   Chest on incline bench      │
└───────────────────────────────┘
```

### Hold timers (workout mode)

- An exercise is **timed** when its target text this week contains `sec` (`'2 × 20 sec/side'`,
  `'3 × 30–40 sec'`). This covers Plank, Side Plank, and any timed alternative.
- For timed exercises, each set row swaps the Reps / lbs inputs for the hold target, a START/STOP
  button, and a countdown. The "Last Wk" column shows last week's seconds.
- The phases come from the target: `/side` → `[L, secs], [R, secs]` with the existing 5 s switch.
  Otherwise one `[H, secs]`. Use the shared phase timer (`startPhaseTimer` / `paintPhaseTimer`) and
  its beeps.
- When it finishes, the set is marked done, the seconds held are saved in the set's `reps` field, and
  the rest timer starts (with the same `hasNextSet` behavior as lifts). STOP early saves the seconds
  actually held, and the user can tap ✓ to count the set.
- In a range like `30–40 sec`, the timer uses the **top** of the range.

## Alternatives list

Format: alternative (setups). H = home, K = home + KB, G = gym. "All" = H K G.

### Day A
| Slot (default) | Alternatives |
|---|---|
| Squat (Goblet Squat / KB Goblet / Hack Squat) | DB Box Squat (All) · Split Squat (All) · Leg Press (G) · Goblet Squat (G) |
| Push (Incline DB Press) | Flat DB Bench Press (All) · Push-Ups (All) · Machine Chest Press (G) |
| Pull (Chest-Supported DB Row / Machine Row) | One-Arm DB Row (All) · Band Row (H K) · Seated Cable Row (G) |
| Glutes (DB Hip Thrust) | DB Glute Bridge, floor (All) · Single-Leg Hip Thrust (All) · Hip Thrust Machine (G) |
| Shoulders (Lateral Raise) | Band Lateral Raise (H K) · Seated DB Lateral Raise (All) · Cable Lateral Raise (G) |
| Hip flexors (Banded Psoas March / Hanging Knee Raise on G), added later | Standing Banded Knee Drive (All) · Seated Hip Flexor Lift-Off (All) · Banded Psoas March (G) · Hanging Knee Raise (H K) |
| Core 1 (Pallof Press) | Dead Bug (All) · Bird Dog (All) · Side Plank (All, timed) |
| Core 2 (Plank, timed) | Dead Bug (All) · Bear Plank Hold (All, timed) · Side Plank (All, timed) |

### Day B
| Slot (default) | Alternatives |
|---|---|
| Hinge (Light DB RDL / KB Deadlift / RDL) | Band Pull-Through (H K) · Cable Pull-Through (G) · KB Deadlift (K G) · DB Glute Bridge (All) |
| Push (Seated DB Shoulder Press / Machine) | Seated Arnold Press (All) · Half-Kneeling Landmine Press (G) · Machine Shoulder Press (G) |
| Pull (Pull-Ups / Lat Pulldown) | One-Arm DB Row (All) · Band Lat Pulldown (H K) · Chest-Supported Row (All) · Lat Pulldown (G) · Assisted Pull-Up Machine (G) · Pull-Ups (G) |
| Legs (Walking Lunges) | Reverse Lunge (All) · Step-Ups (All) · Leg Press (G) |
| Arms (Overhead DB Tricep Ext / Cable) | DB Skull Crusher (All) · Band Pushdown (H K) · Cable Pushdown (G) |
| Core 1 (Dead Bug) | Bird Dog (All) · Pallof Press (All) · Plank (All, timed) |
| Core 2 (Side Plank, timed) | Plank (All, timed) · Pallof Press (All) · Suitcase Hold (All, timed) |

### Day C
| Slot (default) | Alternatives |
|---|---|
| Single leg (BSS / Split Squat) | Reverse Lunge (All) · Step-Ups (All) · Leg Press (G) |
| Push (DB Chest Fly / Machine Fly) | Flat DB Bench Press (All) · Push-Ups (All) · Cable Fly (G, `machine-fly`) |
| Pull (One-Arm DB Row / KB Row / Chest-Supported Row) | Chest-Supported DB Row (All) · Band Row (H K) · Seated Cable Row (G) |
| Arms (Incline DB Curl) | DB Curl (All) · Hammer Curl (All) · Cable Curl (G) |
| Rear delts (Band Reverse Fly / Reverse Pec Deck) | Chest-Supported DB Reverse Fly (All) · Face Pull, band or cable (All) · Reverse Pec Deck (G) |
| Hip stability (Side-Lying Hip Abduction), added later | Copenhagen Side Plank, short lever (All, timed per side) · Banded Clamshell (All) · Banded Lateral Walks (All) |
| Core 1 (Suitcase Carry) | Farmer Carry (All) · Suitcase Hold (All, timed) · Pallof Press (All) |
| Core 2 (Bird Dog) | Dead Bug (All) · Plank (All, timed) |

An alternative that's the same as the slot's current setup version is hidden from the menu
(e.g. Lat Pulldown under Gym on Day B). Core alternatives use the plan's existing targets for that
exercise where it has them (Plank `2×30s → 3×30–40s → 3×45s`, Side Plank, Dead Bug, Bird Dog,
Pallof). New holds: Bear Plank Hold `2×20s → 3×25s → 3×30s`, Suitcase Hold `2×30s/side → 3×30s/side → 3×40s/side`.
Farmer Carry uses the Suitcase Carry targets.

The two hip slots came later from `docs/FORGE_HIP_STRENGTH.md` (item 2); doses and cues are in `docs/full-body-plan.md` under *Hip slots*.

## Left to the builder

- Sheet styling (reuse the existing modal and setup-picker look), plus focus and escape handling.
- Exact cue text and `EX_INFO` copy for new exercises, in the existing voice.
- Where the swap sits in the plan view table (name cell is suggested).

## Calls made without asking (check these)

1. Swaps are remembered **per equipment setup**, not globally.
2. Timers go in **workout mode only**. The plan-view tracker keeps its reps/lbs boxes for holds.
3. Range holds time to the **top** of the range.
4. Core slots get alternatives too, not just the main lifts.
5. Seconds held are logged in the set's reps field (shows as e.g. "20s" in history).
