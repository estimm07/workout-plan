# The Y's Equipment Catalog & Swaps — Design

Status: draft for approval · Plan: Full Body 3x / Week (`full-body` in `index.html`) · Draft and history: `docs/FORGE_EQUIPMENT_DRAFT.md` · Catalog source: `docs/EQUIPMENT_CATALOG.md` · Inventory: `docs/YMCA_EQUIPMENT.md`

## Why

Evan now trains at the LeClaire YMCA, which has nearly every piece of gym equipment: the whole Glute Builder plate-loaded line, 14 Precor pin-stack machines, all 17 EGYM Smart Strength machines, cable towers and functional trainers, squat racks, dumbbells to 100 lb and more. FORGE's swaps were written before he knew what he'd have: each plan exercise has 3–6 hand-picked alternatives, and the Gym ones are generic ("Hip Thrust Machine", "Lat Pulldown").

He wants two things:

1. **Swaps from everything the Y has.** At the Y, the ⇄ sheet on any exercise should offer every exercise the Y's equipment can do that trains the same movement, so FORGE workouts stay interchangeable (a machine is taken, he wants variety, or he wants a better version).
2. **A place in the app to see exactly what the Y has**, so future plans can be built from it.

## Decisions already made (with Evan)

- **Swap sheet:** the hand-picked swaps stay first. Below them, a closed-by-default **"More at the Y (n)"** section lists every other match, grouped by equipment area. A catalog exercise Evan has used in a slot moves up into that slot's top list.
- **Gym = the Y.** The existing Gym setup now means the LeClaire YMCA. No per-place lists. Home and Home + KB stay exactly as they are; only the Y gets the catalog.
- **Catalog and custom:** both. A built-in catalog (~415 exercises from `EQUIPMENT_CATALOG.md`) plus **"Add your own"** for new machines.
- **The Y screen:** a new card under **More** that browses the whole catalog by equipment area, with a muscle-group filter. Its **+** button adds your own exercise. The swap sheet links to it at the bottom ("Don't see it? Add to the Y").
- **Hide from swaps:** a per-exercise switch. Hidden exercises stay in the catalog (nothing is ruled out of the inventory) but don't show under "More at the Y". Reversible from the Y screen.
- **Existing ids:** catalog exercises that match an existing Gym alternative reuse its `ex` id, so history carries over (table below). **EGYM machines get their own ids**: electronic resistance doesn't compare with pin-stack weights.
- **"Assisted Pull-Up Machine"** (an existing Gym swap) stays, marked "not seen at the Y".
- **Doses:** catalog exercises take the slot's sets, reps, rest and tempo, as alternatives do today. Timed holds and carries carry their own time targets, as core alternatives do today.
- **Videos:** every catalog exercise gets the "+ Add video" slot; none built in.
- **Back care** (draft, *Things raised*, 4): nothing hidden; hinge and back-extension exercises carry a short note in the sheet; back extensions are wanted (start light). Plan defaults don't change in this work.
- **Approach A:** the catalog is a data block inside `index.html` (single-file rule kept, works offline at the Y).

## Goals

- Every slot of the Full Body plan, with the Gym setup, offers every catalog exercise with the same movement tag under "More at the Y", grouped by equipment area, with a count.
- A catalog exercise picked as a swap works exactly like a hand-picked one: remembered per setup until swapped back, recorded per workout (`wswap:`), logged under its own `ex` id with its own history and weight suggestions, counted in the volume chart under its `MUSCLE_MAP` group, and shown in workout mode mid-session without resetting anything.
- Once a catalog exercise has a logged set in a slot, it shows in that slot's top list from then on.
- The Y screen lists all ~415 catalog exercises plus Evan's own, grouped by equipment area, filterable by muscle group, each with its muscles, cue, back note (if any) and a Hide-from-swaps switch.
- "Add your own" creates an exercise that behaves like a catalog one everywhere (swap sheet, logging, history, volume chart, Y screen).
- Hidden exercises and Evan's own exercises sync through `pushPrefToSupabase` and are in backups.

