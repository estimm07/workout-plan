# FORGE — Navigation and ease-of-use sweep (handoff / build plan)

**Status:** built (PR #70). Evan approved all eight sweep items on Dec 22 2026 ("Go ahead and do all 8").

**Goal:** Getting around FORGE on a phone takes no extra scrolling and never loses your place.

**Why:** On Daily Hips, Evan had to scroll all the way up to reach "← Workouts" (Dec 22 2026). He asked for that button to stay put everywhere it's the way back, and for a sweep for similar problems.

## Task 1 — The back button stays in reach

- [x] On all 12 pages with a back button it sticks under the nav bar as a solid bar (`.section-back-btn`, `--nav-h` set by `setNavH`, `--back-h`). The Y's search box sticks under it. Test t69.

## Sweep findings (checked at iPhone size in Chromium, not on a real iPhone)

All approved and built. Tests t70 (1), t71 (2, 3), t72 (4, 5), t73 (6, 7, 8).

- [x] 1. Pages open partway down: a page opens at the scroll position of the one before, and going back doesn't return to where you were.
- [x] 2. The ✕ on pop-up sheets scrolls away with the content (swap sheet, exercise info, history).
- [x] 3. Sheets show a drag handle, but swiping down doesn't close them.
- [x] 4. In a workout, the strip of exercise names doesn't follow the current exercise; from about the third it is off screen.
- [x] 5. A workout can only be left with Finish. If the app reloads or you finish early, starting again goes to the warm-up at 0:00 with the warm-up ticks gone (logged sets are kept).
- [x] 6. Fields with text under 16px make an iPhone zoom in when tapped: the hip recheck, posture check, body weight date, log filter, week picker and Add your own.
- [x] 7. The 8-Week Overview table is cut off at the right on a phone, with no hint that it scrolls sideways.
- [x] 8. Nutrition is both a tab and a card under More; opened from More it has no back button.

## Decisions

- **Positions:** a tab or page always opens at the top. Only a back button returns you to where you were.
- **Resume:** the Start button asks *Resume* or *Start over* when that day's workout, in the same week, was left partway in the last 12 hours: past the warm-up, or with a warm-up item ticked. Resume brings back the exercise, the warm-up and cardio ticks and the clock. Tapping outside starts nothing. Logged sets are kept either way, and a workout with every set done isn't offered. Since PR #91 the button itself says *Resume* then, and FORGE opens on a workout that never got its Finish (`FORGE_PAUSED_WORKOUT.md`).
- **The clock on Resume:** up to 30 minutes away counts as workout time (the app reloaded). Longer, or paused, or finished early, doesn't.
- **Swiping a sheet down** does the same as tapping outside it. It works from the sheet's top bar, or from its content when that is scrolled to the top. *Add your own* closes only from its top bar, so a slip can't lose what was typed.
- **Schedule:** on a phone each week is a block with its seven days side by side. Wider screens keep the table.

## Deferred items

- Check on a real iPhone: the back button, swiping sheets, and that tapping a field no longer zooms.
- A running rest timer isn't restored after a reload.
