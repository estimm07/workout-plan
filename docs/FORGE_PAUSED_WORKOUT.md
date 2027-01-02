# FORGE: a paused workout is not a finished one

**Status: built** (2027-01-02, PR #91)

## Goal

A workout you pause is still there when you come back, with its time, and the log says how much of it you did.

## Why

Evan paused a Short Day 3 with 8 of 16 sets done (2027-01-01). When he came back FORGE looked as if the workout had ended: no time saved, and 100% completion in the log. Three causes:

- iPhones can close a page in the background, paused or not. FORGE then opened on the next unfinished day, and a day counted as done from half its sets, so Day 3 had a ✓ and Day 5 was on screen. Nothing showed that Day 3 could be resumed.
- The time was saved only by Finish.
- Completion was sets done ÷ sets logged, so it was 100% for nearly any workout.

## Decisions made with Evan

- The big button on the Workouts tab says *Resume* when there is a workout to resume (2027-01-01).

Claude's calls, open to change:

- Tapping Resume still opens the sheet with *Resume* and *Start over*, so starting over stays possible.
- A workout ended early with Finish still counts as done from half its sets, and FORGE moves on to the next day.
- The log shows *Planned* in place of *Logged*. Workouts from before lengths existed (2026-12-22) keep their old card: the plan has gained lifts since, and its count isn't theirs.

## Tasks

- [x] 1. FORGE opens on the workout left without Finish, and its day has no ✓ yet (t103)
- [x] 2. *Resume* on the big button (t103)
- [x] 3. The log shows the time of a workout without its Finish, and the next workout stores it; time paused never counts (t103)
- [x] 4. Completion in the log is out of the planned sets (t103)

## Deferred

- A rest timer that was running doesn't come back with Resume (already under *Known gaps*).
- Not checked on a real iPhone that closes FORGE by itself; a reload stood in for it.
