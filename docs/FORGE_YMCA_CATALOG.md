# FORGE — The Y's Equipment Catalog & Swaps (handoff / build plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** not started. Work it like `FORGE_HIP_STRENGTH.md`: one item per PR, tick the item's box when it's merged.

**Goal:** At the Y (the Gym setup), every Full Body exercise's ⇄ sheet offers everything the LeClaire YMCA's equipment can do for that movement, and a new More → The Y screen browses the whole catalog, with hide and add-your-own.

**Architecture:** The catalog is one data block in `index.html` (`Y_CATALOG`), filled into `MUSCLE_MAP`, `EX_INFO` and `BW_EXERCISES` at start-up. Every Full Body slot gets movement tags (`SLOT_MOVES`); the swap sheet lists catalog entries whose tag matches, and catalog swaps go through the existing swap path (`slotSwap` / `setSlotSwap` / `wswap:`). Evan's hidden list and his own exercises live in two new synced prefs.

**Tech Stack:** single-file ES5 PWA (`index.html`), Supabase prefs (`user_preferences`), Playwright tests (`tests/swaps-timers.js`, `tests/regression.js`).

**Spec:** `docs/superpowers/specs/2026-12-22-ymca-equipment-catalog-design.md` (read it first, with `docs/PROJECT_NOTES.md`). Catalog source: `docs/EQUIPMENT_CATALOG.md`.

## Global Constraints

- Single `index.html`, ES5 only (`var`, `function`, string concatenation). Regression check r34 enforces this.
- No `alert`, `confirm` or `prompt`; use `askConfirm` or in-app sheets.
- Don't rename existing localStorage keys or Supabase tables. New keys: `yHidden`, `yCustom` only, written with `lsSet` (pushes to Supabase), listed in both `prefKeys` arrays (Sync Now and the push-all near lines 3724 and 3905) and included by `isBackupKey`.
- Every catalog exercise gets `EX_INFO` cues and a `MUSCLE_MAP` group; weightless ones go in `BW_EXERCISES`.
- Home and Home + KB behave exactly as today. Catalog options appear only when the workout's setup is `gym`.
- Past workouts keep showing what was done; no two different exercises share an `ex` id except the reuse table in the spec.
- New tests continue at **t47** in `tests/swaps-timers.js`. Before every commit: `node --check` on the extracted inline script, `node tests/regression.js`, and the full `node tests/swaps-timers.js t1 … tN` run. When an older test's hard-coded count changes, update it in the same PR and say so.
- One item per PR: branch from the latest `main`, implement, run the checks, tick the box here, commit, push, report; open and merge the PR on request (merge commit).

## Review Focus

1. **A hidden exercise that's the current swap.** Hiding only removes it from "More at the Y"; the slot keeps the swap and shows it in the top list. (Test in t52.)
2. **Setup switch with a catalog swap standing.** Gym → Home shows the Home version; back to Gym brings the catalog swap back. (Test in t50.)
3. **Bad stored data.** `yHidden` / `yCustom` that isn't valid JSON (old backup, cloud row edited by hand) loads as empty, with no page error. (Test in t53.)
4. **A custom exercise named like a catalog one.** Its generated id never collides (`y-` prefix plus a numeric suffix if taken). (Test in t53.)
5. **Old history under reused ids.** A set logged as `machine-hip-thrust` before this work still shows in history, the volume chart and weight suggestions, now named after the Hip Thrust Elite. (Test in t48.)

---

## Task 1 — Catalog data and movement tags (no visible change)

- [x] Done

**Files:**
- Modify: `index.html` (new block after the `EX_INFO` definition, about line 2605; `SLOT_MOVES` next to `ALTS`, about line 3117; `finalizeRowPlan`, about line 3332)
- Test: `tests/swaps-timers.js` (t47, t48)