## Non-goals

- Home and Home + KB: no catalog, no changes.
- Changing plan defaults or hand-picked swap lists (beyond the id mapping and the "not seen" mark). The back-bend gate for defaults is a later plan change.
- Building plans from the catalog. The Y screen is a reference; a plan builder is separate future work.
- Any other plan (the old Upper/Lower `forge-ul`).
- Built-in videos.
- Per-set notes or EGYM training modes as their own field (see *Left to the builder*).

## Anti-goals (failure even if it works)

- Past workouts change what they show. History must keep showing what was done (`wswap:` already guarantees this; catalog swaps must too).
- A catalog exercise merges histories with a different exercise, apart from the deliberate id reuse below.
- The swap sheet gets long or slow mid-workout: the "More" section is closed until tapped, and the top list stays as short as it is today plus what Evan has used.
- The catalog needs a signal: everything works offline.
- An existing key is renamed or existing stored data breaks.

## Constraints (project ground rules, `docs/PROJECT_NOTES.md`)

- Single `index.html`, ES5 only (`var`, `function`, string concatenation); regression check r34 enforces this.
- No `alert`, `confirm`, `prompt`: `askConfirm` or in-app sheets.
- Don't rename existing localStorage keys or Supabase tables. New data in new keys, synced through `pushPrefToSupabase`, added to the pref-key lists used by Sync Now and backups (`prefKeys` near line 3724 and 3905, `BACKUP_PREFIXES` if a prefix is used).
- Every new exercise needs `EX_INFO` cues and a `MUSCLE_MAP` entry; weightless ones go in `BW_EXERCISES`.
- New behavior gets new tests, continuing at **t47** in `tests/swaps-timers.js`. Before every commit: `node --check` on the extracted script, `node tests/regression.js`, and the full t1…tN run.
- One item per PR, worked from a handoff doc (see *Rough order*).

## Approaches considered

- **A. Catalog as a data block in `index.html` (chosen).** One compact block (~50–70 KB on a ~500 KB file). Offline through the existing service worker. Fits the single-file rule. Converted once from `EQUIPMENT_CATALOG.md` by a throwaway script that isn't shipped; after that, the block is the source of truth and the doc is the readable version.
- **B. A separate `catalog.json`.** Smaller app file and easier hand edits, but breaks the single-file rule, needs service-worker changes, a first-visit fallback, and test stubs. Easier editing barely matters, since new machines go through "Add your own".
- **C. A Supabase table.** Editable without a release, but needs a signal on the gym floor, a new table and its rules, for data that rarely changes.

Evan picked A.

## The design

### Catalog data

One entry per exercise, converted from the rows of `EQUIPMENT_CATALOG.md`.

**Rows to entries** (calls made after the builder check): a row whose name has a slash **splits into separate exercises when the movement or the dose differs** (e.g. "DB forward / walking lunge" → DB forward lunge and DB walking lunge; "RDL / deadlift (low grips)" → two; "KB suitcase carry / hold" → a carry and a hold; "Weighted crunch / decline sit-up" → two). It **stays one exercise when the slash only lists grip or setup choices** ("toes out / in", "TRX Y / T / W raise", "standing or seated", "seated or half-kneeling"). Pointer rows with no group or movement (the Benches row "DB bench, incline DB press, …") are left out: the exercises they name have their own rows. This is what takes ~393 rows to ~415 entries. A split must never put two different exercises under one reused plan id: `walking-lunge` maps to the walking lunge only, `rdl` to the RDL only.

Fields:

