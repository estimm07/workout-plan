# FORGE — Navigation and ease-of-use sweep (handoff / build plan)

**Status:** Task 1 built. The rest waits for Evan to approve or deny each item.

**Goal:** Getting around FORGE on a phone takes no extra scrolling and never loses your place.

**Why:** On Daily Hips, Evan had to scroll all the way up to reach "← Workouts" (Dec 22 2026). He asked for that button to stay put everywhere it's the way back, and for a sweep for similar problems.

## Task 1 — The back button stays in reach

- [x] On all 12 pages with a back button it sticks under the nav bar as a solid bar (`.section-back-btn`, `--nav-h` set by `setNavH`, `--back-h`). The Y's search box sticks under it. Test t62.

## Sweep findings (checked at iPhone size in Chromium, not on a real iPhone)

Tick when built; write "denied" if Evan says no.

- [ ] 1. Pages open partway down: a page opens at the scroll position of the one before, and going back doesn't return to where you were.
- [ ] 2. The ✕ on pop-up sheets scrolls away with the content (swap sheet, exercise info, history).
- [ ] 3. Sheets show a drag handle, but swiping down doesn't close them.
- [ ] 4. In a workout, the strip of exercise names doesn't follow the current exercise; from about the third it is off screen.
- [ ] 5. A workout can only be left with Finish. If the app reloads or you finish early, starting again goes to the warm-up at 0:00 with the warm-up ticks gone (logged sets are kept).
- [ ] 6. Fields with text under 16px make an iPhone zoom in when tapped: the hip recheck, posture check, body weight date, log filter, week picker and Add your own.
- [ ] 7. The 8-Week Overview table is cut off at the right on a phone, with no hint that it scrolls sideways.
- [ ] 8. Nutrition is both a tab and a card under More; opened from More it has no back button.