**Interfaces:**
- Produces:
  - `Y_AREAS` — array, display order: `['Glute Builder','Precor','EGYM','Cables','Racks & barbells','Benches & stations','Dumbbells','Curl bars','Kettlebells','Balls','TRX','Bands','BOSU & boxes']`
  - `Y_MOVES` — array of the 29 tags: `squat, hinge, lunge, hip-thrust, hip-extension, hamstring-curl, knee-extension, calf-raise, hip-abduction, hip-adduction, hip-flexion, horizontal-push, incline-push, vertical-push, dip, fly, horizontal-pull, vertical-pull, rear-delt, lateral-raise, curl, triceps, core-flexion, core-rotation, anti-extension, anti-rotation, back-extension, carry, conditioning`
  - `Y_CATALOG` — array of `{ex, name, area, machine, group, move, primary, secondary, cue, back, bw, targets}`; `back`, `bw`, `targets` omitted when empty.
  - `SLOT_MOVES` — `{slotEx: [tag, …]}` for every Full Body slot (table below).
  - `catalogAll()` → built-in entries plus non-deleted custom ones (custom is `[]` until item 3).
  - `catalogEntry(ex)` → the entry with that id, or `null`.
  - `catalogForSlot(r)` → entries with any tag in `SLOT_MOVES[r.ex]`, in `Y_AREAS` then catalog order. No setup, hidden or used filtering here.
  - `applyCatalog()` → fills `MUSCLE_MAP[ex]`, `EX_INFO[ex]` (`{cues:[cue], notes:'', back:back||null}`, **only if missing**) and `BW_EXERCISES` for every `catalogAll()` entry. Called once at start-up after `EX_INFO` exists, and again whenever custom entries change.

**`SLOT_MOVES` (decided):**

| Day A (`d1`) | Day B (`d3`) | Day C (`d5`) |
|---|---|---|
| `goblet-squat`: squat | `rdl`: hinge | `bss`: lunge |
| `incline-press`: incline-push | `shoulder-press`: vertical-push | `db-fly`: fly |
| `chest-row`: horizontal-pull | `pullups`: vertical-pull | `one-arm-row`: horizontal-pull |
| `hip-thrust`: hip-thrust | `walking-lunge`: lunge | `incline-curl`: curl |
| `lat-raise`: lateral-raise | `oh-tricep`: triceps | `slider-curl`: hamstring-curl |
| `pallof-press`: anti-rotation, anti-extension | `bench-press`: horizontal-push | `band-rev-fly`: rear-delt |
| `plank`: anti-extension | `dead-bug`: anti-extension | `suitcase-carry`: carry, anti-rotation |
| `psoas-march`: hip-flexion | `side-plank`: anti-rotation | `bird-dog`: anti-extension, back-extension |
| | | `side-hip-abduction`: hip-abduction, hip-adduction |

- [ ] **Step 1: Write the failing tests t47 and t48**

