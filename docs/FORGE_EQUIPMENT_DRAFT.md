# FORGE — Equipment library and swaps (tentative plan)

**Status: draft, not ready to build.** This captures the idea and the discussion so far (Dec 2026, while planning `FORGE_RECOVERY.md`). Before building, finish the open questions below, then turn this into a handoff doc in the usual format (one item per PR, tick boxes), like `FORGE_RECOVERY.md`.

**Next step:** a first equipment list for the LeClaire YMCA is below (*What the YMCA has*). It isn't complete: the Y hasn't published a machine-by-machine list. Before building, confirm the exact machines on a visit (especially the EGYM stations, the Precor Glute Builder pieces and the plate-loaded machines), then settle the open questions.

## The idea (in Evan's words, summarized)

- The new YMCA has pretty much any gym equipment he'd need. The swaps were written when he didn't know what equipment he'd have, so they only cover a few machines.
- Open swaps up to "pretty much any equipment imaginable". He can always rule things out.
- A place in the app to **add equipment, with a + button**. When he adds a piece of equipment, and the muscle group it works matches an exercise in the plan, it **pops up as a swap option** for that exercise.

## What the YMCA has (LeClaire YMCA, Dec 2026)

From Evan's own look around, plus what he found online. The Y hasn't published a full machine-by-machine list, so this is a starting point. **Confirmed** = Evan saw it or the Y's opening announcements name it. **Likely** = typical for this setup, but not confirmed at LeClaire.

### Free weights and open floor (Evan saw these)

| Equipment | Notes |
|---|---|
| Dumbbells | Lots of them, a wide range of weights. Every current dumbbell lift works as is. |
| Full weight racks | Racks with barbells (and presumably plates and benches). New for FORGE, which has no barbell lifts yet. |
| Medicine balls | |
| Plyo boxes | The boxes you jump on. Useful for box squats and step-ups (already in the swaps). |
| Ski machine | A standing ski erg (pull down with both arms, hinge at the hips). Cardio. |

### Strength machines (named in the opening announcements)

| Equipment | Status | Notes |
|---|---|---|
| **EGYM Smart Strength** circuit | Confirmed | Electronically controlled machines. They set the seat and the resistance from your EGYM profile. |
| EGYM stations: chest press, seated row, lat pulldown, shoulder press, leg press, leg extension, leg curl, abdominal / back extension | Likely | The typical EGYM circuit at YMCA branches. Confirm which ones LeClaire has. |
| **Precor Glute Builder Line** | Confirmed | Lower-body machines built for glute and hip training. Exact pieces unknown; confirm them. |
| **Personal Workout Bays** | Confirmed | Self-contained strength and functional stations, so you don't have to share a rack. What's in each bay is unknown. |
| Plate-loaded and selectorized machines | Confirmed (general) | Newly installed, alongside the free weights. Exact machines unknown. |

### Cardio

| Equipment | Status | Notes |
|---|---|---|
| Matrix treadmills, stair steppers, ellipticals, stationary bikes | Likely | Internet-connected touchscreen consoles across the Y's network. Treadmills fit the incline walks in the plan. |
| Ski machine | Confirmed (Evan saw it) | See above. |

### Assessment

| Equipment | Status | Notes |
|---|---|---|
| **SECA Body Composition Scale** | Confirmed | A medical-grade analyzer on the wellness floor: muscle mass, body fat, hydration. |

### Recovery room (handled by `FORGE_RECOVERY.md`, done)

The RedZone saunas, HydroMassage, and the dry cold plunge (PolarWave), plus a traditional sauna Evan saw. Already in the app; nothing to do here.

### What this list means for the plan (notes for the design)

- **Most of the gap is machines.** Dumbbells and benches are already covered. The new options are mostly the EGYM stations, the Precor glute machines, the plate-loaded machines and the racks.
- **EGYM stations overlap the existing Gym alternatives** (chest press, seated row, lat pulldown, shoulder press, leg press, leg curl). They could be catalog entries rather than new ids, or they could reuse the existing ids, so history carries over. Decide which.
- **EGYM sets its own resistance and may run its own programs.** FORGE should still log weight and reps. Check whether the machine shows a plain weight to log, and whether a program on the machine fights FORGE's double progression.
- **The Precor Glute Builder Line fits the hip slots** (Day A hip thrust, Day C hip stability) and the glute work. Likely pieces: hip thrust, glute kickback, hip abduction. Confirm.
- **Barbells and racks need the back rules.** FORGE avoids conventional deadlifts and unsupported loading for the lower back (see *Lower-back care* in `full-body-plan.md`). The catalog should flag or leave out barbell back squats, conventional deadlifts and bent-over barbell rows. Rack-friendly options that fit the rules are things like a safety-bar or front-loaded squat only once the back allows it, rack-supported hip thrusts, and an inverted row on a bar. Decide this with the back-safety question below.
- **Medicine balls:** fine for core work such as a Pallof-style press-out or dead-bug variations. Slams and rotational throws load the back, so flag them.
- **Ski erg and other cardio:** the Full Body plan has no cardio finisher. These would be walk-day or warm-up options, not swaps. Treat cardio as out of scope for the swaps feature unless Evan wants it.
- **New idea (separate from swaps): body composition.** FORGE tracks body weight only (`bw:` keys). The SECA scale gives body fat and muscle mass. Logging those readings could be a small feature of its own. Park it.

