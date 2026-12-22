# FORGE — Equipment library and swaps (tentative plan)

**Status: draft, not ready to build.** This captures the idea and the discussion so far (Dec 2026, while planning `FORGE_RECOVERY.md`). Before building, finish the open questions below, then turn this into a handoff doc in the usual format (one item per PR, tick boxes), like `FORGE_RECOVERY.md`.

**Next step:** settle the open questions below. The equipment side is done (Dec 2026): the LeClaire YMCA inventory is `docs/YMCA_EQUIPMENT.md` (a few small items left on its *To confirm on a visit* list), and `docs/EQUIPMENT_CATALOG.md` lists every exercise each piece of equipment supports, with its muscles, FORGE `MUSCLE_MAP` group, movement tag and back notes. That catalog is the seed for the built-in catalog (option A below).

## The idea (in Evan's words, summarized)

- The new YMCA has pretty much any gym equipment he'd need. The swaps were written when he didn't know what equipment he'd have, so they only cover a few machines.
- Open swaps up to "pretty much any equipment imaginable". He can always rule things out.
- A place in the app to **add equipment, with a + button**. When he adds a piece of equipment, and the muscle group it works matches an exercise in the plan, it **pops up as a swap option** for that exercise.
- **Nothing ruled out.** The equipment list is an inventory of everything available, not a filtered list. (Dec 2026, after the YMCA list.)
- **For building his own plans later.** The catalog is also a place in the app to see exactly what equipment the YMCA has, so future plans can be built from it, not only a source of swaps.

## What the YMCA has

The full inventory lives in `docs/YMCA_EQUIPMENT.md`: everything at the LeClaire YMCA, with what's seen, announced or still to confirm. Nothing in it is ruled out.

## How swaps work today (for whoever builds this)

- Three fixed equipment setups, picked per workout: **Home**, **Home + KB**, **Gym** (`SETUPS`, `plan.setups`, locked per workout by `lockWorkoutSetup`).
- Each exercise slot has a hand-picked list of alternatives (`ALTS` in the Full Body plan block), each tagged with the setups it fits (`ALL`, `HK`, `G`, `KG`). The ⇄ sheet shows only the alternatives for the workout's setup.
- Swaps are remembered per setup (`swap:full-body:<setup>:<day>:<slotEx>`), and each workout records what was actually done (`wswap:…`), so history never changes. Spec: `docs/superpowers/specs/2026-12-03-lift-swaps-and-hold-timers-design.md`.
- Every alternative has its own `ex` id (own history and weight suggestions), `EX_INFO` cues, a `MUSCLE_MAP` group and, where weight doesn't apply, a `BW_EXERCISES` entry.
- The current lists were chosen to be **back-friendly**: no conventional deadlifts, no swings, no unsupported standing overhead press, no unsupported bent-over rows as defaults (see *Lower-back care* in `full-body-plan.md`).

## Things raised so far

1. **Matching by muscle group alone is too loose.** A squat slot and a leg extension are both "Quads", but they're very different movements. The current swaps are matched by movement *and* checked for the back. The new feature probably needs a movement tag as well as the muscle group, e.g. squat, hinge, lunge, horizontal push, incline push, vertical push, horizontal pull, vertical pull, fly, curl, triceps, lateral raise, rear delt, hip thrust, hamstring curl, hip flexor, hip abduction, core. Then a slot only offers equipment exercises with the same movement.
2. **Where the exercises for added equipment come from.** Two ways were sketched:
   - **A. Built-in catalog.** Search a list of common gym equipment and toggle on what the gym has. Each item already has its exercise(s), cues, muscle group and movement tag. Quick to add, with cues ready, but it's a big list to write up front. It can be seeded from `docs/YMCA_EQUIPMENT.md`.
   - **B. Add your own.** Type the machine, the exercise, the muscle group (and movement) and a cue. Handles anything, but you write the cues yourself.
   - Recommendation so far: **A, with B as a fallback** ("Add your own" at the bottom of the catalog). **Not decided yet.**
