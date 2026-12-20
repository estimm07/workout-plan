# FORGE — Recovery Room (handoff)

Work it like `FORGE_UPPER_POSTURE.md`: one item per PR, tick the box when the item is merged.

Read first: `docs/PROJECT_NOTES.md` (ground rules, test commands, how the work is run). Then read how the Full Body cool-down is built in `index.html` (`plan.session.cooldown`, `UPPER_COOLDOWN`, `cooldownPhases`, the cool-down rows in workout mode and their info sheets), how a workout's setup is locked (`lockWorkoutSetup`, `savedSetupFor`), and how rest days are built (`restDay`, `RECOVERY`, `restDays:['d2','d4','d6','d7']`).

## Why

Evan's new gym (a YMCA) has a recovery room with four machines:

| id | Machine | What it is |
|---|---|---|
| `sauna` | Sauna | A traditional dry sauna. |
| `redzone` | RedZone Infrared Sauna | A one-person standing booth with infrared heat and red light. It runs cooler than a traditional sauna, so sessions are longer. |
| `hydromassage` | HydroMassage Bed | A water-jet massage bed. You lie face-up, fully clothed. |
| `polarwave` | PolarWave Cold Plunge | A dry cold plunge, about 25–35°F. You stay fully clothed, for 3–7 min. |

He wants these as **optional add-ons at the end of a workout**, after the cool-down, not as a separate plan. He doesn't want to have to remember how long to stay in, when to use each one, or when to skip it. All of that lives in each machine's info sheet.

**Cold is the exception.** Cold right after lifting can reduce the muscle and strength gained from that session. So the cold plunge goes **only on walk and rest days**, never after a workout. Evan chose this.

## Ground rules (from PROJECT_NOTES, still in force)

- Single `index.html`, ES5 only. No `alert` / `confirm` / `prompt`; use `askConfirm` or sheets.
- Don't rename existing localStorage keys or Supabase tables. New data goes in new keys, synced through `pushPrefToSupabase`.
- Each new behavior gets a new test, continuing the numbering in `tests/swaps-timers.js`.
- Before every commit: `node --check` on the extracted inline script, then `node tests/regression.js` and the full feature-test run.

## Out of scope

- No change to the warm-up, the lifts, the cool-down stretches, Daily Hips or Daily Posture.
- Recovery never counts toward finishing a workout, the volume-by-muscle chart, progress or PRs. These are not exercises: **no `MUSCLE_MAP` entries, no `EX_INFO` lift entries, not in `plan.session.exercises`.**
- No heat options on rest days for now (possible later).
- No gym-equipment changes. Wider equipment and swaps for the YMCA are a separate, later piece of work, once Evan has a list of what the gym has.
- The old Upper/Lower plan (`forge-ul`) gets nothing.

## Shared: recovery state

