# Body map for stretches: design

**Why:** Evan wants to tap a muscle on a picture of a person and get ways to stretch it. (Parked as an idea the same day, then asked to build it now; the design calls below are Claude's, open to change once seen.)

## Approaches
1. **Own inline SVG figure (picked).** Small, works offline, themes with the app, every region is a tap target. Looks simplified, not medical.
2. Licensed anatomy illustration. Looks realistic; needs a reusable licence, a heavy file, and hit areas traced over it. Small muscles are hard to tap.
3. List of muscle names only. Cheapest, but not what was asked.

## Design
- More → **Body Map**. One large figure with a Front / Back switch (two side by side are too small to tap on a phone), and the muscle names as buttons under it.
- 16 areas. Tapping one highlights it and lists 2–3 stretches with a cue, a Start timer for holds and the usual video slot.
- Reuses FORGE's stretches by name where they exist, so their videos carry over.
- A reference screen: no ticks, nothing logged, no effect on streaks.
- Every stretch follows *Lower-back care*: nothing arches the low back past straight, no standing toe touches.

**Not included:** muscles trained today, new default videos, the widget.
