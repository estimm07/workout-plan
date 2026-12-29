# Full Body 3x/Week — 8-Week Plan (approved spec)

Status: **built into the app** as the `full-body` plan in `index.html`. This file remains the source of truth for its content.

Based on our earlier Full Body draft merged with a reel by @darrenliufitness ("Busy job? Kids? No problem"):
3 full-body days, 2–3 working sets of 5–15 reps, add a little weight each week, finish with core, about 45–50 minutes at Medium length.

## Schedule

| Mon | Tue | Wed | Thu | Fri | Sat | Sun |
|---|---|---|---|---|---|---|
| **Full Body A** | Active recovery + incline walk | **Full Body B** | Active recovery + incline walk | **Full Body C** | Optional | Full rest |

The 10-minute incline-walk finisher moves to Tue/Thu so training days stay under 50 minutes.
Active recovery: 20–25 min walk at 3–5% grade, or 15 min mobility. The daily 30–60 min walks with
the dogs and family already cover easy cardio; make one or two a week brisk or hilly.

## Phases

| Weeks | Phase | Main lifts (first 3 slots of each day) | Accessories | Effort |
|---|---|---|---|---|
| 1–3 | Foundation | 2 × 12–15 | 2 × 12–15 | RPE 7, form first |
| 4–6 | Build | 3 × 8–12 | 3 × 10–12 | RPE 8 |
| 7–8 | Strength | 3 × 5–8, rest 2 min | 3 × 10–12 | RPE 8–9 |

