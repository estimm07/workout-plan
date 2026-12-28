# FORGE: fixes from the first weekly code check

**Status: built** (2026-12-28, PR #87)

## Goal

Fix the six bugs the weekly code check found on 2026-12-27, and take out the code and styles nothing uses.

## Why

- **Pre-Session Checklist:** ticks and *Reset Checklist* did nothing. The two functions behind them didn't exist.
- **Warm-up timer:** a stretch timer that ended while you were on a lift drew the warm-up over the lift.
- **Deleting a workout from the log:** its note, length, setup, skipped sets, swaps, duration and place stayed, so starting it again offered to resume and said its sets were kept.
- **Theme:** opening FORGE uploaded this device's theme before reading the cloud's, so a theme picked on another device was overwritten, and a new sign-in reset it to Default.
- **Backup file:** it left out the Daily Hips phase.
- **Progress:** without the chart file it said "No sets logged yet" with sets logged.

## Decisions made with Evan

- Fix all of them, bugs and leftovers (2026-12-28).

Claude's calls, open to change:

- Checklist ticks are not saved: they last until *Reset* or until FORGE is reloaded.
- Deleting a workout keeps the Daily Hips and Daily Posture credit it gave.
- A theme picked without signal is sent once there is signal again, instead of being replaced by the cloud's.
- Progress shows its numbers at once; the charts follow when the chart file is there.

## Tasks

- [x] 1. Pre-Session Checklist ticks and resets; an empty box shows no tick (t95)
- [x] 2. The warm-up is redrawn, and moves on by itself, only while it is on screen (t96)
- [x] 3. Deleting a workout removes everything saved for it, on the phone and in the cloud (t97)
- [x] 4. Loading a theme never saves or uploads it; the cloud's theme shows after a pull (t98)
- [x] 5. `hipsPhase` in the backup file; the test compares the backup's list with Sync Now's (t99)
- [x] 6. Progress works without Chart.js (t99)
- [x] 7. Unused code removed: `clearRestDayComplete`, `renderWeekTabs`, `clearAllLogs`, `sessionNavCount`, `roundTo5`, `setHasKettlebells`, `PHASE_MAP`, `PHASE_CLS`, `syncPending`, `updateCurrentFocus`, `getPhaseLabel`, `getDayLabel`, and the calls to `renderCycle2Banner`, which didn't exist
- [x] 8. Unused styles removed: `current-focus-*`, `current-chip`, `today-indicator`, `plan-toggle*`, `log-item`, `select-wrap`, `select-field`, `input-with-icon`, `selectish`, `sync-btn`, `theme-action-btn`, `noop`

## Deferred

- *Delete* in the log acts at once, without asking first, and it now also removes the workout's note.
- Workouts deleted without signal still come back at the next opening, now with their note and length.
- Every opening uploads all body weights again. Harmless, only wasteful.