## How swaps work today (for whoever builds this)

- Three fixed equipment setups, picked per workout: **Home**, **Home + KB**, **Gym** (`SETUPS`, `plan.setups`, locked per workout by `lockWorkoutSetup`).
- Each exercise slot has a hand-picked list of alternatives (`ALTS` in the Full Body plan block), each tagged with the setups it fits (`ALL`, `HK`, `G`, `KG`). The ⇄ sheet shows only the alternatives for the workout's setup.
- Swaps are remembered per setup (`swap:full-body:<setup>:<day>:<slotEx>`), and each workout records what was actually done (`wswap:…`), so history never changes. Spec: `docs/superpowers/specs/2026-12-03-lift-swaps-and-hold-timers-design.md`.
- Every alternative has its own `ex` id (own history and weight suggestions), `EX_INFO` cues, a `MUSCLE_MAP` group and, where weight doesn't apply, a `BW_EXERCISES` entry.
- The current lists were chosen to be **back-friendly**: no conventional deadlifts, no swings, no unsupported standing overhead press, no unsupported bent-over rows as defaults (see *Lower-back care* in `full-body-plan.md`).

## Things raised so far

1. **Matching by muscle group alone is too loose.** A squat slot and a leg extension are both "Quads", but they're very different movements. The current swaps are matched by movement *and* checked for the back. The new feature probably needs a movement tag as well as the muscle group, e.g. squat, hinge, lunge, horizontal push, incline push, vertical push, horizontal pull, vertical pull, fly, curl, triceps, lateral raise, rear delt, hip thrust, hamstring curl, hip flexor, hip abduction, core. Then a slot only offers equipment exercises with the same movement.
2. **Where the exercises for added equipment come from.** Two ways were sketched:
   - **A. Built-in catalog.** Search a list of common gym equipment and toggle on what the gym has. Each item already has its exercise(s), cues, muscle group, movement tag and a back-safety flag. Quick to add, and every option is vetted, but it's a big list to write up front.
   - **B. Add your own.** Type the machine, the exercise, the muscle group (and movement) and a cue. Handles anything, but there are no built-in cues and nothing checks it against the back.
   - Recommendation so far: **A, with B as a fallback** ("Add your own" at the bottom of the catalog). **Not decided yet.**
3. **Back safety for custom equipment.** If B is in, decide whether custom exercises get a warning, a "back-friendly?" toggle, or nothing.
4. **Recovery machines are separate.** The sauna, RedZone, HydroMassage and PolarWave are handled by `FORGE_RECOVERY.md`, not by this feature.

## Open questions (to settle before building)

- **Catalog, custom, or both?** (See 2.)
- **EGYM and existing ids:** do the EGYM stations reuse the current Gym alternative ids (`machine-press`, `cable-row`, `lat-pulldown`, `machine-shoulder-press`, `leg-press`, `leg-curl`), so history carries over, or get their own?
- **Barbells:** which barbell lifts, if any, are allowed given the back rules?
- **Is the equipment list per place?** For example, "YMCA" vs. "Home". Or does added equipment just widen the existing **Gym** setup? Per-place lists would fit if he ever trains at more than one gym or travels. Widening Gym is simpler.
- **Does added equipment replace the hand-picked Gym alternatives, or add to them?** If it adds to them, the ⇄ sheet could get long mid-workout. Maybe show the curated ones first and "More from your equipment…" below.
- **Where does the + live?** Likely a new "My Equipment" screen under More (or Settings), and maybe a shortcut from the ⇄ sheet ("Don't see it? Add equipment").
- **Ruling things out.** Can he hide an exercise or machine he doesn't like or that bothers his back, so it never shows as a swap?
- **Doses.** Added exercises probably take the slot's sets, reps, rest and tempo, as main and accessory alternatives do now. Core and timed holds carry their own targets today, so catalog core items would need theirs.
- **Videos.** Catalog items could reuse the "+ Add video" slots, as the newer moves do.

## Rough shape (tentative, depends on the answers)

1. **Data.** An equipment catalog: equipment → exercises, each with `ex` id, name, cue, `EX_INFO`, `MUSCLE_MAP` group, movement tag, back-safe flag, and `BW_EXERCISES` / timed where relevant. Tag every existing plan slot with its movement.
2. **My Equipment screen.** The list of equipment he has, a + button to add from the catalog (search), and "Add your own" if B is in. Stored in a new key (for example `myEquipment`), synced through `pushPrefToSupabase` and included in backups. No existing keys renamed.
3. **Swaps.** The ⇄ sheet adds exercises from his equipment whose movement matches the slot (and that are back-safe, or flagged if not), on top of or below the curated list. Everything about remembering swaps and per-workout history stays as it is today.
4. **Tests and docs**, as usual: new tests continuing the numbering in `tests/swaps-timers.js`, and a section in `full-body-plan.md`.
