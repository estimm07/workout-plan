# FORGE design checklist

For new screens and noticeable layout changes. Used twice: on the mockup before building, and on the working screen in the design critique. When each happens is in `CLAUDE.md`, *How a change gets made*.

## The checklist

Check at 390 px wide, the iPhone size the tests use.

1. **The point comes first.** What the screen is for is visible without scrolling. An intro is a line or two at most. *(Body Map: a long intro pushed the figure down the page.)*
2. **Next step in reach.** Whatever you tap repeatedly, or need next, stays on screen after a tap; no scrolling back up for it. A running countdown is pinned in view without covering anything. *(Body Map: the muscle names scrolled away after each pick. Workout screen: the rest timer opened below the fold.)*
3. **One hand, mid-workout.** It works with a thumb, at arm's length, between sets: few taps, and nothing that needs precision.
4. **Easy to tap.** Every control is at least 44 × 44 px. A shape that has to be smaller (a neck on a figure) gets an unseen larger tap area, and neighbors don't steal each other's taps. *(Body Map: neck and inner thighs.)* Controls at the bottom edge stay above the iPhone's home bar (`--home-bar`), which no test browser shows. *(The bottom tabs.)* When a tap makes something close, a double tap doesn't land on what moves into its place. *(The RPE row.)*
5. **Stands out from the dark background.** Text at least 4.5:1 against what is behind it; large text, icons and shapes you tap at least 3:1. Check the default theme and the one with the weakest colors for that element. Known exception: white text on the blue primary buttons, about 3.7:1. *(Body Map: muscles faded into the background.)*
6. **Labels tell the truth.** A button says what happens now, not what might be there later. *(Body Map: "Steps & video" with no video.)*
7. **Looks tappable, or isn't.** Anything drawn like a control does something, and anything that does something looks like it. Selected, done and disabled are told apart by more than color.
8. **Every state is designed.** Empty, first use, partly done, done, and the longest real text (exercise names get long). Nothing is cut off or scrolls sideways without a hint.
9. **Like the rest of FORGE.** Existing colors, text sizes and spacing (the `--` variables), the sticky back button, and sheets that close with ✕, a tap outside or a swipe down. Fields have 16 px text or more, or iPhones zoom in.
10. **You can get back.** Leaving and returning keeps your place, a slip is easy to undo, and timers stop or carry on as you'd expect.

## Running the critique

1. Open the working screen in Chromium at 390 × 844 and use it as Evan would: do the main task from start to finish, then a second time. Some problems, like the names scrolling away, only show up in use and not in a screenshot.
2. Go through the checklist, then look beyond it: what draws the eye first, whether the order makes sense, whether there is an unneeded step. The `design-critique` skill gives a structure if the session has one.
3. Sort what you find:
   - **Clear problem** (fails the checklist, or gets in the way of the task): fix it, then check that part again.
   - **Matter of taste** (style, wording, layout that works either way): leave it as it is and ask Evan, all such questions together, with a screenshot.
4. In the PR description, under *Design critique*: what was found, what was fixed, what is left for Evan.

## Keeping it useful

Claude updates this list without being asked, in the same PR as the work (Evan's standing OK, 2026-12-24).

- After each new screen or noticeable layout change, ask: did this teach something the list doesn't cover, that will matter on other screens? That can be a problem likely to come back, a new kind of screen or control, or a taste call Evan made that applies more widely. If so, add it or sharpen an existing check, and name the screen it came from. If not, change nothing: a new feature alone is no reason for a new check.
- Keep it to about a dozen checks: merge overlapping ones, and drop any that no longer earn their place.
- Say in the PR description and to Evan, in a line, what changed in the list.
- If a check can be automated, make it a test instead. Tap size already is, for the main screens (t28); add new screens to it.
