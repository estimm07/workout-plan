# FORGE — Whole-app design review (handoff / build plan)

**Status:** in progress. Group 1 built; group 2 waits for Evan's OK on its mockups.

**Goal:** Every screen meets `DESIGN_CHECKLIST.md`.

**Why:** Most of FORGE was built before the checklist existed. Evan asked for a review of the whole app (2026-12-24), then chose "Fix all 15". Checked in Chromium at 390 × 844 with five weeks of sample data, not on a real iPhone.

## Group 2 — changes a layout, so mockup first

- [ ] 1. Exercise instructions (warm-up, Daily Hips, Daily Posture, cool-down) use the full width, left-aligned.
- [ ] 7. The rest countdown is pinned to the bottom of the workout screen. It opened below the fold: about 300 px down in round 1 of a superset.
- [ ] 8. Start on the Workouts page is visible without scrolling. It was 1,504 px down.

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

## Decisions

- **New wording by Claude, not yet confirmed by Evan:** "Missed a day? Keep a day between full-body workouts" and "Busy week? Pick Medium or Short, and aim for at least 2 workouts" replace lines about the old plan's upper and lower days. Post-workout protein on Safety is now 30–40 g within 1–2 hours, as on Nutrition.
- White text stays on the accent unless it is under 3.5:1, so Default keeps white on blue (3.7:1).
- Rest days still count as complete for picking the next day; only their color changed.

## Deferred items

- Taste questions Evan hasn't answered, so nothing changes: tabs at the bottom, no faint tick in empty circles, two columns on More, a shorter PR list.
- Check on a real iPhone.
