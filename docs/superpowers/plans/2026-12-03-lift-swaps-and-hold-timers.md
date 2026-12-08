# Lift Swaps & Hold Timers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Per-slot lift swaps (remembered per equipment setup, switchable mid-workout) and per-set hold timers for timed exercises in the Full Body plan.

**Architecture:** Everything lives in the single-file app `index.html`. Rows in the Full Body plan gain an `alts` list. A swap layer runs after the existing setup layer (`rowVersion` → `slotSwap`) inside `resolveRow` / `exercisesForWeek` / `weekSig`. The swap sheet is one shared modal used from the plan view and workout mode. Hold timers reuse the shared phase timer.

**Tech Stack:** Vanilla JS/HTML/CSS, localStorage + Supabase pref sync. Checks are a Playwright script (pre-installed Chromium) that opens `index.html` over `file://`.

**Spec:** `docs/superpowers/specs/2026-12-03-lift-swaps-and-hold-timers-design.md`

## Global Constraints

- Full Body plan only; `forge-ul` is untouched.
- Storage keys: standing swap `swap:full-body:<setup>:<day>:<slotEx>`, per-workout `wswap:w<week>:<day>:<slotEx>`. Both are synced with `pushPrefToSupabase` and included in backups.
- An alternative with its own `ex` keeps its own history. Logged sets are never deleted by a swap.
- Timed = this week's target text contains `sec`. `/side` → `[['L',s],['R',s]]`, else `[['H',s]]`. Ranges use the top number.
- Timers are in workout mode only.

## Review Focus

1. Two slots on one day swapped to the same exercise (e.g. Day B core → Plank twice) would share log keys. The menu hides alternatives already used by another slot that day.
2. Workouts logged before this feature, with no `wswap` record, must still show the original lift after a standing swap is set.
3. A setup change after a swap: the swap is per setup, so switching Home → Gym shows the Gym standing swap (or the Gym version), not the Home one.
4. Swapping mid-workout while the rest timer runs: the timer keeps counting and the session doesn't restart.
5. Stopping a hold timer early, or leaving the exercise screen while it runs: it saves the seconds held, and the timer stops cleanly on navigation or end of session.

---

### Task 1: Alternatives data and swap resolution

**Files:** Modify `index.html` (Full Body IIFE ~2050–2190; `resolveRow` / `exercisesForWeek` / `weekSig` / `finalizeRowPlan` ~2190–2250; `BACKUP_PREFIXES`; pref key lists ~2505, ~2682).

**Interfaces — Produces:**
- `row.alts: [{ex,name,cue,setups:['home'|'kb'|'gym'],targets?}]`, filled from the spec's Alternatives tables.
- `swapAltsFor(r,w,day) -> [{ex,name,cue,...}]`: the alternatives that fit the workout's setup, minus the current setup version's ex and minus ex ids used by other slots that day.
- `slotSwap(r,w,day) -> alt|null`: per-workout record, else null if the workout has logs, else the standing swap for `setupFor(w,day)` (null if it's not in `swapAltsFor`).
- `setSlotSwap(w,day,slotEx,altEx|null)`: writes both keys (empty = original), clears `_exCache`.
- `lockWorkoutSwaps(w,day)`: writes `wswap` for every slot on session start.
- `resolveRow` / `exercisesForWeek` apply the swap. A core alt with `targets` overrides `sets`/`targets`. `weekSig` includes the swaps.
- `finalizeRowPlan` adds every alt to `session.exercises` "all" and `prescriptions`.
- New `EX_INFO`, `MUSCLE_MAP` and `BW_EXERCISES` entries for new ids.

- [ ] Step 1: Playwright check `t1`: Day B Home → `swapAltsFor` pull slot names = One-Arm DB Row, Band Lat Pulldown, Chest-Supported Row. Gym → includes Assisted Pull-Up Machine, Pull-Ups and excludes Lat Pulldown. After `setSlotSwap(w,'d3','pullups','one-arm-row')`, `EXERCISES.d3` contains `one-arm-row` under Home and `lat-pulldown` under Gym. A week with a logged set on `pullups` and no `wswap` still resolves to `pullups`. Run it and see it fail.
- [ ] Step 2: Implement. Run `t1` and see it pass. Commit.

### Task 2: Swap sheet (plan view + workout mode)

**Interfaces — Consumes:** Task 1. **Produces:** `openSwapSheet(day,slotEx,ctx)` with ctx `'plan'|'session'`, `chooseSwap(altEx|'')`, `closeSwapSheet()`.

- Plan view: a ⇄ button in the name cell of each row that has `alts` (`planCellHTML` gets a swap button). Choosing → `applyPlanForWeek` → `buildTrackers(); updatePhaseTargets(); renderDay()`.
- Workout mode: a ⇄ button next to ℹ. Choosing → replace `session.exercises[idx]` with the resolved exercise, `buildSessionNav()`, `renderSessionExercise(idx)` (re-activating the pill). The rest interval is untouched.
- Sheet: the slot title, "Original: <name>", alternatives with cues, the current option marked, Escape/backdrop closes it.
- `startSession` calls `lockWorkoutSwaps`.

- [ ] Step 1: Playwright check `t2`: open Day B, tap ⇄ on Pull-Ups, choose One-Arm DB Row → the plan row reads One-Arm DB Row. Start the workout and go to that exercise: the name is One-Arm DB Row. Log a set, start rest, ⇄ → Chest-Supported Row: rest is still counting, the pill label updates, and the logged one-arm-row set is still in localStorage. Choose Original → Pull-Ups. Run it and see it fail.
- [ ] Step 2: Implement + CSS. Run `t2` and see it pass. Commit.

### Task 3: Hold timers in workout mode

**Interfaces — Produces:** `holdPhases(targetText) -> phases|null`, `startHoldTimer(exId,setIdx)`.

- `holdPhases('2 × 20 sec/side')` → L20, R20. `'3 × 30–40 sec'` → H40. `'3 × 10/side'` → null.
- In `renderSessionExercise`, a timed exercise renders set rows with: the set number, last week's seconds (`prev.reps+'s'`), a countdown display, START/STOP (`data-timer-key="hold-<ex>-<s>"`), and ✓. Use `startPhaseTimer`. On done: `saveSet(... reps=total secs, done=true)` → same follow-up as `toggleSessionSet` (RPE popup → rest). STOP saves the elapsed seconds.
- Stop the phase timer on exercise navigation (already stopped on endSession/closeSession).

- [ ] Step 1: Playwright check `t3`: `holdPhases` cases above. Day B workout → Side Plank screen shows START and no lbs input. With a fake clock (`page.clock`), START → after 45 s set 0 is done with reps `40`. Run it and see it fail.
- [ ] Step 2: Implement. Run `t3` and see it pass. Commit.

### Task 4: Docs and final check

- [ ] Update `docs/full-body-plan.md` with a Swaps section and the timers line. Run `t1`–`t3` together plus a console-error check on page load. Commit and push.
