# FORGE project notes

What is not obvious from the code, the PRs or the handoff docs. Written at the end of the first handoff (`FORGE_HANDOFF.md`, items 1–24 and the follow-ups, PRs #12–#38), updated after the hip strength phase (`FORGE_HIP_STRENGTH.md`, PRs #40–#43) after the upper-body and posture phase (`FORGE_UPPER_POSTURE.md`, PRs #45–#47) and after the recovery room phase (`FORGE_RECOVERY.md`, PRs #50–#51).

## State

- All 24 items in `docs/FORGE_HANDOFF.md` are done and merged to `main`. The app is live on GitHub Pages (https://estimm07.github.io/workout-plan/), built from `main`.
- All 3 items in `docs/FORGE_HIP_STRENGTH.md` (hip strength phase) are done and merged: the Daily Hips strength finish (PR #40), hip slots on Day A and Day C with a new `Hips` muscle group (PR #41), and Hip Phase 2 gated by the recheck (PR #42).
- Follow-up: plan-view set boxes log reps for bodyweight lifts and seconds for holds instead of always lbs (PR #43).
- All 3 items in `docs/FORGE_UPPER_POSTURE.md` (upper body and posture) are done and merged: chest and lat stretches in the shared cool-down (PR #45), the Posture Check (PR #46) and the Daily Posture routine (PR #47).
- Both items in `docs/FORGE_RECOVERY.md` (recovery room) are done: the HydroMassage, sauna and RedZone after Gym workouts (PR #50), and the PolarWave cold plunge on walk and rest days (PR #51).
- The plan today: Day A 6 lifts, Day B 6, Day C 7, each plus 2 core moves. Daily Hips is 9 moves (about 13 min in Phase 1, 12 min in Phase 2). The training-day cool-down is 4 hip stretches, 2 upper-body stretches, then foam rolling and Child's Pose. Daily Posture is 7 moves (about 6 min), Daily or Maintenance as set by the Posture Check.
- Tests: `node tests/regression.js` (35 checks, about 1 minute) and `node tests/swaps-timers.js t1 … t40` (feature tests; with no names it runs nothing). Both need Playwright with Chromium and stub the CDN scripts, so they run offline. The full t1–t40 run takes about 4–5 minutes.
- Before every commit: extract the inline script and run `node --check`, then both suites.
- Widget status function: `supabase/functions/forge-status/index.ts` (a Supabase Edge Function, deployed by hand from the Supabase dashboard; not served by GitHub Pages). Its summary logic is tested with `node tests/forge-status.mjs` (no network). It is the one file outside the single-`index.html` rule, agreed for the Claude iPhone widget.

## Ground rules (from the handoff doc, still in force)

- Single `index.html`, no frameworks or build tools, no new external dependencies beyond Google Fonts, Chart.js and Supabase. `sw.js`, the manifest and the icons are the only extra files.
- ES5 in `index.html`: `var`, `function`, string concatenation. No `let`, `const`, arrow functions or template literals. Tests and `sw.js` may use modern JS. Check r34 in the regression suite enforces this.
- No `alert`, `confirm` or `prompt`. Use in-app sheets (`askConfirm` for yes/no). The regression suite fails on any of them and on any browser dialog.
- Don't rename existing localStorage keys or Supabase tables. New data goes in new keys, synced through `pushPrefToSupabase`.

## Decisions that were judgment calls

- **Supersets (item 12)** apply in all 8 weeks, not only weeks 7–8. Pairs: incline press + chest-supported row (Day A), shoulder press + pull-ups (Day B), DB fly + one-arm row (Day C). Pairs follow the slot, so a swapped lift keeps its partner.
- **Daily Hips credit (item 10)** comes from finishing the four cool-down hip timers, not the warm-up.
- **Item 13:** Flat DB Bench Press (accessory) on Day B and Slider Leg Curl (accessory, floor-based, back-friendly) on Day C. Each has three swaps. Day B and Day C are one lift longer than the original plan.
- **Item 16:** the original 35-test suite (`forge-regression-test/scripts/run-tests.js`) was never found, so `tests/regression.js` is a new 35-check suite. It is not the original.
- **Primary buttons** keep white text on the blue accent, about 3.7:1 contrast. That is below the usual 4.5:1 for normal text.
- **Plan tables on phones** (<= 600 px) are cards: name and cue full width, sets, rest and tempo underneath. Tempo is now shown on phones.
- **Swaps** redraw only the swapped exercise's row in the plan view (`refreshPlanSlot`) and the equipment picker redraws only its own day (`refreshDayPanel`). Don't call `renderPlanPages` for a swap: it rebuilds every day panel and collapses all sections.
- **Daily Hips strength finish (hip item 1):** a finished training-day cool-down completes Daily Hips by ticking the seven stretches only. The two lift-offs keep their own state, and the day is stored with `k:1` (banner: "(cool-down)"). `HIP_DAILY` is append-only because `hips:YYYY-MM-DD` indexes `d` by position; days stored with seven entries stay complete.
- **Hip slots (hip item 2):** Day A has 6 lifts, Day C 7. The Gym Hanging Knee Raise works both legs, so it is `2 × 8 → 3 × 8 → 3 × 10` rather than the slot's `/side` dose; setup versions can now carry their own `targets`. Banded Lateral Walks (swap) are logged as steps each way on the slot's `12/side` dose. The new hip moves are bodyweight (`BW_EXERCISES`); clamshell keeps its old weight logging. `Hips` is `#ca8a04`; every built-in theme is dark, so it was checked against the dark cards (about 6:1) and plain white (about 3:1).
- **Hip Phase 2 (hip item 3):** the gate reads the last two rechecks by date (the baseline is not stored in `hipChecks`, so it never counts). A finished day keeps the phase it was done at; an unfinished day moves with a switch. Each recheck stores `p`, so the return prompt only follows a recheck taken in Phase 2. The prompt is a note on the page with no dismiss; it goes away after a recheck at 1 or less, or after going back. The card shows "Recheck due" ahead of "Phase 2 ready". Phase 2 is about 12 min.
- **Plan-view set boxes:** the box under each plan-view exercise logs what that exercise is measured in, matching workout mode: lbs for weighted lifts, reps for `BW_EXERCISES`, seconds for timed holds (stored in the set's reps field, as the hold timer does). The field the box doesn't show is kept, so added weight on a bodyweight lift survives a plan-view edit. Workout mode shows a reps box and an optional lbs box for every exercise except timed holds.
- **Upper-body cool-down (posture item 1):** the two stretches are a separate `UPPER_COOLDOWN` list, never `hipCoolMove`, so their rows have no `data-hip` and `checkCooldownHips` ignores them. Cool-down rows are never logged sets, so their `MUSCLE_MAP` entries (Chest / Back) can't reach the volume chart. The cool-down "Steps & video" button now names the move instead of always "Hip Hook".
- **Posture Check (posture item 2):** the shoulder test counts as one test, so a check flags 0–4. A hand-set frequency is stored as `postureFreqManual` = `'1'` (next to `postureFreq`); the next check then asks with `askConfirm`, "Keep" leaves it set by hand, "Switch" hands it back to the checks. The wall angel grades are defined in its info sheet (pass: wrists and elbows stay on the wall to the "Y"; partial: they come off partway; fail: they can't touch in the "W", or the low back arches). "Due" counts from the newest check by date, not the last stored, so the `hipRecheckDue` gap isn't repeated.
- **Daily Posture routine (posture item 3):** the face-pull row is `band-face-pull` with `info:'face-pull'`, so it reuses the lift's EX_INFO and muscle group without being tied to the lift. The safety copy is added when a sheet opens from the routine (`showPostureInfo`, via an optional info handler on `hipRowHTML`), so the face-pull lift's own sheet is unchanged. Maintenance days are a fixed Tue/Thu/Sat (`POSTURE_MAINT_DAYS`): the app has no weekday schedule. Past days are judged by the current frequency. The cool-down chest stretch ticks the routine's chest stretch on any frequency. Before the first check the routine behaves as Daily. Unticking a move undoes the day (unlike Daily Hips, which keeps `c` once set, because hips can also be completed by the cool-down or the morning reset). `POSTURE_DAILY` is append-only, like `HIP_DAILY`. Chin tucks are under Back (there is no Neck group).

- **Recovery room (recovery items 1–2):** the UI says "Recovery room", not "Recovery", because the app already has a Recovery Mode (back flare-ups, key `recoveryMode`). Ticks live in `rec:w<week>:<day>` (JSON array of ids) for both training and rest days; they are prefs (synced, in Sync Now and backups), never sets, and have no `MUSCLE_MAP` / `EX_INFO` entries. After a workout the section sits on the summary screen after the cool-down (no extra summary line), shows when `setupFor` is Gym, and keeps showing on a day that already has ticks. The cold plunge (`RECOVERY_REST_DAY`) is only ever a rest-day block (`restDay` appends it to d2, d4, d6, d7). Plan panels aren't redrawn on every week change, so rest-day rows carry `data-rec-week="active"`, read `getActiveWeek()` when tapped, and are repainted by `paintRestRecovery` from `updateDayPillStates`. Rows and timers are keyed by day (`rec-<day>-<id>`) because every day panel is in the DOM at once. A recovery timer finishing ticks the row; rows can also be ticked by hand.

## How the work was run

- One item per PR: start the branch from the latest `main` (after a merge, reset the same branch to `main`), implement, run the checks, check off the box in the handoff doc (`FORGE_HANDOFF.md`, `FORGE_HIP_STRENGTH.md` or `FORGE_UPPER_POSTURE.md`), commit and push, report, then open and merge the PR on request. Merges use a merge commit.
- Report anything in the spec that had to be interpreted; those calls are recorded under *Decisions* above.
- When a change makes an older test's hard-coded count or position wrong (for example the number of Daily Hips moves or Day A's length), update that test in the same PR and say so in the report.
- A new behavior gets a new test. Test names are numbered `t1 … t40` in `tests/swaps-timers.js`.

## Known gaps

- The tap-target test (t28) skips checkboxes and does not open the swap, history or exercise-info sheets, so controls inside them are not measured. It does measure the Daily Posture page.
- The cool-down table spacing was not checked on its own after the phone card layout.
- "Recheck due" (`hipRecheckDue`) reads the last stored recheck, not the latest by date. The app always appends the newest, so it only matters for a hand-edited backup with rechecks out of order. The Phase 2 gate sorts by date.
- The Daily Hips page only shows today. Past days keep their phase and ticks in storage, but there is no view of a past day.
- `fresh()` in `tests/swaps-timers.js` can lose its `sessionStorage` guard on a `file://` `page.reload()`, then clear storage and re-apply the prep (seen 2 in 5 runs). To test a reload, open a second page in the same context instead, as t37 does.
- The Daily Posture page, like Daily Hips, only shows today, and its streak uses today's frequency for past days.
- Chart.js loads from cdnjs, which the test environment can't reach, so the posture and hip charts are never drawn in the tests. The posture chart was checked by hand at 390 px with Chart.js from npm.
- No built-in videos for the new hip moves (both lift-offs, the single-leg glute bridge, the Day A and Day C hip exercises). Their "+ Add video" slots are left for the user. The same goes for the two upper-body stretches and the Daily Posture moves (Band Face Pulls shares the `Face Pulls (Band)` video slot).
- The branches `claude/project-thread-sks2rw` (from closed PR #11) and `docs/upper-posture-handoff` (the posture handoff doc, now on `main` via PR #45) still exist on the remote. Delete them from the GitHub branches page.

## Parked ideas

- **FORGE widget for the daily routines** (raised at the end of the posture phase; to talk through once everything else is done). A glanceable widget for both Daily Hips and Daily Posture: done or not today, "Not scheduled today", the streak, and "Recheck due". Open questions:
  - Where it lives: the phone's home or lock screen, a computer, or a widget-style view inside the app. FORGE is a web app (PWA), and phones mostly don't let web apps put widgets on the home screen, so this decides how it is built.
  - What it shows, and whether it is look-only or lets you act (open the routine, tick a move, start a timer).
  - Whether today's workout belongs on it too.
  - Where it reads its data: the day state is in localStorage (`hips:YYYY-MM-DD`, `posture:YYYY-MM-DD`) and synced to Supabase `user_preferences`, so a widget outside the app would read from Supabase.
- **Equipment library and swaps** (raised while planning `FORGE_RECOVERY.md`). A "My Equipment" screen with a + button; added equipment shows up as swap options for matching exercises. Tentative plan and open questions: `docs/FORGE_EQUIPMENT_DRAFT.md`. The LeClaire YMCA inventory (everything available, nothing ruled out) is in `docs/YMCA_EQUIPMENT.md`; its *To confirm on a visit* list says what to check, then settle the open questions.
- **Body composition from the SECA scale** (raised with the YMCA equipment list). FORGE only tracks body weight (`bw:`). The Y's SECA scale gives body fat, muscle mass and hydration; logging those could be a small feature of its own.
