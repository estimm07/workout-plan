# FORGE — Full Body: Gym versions for the Y (handoff / build plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** built. The squat was later found to be the Precor Squat Machine, not the Glute Squat: see `FORGE_Y_MACHINES.md`.

**Goal:** From week 4 of the Full Body plan, the Gym versions match what the LeClaire YMCA actually has, and Day C gets a real back-strengthening exercise at the Y. Home and Home + KB don't change, and weeks 1–3 keep showing what they showed.

**Why:** The Gym column was written from the original reel before the Y's equipment was logged. One Gym version (Hack Squat) isn't at the Y. Evan wants to strengthen his lower back (Dec 2026), and a 45° back extension is at the Y. Evan is in week 4 (Build phase), so changes start there; bigger changes (new main lifts, more volume) wait for the next 8-week plan.

**Architecture:** A row's Gym version can now change from a given week: `gymFrom: {week: N, ver: {...}}` on the row (alongside the existing `gym`), read in `rowVersion`. Weeks before N keep the old Gym version (or the Home version where there was none), so past workouts and their history stay as they were. This mirrors the existing `kb` / `kbWeeks` pattern.

**Tech Stack:** single-file ES5 PWA (`index.html`), Playwright tests (`tests/swaps-timers.js`, `tests/regression.js`).

**Background to read first:** `docs/PROJECT_NOTES.md`, `docs/full-body-plan.md` (Day A / Day C tables, *Lower-back care*), `docs/FORGE_EQUIPMENT_DRAFT.md` point 4 (back care), catalog entries in `index.html` (`Y_CATALOG`).

## Decisions (made with Evan, Dec 22 2026)

| Slot | Day | Weeks 1–3 Gym version (unchanged) | Weeks 4–8 Gym version |
|---|---|---|---|
| Squat (`goblet-squat`) | A | Hack Squat (`hack-squat`) | Glute Squat, Quad Setup (`gb-quad-squat`), the Y's Glute Builder squat set up for quads |
| Glutes (`hip-thrust`) | A | none (DB Hip Thrust, same as Home) | Hip Thrust Elite (`machine-hip-thrust`) |
| Core finisher 2 (`bird-dog`) | C | none (Bird Dog, same as Home) | 45° Back Extension (`back-extension-45`), the Y's freestanding 45° bench |

- **Back extension dose and cue:** body weight to start, arms crossed on the chest. Own targets `['2 × 10','2 × 10','3 × 10']` (phases 1/2/3, so weeks 4–6 are 2 × 10 and weeks 7–8 are 3 × 10). Cue: "Hips on the pad, lower slowly, rise until your body is straight, not past. Squeeze the glutes at the top." Back note from the catalog stays.
- **Back-bend gate:** the draft's gate (back-bend pain 0–1 for 4 weeks before a back extension becomes a plan default) is waived by Evan's choice to strengthen his lower back now. The plan's existing rule still applies: stop the exercise if it causes back discomfort and swap to Bird Dog (Bird Dog stays a swap option in that slot).
- **Squat machine:** `YMCA_EQUIPMENT.md` lists "Squat machine — probably the Glute Builder Glute Squat" as still to confirm. If Evan finds it's a different machine, the Gym version changes to that machine's catalog id; the Leg Press stays a swap option either way.
- The main lifts and the Phases table don't change. Hack Squat's history stays under `hack-squat`; the new versions have their own ids, so they start their own history (a different machine, so weights don't compare).
- **Not in this change:** new slots, leg extensions, calf raises, dips. They go on a list for the next plan.

## Global Constraints

- Single `index.html`, ES5 only (`var`, `function`, string concatenation). Regression check r34 enforces this.
- No `alert`, `confirm` or `prompt`.
- Home and Home + KB behave exactly as today, in every week.
- Weeks 1–3 behave exactly as today under every setup: the same Gym version, the same history and labels for anything logged.
- Don't rename existing localStorage keys or ids. A saved `wswap:` / `swap:` record still wins over the setup version.
- The slot's swap options (hand-picked and More at the Y) still work in weeks 4–8; the new Gym version is left out of its own swap list, and the old Gym version (e.g. Hack Squat) stays reachable as a swap only if it was one before.
- New tests continue at **t56** in `tests/swaps-timers.js`. Before every commit: `node --check` on the extracted inline script, `node tests/regression.js`, and the full `node tests/swaps-timers.js t1 … tN` run.

## Review Focus

1. **Week boundary:** a workout in week 3 under Gym shows Hack Squat; the same day in week 4 shows the Glute Squat. Both weeks' logged sets keep their own labels and history.
2. **Past workouts without a swap record:** a Hack Squat set logged in week 2 (no `wswap:` key) still shows as Hack Squat after this change.
3. **Targets:** the back extension shows its own dose (no "/side"), not Bird Dog's.
4. **Swap list:** in week 4+, the bird-dog slot under Gym offers Bird Dog as a swap; the new version isn't listed twice.
5. **Plan view and Next Up** show the week's Gym version under Gym.

---

## Task 1 — Week-dated Gym versions

- [x] Done

**Files:** `index.html`, `tests/swaps-timers.js`

- [x] **Step 1:** Write t56 (fails first): with Gym picked, week 3 Day A squat resolves to `hack-squat` and week 4 to `gb-quad-squat`; week 4 Day A glutes resolves to `machine-hip-thrust`; week 4 Day C bird-dog resolves to `back-extension-45` with targets `2 × 10` (no "/side"); weeks 1–3 bird-dog and hip-thrust under Gym are unchanged; Home and Home + KB unchanged in weeks 3 and 4.
- [x] **Step 2:** Write t57 (fails first): a Hack Squat set logged in week 2 under Gym with no `wswap:` record still shows as Hack Squat in history and the log; in week 4, Bird Dog is offered as a swap in the bird-dog slot under Gym, and choosing it logs as `bird-dog`.
- [x] **Step 3:** Add `gymFrom` support in `rowVersion` (and wherever the Gym version is read for labels, targets, swap lists, plan view and `finalizeRowPlan` / `exercisesForWeek`), using the plan-local week (`localWeek(w)`) as `kbWeeks` does. Update the row-shape comment above `SETUPS`.
- [x] **Step 4:** Set `gymFrom` on the three rows (values in *Decisions*). Bird Dog becomes a swap option in its own slot for Gym from week 4 if it isn't one already.
- [x] **Step 5:** Run the checks, tick this task, commit.

## Task 2 — Docs

- [x] Done

**Files:** `docs/full-body-plan.md`, `docs/PROJECT_NOTES.md`, `docs/FORGE_EQUIPMENT_DRAFT.md`, this file

- [x] **Step 1:** `full-body-plan.md`: Day A and Day C Gym columns show "weeks 1–3 / weeks 4–8" where they changed; *Lower-back care* gets the back extension line (body weight to start, not past straight, stop and swap to Bird Dog on discomfort; gate waived by Evan's choice).
- [x] **Step 2:** `PROJECT_NOTES.md`: status line, the `gymFrom` row field, test count and range.
- [x] **Step 3:** `FORGE_EQUIPMENT_DRAFT.md` point 4: the open "gate before plan default" question is settled for the 45° back extension (waived, Dec 22 2026).
- [x] **Step 4:** Add a *Next plan ideas* list to `full-body-plan.md`: leg extensions, calf raises, dips, a Y-specific main lift.
- [x] **Step 5:** Tick this task and set Status to built, commit, push.
