# FORGE — Hip Strength Phase (handoff)

**Status (2026-12-18): all 3 items done and merged** — item 1 in PR #40, item 2 in PR #41, item 3 in PR #42. Follow-up PR #43 fixed the plan-view set boxes for bodyweight lifts and holds. Decisions and known gaps are in `docs/PROJECT_NOTES.md`.

Put this file in `docs/` and work it like `FORGE_HANDOFF.md`: one item per PR, check off the box when it is merged.

Read first: `docs/PROJECT_NOTES.md` (ground rules, test commands, how the work is run) and the *Hip mobility* and *Lower-back care* sections of `docs/full-body-plan.md`.

## Why

The hip mobility work is working. Back pain is less frequent, though not gone. The next step is to **strengthen the range the stretching opened up**. Today the hip flexors are only stretched (couch stretch, Hip Hook) and never strengthened. The right hip's internal-rotation range is stretched but never actively controlled. Glute med work is only the warm-up lateral walks.

The plan already covers glute max (hip thrust, bridges), anti-extension and anti-rotation core (plank, dead bug, Pallof), lateral core (side plank, suitcase carry) and back endurance (bird dog). **Don't add more of those.**

## Ground rules (from PROJECT_NOTES, still in force)

- Single `index.html`, ES5 only (`var`, `function`, string concatenation). Regression check r34 enforces this.
- No `alert`, `confirm` or `prompt`. Use `askConfirm` or in-app sheets.
- Don't rename existing localStorage keys or Supabase tables. New data goes in new keys, synced through `pushPrefToSupabase`.
- Every new exercise gets `EX_INFO` cues and a `MUSCLE_MAP` entry.
- A new behavior gets a new test (`t31`, `t32`, … in `tests/swaps-timers.js`).
- Before every commit: `node --check` on the extracted inline script, then `node tests/regression.js` and the full `t1…tN` run.

## Out of scope

- **No back extensions, supermans or reverse hypers.** Back pain shows up with arching, and these exercises train exactly that. Bird dog stays the back-endurance move.
- No changes to the KB swing / squat clean gate ("back-bend pain 0–1 for 4 weeks").
- No changes to the lifting phases (Foundation / Build / Strength).

---

## Item 1 — Strength finish on Daily Hips

- [x] Done

Add two rep-based moves to the **end** of `HIP_DAILY`, after `glute-bridges`.

| id | Name | Dose | Cue |
|---|---|---|---|
| `hip-flexor-liftoff` | Seated Hip Flexor Lift-Off | 2 × 5/side, 2 s hold at the top | Sit tall on the floor, legs straight, hands beside the hips. Lift one straight leg up and over a low object (water bottle), set it down on the far side, then bring it back. Don't lean back. |
| `hip-90-90-liftoff` | 90/90 Lift-Offs | 2 × 5/side + 5 extra on the right | In the 90/90 position, sit tall and lift the back knee (the internal-rotation side) off the floor, hold 2 s, lower slowly. Hands on the floor are fine. |

Details:

- Add both moves to `HIP_MOVES` the same way as `hip-90-90` and `windshield-wipers` (rep-based, no timer, tick the checkbox).
- **Regressions go in the cue or info sheet.** Lift-off: use a lower object, keep the knee bent, put the hands on the floor, or reduce the range. 90/90 lift-off: do small lifts first, or slide the foot instead of lifting it.
- `EX_INFO` notes for the lift-off: it is hard because the hip flexors are weakest near the top of their range, above 90°. Struggling is expected, not a sign of a problem.
- **Storage:** the day state `hips:YYYY-MM-DD` keeps `d` as a position-indexed array. Append the new moves; don't reorder. Days already completed (`c:1`) must stay complete and keep the streak. Old days with a shorter `d` array must still render.
- **Completion:** the full Daily Hips needs all nine moves. The training-day cool-down still counts as that day's Daily Hips without the two new moves, because lifting days already have strength work. Morning reset is unchanged.
- Update the card text from "Daily Hips · 10 min" to the new length (about 13 min). Also update the "seven moves" wording in the app and in `full-body-plan.md`.
- Videos: leave the slots for the user to add, the same as couch stretch.

**Test (t31):** both moves render last on the Daily Hips page. Ticking all nine completes the day and the streak. A stored day completed with seven moves still shows as done. Finishing the cool-down still completes Daily Hips.

---

## Item 2 — Hip slots on Day A and Day C

- [x] Done

### Day A — new accessory slot "Hip flexors" (after Lateral Raise)

| Setup | Exercise | Cue |
|---|---|---|
| Home / Home + KB | **Banded Psoas March** (`psoas-march`) | On your back, band around both feet, knees and hips at 90°. Low back flat. Drive one knee toward the chest against the band, hold 2 s, return slowly. |
| Gym | **Hanging Knee Raise** (`hanging-knee-raise`) | Hang from the bar, no swinging. Drive both knees to hip height or higher, hold 1 s, lower over 3 s. Don't arch to start the rep. |

- Dose by phase: `2 × 8/side` → `3 × 8/side` → `3 × 10/side`.
- Swaps:
  - Standing Banded Knee Drive (`standing-knee-drive`): band anchored low behind you, stand tall, drive the knee to hip height, hold 2 s.
  - Seated Hip Flexor Lift-Off (`hip-flexor-liftoff`), shares history with Item 1.
  - Banded Psoas March (`psoas-march`), as a swap on the Gym setup.
  - Hanging Knee Raise (`hanging-knee-raise`), as a swap on the Home setups (pull-up bar).