3. **Nothing is ruled out of the inventory** (Evan, Dec 2026). Everything the gym has is listed. Whether the swap sheet shows any back notes on top of that is a separate, later choice.
4. **Back care: visible with notes, gated for defaults** (decided Dec 2026). The hip strength phase cut back pain a lot, which points to the hips more than the lower back, though it hasn't been ruled out and the pain isn't gone. Back care shouldn't keep useful machines out. So:
   - **Nothing is hidden.** Every machine and exercise shows in the inventory and as a swap option.
   - **Hinge and back-extension moves carry a short note** on the swap sheet (for example "Back-bend gate: pain 0–1 for 4 weeks" or "ribs down, don't arch past straight"). This covers the Glute Builder deadlift machine and hip extensions, the 45° back extension and the pin-stack Back Extension.
   - **They become plan defaults only after the gate** the KB swing and squat clean already use: back-bend pain at 0–1 for 4 weeks. Before that, Evan can swap them in by choice.
   - **The rule follows the symptom, not the diagnosis:** pain shows with arching, so arching under load is what the notes and the gate are about. Hip-focused versions (45° extension with the upper back slightly rounded, glutes squeezed, stopping at a straight line) suit that better than a flat ban.
   - **Cheap safeguards stay:** seated, supported shoulder press; the ribs-down cue; stop any exercise that causes back discomfort.
   - **Update (Dec 2026): Evan now wants to strengthen his lower back and is open to back extensions.** So back extensions (45° bench, pin-stack Back Extension, EGYM back extension, Glute Builder hip extensions) are wanted, not just tolerated. They still start light and controlled (neutral spine, no arching past straight) and progress from there; whether they need the back-bend gate before becoming a plan default is for the next plan change.
   - This replaces the flat bans for the new equipment. The current plan's *Lower-back care* section and the hip phase's "no back extensions" stay as they are until a plan change says otherwise.
5. **Recovery machines are separate.** The sauna, RedZone, HydroMassage and PolarWave are handled by `FORGE_RECOVERY.md`, not by this feature.

## Open questions (to settle before building)

- **Catalog, custom, or both?** (See 2.)
- **EGYM and existing ids:** do the EGYM stations reuse the current Gym alternative ids (`machine-press`, `cable-row`, `lat-pulldown`, `machine-shoulder-press`, `leg-press`, `leg-curl`), so history carries over, or get their own?
- **Is the equipment list per place?** For example, "YMCA" vs. "Home". Or does added equipment just widen the existing **Gym** setup? Per-place lists would fit if he ever trains at more than one gym or travels. Widening Gym is simpler.
- **Does added equipment replace the hand-picked Gym alternatives, or add to them?** If it adds to them, the ⇄ sheet could get long mid-workout. Maybe show the curated ones first and "More from your equipment…" below.
- **Where does the + live?** Likely a new "My Equipment" screen under More (or Settings), and maybe a shortcut from the ⇄ sheet ("Don't see it? Add equipment").
- **Ruling things out.** Can he hide an exercise or machine he doesn't like or that bothers his back, so it never shows as a swap?
- **Doses.** Added exercises probably take the slot's sets, reps, rest and tempo, as main and accessory alternatives do now. Core and timed holds carry their own targets today, so catalog core items would need theirs.
- **Videos.** Catalog items could reuse the "+ Add video" slots, as the newer moves do.

## Rough shape (tentative, depends on the answers)

1. **Data.** An equipment catalog seeded from `docs/YMCA_EQUIPMENT.md`: equipment → exercises, each with `ex` id, name, cue, `EX_INFO`, `MUSCLE_MAP` group, movement tag, and `BW_EXERCISES` / timed where relevant. Tag every existing plan slot with its movement.
2. **My Equipment screen** (the inventory in the app: browse everything the YMCA has, by area and muscle group, as a reference for building plans). The list of equipment he has, a + button to add from the catalog (search), and "Add your own" if B is in. Stored in a new key (for example `myEquipment`), synced through `pushPrefToSupabase` and included in backups. No existing keys renamed.
3. **Swaps.** The ⇄ sheet adds exercises from his equipment whose movement matches the slot, on top of or below the curated list. Everything about remembering swaps and per-workout history stays as it is today.
4. **Tests and docs**, as usual: new tests continuing the numbering in `tests/swaps-timers.js`, and a section in `full-body-plan.md`.
