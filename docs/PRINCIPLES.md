# FORGE principles

What to weigh when a change could go more than one way. Each comes from something already decided or built, named in brackets, and Evan confirmed the list on 2026-12-25. Mark a new one that Claude inferred with **Guess** until he confirms it: treat it as a suggestion, and ask when it would decide something. When Evan confirms one, remove the mark; when he rejects one, delete it.

The step-by-step rules live elsewhere: how a change is made in `CLAUDE.md`, code rules under *Ground rules* in `PROJECT_NOTES.md`, screens in `DESIGN_CHECKLIST.md`, testing in the `verify` skill.

## Product

1. **Evan's back comes first.** No exercise, default or wording goes against *Lower-back care* in `full-body-plan.md`. Only Evan relaxes one of those rules, and it gets written down. *(The gate waived for the 45° back extension, `FORGE_GYM_AT_THE_Y.md`.)*
2. **Logged history is never lost or changed.** Sets keep the name they were done under, exercise ids stay, and an update never rewrites a past week. *(`gb-quad-squat`, retired machines, week-dated Gym versions.)*
3. **It works with no signal.** A workout is saved on the phone first and synced after. *(`README.md`, Offline support.)*
4. **Fit the workout to the time there is.** Evan usually has about an hour, so shorter versions and skipped sets count as real training, and nothing is asked for twice. *(`FORGE_SHORTER_WORKOUTS.md`.)*
5. **Suggest, and let Evan decide.** The plan has defaults, and swaps, lengths and manual settings override them. The app asks before undoing a choice he made by hand. *(Swaps, the Posture Check frequency.)*
6. **Add only what gets used.** Videos and equipment are for exercises Evan does and machines his Y has. *(`CLAUDE.md`, Exercise videos; `FORGE_Y_MACHINES.md`.)*
7. **FORGE costs nothing to run.** No paid service or membership, so it stays a web app. *(Evan turned down an iPhone app at Apple's $99 a year, 2026-12-24.)*
8. **FORGE is for one person.** When something suits Evan but wouldn't suit other people, build it for Evan. The app does let anyone create an account. *(Evan, 2026-12-25.)*
9. **No nagging.** Reminders wait inside the app or a widget; nothing sends notifications or scolds about a missed day. *(Evan, 2026-12-25.)*

## Design

`DESIGN_CHECKLIST.md` has the checks. These are the ideas behind them.

1. **Made for the middle of a workout.** One sweaty thumb, a phone at arm's length, a few seconds between sets. Fewer taps beat more options. *(`FORGE_HANDOFF.md`, Workout mode.)*
2. **The app says what is true.** Buttons, timers and progress match what really happened, also after time in the background. *(Timers count to an end time; "Workout saved, n of m sets done".)*
3. **Mistakes can be undone, and big ones ask first.** In an in-app sheet, never a browser pop-up. *(Discard workout, Ending Recovery Mode.)*
4. **One look.** New screens use the existing colors, sizes and parts, and stay readable in all six themes. *(`FORGE_DESIGN_REVIEW.md`.)*
5. **Matters of taste are Evan's.** Clear problems get fixed; style questions go to him together, with a picture. *(`DESIGN_CHECKLIST.md`, Running the critique.)*
6. **Plain words.** Short everyday sentences, with a gym term only where it is the clearest name. *(Evan, 2026-12-25.)*

## Security and privacy

1. **The repo and the page are public.** Nothing secret goes into either, or into a test, screenshot or pull request. The Supabase key in `index.html` is the public one and belongs there; the service key exists only inside the Supabase functions. *(`supabase/functions/`.)*
2. **The database does the guarding, because the page can't.** Row Level Security is on for all four tables and limits each account to its own rows (checked 2026-12-24). A new table gets the same before the app uses it.
3. **An address with no login does as little as possible.** The two widget functions are open by choice: anyone with the address can see and change what they cover. So they return only what the widget shows, check every field they are sent, and touch only the day or workout at hand. Anything wider needs a login. *(Decisions in `PROJECT_NOTES.md`.)*
4. **Typed text is escaped before it is drawn.** Labels are HTML throughout the app. *(Ground rules: `esc`, `jsq`.)*
5. **Few outside parts.** Google Fonts, Chart.js and Supabase, and nothing else without asking Evan. *(Ground rules; regression check r35 checks the allowed addresses.)*
6. **Testing never touches Evan's data.** Tests and checks run on stand-ins, not the real Supabase project. *(The tests' stubs, the `verify` skill.)*
7. **No tracking or analytics.** Nobody but Evan needs to know how he uses FORGE. *(Evan, 2026-12-25.)*
8. **Training notes may be public, measurements may not.** The docs here already describe the plan and the back care behind it. Body weight, logged sets and account details stay out of the repo. *(Evan, 2026-12-25.)*