- `ex`: id. New ids are kebab-case and must not collide with existing ones, except the reuse table below. Suggested prefixes where needed to keep variants apart (e.g. `egym-chest-press`, `gb-hip-thrust-elite` if not reused).
- `name`: as in the catalog.
- `area`: one of the catalog's equipment areas: Glute Builder, Precor pin-stack, EGYM, Cables, Squat racks & barbells, Benches & stations, Dumbbells, Curl bars, Kettlebells, Balls, TRX, Bands, BOSU & boxes. (Cardio isn't a swap source.)
- `machine`: the machine or equipment name (e.g. "Dual 45 Hip Extension Pro"), for grouping on the Y screen.
- `group`: the FORGE `MUSCLE_MAP` group (Chest, Back, Shoulders, Arms, Quads, Hamstrings, Glutes, Hips, Core).
- `move`: the movement tag (the catalog's list in *How to read it*).
- `primary`, `secondary`: muscle text, for the Y screen.
- `cue`: one line for the swap sheet, in the style of today's alternatives ("Back on the pad, press straight up").
- `back`: the back note, or none. Every catalog row marked **Back note** gets one.
- `bw`: true if weightless (goes in `BW_EXERCISES`).
- `targets`: **every Core-group entry carries its own targets**, as core alternatives do today (`dead-bug` in the plank slot uses `T.bug`), so a rep-based exercise never inherits a timed slot's "3 × 45 sec" and a hold never inherits reps. Use the existing presets where one fits (`T.bug`, `T.bird`, `T.pallof`, `T.plank`, `T.side`, `T.bear`, `T.shold`, `T.farmer`); otherwise write one in the same three-phase form. An entry is a **hold or carry** (timed or distance targets) when its name says hold, plank, hang or carry, or it's a march; everything else is rep-based. Non-core entries take the slot's dose.
- `seen`: false only for the existing "Assisted Pull-Up Machine".

`EX_INFO` and `MUSCLE_MAP` are filled from the block at start-up (a short loop), so the block is the single source and the existing tables don't grow by hand. An entry that already has `EX_INFO` (a reused id) keeps its existing cues.

### Ids reused (history carries over)

| Existing `ex` | Catalog exercise |
|---|---|
| `machine-press` | Precor Converging Chest Press, horizontal grip |
| `lat-pulldown` | Precor Diverging Lat Pulldown |
| `machine-shoulder-press` | Precor Converging Shoulder Press, neutral grip |
| `leg-press` | Precor Leg Press, feet mid |
| `leg-curl` | Precor Prone (lying) Leg Curl — its history is "Lying Leg Curl"; the seated curl is `precor-seated-leg-curl` (ruling during Task 1) |
| `cable-row` | Seated cable row, close grip |
| `cable-pushdown` | Triceps pushdown, bar |
| `cable-lat-raise` | Cable lateral raise |
| `cable-pull-through` | Cable pull-through |
| `machine-hip-thrust` | Glute Builder Hip Thrust Elite |
| `landmine-press` | Landmine press |
| Plan and swap ids the catalog already names (`bss`, `sl-hip-thrust`, `oh-tricep`, `kb-deadlift`, `hanging-knee-raise`, `calf-raise`, `goblet-squat`, `rdl`, `rev-lunge`, `face-pull`, `pullups`, `chinups`, …) | The matching catalog exercise |

The builder checks every catalog row against existing ids and reuses where it's the same exercise.

### Movement tags on plan slots

Every slot in the Full Body plan gets one or more `move` tags (a list). Most slots have one. **Core slots get the tags their hand-picked lists already mix**: the plank slot `anti-extension`; the Pallof slot `anti-rotation` and `anti-extension`; the side-plank slot `anti-rotation`; the bird-dog slot `anti-extension` and `back extension`; the suitcase-carry slot `carry` and `anti-rotation`. The builder tags the rest and lists them in the PR. Example tags (e.g. `hip-thrust` → hip thrust, `rdl` → hinge, `pullups` → vertical pull, `plank` → anti-extension, `pallof-press` → anti-rotation, `psoas-march` → hip flexion). "More at the Y" for a slot = catalog exercises with any of the slot's `move` tags, minus: the slot's hand-picked alternatives and setup version, exercises used by another slot that day (today's `swapAltsFor` rule), and hidden exercises.

### Swap sheet (Gym setup only)

```
Swap: Hip Thrust
  ● Hip Thrust (original)
  ○ Glute Bridge
  ○ Single-Leg Hip Thrust
  ○ Hip Thrust Elite            ← used before, so it's up here
  ▸ More at the Y (14)
      Glute Builder
        ○ Glute Press
        ○ Kneeling Glute Isolation
      Free weights
        ○ Barbell Hip Thrust   ...
      Cables · TRX & boxes ...
  Don't see it? Add to the Y
```

- Top list: today's options, plus catalog exercises with a logged set in this slot (any week, any day of the plan), plus the current swap if it's a catalog one.
- "More at the Y": closed by default; tapping opens it in place. Groups follow the area order above. Back notes show under the name in the same style as the option's cue.
- Picking any option works through the existing `setSlotSwap` / `wswap:` / `lockWorkoutSwaps` path. `slotSwap` and `resolveRow` must find a catalog exercise by id when it isn't in `r.alts`.
- Under Home and Home + KB the sheet is exactly as today.

### The Y screen (More → The Y)

- A More card, "The Y", opening a sub-section in the same style as the others.
- Grouped by area, then machine; each exercise shows name, muscles (primary / secondary), cue, back note, and a Hide-from-swaps switch. Evan's own exercises show under "Your additions".
- A muscle-group filter (chips for the 9 groups, plus All).
- **+** opens a sheet: name, equipment (free text), muscle group (one of the 9), movement (from the tag list), cue, weightless yes/no. Saving creates an exercise with a generated id (prefix `y-`), available immediately in swap sheets. Evan's own exercises can be edited or deleted (`askConfirm`); deleting one that has logged sets keeps the history and only removes it from the catalog and swaps.
- The Gym setup's description in `SETUPS` changes from "Machines and cables" to say it's the Y (your call on wording, e.g. "LeClaire YMCA: machines, cables, free weights").

### Storage (new keys, synced, in backups)

- `yHidden`: JSON array of hidden `ex` ids.
- `yCustom`: JSON array of Evan's own exercises (same fields as catalog entries).

Both go through `lsSet` (which pushes to Supabase) and are added to the pref-key lists for Sync Now and backups.

## Left to the builder

- Writing the one-line `cue` for each of the ~415 exercises, in the plan's style, using the catalog's notes. (This is real work: budget for it.)
- Exact id names for new exercises, keeping them unique.
- How unilateral catalog exercises fit a slot whose dose isn't per side (e.g. single-arm row in a two-arm slot): follow today's alternatives (the slot's targets as written; "/side" only where the slot already says it).
- Where the EGYM training mode is noted: there's no per-set note today; use the workout note (`wnote:`) and say so in the EGYM cue. No new field.
- Sorting within a group on the sheet and the Y screen (suggested: catalog order).
- Styling, in the existing sheet and More-card styles.

## Rough order (one PR each, as a handoff doc)

1. Catalog block, start-up fill of `EX_INFO` / `MUSCLE_MAP` / `BW_EXERCISES`, id reuse, movement tags on every Full Body slot. No UI change yet. Tests: catalog ids unique, every entry has group, move and cue, reused ids keep their history.
2. Swap sheet: "More at the Y", used-moves-up rule, catalog swaps through the existing swap path, Gym setup description. Tests: matches per slot, hidden excluded, swap mid-workout, history kept.
3. The Y screen: browse, filter, hide, add / edit / delete your own, `yHidden` / `yCustom` storage and sync. Tests: hide removes from the sheet, a custom exercise appears and logs, backups include both keys.
4. Docs: `full-body-plan.md` section, `PROJECT_NOTES.md` decisions, mark the draft done.
