# FORGE — Exercise search (handoff / build plan)

**Status:** built (PR #65; swap search widened in PR #PRNUM).

**Goal:** Type a few letters and get to an exercise, on The Y page and in the swap sheet at the Y.

**Why:** Evan couldn't find the day's squat ("Glute Squat, Quad Setup") among about 390 exercises. The Y page only had a muscle filter, and that exercise is filed under Quads, so the Glutes filter hides it.

**Architecture:** one matcher (`searchTokens`, `searchRank`) used by both places. Nothing is stored or synced. Single `index.html`, ES5, no new dependencies.

## Decisions (approved by Evan, Dec 22 2026)

- **Two places:** The Y page and the swap sheet. Not PRs or the workout log (they only list what's been logged), and not one app-wide search (another screen, and the swap sheet would still need scrolling).
- Search matches the exercise name, machine, equipment area and muscles. Every word must match; order doesn't matter; partial words work.
- On The Y page a search covers all muscle groups, whatever chip is picked.
- In the swap sheet only exercises that fit the slot are searched, without opening "More at the Y". *(Changed in PR #PRNUM, below.)*
- A count, an ✕ to clear, and "Add your own" when nothing matches.

## Approaches considered

- **Search box on each list (picked):** it's where the looking happens.
- **One app-wide search screen:** another place to go, and it wouldn't help inside a swap.
- **Only more filters (machine, area):** still scrolling, and you have to know where an exercise is filed.

## Details settled while building

- **Order:** exercises whose name or machine matches come first. Those that match through muscles or equipment follow under "Other matches: muscles and equipment"; otherwise "glute squat" would bury the machine among every squat that trains the glutes.
- **Words match from their start** ("row" doesn't find "narrow"). Plurals, "pullup" / "pull up" / "pull-up" and accents are treated alike.
- **Chips:** while searching, All is highlighted. Tapping a chip clears the search and shows that group. Clearing the search returns to the chip picked before.
- Opening The Y page, or a swap sheet, starts with an empty search.
- The Y page search includes exercises hidden from swaps (their switch is right there); the swap sheet doesn't.
- The swap sheet's box shows at the Y, not at Home, where there are only a few swaps.
- "Add your own" from an empty search fills in the name you typed.
- Swap sheet: the keyboard doesn't open by itself; tapping the box makes the sheet taller so results aren't behind the keyboard.

## Swap search finds everything (PR #PRNUM, Dec 26 2026)

Swapping Walking Lunges, Evan searched "curl" for the leg curl, got nothing, added it by hand, and still got nothing. Nothing was lost: the sheet listed and searched only the slot's movement (lunge), and every leg curl, his own included, is a hamstring curl.

- Search covers the whole Y. Names that fit the slot come first, then *Other kinds of exercise* (yours first), then matches on muscles and equipment.
- Without a search the sheet still suggests only what fits, plus all your own exercises.
- Saving a new one from the sheet brings you back with it on screen.
- Exercises already in the workout or hidden from swaps stay out, and the "nothing matches" line says so.

## Review focus

1. A muscle chip is picked, then a search: matches outside that group must show.
2. Typed text with `<`, `&`, quotes or only punctuation: no broken page; punctuation alone counts as no search.
3. Typing keeps the cursor in the box while the list redraws.
4. Picking a search result in the swap sheet swaps exactly like picking it from the list.
5. Your own exercises (stored as escaped HTML) are found by the name as typed.

## Tasks

- [x] **1. The Y page:** matcher, search box, results, empty state (t58).
- [x] **2. Swap sheet:** the same box and matcher (t59).
- [x] **4. Search everything in the swap sheet** (t94).
- [x] **3. Docs:** `PROJECT_NOTES.md`, `full-body-plan.md`, this file.
