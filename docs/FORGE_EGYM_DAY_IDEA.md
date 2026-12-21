# Idea: an EGYM session as a substitute workout day

Status: **draft** (2026-12-21). Not designed in full and not approved to build. Captures the idea, what's feasible and what's still open.

## The idea (in Evan's words, summarized)

- Using the Y's EGYM equipment (the body scanner and scales) seems to mean going through the whole EGYM process: profile, the EGYM circuit and its assessments.
- Evan wants to use those scanners and scales. On a day he goes through EGYM, it should count in FORGE as that day's workout, in place of the planned one.

## Feasibility: yes

- **Logging the day in FORGE is plain app work.** It needs no outside service: a "Did EGYM instead" choice on a training day that marks the day done, like a finished workout, without logging FORGE sets.
- **Pulling EGYM's numbers in automatically is not feasible.** EGYM's data API (Data Hub) is a pilot for gyms, set up per location through an EGYM rep, not for members. The member app has no documented export. So any EGYM numbers (machine weights, BioAge, the seca body scan) would be typed into FORGE by hand, if wanted at all.
- **Apple Health helps here.** If the Watch is running during the EGYM circuit, the Health idea (`FORGE_APPLE_HEALTH_IDEA.md`) would bring in its duration, calories and heart rate with no extra work.

## How it might work (tentative)

1. **On a training day** (full-body d1, d3, d5): a "Did EGYM instead" button on the day, next to starting the workout. Tapping it marks the day done and stores a small record in a new key (for example `egym:w<week>:<day>`), synced through `pushPrefToSupabase` and included in backups. No existing keys renamed.
2. **What counts.** The day counts like a finished workout for the week, the streak and the Today view. No FORGE sets are logged, so lift history and weight suggestions stay as they were; the next planned session picks up where the plan left off.
3. **Optional notes.** A short free-text note, and the Daily Hips cool-down / recovery room still available afterwards as on any Gym day.
4. **Body scan numbers (optional, ties in with the parked SECA idea).** Body fat, muscle mass and hydration from the scan, typed in by hand and shown next to body weight (`bw:`).

## Still open

- **Which day it replaces.** Does it take the place of the next planned day (A, B or C), or sit on the day it was done and push the plan along?
- **Does it count toward progression?** It skips the plan's lifts, so does that week still count as a full week of the 8, or should the plan repeat the missed day?
- **How often.** Only for the occasional assessment visit, or a regular "EGYM day" in the week?
- **What to record.** Just "done", or also the circuit's machines and weights by hand (that overlaps the equipment library idea, `FORGE_EQUIPMENT_DRAFT.md`, and its open question on EGYM exercise ids)?
- **Confirm on a visit** what the EGYM process at the LeClaire Y actually asks for, and whether the seca scan needs the full circuit (`YMCA_EQUIPMENT.md`, *To confirm on a visit*).

Sources checked (Dec 2026): EGYM developer docs on the Data Hub (developer.egym.com/data-hub) and EGYM's body analysis and Fitness Hub seca edition pages (egym.com).
