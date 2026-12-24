# FORGE: body map for stretches

Status: **built** (PR #PRNUM). Design: `docs/superpowers/specs/2026-12-23-body-map-design.md`.

## Goal
Tap a muscle on a front or back figure and see how to stretch it.

## Why
Evan's idea (2026-12-23): a picture of a person in the app, click a muscle group, get stretch variations.

## Decisions
- With Evan: front and back views; tap a muscle for stretches; build it now.
- Claude's calls (not yet confirmed): own simplified drawing, More → Body Map, one figure with a Front / Back switch, 16 areas, reference only (nothing logged).

## Tasks
- [x] Figure, muscle buttons and stretch list in `index.html`
- [x] Test t79 and both suites
- [x] Notes and docs
- [x] Fixes from a second look (2026-12-24): the video button did nothing on the two Child's Pose stretches; a timer kept beeping after its stretch left the screen; the foam roller stretch had no timer
- [ ] Evan looks at it on his phone

## Deferred
- Videos: most stretches have none yet.
- A highlight for the muscles trained today.
- Shins are drawn but can't be tapped.
