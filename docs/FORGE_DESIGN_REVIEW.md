# FORGE — Whole-app design review (handoff / build plan)

**Status:** built. Groups 1 and 2 are PR #75; the four taste changes are group 3.

**Goal:** Every screen meets `DESIGN_CHECKLIST.md`.

**Why:** Most of FORGE was built before the checklist existed. Evan asked for a review of the whole app (2026-12-24), then chose "Fix all 15". Checked in Chromium at 390 × 844 with five weeks of sample data, not on a real iPhone.

## Group 2 — layout changes (mockups agreed with Evan, 2026-12-24)

- [x] 1. Exercise instructions (warm-up, Daily Hips, Daily Posture, Body Map, recovery room, cool-down) use the full width, left-aligned: name, duration under it, Start on the right, then the running timer, the cue and the links.
- [x] 7. The rest countdown is pinned to the bottom of the workout screen, on every card. It opened below the fold: about 300 px down in round 1 of a superset. Ticking a set scrolls the next one above the bar.
- [x] 8. Start on the Workouts page is visible without scrolling: 511 px down at 390 × 844, was 1,504. The seven days fit in one row, equipment and length are one row each with a line about the chosen option, and the daily cards sit under Start.

Tests t83 (8), t84 (7), t85 (1).

## Group 1 — no layout change

- [x] 2. Safety, Overview, Pre-Session and the Program Guide match the Full Body plan. The old plan keeps its own text (`data-plan-only`).
- [x] 3. History and PRs use the name you trained under (`labelInWeek`, `exLabelFor`).
- [x] 4. 44 px controls in the day view, the Log filters and *Show details*, and the theme color pickers.
- [x] 5. All six themes are readable: `--on-accent` for text on the accent color, brighter greys. Dark text on the orange recovery buttons.
- [x] 6. Shorter introductions.
- [x] 9. Chart numbers are visible (`cssVar`: a canvas can't read `var(--x)`).
- [x] 10. Ending Recovery Mode asks first. In stage 1 the workout days show the protocol, with a small *Train anyway*.
- [x] 11. The plan buttons are styled again.
- [x] 12. A rest day turns green only when it is marked done. *Current* is readable.
- [x] 13. Finishing early says "Workout saved, n of m sets done" and counts only the exercises you did.
- [x] 14. Weekly volume is compared with the same workouts last week.
- [x] 15. The Y's search hint fits.

Tests t80 (4, 5, 9, 11), t81 (10), t82 (2, 3, 12, 13, 14).

## Group 3 — Evan's taste (mockup agreed, 2026-12-24)

- [x] Tabs at the bottom, full width, under the thumb. Raised 26 px on 2026-12-25: on Evan's iPhone they sat on the home bar (test t91).
- [x] Undone sets and stretches are empty circles, with a brighter ring; only done ones show ✓.
- [x] More is two cards wide.
- [x] PRs: the newest 8 in one screen. *Show all* lists every lift by muscle.

Test t86.

## Decisions

- **New wording by Claude, confirmed by Evan (2026-12-25):** "Missed a day? Keep a day between full-body workouts" and "Busy week? Pick Medium or Short, and aim for at least 2 workouts" replace lines about the old plan's upper and lower days. Post-workout protein on Safety is now 30–40 g within 1–2 hours, as on Nutrition.
- White text stays on the accent unless it is under 3.5:1, so Default keeps white on blue (3.7:1).
- Rest days still count as complete for picking the next day; only their color changed.

- The Today strip and the daily cards are one set of elements (`#dailyCards`), moved into whichever day is open by `placeDaily`. Anything that redraws a day panel must call `placeDaily(true)` first, or the cards are wiped with it.
- The rest bar is a row of the workout screen below the scrolling part, not a floating layer, so it can't cover a set.
- The day buttons say Walk, Extra and Rest for Recovery, Optional and Rest, and Up/Low for the old plan's Upper/Lower (`dayShort`). Logs and headings keep the full names.
- "Logging for:" and the line "Tap Start for a guided workout, or log sets in the list below it" are gone, as in the mockup.
- `--nav-h` is the height of the bottom tabs. Anything else fixed to the bottom, and the end of every page, sits above it. Nothing sticks under a top bar any more.
- A PR row shows the week and reps of the best weight. The estimated 1RM is in the lift's history (tap the row), and on the row only when it is the only thing that is new.
- `.more-card` has no `content-visibility`: unseen cards counted as nearly no height, so Back sometimes landed in the wrong place on More.

## Deferred items

- Checked on Evan's iPhone (2026-12-25): only the tabs needed a change. The raised tabs still need a look there.
