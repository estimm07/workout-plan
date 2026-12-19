# FORGE — Upper-Body Cool-Down and Posture (handoff)

Put this file in `docs/`. Work it like `FORGE_HIP_STRENGTH.md`: one item per PR, tick the box when the item is merged.

Read first: `docs/PROJECT_NOTES.md` (ground rules, test commands, how the work is run). Then read how Daily Hips is built in `index.html`: `HIP_MOVES`, `HIP_DAILY`, the `hips:YYYY-MM-DD` day state, the streak, `hipChecks` and the recheck chart. The posture items reuse that pattern on purpose.

## Why

1. **Cool-down.** The Full Body plan uses one cool-down for Days A, B and C (`plan.session.cooldown`, built from `HIP_COOLDOWN` plus foam rolling and Child's Pose). It has nothing for the upper body, though every session includes pressing (incline press, flat bench, fly). The days are all full body, so the cool-down stays shared and gets two upper-body stretches. Don't build logic that picks stretches by session.
2. **Posture.** Evan thinks his shoulders are getting slumped (rounded shoulders, forward head). He wants a quick self-test instead of assuming. The test then decides how often he does a short routine, the same way the hip recheck drives the hip work.

## Ground rules (from PROJECT_NOTES, still in force)

- Single `index.html`, ES5 only. No `alert` / `confirm` / `prompt`; use `askConfirm` or sheets.
- Don't rename existing localStorage keys or Supabase tables. New data goes in new keys, synced through `pushPrefToSupabase`.
- Every new exercise gets `EX_INFO` cues and a `MUSCLE_MAP` entry.
- Each new behavior gets a new test, continuing the numbering in `tests/swaps-timers.js`.
- Before every commit: `node --check` on the extracted inline script, then `node tests/regression.js` and the full feature-test run.

## Out of scope

- Nothing on the hip routines, the hip strength phase, or the KB swing gate changes.
- No photo storage. The posture check records numbers only.
- No session-specific cool-downs.

---

## Item 1 — Upper-body stretches in the cool-down

- [x] Done

Add two moves to the Full Body cool-down after the four hip stretches and before the foam rolling:

| id | Name | Dose | Cue |
|---|---|---|---|
| `doorway-pec-stretch` | Doorway Chest Stretch | 30 sec/side | Forearm on the door frame, elbow at shoulder height. Step through with the same-side foot until you feel the chest stretch. Ribs down, don't arch. |
| `bench-lat-stretch` | Bench Lat Stretch | 30 sec | Kneel facing the bench, elbows on it, hands together. Sit your hips back toward your heels and let your chest sink. |

- Both get timers through the existing cool-down timer (`cooldownPhases`). `30 sec/side` already gives left, then right.
- **They are not hip moves.** No `hip:true`, so `checkCooldownHips` and Daily Hips credit ignore them. Finishing only the four hip stretches must still complete Daily Hips.
- `MUSCLE_MAP`: Chest / Back. They are stretches, so make sure they **don't** add to the volume-by-muscle chart (check how the existing cool-down rows are counted and follow that).
- Add both to the cool-down table in `full-body-plan.md`. Total cool-down goes up by about 2 minutes.

**Test:** the cool-down lists both new moves after the hip stretches, each with a working timer. Finishing the four hip stretches still completes Daily Hips without the new moves. Finishing the new moves alone doesn't.

---

## Item 2 — Posture Check

- [x] Done

A self-test Evan does at home in about 3 minutes. It works like the hip recheck: a dated history, a "due" reminder every 14 days, and a small chart.

### The four tests (show these steps in the app, one per card, each with an info sheet)

| Key | Test | How | Record | Flag when |
|---|---|---|---|---|
| `head` | Wall head test | Stand with heels, butt and upper back against a wall, chin level (not tipped up). Does the back of the head touch? | Gap in finger-widths (0 = touches) | Gap of 2+ fingers |
| `shL` / `shR` | Lying shoulder test | Lie on your back on the floor, knees bent, arms relaxed at your sides. Measure the gap from the back of each shoulder to the floor. Easiest with a helper. | Finger-widths per side | 2+ fingers on either side, or one side 2+ fingers higher than the other |
| `angel` | Wall angel | Back against the wall, feet a step out, low back flat on the wall. Arms in a "W", then slide up to a "Y". Can the backs of the wrists and elbows stay on the wall without the low back arching? | `pass` / `partial` / `fail` | `partial` or `fail` |
| `knuckles` | Hands at your sides | Stand relaxed, look down at your hands (or have someone take a side photo). Do you see your knuckles facing forward? | `yes` / `no` | `yes` |

Result after saving:

- **0–1 flags → "Looks fine."** The cool-down stretches are enough. Daily Posture is set to **Maintenance** (see Item 3).
- **2+ flags → "Worth working on."** Daily Posture is set to **Daily**.
- Always show which tests flagged, so the chart and history mean something.

Details:

- New key `postureChecks` (array of `{date, head, shL, shR, angel, knuckles, flags}`), synced with `pushPrefToSupabase`. There is **no hard-coded baseline**: the first check Evan saves is the baseline.
- Recheck every 14 days, shown as "due" the same way `hipRecheckDue` works.
- Chart: total flags over time, plus the head gap and the worse shoulder gap.
- Results come from simple home tests, not a diagnosis. Put this line on the check page: *"These are quick home checks, not a diagnosis. If you have arm numbness or tingling, or shoulder or neck pain that doesn't settle, see a physical therapist."*
- Where it lives: a **Daily Posture** card under the Daily Hips card at the top of Workouts. Before any check has been saved, the card says "Take your Posture Check (3 min)".

**Test:** saving a check stores it and sets the frequency (0–1 flags → Maintenance, 2+ → Daily). The 14-day "due" state appears. The history renders. Existing Daily Hips data and its card are unaffected.

---

## Item 3 — Daily Posture routine

- [x] Done

About 6 minutes, built like Daily Hips: a list of moves, timers for the holds, checkboxes for reps, done for the day once everything is ticked, with a streak.

| id | Move | Dose | Cue |
|---|---|---|---|
| `thoracic-roller` | Foam Roller Thoracic Extension | 60 sec | Roller across the upper back (shoulder-blade level, never the low back). Hands behind the head, ribs down, gently extend over the roller. Move it up one spot halfway through. |
| `open-books` | Open Books | 8/side | Lie on your side, knees bent and stacked. Rotate the top arm open toward the floor behind you, eyes follow the hand, knees stay together. |
| `chin-tucks` | Chin Tucks | 10 reps, 3 s hold | Sit or stand tall. Glide the head straight back (make a double chin). Don't tip it down. |
| `wall-slides` | Wall Slides | 10 reps | Same position as the wall angel. Slide from "W" to "Y" only as far as the arms stay on the wall and the low back stays flat. |
| `prone-y-t` | Prone Y-T Raises | 2 × 8 each | Face down, forehead on a towel. Thumbs up, lift the arms into a Y, then a T. Squeeze the shoulder blades back and down, small range, no low-back arch. |
| `band-face-pull` | Band Face Pulls | 15 reps | Reuse the `face-pull` id and EX_INFO. Band at face height, pull to the eyes, elbows high, finish with the hands by the ears. |
| `doorway-pec-stretch` | Doorway Chest Stretch | 30 sec/side | Same move as Item 1. |

### Frequency (set by the Posture Check, changeable by Evan)

- **Daily** (2+ flags): every day. On training days, finishing the cool-down's Doorway Chest Stretch ticks that move only. The rest of the routine still needs doing.
- **Maintenance** (0–1 flags): three times a week, on the non-training days (Tue / Thu / Sat in the default schedule). On other days the card shows "Not scheduled today" and is still openable.
- **The streak counts scheduled days only.** A day that isn't scheduled never breaks it.
- New key `postureFreq` (`'daily'` | `'maint'`), set when a check is saved. A toggle on the Daily Posture page overrides it. If Evan overrides it, the next check asks with `askConfirm` before changing it again.
- Day state in a new key pattern `posture:YYYY-MM-DD` = `{d:[bool…], c:1 when complete}`, same shape as `hips:`.

### Safety copy (info sheet of each move)

> These should feel like effort and a stretch, never pinching. Stop if you feel tingling or numbness in the arm or hand, or sharp pain in the neck or shoulder.

**Test:** the routine renders seven moves with timers on the timed ones. Ticking all of them completes the day and the streak. In Maintenance, an unscheduled day neither breaks the streak nor shows as missed. Changing `postureFreq` by hand survives a reload and syncs.

---

## Docs

Add an *Upper body and posture* section to `full-body-plan.md` covering the cool-down additions, the Posture Check and the routine.