- New key pattern `rec:w<week>:<day>` = array of machine ids done that day, e.g. `["hydromassage","sauna"]`. The same key serves training days (Item 1) and rest days (Item 2). Synced with `pushPrefToSupabase`. Add `rec:` to `BACKUP_PREFIXES` and to whatever list marks pref keys for sync and restore (follow how `swap:` was added).
- Unticking removes the id. An empty array can be removed instead of stored.
- Info sheets use the existing sheet pattern (the one the cool-down "Steps & video" button and `hipRowHTML`'s info handler open). Copy below, word for word unless it reads badly in the UI. Every sheet ends with the shared footer.

**Shared footer (every recovery sheet):**

> Times are starting points. Follow the gym's posted rules and the machine's own settings. If you have a heart condition, high or low blood pressure, are on medication that affects either, or have any doubt, check with your doctor first.

---

## Item 1 — Recovery section after Gym workouts

- [x] Done

In workout mode, after the cool-down, add a **"Recovery (optional)"** section with three rows, in this order:

| Order | id | Name | Dose shown | Timer |
|---|---|---|---|---|
| 1 | `hydromassage` | HydroMassage Bed | 10–15 min | 10 min |
| 2 | `sauna` | Sauna | 10–15 min | 10 min |
| 3 | `redzone` | RedZone Infrared Sauna | 15–20 min | 15 min |

The order follows the sheets: the massage bed first, then heat. One heat option per visit (the sheets say so; the app doesn't enforce it).

Layout sketch:

```
Cool-down ✓
───────────────
Recovery (optional) · Gym only
[ ] HydroMassage Bed       10–15 min   ⓘ ▶
[ ] Sauna                  10–15 min   ⓘ ▶
[ ] RedZone Infrared       15–20 min   ⓘ ▶
```

Rules:

- **Only when the workout's setup is Gym** (the locked setup for that week and day). Home and Home + KB workouts don't show the section. A day that already has recovery ticks keeps showing them, even if the setup is later changed.
- **Optional.** Skipping every row never blocks finishing the workout, and nothing in the workout summary counts it as missed. If any were done, the summary may list them ("Recovery: Sauna, HydroMassage").
- **Timer:** a single countdown in minutes, started with ▶, using the existing timer UI (a one-phase hold). Finishing the timer ticks the row, as cool-down timers do. The row can also be ticked by hand without the timer, since the machines have their own timers.
- **Ticks** go into `rec:w<week>:<day>` (see Shared).
- Each row's ⓘ opens its sheet (copy below).
- Show the section in the plan view too: a short "Recovery (optional, Gym)" block after the cool-down on Days A, B and C, listing the three machines with their doses and ⓘ. Plan view doesn't need ticks or timers.

### Sheet copy

**HydroMassage Bed · 10–15 min**

- **When:** after the cool-down, on a workout day. If you're also doing heat, do this first.
- **How:** lie face-up, clothed. Keep the pressure low to medium on your lower back. Aim the stronger settings at your glutes and upper back.
- **Skip it if:** your back is flaring up and the pressure makes it worse, or you have a fresh injury, bruising or swelling.
- **Stop if:** anything feels sharp or tingly rather than just firm pressure.

**Sauna · 10–15 min**

- **When:** after the cool-down, on a workout day. One heat option per visit: this or the RedZone, not both.
- **How:** drink about 16 oz of water before and after. The first few times, sit on the lower bench (it's cooler) and stay 5–10 min. Sit with your back supported, or lie down if there's room. Shower after.
- **Skip it if:** you're sick or have a fever, you're dehydrated, or you've had alcohol.
- **Get out if:** you feel lightheaded, dizzy, nauseous, or get a headache. Stand up slowly when you leave.

**RedZone Infrared Sauna · 15–20 min (or the unit's preset)**

- **When:** after the cool-down, instead of the regular sauna. It runs cooler, so the session is longer.
- **How:** drink about 16 oz of water before and after. Don't stare straight into the red lights. Stand or sit as the booth allows, and let your back relax against the wall.
- **Skip it if:** you're sick or have a fever, you're dehydrated, or you've had alcohol.
- **Get out if:** you feel lightheaded, dizzy, nauseous, or get a headache.

**Test:** a Gym workout shows the three rows after the cool-down, in order, each with a working timer and sheet. A Home workout doesn't show the section. Ticking a row stores it in `rec:w<week>:<day>`, survives a reload and is included in a backup. A workout with no recovery ticked still finishes normally. The volume-by-muscle chart and workout set counts are unchanged by recovery ticks.

---

## Item 2 — Cold plunge on walk and rest days

- [x] Done

On the Full Body rest days (`d2`, `d4`, `d6`, `d7`: Tue, Thu, Sat, Sun), add a **"PolarWave Cold Plunge (optional, at the Y)"** row:

| id | Name | Dose shown | Timer |
|---|---|---|---|
| `polarwave` | PolarWave Cold Plunge | 3–5 min (2–3 min the first few times) | 3 min |

Rules:

- **Never on a training day.** It doesn't appear in Item 1's section, under any setup.
- Shown on the rest day both in the plan view (a new note or row in that day's blocks, with ⓘ) and wherever the rest day is opened to be marked done. Add a tick box and ▶ timer there, stored in `rec:w<week>:<day>` like Item 1.
- **Optional.** It never affects the rest day's own completion (`rdc:`), Daily Hips or Daily Posture.
- Rest days don't depend on the setup picker, so this row always shows on rest days.

### Sheet copy

**PolarWave Cold Plunge · 3–5 min (2–3 min the first few times)**

- **When:** walk or rest days only. Not within about 6 hours after lifting. Cold right after training can cut into the muscle and strength you build from it.
- **How:** stay clothed. Breathe slowly and steadily; the first 30 seconds are the hardest. Afterwards, warm up with an easy walk. A sauna afterwards is fine on these days.
- **Skip it if:** you have Raynaud's, a heart condition, high blood pressure, or a cold allergy (hives from cold).
- **Stop if:** you feel numbness, sharp pain, or shivering you can't control.

**Test:** each of the four rest days shows the cold plunge row with a working timer and sheet. No training day shows it, under Home, Home + KB or Gym. Ticking it stores `polarwave` in `rec:w<week>:<day>` and doesn't change the rest day's completion.

---

## Docs

Add a *Recovery room* section to `full-body-plan.md` (after *Lower-back care*): the four machines, when each one is offered (heat and massage after Gym workouts; cold on rest days only, and why), and the doses. Update `PROJECT_NOTES.md` when the phase is done, as before.
