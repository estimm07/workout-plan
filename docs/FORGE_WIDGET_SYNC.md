# FORGE widget sync: keep widget ticks safe in the app

Handoff for one item. Branch: `claude/widget-checklist` (already holds the widget and function changes below). Read `docs/PROJECT_NOTES.md` first; its ground rules (single `index.html`, ES5, no dialogs, both test suites before every commit) all apply.

## Background (already done on this branch, do not redo)

- The Claude iPhone widget ("FORGE Daily Routines", source in `widget/`) is no longer look-only. It shows today's Daily Hips and Daily Posture moves as a checklist, and each tap ticks or unticks one move in Supabase.
- It does that through `supabase/functions/forge-status` (deployed as version 3 on 2026-12-20, Verify JWT still off). GET is unchanged apart from two new fields per routine: `names` (move names in `HIP_DAILY` / `POSTURE_DAILY` order, phase-aware for hips) and `ticked` (`{"YYYY-MM-DD": [0|1, ...]}` for the days around now). POST `{"routine": "hips"|"posture", "day": "YYYY-MM-DD", "index": n, "value": true|false}` reads the stored `hips:<day>` / `posture:<day>` row, sets `d[index]`, applies the same `c` rules as the app (hips keeps `c` once set; posture drops it on an untick), keeps every other field (`p`, `k`, `r`, `m`, `h`), upserts the row and answers with the GET summary. It refuses any other key and any day more than 1 day from the server's UTC date.
- `tests/forge-status.mjs` covers the new fields and the tick merge (17 checks, `node tests/forge-status.mjs`).
- The function's move names are a copy of `HIP_MOVES` / `HIP_PHASE2` / `POSTURE_MOVES` names. If a routine move is added or renamed in `index.html`, update `HIP_NAMES` / `POSTURE_NAMES` in the function too (append only, same as the arrays).

## The problem this item fixes

FORGE keeps routine days in localStorage and pushes the whole day object on every change (`saveHipDay` / `savePostureDay` -> `pushPrefToSupabase`). It only reads the cloud on a fresh start (`getSession` -> `pullFromSupabase`) or the "Pull Latest" button. So:

1. **App left open in the background.** iOS resumes the PWA from memory with no reload, so the app still holds an old copy of today. Ticking one move in the app pushes that old day and wipes out any ticks made in the widget since then.
2. **Sync Now** (`forceSyncNow`) pushes every `hips:` / `posture:` key from localStorage and overwrites newer widget ticks the same way.

Viewing never erases anything; only a tick in the app or Sync Now does.

## Item 1: routine days stay in step with the cloud

- [x] Add `refreshRoutineDays(cb)`: when signed in, fetch only the `user_preferences` rows for `hips:<ds>` and `posture:<ds>` for today and yesterday (`hipDateStr()` and the day before), write each value into localStorage, then call `cb`. Offline or on an error: leave localStorage as it is and still call `cb`. One small query, not `pullFromSupabase`.
- [x] Call it when the app comes back to the screen: in the existing `visibilitychange` handler (when `visible`) and on `pageshow` with `persisted`, then redraw the Daily Hips card, the Daily Posture card, the Today strip and the open Daily Hips / Daily Posture page if one is showing (`renderHipsCard`, `renderPostureCard`, `renderHips` and the posture page's render; check which exist).
- [x] Merge on write instead of replacing: for a single-move change (`toggleHipItem`, `togglePostureItem`, `postureTick`, the timer finishes in `startHipTimer` / `startPostureTimer`, `postureTickFromCooldown`), first refresh that one day from the cloud, then apply the change to the fresh copy, then save. Keep the UI instant: update localStorage and redraw right away as now, and do the cloud read-merge-write after; if the cloud copy had ticks the local one lacked, redraw again. Whole-day writes (cool-down completion `k`, morning reset `r`, `markHipsDoneToday`, hip hook `h`) do the same: start from the fresh cloud copy and only add their own fields.
- [x] Sync Now: call `refreshRoutineDays` first, then push. Do not push a `hips:` / `posture:` key whose cloud row was just read (it is already current).
- [x] Keep every rule in PROJECT_NOTES: ES5 only, no new keys renamed, no dialogs. The tick rules (`c` kept for hips, dropped for posture on untick) must match `applyTick` in `supabase/functions/forge-status/index.ts`.

### Tests

- [x] New test in `tests/swaps-timers.js` (next number after t41; done as t44, since t42 and t43 already existed, with the next two as t45 and t46): stub the Supabase client so the cloud row for today's `hips:` has a move ticked that localStorage does not; fire `visibilitychange` to visible; the Daily Hips card and the Today strip show the cloud tick.
- [x] Second new test: same stubbed cloud tick, then tick a different move in the app; the row the app upserts has both ticks.
- [x] Third: Sync Now with a newer cloud routine day does not upsert the older local copy over it.
- [x] Run `node --check` on the extracted inline script, `node tests/regression.js`, the full `node tests/swaps-timers.js t1 … t44`, and `node tests/forge-status.mjs`.

### Docs

- [x] Update `docs/PROJECT_NOTES.md`: the widget now ticks moves (not look-only); `forge-status` takes POST ticks; routine days refresh on resume and merge on write; the move-name copy in the function must follow `HIP_DAILY` / `POSTURE_DAILY`; record any judgment calls under *Decisions*. Update `widget/README.md` the same way.
- [x] Tick the boxes in this file.

## Done when

The widget and the app can both tick moves on the same day, in any order, with the app left open in the background, and no tick is lost in either direction. Commit on `claude/widget-checklist`, push, report, then open the PR into `main` on request.