Progression: double progression. Hit the top of the rep range on every set, then add weight
(5 lb with dumbbells; smaller jumps where equipment allows, as in the reel's "at least 1 lb a week").

**When a set is added** (week 4, or going from a shorter length to a longer one), the weight stays the same the
first time a lift gets that many sets; the extra set is the step up. After that the rule above applies, going by
the sets that workout asked for: both sets at the top on a 2-set day earns +5 lb.

## Workout length (chosen per workout)

From `docs/superpowers/specs/2026-12-22-shorter-workouts-design.md`. The Phases table is **Full**. Evan usually has
about an hour, so **Medium is the default** (then whatever was used last). It can be changed mid-workout.

| Length | Main lifts (first 3 slots) | Accessories and core | Ending |
|---|---|---|---|
| Full | 3 sets | 3 sets | Whole cool-down, then the recovery room |
| **Medium** | 3 sets | 2 sets | Short cool-down |
| Short | 2 sets | 2 sets | Short cool-down |

- Weeks 1–3 are 2 sets anyway, so only Full and Medium are offered and they differ only in the ending.
- **Skip last set** (last round on a superset) drops one more for that workout, down to one set.
- **Short cool-down (about 3 min):** Figure-4 and Doorway Chest Stretch. The rest, and at the Y the recovery
  room, sit under *If you have time*.
- **Rest between exercises:** 90 s to or from a main lift, 60 s between accessories and core.
  In weeks 7–8 the 2 minutes are between sets of a main lift; the rest before the next exercise stays 90 s.
- The warm-up is never shortened: the hip work before squatting is what eases the back.

**Lifting days cover the daily routines.** Finishing a workout with at least one set logged marks Daily Hips and
Daily Posture done, with or without the cool-down (Evan, 2026-12-26). The stretches in the warm-up and cool-down are
still worth doing: they are the hip and chest work that day. The other four days do Daily Hips and Daily Posture
(about 19 min). It goes by the workout done, not the weekday. If the last Posture Check
flagged the head test, add 10 chin tucks on lifting days. If a two-week recheck gets worse, put the dropped
stretches back into lifting days.

## Equipment setups (chosen per workout)

Each slot has a version per setup. The setup is picked on the Start Workout screen for that
workout (default: the last one used) and recorded with the workout.

- **Home** — dumbbells, adjustable bench, pull-up bar, bands. Our merged version.
- **Home + KB** — same, with kettlebell versions where listed.
- **Gym** — the reel's exact exercises. Gym means the LeClaire YMCA (see *Swaps at the Y*). From
  week 4, three Gym versions follow what the Y has (shown as "weeks 1–3 / weeks 4–8" below, from
  `FORGE_GYM_AT_THE_Y.md`); weeks 1–3 keep what they showed, so past workouts and their history stay.

Different movements keep separate PR histories (e.g. Hack Squat vs Goblet Squat).
Same-movement swaps share one history (e.g. DB Row and KB Row).

### Day A

| Slot | Home | Home + KB | Gym (reel) |
|---|---|---|---|
| Squat | Goblet Squat, heels raised | KB Goblet Squat | Weeks 1–3: Hack Squat / weeks 4–8: Precor Squat Machine |
| Push | Incline DB Press | Incline DB Press | Incline DB Press |
| Pull | Chest-Supported DB Row | Chest-Supported DB Row | Machine Row |
| Glutes | DB Hip Thrust | DB Hip Thrust | Weeks 1–3: DB Hip Thrust (not in reel; kept for glutes) / weeks 4–8: Hip Thrust Elite |
| Shoulders | Lateral Raise | Lateral Raise | Lateral Raise |
| Hip flexors (accessory) | Banded Psoas March | Banded Psoas March | Hanging Knee Raise |
| Core finisher | Pallof Press (band) | Pallof Press (band) | Pallof Press (cable or band) |
| Core finisher 2 | Plank (forearm) | Plank (forearm) | Plank (forearm) |

### Day B

| Slot | Home | Home + KB | Gym (reel) |
|---|---|---|---|
| Hinge | Light DB RDL | KB Deadlift | Romanian Deadlift |
| Push | Seated DB Shoulder Press | Seated DB Shoulder Press | Shoulder Press |
| Pull | Pull-Ups (band-assisted if needed) | Pull-Ups | Lat Pulldown / Pull-Up |
| Legs | Walking Lunges (DB) | Walking Lunges (KB) | Walking Lunges |
| Arms | Overhead DB Tricep Extension | Overhead DB Tricep Extension | Tricep Extensions |
| Chest (accessory) | Flat DB Bench Press | Flat DB Bench Press | Flat DB Bench Press |
| Core finisher | Dead Bug | Dead Bug | Dead Bug |
| Core finisher 2 | Side Plank | Side Plank | Side Plank |

### Day C

| Slot | Home | Home + KB | Gym (reel) |
|---|---|---|---|
| Single leg | Bulgarian Split Squat | Bulgarian Split Squat | DB Split Squat (a dumbbell in each hand) |
| Push | DB Chest Fly (bench) | DB Chest Fly | Chest Fly |
| Pull | One-Arm DB Row | KB Row | Chest-Supported Row |
| Arms | Incline DB Curl | Incline DB Curl | Incline Bicep Curls |
| Rear delts | Band Reverse Fly | Band Reverse Fly | Reverse Pec Deck |
| Hamstrings (accessory) | Slider Leg Curl | Slider Leg Curl | Lying Leg Curl |
| Hip stability (accessory) | Side-Lying Hip Abduction | Side-Lying Hip Abduction | Side-Lying Hip Abduction |
| Core finisher | Suitcase Carry (DB) | Suitcase Carry (KB) | Suitcase Carry |
| Core finisher 2 | Bird Dog | Bird Dog | Weeks 1–3: Bird Dog / weeks 4–8: 45° Back Extension (`2 × 10` → `2 × 10` → `3 × 10`, both sides at once) |

Carries are measured in feet: the Suitcase Carry is `2 × 100 ft/side` → `3 × 100 ft/side` → `3 × 130 ft/side`
(100 ft is about 40 steps). One set is both sides.

## Swaps

Every slot (6–7 lifts + 2 core per day) has 2–4 alternatives, matched to the movement and kept
back-friendly. Tap ⇄ next to the exercise in the plan view or during a workout to swap. A swap is
remembered per equipment setup (Home / Home + KB / Gym) until you swap back, and each workout records
the swap it used, so past workouts keep showing what was done. Alternatives keep their own history.
The full list is in `docs/superpowers/specs/2026-12-03-lift-swaps-and-hold-timers-design.md`.

### Swaps at the Y

From `FORGE_YMCA_CATALOG.md`. With the Gym setup, the ⇄ sheet also offers what the Y's equipment can do
for the same movement. Home and Home + KB are unchanged.

- **Top of the sheet:** the usual swaps, plus anything from the Y you've logged in that slot, plus the
  current swap. Gym swaps use the Y's machine names.
- **More at the Y (n):** closed until tapped. Every other match, grouped by equipment area, and all
  your own exercises whatever their movement.
- **The Y screen** (More → The Y): the whole catalog by area and machine, with a search box and a muscle-group filter.
- **Search:** the swap sheet at the Y has a search box too. It finds any exercise at the Y:
  ones that fit the slot first, then *Other kinds of exercise* (a leg curl in place of lunges, say), which
  get `2 × 12–15` → `3 × 10–12`. Name, machine, area or muscle, in any order (see `FORGE_SEARCH.md`).
- **Hide from swaps:** a switch on each exercise. It keeps it out of *More at the Y*; if it's the current
  swap, it stays the swap.
- **Add your own:** name, equipment, muscle group, movement, cue, weightless or not. You can edit or
  delete yours. Deleting one keeps the sets you logged with it.
- **Back notes:** hinge and back-extension exercises show a short note under the cue. Nothing is hidden for
  your back, and the plan's defaults don't change.

### Hip slots (from `FORGE_HIP_STRENGTH.md`, item 2)

Neither slot is part of a superset. Both count under the **Hips** muscle group.

**Day A — Hip flexors** (after Lateral Raise): `2 × 8/side` → `3 × 8/side` → `3 × 10/side`.

| Exercise | Setups | Cue |
|---|---|---|
| **Banded Psoas March** (default) | Home, Home + KB; swap on Gym | On your back, band around both feet, knees and hips at 90°. Low back flat. Drive one knee toward the chest against the band, hold 2 s, return slowly. |
| **Hanging Knee Raise** (default) | Gym; swap on Home (pull-up bar) | Hang from the bar, no swinging. Drive both knees to hip height or higher, hold 1 s, lower over 3 s. Don't arch to start the rep. Both legs at once: `2 × 8` → `3 × 8` → `3 × 10`. |
| Standing Banded Knee Drive (swap) | All | Band anchored low behind you, stand tall, drive the knee to hip height, hold 2 s. |
| Seated Hip Flexor Lift-Off (swap) | All | Shares history with the Daily Hips move. |

The march and the knee raise are different movements, so each keeps its own history.

**Day C — Hip stability** (after Slider Leg Curl): `2 × 12/side` → `3 × 12/side` → `3 × 15/side`.

| Exercise | Setups | Cue |
|---|---|---|
| **Side-Lying Hip Abduction** (default) | All | Lie on your side, hips stacked, bottom knee bent. Lift the top leg slightly behind you, toes pointing forward, without rolling the hips back. 2 s up, 2 s down. |
| Copenhagen Side Plank, short lever (swap) | All | Top knee on the bench, hold. `2 × 15 sec/side` → `3 × 20` → `3 × 25`, with the per-side hold timer. |
| Banded Clamshell (swap) | All | Same id and history as the existing clamshell. |
| Banded Lateral Walks (swap) | All | The lifting version, logged as steps each way; separate from the warm-up walk. |

## Every training day

- Warm-up (~6 min): couch stretch, 90/90 switches, banded lateral walks, then glute bridges,
  band pull-aparts, bodyweight box squats. See *Hip mobility* below.
- Main work: the lifts above (Day A 6, Day B 6, Day C 7, including the hip slots on A and C).
  Three pairs are supersets in workout mode: incline press + chest-supported row (A), shoulder press +
  pull-ups (B), DB fly + one-arm row (C). Each pair is one card in workout mode, laid out by round (set 1 of
  each, then set 2 of each) with 30 seconds to change over between A and B and one full rest after each round, the longer of the two rests. Pairs follow the slot, so a swapped
  lift keeps its partner.
- Core finisher (8–10 min): the day's two core slots. Plank 2×30 s → 3×45 s; side plank 2×20 s/side →
  3×30 s/side; bird dog 2×6/side → 3×8/side (5 s holds).
  In workout mode every timed hold has a per-set timer (left → 5 s switch → right for per-side holds;
  ranges use the top number). Finishing checks the set off and starts rest; seconds held are logged.
- Optional: pre-workout heating pad / foam roller, post-workout foam roller (and ice if the back is irritated).

## Hip mobility (from the Nov 2026 hip vs. back self-check)

Results: tight hip flexors and front thighs on both sides (Thomas test, prone knee bend), right hip
stiffer (figure-4 stays high, very limited internal rotation, straight leg raise under 70°). Glutes fire
fine and there are no nerve signs. Back pain shows up with arching, long standing, long sitting and
mornings; bending forward is pain-free. After ~7 min of hip stretching, back-bend pain went 3 → 1 and
the right figure-4 went from 2 to about 1.5 hand-widths. Conclusion: the hips are the main driver.

**Training-day warm-up** (~6 min; workout mode has a timer per stretch and video links):

| Move | Dose |
|---|---|
| Couch stretch | 45 s per side + 1 extra 45 s on the right |
| 90/90 hip switches | 10 reps |
| Banded lateral walks | 2 × 10 steps each way |
| Glute bridges | 10 reps |
| Band pull-aparts | 15 reps |
| Bodyweight box squats | 10 reps |

**Training-day cool-down** (~6 min of hip stretches, ~2 min of upper-body stretches, then foam
rolling and Child's Pose; every stretch has a timer). The days are all full body and every one presses,
so the cool-down stays shared and the chest and lats get a stretch too. Only the four hip stretches
count toward Daily Hips:

| Move | Dose |
|---|---|
| Couch stretch, round 2 | 45 s per side |
| Figure-4 stretch | 45 s per side + 45 s extra on the right |
| 90/90 hold, right | 30 s |
| Lying band hamstring stretch | 30 s per side + 30 s extra on the right |
| Doorway chest stretch | 30 s per side (forearm on the door frame, elbow at shoulder height, step through; ribs down) |
| Bench lat stretch | 30 s (kneel facing the bench, elbows on it, hands together, sit the hips back) |

**Daily Hips** (nine moves, ~13 min, other days, ideally in the morning): windshield wipers 15 reps,
couch stretch (2 × 45 s per side + 45 s right), figure-4 (45 s per side + 45 s right), 90/90 hold with
the right leg in front (30 s), 90/90 hold with the right leg back (45 s, right hip internal rotation),
lying band hamstring stretch (30 s per side + 30 s right), 10 glute bridges, then a strength finish for
the range the stretches opened:

| Move | Dose | Cue |
|---|---|---|
| Seated hip flexor lift-off | 2 × 5/side, 2 s hold at the top | Sit tall, legs straight, hands beside the hips. Lift one straight leg up and over a low object (water bottle), set it down on the far side, bring it back. Don't lean back. Easier: lower object, bent knee, hands on the floor, less range. |
| 90/90 lift-offs | 2 × 5/side + 5 extra on the right | In 90/90, sit tall and lift the back knee (internal-rotation side) off the floor, hold 2 s, lower slowly. Hands on the floor are fine. Easier: small lifts, or slide the foot instead. |

The lift-off is hard because the hip flexors are weakest near the top of their range (above 90°);
struggling is expected. Both are rep-based (tick when done); their video slots are left for the user.
Daily Hips lives behind a card at the top of the Workouts tab, with a daily streak; the full session
needs all nine moves. On a lifting day a finished workout counts instead (see *Workout length*), since
lifting days already have strength work. Days completed before the strength finish was added stay complete.

**Hip Phase 2** (from `FORGE_HIP_STRENGTH.md`, item 3): once the hips have opened up, Daily Hips shifts
from mostly stretching to mostly strength. Same nine moves in the same order, new doses:

| Move | Phase 1 | Phase 2 |
|---|---|---|
| Windshield wipers | 15 reps | 15 reps |
| Couch stretch | 2 × 45 s/side + 45 s R | 1 × 45 s/side + 45 s R |
| Figure-4 | 45 s/side + 45 s R | unchanged (right hip is still the stiff side) |
| 90/90 hold, right in front | 30 s | 30 s |
| 90/90 hold, right back | 45 s | 30 s |
| Lying band hamstring stretch | 30 s/side + 30 s R | unchanged |
| Glute bridges | 10 reps | Single-leg glute bridge, 2 × 8/side |
| Seated hip flexor lift-off | 2 × 5/side, 2 s hold | 3 × 6/side, 3 s hold |
| 90/90 lift-offs | 2 × 5/side + 5 R | 3 × 6/side + 5 R |

- **Gate:** the Daily Hips page shows "Ready for Phase 2" when the last two rechecks after the baseline both
  have back-bend pain ≤ 1. Switching is a tap plus a confirm; the app never switches on its own.
- **Going back:** if a recheck done in Phase 2 has back-bend pain ≥ 2, the page suggests returning to
  Phase 1. "Back to Phase 1" is always on the page in Phase 2.
- Stored as the `hipsPhase` preference (`1` default, `2`), synced like the other preferences. Each day keeps the
  phase it was done at (`p` on `hips:YYYY-MM-DD`; days from before have none and count as Phase 1), so
  past days show the doses they were done at. Switching moves today along unless today is already done.
  Each recheck also stores the phase it was taken in.
- The Daily Hips card shows the phase and length: "Daily Hips · Phase 2 · 12 min".

**Morning reset** (2 min, on the Daily Hips page): windshield wipers plus one couch stretch round per
side (45 s each). Finishing both counts as that day's Daily Hips and keeps the streak.

**Hip Hook (optional)**: turn on "I have a Hip Hook" at the bottom of the Daily Hips page. It then
appears as an optional first move in Daily Hips and in the training-day hip cool-down, with a timer:
psoas 90 s, iliacus 60 s, switch sides, psoas 90 s, iliacus 60 s, then 30 s extra on the right. All three
durations are editable (hold until the pressure eases). The info sheet has the placement and safety
steps and a slot for the placement video link. It never blocks finishing Daily Hips or the streak.

**Recheck every 2 weeks** (before stretching): standing back-bend pain (0–10) and right figure-4
hand-widths from knee to floor, and morning stiffness on waking (0–10, charted). Baseline
2026-11-29: 3 and 2 (no stiffness recorded).

Built-in videos: 90/90 Hip Switches https://youtu.be/HUZimFZJZWU · Windshield Wipers
https://youtu.be/Fp10ZKML8WM. Couch stretch and figure-4 videos are added by the user in the app.

## Upper body and posture (from `FORGE_UPPER_POSTURE.md`)

**Cool-down additions** (item 1): every session presses (incline press, flat bench, fly), so the shared
training-day cool-down adds a Doorway Chest Stretch (30 s per side) and a Bench Lat Stretch (30 s)
after the four hip stretches, about 2 minutes. Both have timers. They are not hip moves, and stretches never count in the volume-by-muscle
chart.

**Posture Check** (item 2): a 3-minute self-test at home, instead of assuming the shoulders are
slumped. Each test has its own card and info sheet; gaps are measured in finger-widths.

| Test | How | Flags when |
|---|---|---|
| Wall head test | Heels, butt and upper back on the wall, chin level. Does the back of the head touch? | Gap of 2+ fingers |
| Lying shoulder test | On your back, knees bent, arms relaxed. Gap from the back of each shoulder to the floor (easiest with a helper). | 2+ fingers on either side, or one side 2+ fingers higher |
| Wall angel | Back on the wall, low back flat, arms "W" to "Y". Do the wrists and elbows stay on the wall? | Partial or fail |
| Hands at your sides | Standing relaxed, do the knuckles face forward? | Yes |

0–1 flags: "Looks fine", the cool-down stretches are enough, and Daily Posture is set to Maintenance.
2+ flags: "Worth working on", and Daily Posture is set to Daily. The result always lists which tests
flagged. There is no fixed baseline: the first saved check is the baseline. Recheck every 14 days
(due 14 days after the newest check). The history table and chart show the total flags, the head gap
and the worse shoulder gap. A frequency set by hand is kept: the next check asks before changing it.
The check is behind a Daily Posture card under the Daily Hips card. These are home checks, not a
diagnosis: arm numbness or tingling, or shoulder or neck pain that doesn't settle, is for a physical
therapist.

**Daily Posture routine** (item 3, about 6 min), on the same page as the check:

| Move | Dose |
|---|---|
| Foam roller thoracic extension | 60 s (timer: 30 s, then one spot higher for 30 s) |
| Open books | 8 per side |
| Chin tucks | 10 reps, 3 s hold |
| Wall slides | 10 reps |
| Prone Y-T raises | 2 × 8 each |
| Band face pulls | 15 reps |
| Doorway chest stretch | 30 s per side (timer) |

Rep moves are ticked by hand; the timed ones tick themselves. The day is done when all seven are ticked.
**Daily** (2+ flags): every day; on lifting days a finished workout covers it (see *Workout length*); the
cool-down's doorway chest stretch also ticks its move. **Maintenance** (0–1 flags): Tue, Thu and Sat, the non-training days; on other days the card says
"Not scheduled today" and the routine still opens. The streak counts scheduled days only, so an
unscheduled day never breaks it. The frequency can be changed by hand on the page; the next check then
asks before changing it again. Every move's info sheet carries the safety note: effort and a stretch,
never pinching; stop for arm or hand tingling or numbness, or sharp neck or shoulder pain.

## Lower-back care

- Cue *ribs down, squeeze glutes* on hip thrusts, lunges, split squats, presses and carries.
- One hinge a week (Day B): light and form-focused in weeks 1–3, normal progression from week 4;
  stop at mid-shin, neutral spine.
- Stretches (including the Body Map, `FORGE_BODY_MAP.md`): nothing arches the low back past straight, and no
  standing toe touches.
- No conventional deadlifts. Kettlebell swings and squat cleans come back once back-bend pain has
  stayed at 0–1 for 4 weeks.
- Shoulder press seated with back support.
- Stop any exercise that causes back discomfort; swap to the Home version or skip the set.
- **Precor Squat Machine** (Day A Gym, weeks 4–8): the shoulder pads load the spine. Stop before the low back
  rounds, ribs down at the top, no leaning back. If the back complains, swap to the Leg Press.
- **45° Back Extension** (Day C Gym, weeks 4–8): body weight to start, arms crossed on the chest. Hips on
  the pad, lower slowly, rise until the body is straight, never past (no arching at the top). If it causes
  back discomfort, stop and swap to Bird Dog (it stays a swap in that slot). The back-bend gate (pain 0–1
  for 4 weeks before a back extension becomes a default) is waived by Evan's choice to strengthen his
  lower back (Dec 22 2026).

## Recovery room (from `FORGE_RECOVERY.md`)

The gym has a recovery room. These machines are optional and never count toward finishing a workout.

**After a Gym workout, after the cool-down.** In workout mode they show only when the workout is set to
Gym. The plan view lists them on Days A, B and C.

| Machine | Time | Notes |
|---|---|---|
| HydroMassage Bed | 10–15 min | Face-up, clothed. Low to medium pressure on the lower back. Do this before any heat. |
| Sauna | 10–15 min | Water before and after. Lower bench and 5–10 min the first few times. |
| RedZone Infrared Sauna | 15–20 min (or the unit's preset) | Runs cooler, so the session is longer. |

One heat option per visit: the sauna or the RedZone, not both. Each machine has a tick box, a timer and
a *When & how* sheet with when to use it, how, when to skip it and when to stop.

**Walk and rest days only (Tue, Thu, Sat, Sun):** the **PolarWave Cold Plunge**, 3–5 min (2–3 min the first
few times). Never after a workout and not within about 6 hours after lifting: cold right after training
can cut into the muscle and strength you build from it. It's a block on each rest day in the plan view,
with a tick box, a timer and its sheet. It doesn't change the rest day's own "Mark Day Complete".

## Next plan ideas

Kept out of the current plan (from `FORGE_GYM_AT_THE_Y.md`); for the next 8-week plan:

- Leg extensions
- Calf raises
- Dips
- A Y-specific main lift (a machine or barbell lift the Y has, in place of a dumbbell main lift)

## Build notes for the app

- Use the row-based plan format (`finalizeRowPlan`) in `index.html`; reuse existing exercise ids where
  the movement matches the current plan (e.g. `bench-press`, `hip-thrust`, `rdl`, `bss`, `pullups`,
  `shoulder-press`, `chest-row`, `lat-raise`, `dead-bug`, `goblet-squat`) so PRs carry over.
- Generalize the existing kettlebell `kb`/`kbWeeks` row fields into per-setup versions
  (`home`, `kb`, `gym`), each with its own `ex` id when it is a different movement.
- Add a Home / Home + KB / Gym picker to Start Workout; store the choice per workout
  (e.g. a preference key per week and day) and show it in the workout log.
- `extraSets` and per-phase `targets` follow the Phases table above (2 sets in weeks 1–3, 3 after); the workout's
  length and skips then cut that count (`setsFor`).
- Add form cues (`EX_INFO`) and muscle groups (`MUSCLE_MAP`) for every new exercise.