`t47 catalog data`:
- `Y_CATALOG.length >= 385` (390 built: every non-cardio catalog row plus slash splits; ruling during Task 1); ids unique; every `group` is one of the 9 `MUSCLE_MAP` groups; every `move` is in `Y_MOVES`; every `area` is in `Y_AREAS`; every `cue` is a non-empty string.
- Every entry with `group === 'Core'` has `targets` (array of 3 strings).
- Reused ids exist and are named for the Y's machine: `catalogEntry('machine-hip-thrust').name` contains `'Hip Thrust Elite'`; `catalogEntry('lat-pulldown').machine` contains `'Diverging Lat Pulldown'`; `machine-press`, `machine-shoulder-press`, `leg-press`, `leg-curl`, `cable-row`, `cable-pushdown`, `cable-lat-raise`, `cable-pull-through`, `landmine-press` all found.
- EGYM entries all have ids starting `egym-` (17 machines' exercises, `>= 21` entries).
- `catalogEntry('walking-lunge')` (if present) is the walking lunge, and a separate entry exists for the DB forward lunge with a different id.
- Every slot in the Full Body plan (`planRows(PLANS['full-body'], …)` with `r.alts`) has a `SLOT_MOVES` entry whose tags are all in `Y_MOVES`.
- `catalogForSlot(slot('d1','hip-thrust'))` names include `'Glute Press'`, `'Kneeling Glute Isolation'`, `'Barbell Hip Thrust'`.

`t48 catalog wiring and old history`:
- After start-up, `MUSCLE_MAP['egym-chest-press'] === 'Chest'`, `EX_INFO['egym-chest-press'].cues.length === 1`, and `EX_INFO['rdl']` still has its original 5 cues.
- A weightless catalog entry (e.g. TRX row) is in `BW_EXERCISES`.
- Seed a logged set for `machine-hip-thrust` in week 1 (`saveSet(1,'d1','machine-hip-thrust',0,'135',true,'10','')`), reload: `historyExercises()` includes `machine-hip-thrust`, and the volume and weight-suggestion paths return it as before.
- `PLANS['full-body'].session.exercises.d1` contains catalog ids for the hip-thrust slot (history can see them).
- `showExInfo('egym-chest-press','EGYM Chest Press')` opens with the cue and a "+ Add video" slot (the existing `_exVidBlockHTML` path; no built-in video); no page errors.

- [ ] **Step 2: Run them to verify they fail**

Run: `node tests/swaps-timers.js t47 t48` — Expected: FAIL (`Y_CATALOG is not defined`).

- [ ] **Step 3: Convert the catalog**

Write a throwaway script in the session scratchpad (not committed) that reads `docs/EQUIPMENT_CATALOG.md` tables into a draft `Y_CATALOG` array. Then by hand:
- Split slash rows where the movement or dose differs; keep grip/setup slashes as one; drop pointer rows (spec, *Rows to entries*).
- Assign ids: reuse per the spec's table and any existing plan or alternative id that's the same exercise; otherwise `gb-` for Glute Builder (e.g. `gb-glute-press`, `gb-kneeling-glute-isolation`), `egym-` for EGYM (e.g. `egym-chest-press`), `precor-` for Precor pin-stack, and plain kebab-case for the rest. All unique.
- EGYM cues end with "Note the mode (Regular, Adaptive, Negative, Explonic) in the workout note." (no new field; spec, *Left to the builder*).
- Map each row's area to `Y_AREAS`, its movement to one `Y_MOVES` tag, strip "(**back note**…)" from the movement and put the back note text in `back` for every **Back note** row.
- Write one `cue` per entry in the plan's style (short, imperative, what to do with the body).
- Give every Core entry `targets`, reusing `T.*` presets by value where one fits (spec, *Fields*).
- Mark weightless entries `bw:true`.

- [ ] **Step 4: Add `Y_AREAS`, `Y_MOVES`, `Y_CATALOG`, `catalogAll`, `catalogEntry`, `applyCatalog` after `EX_INFO`; add `SLOT_MOVES` and `catalogForSlot` next to `ALTS`; call `applyCatalog()` at start-up**

- [ ] **Step 5: In `finalizeRowPlan`, add each slot's `catalogForSlot(r)` entries to `all[day.id]` (skipping ids already there) and set `pres[ex]` to `targets[0]` or the slot's prescription, the same way `r.alts` are added**

- [ ] **Step 6: Run t47, t48, then the full regression and t1…t48** — Expected: ALL PASS. Fix any older test that counted `session.exercises` and say so.

- [ ] **Step 7: Tick this item, commit, push**

```bash
git add index.html tests/swaps-timers.js docs/FORGE_YMCA_CATALOG.md
git commit -m "Add the Y's equipment catalog data and slot movement tags"
```

---

## Task 2 — "More at the Y" in the swap sheet

- [ ] Done

**Files:**
- Modify: `index.html` (`fittingAlt` about line 3231, `openSwapSheet` about line 3265, swap-sheet CSS about line 478, `SETUPS` about line 3197, the `assisted-pullup` alternative in `ALTS` d3)
- Test: `tests/swaps-timers.js` (t49, t50, t51)

**Interfaces:**
- Consumes: `catalogEntry`, `catalogForSlot`, `SLOT_MOVES` (item 1).
- Produces:
  - `yHiddenSet()` → object `{ex:1}` from `yHidden` (empty until item 3 writes it; invalid JSON → `{}`).
  - `yUsedFor(r,day)` → catalog entries that have a logged set in this slot in any week: scan `wswap:w<N>:<day>:<r.ex>` keys whose value is `gym|<ex>` with `catalogEntry(ex)` and `hasLoggedSet(N,day,ex)`.
  - `yMoreFor(r,w,day)` → `[]` unless `setupFor(w,day)==='gym'`; else `catalogForSlot(r)` minus: ids in `r.alts`, the setup version, ids used by another slot that day (as `swapAltsFor`), hidden ids, and the top-list ids.
  - `fittingAlt(r,w,day,ex)` also returns a catalog option `{ex,name,cue,targets}` when the setup is `gym` and `catalogEntry(ex)` matches one of the slot's tags (or is a custom entry, item 3).

- [ ] **Step 1: Write the failing tests t49, t50, t51**

`t49 More at the Y lists matches`:
- d1 `hip-thrust` under `gym`: `yMoreFor` names include `'Glute Press'` and `'Barbell Hip Thrust'`, exclude `'Hip Thrust Machine'`'s id (`machine-hip-thrust`, already in the top list) and every `r.alts` id; under `home` and `kb` it's `[]`.
- `openSwapSheet('d1','hip-thrust','plan')` under `gym` renders a closed "More at the Y (n)" section, `n` = `yMoreFor(...).length`, with area headings in `Y_AREAS` order; under `home` there's no such section.
- `SETUPS.gym.desc` mentions the Y.

`t50 catalog swap behaves like any swap`:
- Under `gym`, start a d1 session, `chooseSwap('gb-glute-press')` mid-session: `session.exercises` has it in the hip-thrust position, no reset of the current exercise index or rest timer.
- Log a set; `wswap:w1:d1:hip-thrust` is `gym|<id>`; reopen the sheet: the Glute Press is in the top list, not under More.
- Change the standing swap back to the original: week 1's workout still shows the Glute Press.
- Switch week 2's d1 to `home`: the slot shows the Home version; switch back to `gym`: the Glute Press swap is back (Review Focus 2).

`t51 notes, used and not-seen`:
- d3 `rdl` under `gym`: the machine RDL option in More shows its back note text.
- An exercise swapped into another d1 slot that day doesn't appear in this slot's More.
- d3 `pullups` under `gym`: the Assisted Pull-Up Machine option carries the tag "Not seen at the Y".

- [ ] **Step 2: Run them to verify they fail** — `node tests/swaps-timers.js t49 t50 t51`, Expected: FAIL.

- [ ] **Step 3: Implement `yHiddenSet`, `yUsedFor`, `yMoreFor`; extend `fittingAlt`; render the top list (today's options + `yUsedFor` + current catalog swap) and the "More at the Y (n)" section in `openSwapSheet`** — a `<details>`-style collapsible built with a button and `aria-expanded` (closed by default), grouped by `area`, each option showing the cue and, if any, the back note on a second line.

- [ ] **Step 4: Change `SETUPS.gym.desc` to `'The Y: machines, cables, free weights'`; add `notSeen:true` to the `assisted-pullup` alternative and show it as the option's tag**

- [ ] **Step 5: Run t49–t51, the regression suite and t1…t51** — Expected: ALL PASS.

- [ ] **Step 6: Tick this item, commit, push**

```bash
git add index.html tests/swaps-timers.js docs/FORGE_YMCA_CATALOG.md
git commit -m "Swap sheet: More at the Y from the equipment catalog"
```

---

## Task 3 — The Y screen: browse, filter, hide, add your own

- [ ] Done

**Files:**
- Modify: `index.html` (More grid about line 1086, a new section after the other More sub-sections, the swap sheet's footer link, `prefKeys` near lines 3724 and 3905, `isBackupKey` / `BACKUP_PREFIXES` about line 3741)
- Test: `tests/swaps-timers.js` (t52, t53, t54)

**Interfaces:**
- Consumes: `Y_CATALOG`, `Y_AREAS`, `Y_MOVES`, `catalogAll`, `applyCatalog` (item 1); `yHiddenSet`, `yMoreFor` (item 2).
- Produces:
  - Section `id="thy"` with a More card titled "The Y", opened with `showSubSection('thy')`.
  - `renderYScreen(group)` → draws areas → machines → exercises (name, primary / secondary, cue, back note, Hide-from-swaps switch), plus "Your additions"; `group` is one of the 9 groups or `''` for All (filter chips).
  - `setYHidden(ex,on)` → updates `yHidden` (JSON array) with `lsSet`, clears `_exCache`.
  - `yCustomList()` → parsed `yCustom` array (invalid JSON → `[]`), including deleted ones.
  - `saveYCustom(entry)` → returns the id; new entries get `'y-'+slug(name)`, with `-2`, `-3`… if taken by any catalog or custom id; editing keeps the id. Required: `name`, `group` (one of 9), `move` (in `Y_MOVES`), `cue`; optional `machine`, `bw`. Calls `applyCatalog()`, clears `_exCache`.
  - `deleteYCustom(ex)` → `askConfirm`, then sets `del:1` on the entry (kept so history keeps its name; `catalogAll()` skips it).
  - `openYAdd(ex)` → the add/edit sheet (blank for a new one); reached from the screen's **+** and from the swap sheet's "Don't see it? Add to the Y" link (Gym setup only).

- [ ] **Step 1: Write the failing tests t52, t53, t54**

`t52 hide from swaps`:
- `setYHidden('gb-glute-press',true)`: gone from d1 `hip-thrust`'s `yMoreFor` and the rendered sheet; still listed on the Y screen with the switch on; `yHidden` upserted to the cloud stub (`cloudStub`).
- With the Glute Press as the current swap, hiding it leaves the swap in place and shows it in the top list (Review Focus 1).
- `setYHidden(…,false)` brings it back.

`t53 your own exercises`:
- `saveYCustom({name:'Barbell Hip Thrust',group:'Glutes',move:'hip-thrust',cue:'Test cue'})` returns an id starting `y-` that isn't any catalog id (Review Focus 4); it appears in d1 `hip-thrust`'s More under "Your additions"; `MUSCLE_MAP[id]==='Glutes'`; a set logs under it.
- Edit its cue: same id, new cue shown.
- `deleteYCustom(id)` (confirm accepted): gone from swaps and the screen; the logged set still shows in history with its name.
- `localStorage.yCustom='{bad'` and `yHidden='nope'`, reload: no page errors, both treated as empty (Review Focus 3).

`t54 screen, filter, backup`:
- `renderYScreen('')` shows every area in `Y_AREAS` order and an exercise count equal to `catalogAll().length`; `renderYScreen('Hips')` shows only Hips exercises.
- The More grid has a "The Y" card that opens `thy`.
- `exportBackup()` payload includes `yHidden` and `yCustom`; both are in Sync Now's key list.

- [ ] **Step 2: Run them to verify they fail** — `node tests/swaps-timers.js t52 t53 t54`, Expected: FAIL.

- [ ] **Step 3: Implement the storage functions, the section and card, `renderYScreen`, the add/edit sheet (`openYAdd`), the swap-sheet link, and the `prefKeys` / backup additions**

- [ ] **Step 4: Run t52–t54, the regression suite and t1…t54** — Expected: ALL PASS.

- [ ] **Step 5: Tick this item, commit, push**

```bash
git add index.html tests/swaps-timers.js docs/FORGE_YMCA_CATALOG.md
git commit -m "Add the Y screen: browse, filter, hide and add your own equipment"
```

---

## Task 4 — Docs

- [ ] Done

**Files:** `docs/full-body-plan.md`, `docs/PROJECT_NOTES.md`, `docs/FORGE_EQUIPMENT_DRAFT.md`, `docs/EQUIPMENT_CATALOG.md`

- [ ] **Step 1:** `full-body-plan.md`: a short *Swaps at the Y* section (Gym = the Y; More at the Y; hide; add your own; back notes).
- [ ] **Step 2:** `PROJECT_NOTES.md`: status line for this phase; decisions not obvious from the code (catalog block is the source of truth, `EQUIPMENT_CATALOG.md` is the readable copy; reused ids; EGYM ids separate; `yHidden` / `yCustom`; custom delete keeps `del:1`; test count and t47–t54).
- [ ] **Step 3:** `FORGE_EQUIPMENT_DRAFT.md`: status → built, pointing at this file and the spec. `EQUIPMENT_CATALOG.md`: one line at the top saying the app's `Y_CATALOG` is now the source of truth.
- [ ] **Step 4:** Tick this item, commit, push.

```bash
git add docs
git commit -m "Docs: the Y's equipment catalog and swaps"
```