- The march and the knee raise are different movements, so each keeps its own history.
- `MUSCLE_MAP`: `Hips`.

### Day C — new accessory slot "Hip stability" (after Slider Leg Curl)

| Setup | Exercise | Cue |
|---|---|---|
| Home / Home + KB / Gym | **Side-Lying Hip Abduction** (`side-hip-abduction`) | Lie on your side, hips stacked, bottom knee bent. Lift the top leg slightly behind you, toes pointing forward, without rolling the hips back. 2 s up, 2 s down. |

- Dose by phase: `2 × 12/side` → `3 × 12/side` → `3 × 15/side`.
- Swaps:
  - Copenhagen Side Plank, short lever (`copenhagen-short`): top knee on the bench, hold. Timed: `2 × 15 sec/side` → `3 × 20` → `3 × 25`. Use the existing per-side hold timer.
  - Clamshell (`clamshell`, already exists, reuse its id and history).
  - Banded Lateral Walks (`banded-lateral-walk`, the lifting version, separate from the warm-up move).
- `MUSCLE_MAP`: `Hips` (Copenhagen too). Clamshell moves from `Glutes` to `Hips`.

Details:

- Use the existing `row(...)` format in the `full-body` plan. Reuse the swap system from `docs/superpowers/specs/2026-12-03-lift-swaps-and-hold-timers-design.md`: per-setup swaps, remembered until swapped back, recorded with each workout.
- Neither slot is part of a superset.
- Plan view, workout mode, phone card layout and summary all show the new slots. Use `refreshPlanSlot` for swaps, never `renderPlanPages`.
- Update the Day A and Day C tables and the *Swaps* section in `full-body-plan.md`.

**New `Hips` muscle group:** add it to the PR and volume-by-muscle-group views wherever the existing groups (Chest, Back, Shoulders, Arms, Quads, Hamstrings, Glutes, Core) are listed, with its own color that fits the existing palette and stays readable in light and dark themes. Map the Item 1 lift-offs, psoas march, hanging knee raise, side-lying abduction, Copenhagen, clamshell and banded lateral walk to `Hips`. Existing logs for those ids recount under `Hips`; nothing is renamed in storage.

**Test (t32):** Day A shows 6 lifts with the psoas march on Home and the hanging knee raise on Gym; volume by muscle group shows a `Hips` bar after logging either; Day C shows 7 with hip abduction. Swapping to Copenhagen gives a per-side hold timer. Clamshell shares history with existing clamshell logs. The plan view keeps other sections open after a swap.

---

## Item 3 — Hip Phase 2, gated by the recheck

- [x] Done

The two-week recheck already stores back-bend pain (`bend`, 0–10) and right figure-4 hand-widths (`faber`). Use it to decide when Daily Hips moves from mostly stretching to mostly strength.

**Gate:** show a "Ready for Phase 2" prompt on the Daily Hips page when the **last two rechecks** (not counting the baseline) both have back-bend pain **≤ 1**. The user taps to switch, using `askConfirm`. Never switch automatically.

**Phase 2 Daily Hips** (same moves, different doses):

| Move | Phase 1 (now) | Phase 2 |
|---|---|---|
| Windshield wipers | 15 reps | 15 reps |
| Couch stretch | 2 × 45 s/side + 45 s R | 1 × 45 s/side + 45 s R |
| Figure-4 | 45 s/side + 45 s R | unchanged (right hip is still the stiff side) |
| 90/90 hold, right in front | 30 s | 30 s |
| 90/90 hold, right back | 45 s | 30 s |
| Lying band hamstring stretch | 30 s/side + 30 s R | unchanged |
| Glute bridges | 10 reps | Single-leg glute bridge, 2 × 8/side |
| Seated hip flexor lift-off | 2 × 5/side | 3 × 6/side, 3 s hold |
| 90/90 lift-offs | 2 × 5/side + 5 R | 3 × 6/side + 5 R |

Details:

- New preference key `hipsPhase` (`'1'` default, `'2'`), synced with `pushPrefToSupabase`.
- Store the phase on each day's state (for example `st.p`) so past days render with the doses they were done at.
- Keep the move ids and their order. Only doses, timers and the bridge variant change, so the `d` array indexes still line up.
- **Going back:** if a recheck in Phase 2 logs back-bend pain ≥ 2, show a soft prompt to return to Phase 1. The user can also switch back anytime from the Daily Hips page.
- Show the current phase on the Daily Hips card (for example "Daily Hips · Phase 2 · 12 min").
- Add a short *Hip Phase 2* section to `full-body-plan.md`.

**Test (t33):** no prompt with fewer than two post-baseline rechecks. The prompt appears after two rechecks at ≤ 1 and switching changes the doses and timers. A Phase 1 day viewed after switching still shows Phase 1 doses. A recheck at 2 in Phase 2 shows the return prompt.

---

## Decisions (Evan, 2026-12-18)

1. Day C at 7 lifts plus 2 core moves is fine. No trimming.
2. Add a new `Hips` muscle group.
3. Gym default for the hip flexor slot is the hanging knee raise.

## Safety copy (info sheets)

Use this wording on the info sheet of every new move:

> Effort and a burning feeling in the working muscle are fine. Stop the set if you feel sharp pain, pain that runs down a leg, or your low back arching or pinching. If your back is worse the next morning, go back a step.
