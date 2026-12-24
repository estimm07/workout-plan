# FORGE

Read `docs/PROJECT_NOTES.md` first: project state, ground rules, test commands and how the work is run.

`docs/PRINCIPLES.md` has the product, design and security principles, for when a change could go more than one way.

## Exercise videos

Most exercises have no built-in video, just a "+ Add video" slot. Videos are added only for exercises Evan actually uses, not for the whole equipment catalog (`docs/EQUIPMENT_CATALOG.md`). Approved videos go in `DEFAULT_VIDEOS` in `index.html`, keyed by the exercise's label.

- **When Evan is creating or changing a workout plan** and it includes an exercise that has no video yet, ask him whether he wants you to find one. Ask once, for all such exercises together, listing them.
- If he says yes, find a candidate per exercise: the equipment maker's own channel first (Glute Builder, Precor, EGYM), then trusted coaches. Check each against the plan's back rules (`docs/full-body-plan.md`, *Lower-back care*, and the back notes in the catalog), e.g. no arching past straight on back extensions. Give him the links to approve or swap before anything is added.

## How a change gets made

Plan, build, test and critique, release.

1. **Plan.** For a new screen or a noticeable layout change, make a quick mockup at phone size, check it against `docs/DESIGN_CHECKLIST.md`, and agree on it with Evan before building.
2. **Build.**
3. **Test and design critique.** Use the `verify` skill (`.claude/skills/verify/SKILL.md`): all the tests, then using the change and trying to break it. Nothing is called done before that. For a new screen or a noticeable layout change, also critique the working screen at phone size, as described in the checklist doc. Fix clear problems before showing Evan; bring him anything that is a matter of taste. Then update the checklist yourself, in the same PR and without asking, if the work taught something reusable that it doesn't cover (its *Keeping it useful* section says when).
4. **Review and release.** Every pull request, small ones too:
   - **Review.** Before asking Evan to merge, run `/code-review` on the pull request's diff (`low` for a small fix or docs, `medium` for anything bigger). Check each finding against the code, fix the real ones, and review again if the fixes were more than a few lines. Put a *Review* line in the PR description: what it found, what was fixed, and what was left and why.
   - **Fix failures.** Watch the pull request until it is merged or closed. If the *Tests* check fails or a review comment comes in, find the cause and fix it on the same branch. Never skip, loosen or delete a test to get it passing. A choice that changes what Evan sees goes to him.
   - **Merge.** Evan approves the merge, once the tests pass and the review is done. Never merge or turn on auto-merge without his say-so. Merging to `main` puts it live.

Small fixes and behind-the-scenes work skip the mockup and the critique, and just get tested with the `verify` skill. If it's unclear whether a layout change is noticeable, treat it as one.

## Documenting changes

Every change to FORGE that Evan would notice (a feature, a plan change, new equipment, a new rule) is written down in the repo as part of the same work, not afterwards. Before calling it done:

- **Plan first.** Anything bigger than a small fix gets a handoff doc in `docs/` (`FORGE_<TOPIC>.md`, the same layout as `FORGE_GYM_AT_THE_Y.md`): goal, why, decisions made with Evan, tasks with checkboxes. Tick the boxes and set **Status: built** when it ships. A design that needed brainstorming also gets a spec in `docs/superpowers/specs/`.
- **`docs/PROJECT_NOTES.md`:** add the PR number to the history line at the top, a status line, the decisions that aren't obvious from the code, new known gaps, and the current test count and range.
- **The docs the change touches:** for example `full-body-plan.md` for the workout plan, `YMCA_EQUIPMENT.md` / `EQUIPMENT_CATALOG.md` for equipment, the *Lower-back care* rules for anything that affects Evan's back.
- **The PR description:** what changed for Evan, the test results, the design critique (where there was one), and a *Deferred items* list for anything left open.
- **Before the session ends:** check the docs on `main` match what shipped. If a docs fix is left only on the session branch, merge it through a small PR (with Evan's go-ahead) rather than leaving it behind.
