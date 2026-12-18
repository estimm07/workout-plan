# FORGE App Review and Claude Code Handoff

Dec 7, 2026 · @Evan Stimmel

## Verdict

FORGE is a strong, genuinely personal training app. The plan design, back-safety logic and swap system are better than most paid apps. The weak spots are in the moment of training: logging a set takes too many taps, the rest timer is unreliable on iPhone, and weight suggestions don't follow the plan's own progression rule.

Fix these three first:

1. **One-tap set logging.** Prefilled weight and reps, a number keypad, and RPE moved out of the way.
2. **A rest timer you can trust.** A sound at zero, correct time after the screen locks, and the screen kept awake.
3. **Suggestions that follow double progression.** Add weight only when every set hit the top of the rep range, using RPE as a brake.

Scope: reviewed from the code on `main` at commit `8291cfd` (lift swaps and hold timers). Not tested on a device. The repo's swap and timer tests all pass and the script has no syntax errors.

## What's working

Keep these as they are. They are the reason FORGE beats a generic tracker for you.

- **Back care is built into the plan, not bolted on.** The Nov hip self-check drives the warm-up, Daily Hips covers off days, and a recheck every 2 weeks measures whether it's working.
- **Equipment setups and swaps.** Home, Home + KB and Gym versions of every slot, with separate histories for different movements. Few apps handle this well.
- **Guided timers.** Hip stretches and timed holds run left, switch, right, with beeps and auto-logging.
- **Data safety.** Local-first storage, Supabase sync and a JSON backup export.
- **Plan timeline.** Switching plans keeps old history readable, and exercise ids carry PRs across plans.
- **Tests for the newest feature.** `tests/swaps-timers.js` covers swaps and hold timers.

## Workout mode

Workout mode is where you're sweaty, mid-set and tapping one-handed, so friction here costs the most. Seven issues, most important first:

| Issue | What happens now | Why it matters |
| --- | --- | --- |
| Blank inputs every set | Reps and weight start empty on every set. A Full Body day can mean about 30 entries. | Slow, and a set ticked with no weight is ignored by PRs and suggestions. |
| No number keypad | Set inputs have no `inputmode`, so iPhone shows the full keyboard's number row. | Small keys, easy mistypes with sweaty hands. |
| RPE popup after every set | A full-screen card appears after each tick. Rest only starts once you answer or skip it. | About 15 interruptions a workout; ignore it and your rest never starts. |
| Silent rest timer | At zero it only calls `navigator.vibrate`, which iPhone Safari doesn't support. No sound plays. | You miss the end of rest unless you're watching the screen. |
| Rest timer drifts | It subtracts 1 each second instead of tracking an end time. There's no screen wake lock. | Lock the phone or switch apps and the countdown pauses or goes wrong. |
| Small tap targets and text | Warm-up checks are 28 px, timer START buttons use 9 px text, Finish uses 10 px. The weight suggestion is 11 px. | Apple's minimum target is 44 pt. The most useful line on screen is the hardest to read. |
| One-tap Finish | Finish in the top bar ends the workout immediately, with no confirm. | An accidental tap closes the session and records the wrong duration. |

One smaller gap: no rest timer runs between exercises. The timer only starts if another set of the same exercise follows.

## Tracking and data

The app collects good data but doesn't use it fully. The weight suggestion is the biggest gap, because it contradicts the plan's own progression rule.

**Weight suggestions** (`getSuggestedWeight`):

- They say "+5 lbs" whenever every set was ticked, even if your reps fell short. The plan says to add weight only after hitting the top of the rep range on every set.
- They average the weights across sets, so one heavier set moves the target.
- They only check the same day last week. Miss a week and you get no suggestion.
- They ignore the RPE you log.
- They don't account for phase changes. At week 7 the range drops from 8–12 to 5–8 reps, which usually means a bigger jump.
- They keep suggesting +5 past your 55 lb dumbbells.

**PRs** count only the heaviest weight ever lifted. With 5 lb jumps and a 55 lb ceiling, getting more reps at the same weight never counts. Weeks of real progress go unrecorded.

**RPE** is logged on every set but only shown in the Log tab. It should feed the suggestions.

**Progress views** cover volume, PRs, muscles, body weight and the log. There's no single-exercise history, the view lifters check most ("what did I do on incline press over 8 weeks?").

**Notes:** there's nowhere to write "left knee cranky" or "used the 50s, gym was busy".

## Program review

The Full Body plan is safe and well matched to a busy schedule. For a goal ranked "build muscle" first, though, chest and hamstring volume is low. The 55 lb dumbbells will cap the leg lifts before week 8.

**Weekly working sets per muscle** (direct work only; compounds add some indirect volume):

| Muscle | Exercises | Weeks 1–3 | Weeks 4–8 |
| --- | --- | --- | --- |
| Back | Chest-supported row, pull-ups, one-arm row | 6 | 9 |
| Quads | Goblet squat, walking lunges, Bulgarian split squat | 6 | 9 |
| Chest | Incline press, DB fly | 4 | 6 |
| Glutes | Hip thrust (plus lunges, split squats, RDL) | 2 | 3 |
| Hamstrings | Light RDL | 2 | 3 |
| Side delts | Lateral raise | 2 | 3 |
| Rear delts | Band reverse fly (plus rows) | 2 | 3 |
| Biceps | Incline curl (plus pulls) | 2 | 3 |
| Triceps | Overhead extension (plus presses) | 2 | 3 |

A common guideline for growth is about 10 or more hard sets per muscle per week. Glutes, arms and delts get enough indirect work. Chest and hamstrings are the real gaps.

- **Chest:** add 2–3 sets of flat DB bench or push-ups on Day B, paired with pull-ups.
- **Hamstrings:** add a knee-flexion move that doesn't load the spine. Band-assisted Nordic curls or towel slider leg curls on Day A or C both work.

**Session length.** In weeks 7–8 a session runs about 50–55 minutes: roughly 10 warm-up, 22 main lifts with 2-minute rests, 10 accessories, 8 core, plus transitions. Supersets fix this. Alternating a push and a pull with 90 seconds of rest saves about 5 minutes per pair.

**Dumbbell ceiling.** One 55 lb dumbbell for goblet squats and hip thrusts will be light for 5–8 reps. When an exercise maxes out, progress it in this order:

1. More reps, up to 5 past the top of the range
2. A 4-second lowering
3. A 2-second pause at the hardest point
4. 1.5 reps
5. A harder version: single-leg hip thrust, front-foot-elevated split squat

Open question: what kettlebell weights does the Home + KB setup assume?

**Warm-up and cool-down.** Keep hip stretching first. It's what dropped back-bend pain from 3 to 1, and it stops you arching to finish reps.

- **Warm-up:** keep one couch stretch round (45 s per side, plus 45 s extra on the right), the 90/90 switches and the activation moves.
- **Cool-down:** move the second couch stretch round, the figure-4 and the 90/90 right hold here, plus a lying band hamstring stretch, about 6 minutes (details in Back and hip care). Today's cool-down is only foam rolling and child's pose. This gives you static stretching after training too.

**Smaller notes:**

- Cardio is walks only. That's fine with cardio ranked fourth; one hilly or brisk walk a week is the cheap upgrade.
- There's no deload in the 8 weeks. Starting Cycle 2 at Foundation volume (2 sets) works as one.
- Training at night needs no plan changes. Your pre-workout is caffeine-free.

## Back and hip care

The hip work is the most effective thing in FORGE for your back, so it gets three upgrades. Each one fills a gap your Nov self-check found. Its timing also moves to match when your back actually complains: mornings, long sitting and long standing.

**Cool-down: hips every day, plus one stretch for the tight right hamstring.** Stretching the muscles you just trained doesn't help recovery or growth, and the self-check found no chest or lat tightness. So there are no day-specific chest or lat stretches. Every cool-down is the hip stretches moved from the warm-up, plus a lying band hamstring stretch, about 6 minutes. Add chest or lat stretches only if something feels tight.

**Daily Hips: three additions.** The routine grows from about 6 to about 8 minutes.

| Move | Dose | Change and reason |
| --- | --- | --- |
| Windshield wipers | 15 reps | Keep |
| Couch stretch | 2 × 45 s per side + 45 s right | Keep |
| Figure-4 | 45 s per side + 45 s right | Keep |
| 90/90 hold, right (current) | 30 s | Keep |
| 90/90 hold, right leg in the back position | 30–45 s | **New.** Right hip internal rotation is very limited, and the routine is mostly external rotation |
| Lying band hamstring stretch | 30 s per side + 30 s right | **New.** Right straight leg raise was under 70°; lying keeps the spine supported |
| Glute bridges | 10 reps, last | **New.** Squeezing the glutes after stretching teaches the pelvis to hold the new range instead of tipping into an arch |

**Timing: spread it across the day.** Total stretching time per week drives long-term flexibility. Splitting it up still helps, because it lands on your pain triggers.

- **Morning reset, 2 min, every day:** windshield wipers and one couch stretch round per side, after 10–15 minutes up and moving, not straight out of bed.
- **Desk breaks, 30 s every 60–90 min:** a standing hip flexor stretch (ribs down, glute squeezed) or a short walk. Do this whether you're sitting or standing.
- **Evening, full Daily Hips on rest days.** On training days the cool-down replaces it. If the hot tub is in, stretch right after it.
- **Recheck every 2 weeks:** add a 0–10 morning stiffness score next to back-bend pain and figure-4 height.
- **Progress it:** once back-bend pain stays at 0–1 for 4 weeks, swap some long holds for active moves: hip circles, Cossack squats, deeper split squats.

**90/90 back leg: stretch or pinch.** In the 90/90, the leg with the inside of the knee on the floor is the back leg, rotated inward. That's the right hip's weakest position. Tightness at the front of that hip, and tenderness when you press the crease on both sides, fits the tight hip flexors the self-check found.

- **A stretch** (pulling that eases as you breathe) is fine. Hold as programmed.
- **A pinch** (blocked, jammed or sharp, deep in the crease) means stop pushing into it. Change the setup instead:
  - Sit taller, or lean slightly toward the front leg.
  - Sit on a folded towel or cushion so your hips are above your knees.
  - Bring the back foot closer to your body.
  - Don't force the back knee to the floor.
- **Don't press hard into the crease.** A major nerve and artery run through it. Use the massage ball on the front-outer hip and front of the thigh instead; the couch stretch covers the crease muscles.
- **Active lifts, once the hold feels okay:** in the 90/90, lift the back foot an inch, hold 3 s and lower, 5 reps. This builds control in the rotation you're missing.
- **See a physical therapist** if it keeps pinching after those changes, or if you get clicking, catching or groin pain with deep squats or knee-to-chest.

**Hip Hook.** The Hip Hook targets the two deepest hip flexors (psoas and iliacus), which the self-check flagged as tight and stretching only partly reaches. Its spot is just inside the front of the pelvic bone, toward the belly button. That's above the crease, so it doesn't conflict with the crease warning above. Expect short-term looseness and relief, like foam rolling. Aletha's satisfaction figures come from its own customer surveys, not independent studies.

- **Sequence:** Hip Hook → hip stretches → glute bridges. Release first, stretch while the muscle is relaxed, then lock in the range.
- **When:**
  - Evening Daily Hips on rest days.
  - After training before the cool-down stretches, 2–3 times a week to start. Keep it out of the warm-up.
  - As a rescue after long sitting or standing.
- **Dose:** about 90 s per side on the psoas until the pressure eases, then pivot the handle for the iliacus. Give the right side a little extra. Use light pressure at first, on an empty or light stomach.
- **Stop or move it if** you feel a pulse under the tip, sharp or electric pain, or numbness or tingling down the front of the thigh.

Sources: [How to use the Hip Hook (Aletha)](https://alethahealth.com/post/how-to-use-the-hip-hook), [Hip Hook (Mark) how-to (Aletha)](https://alethahealth.com/pages/howto-hip-hook-mark).

**Standing desk and outer hip tightness.** Static standing was already one of your triggers, so standing most of the day trades one problem for another. The outer-hip muscles (glute medius and the TFL at the front-outer hip) end up holding you up all day. Four likely causes, each with a fix:

1. **Holding one position too long.** Alternate sitting and standing every 30–45 minutes. The best position is the next one.
2. **Hanging on one hip.** Shifting weight onto one leg loads that outer hip constantly. Keep weight on both feet, knees soft, ribs down. Rest one foot on a low step and switch feet now and then; this also takes the arch out of your low back.
3. **A soft mat.** Squishy memory foam makes the hip stabilizers work all day to keep you balanced. Test it: stand without the mat, or on a firmer anti-fatigue mat, for 3–4 days. If the tightness drops, the mat is the cause.
4. **Weak glute medius, overworking TFL.** The Full Body plan has no direct glute medius exercise; the old plan had clamshells and monster walks. Add banded lateral walks (2 × 10 steps each way) to the training-day warm-up. For relief, use a massage ball on the TFL (front-outer hip, just below the hip bone) for 60 s per side.

If the pain sits on the bony point on the outside of the hip, is tender to press, or hurts when you lie on that side, see a physical therapist. That pattern can be a gluteal tendon problem, which gets worse with stretching. In that case skip the cross-legged and side-leaning stretches until it's checked.

**Habits outside the app:**

- **Sleep:** on your side with a pillow between your knees, or on your back with a pillow under your knees. Lying on your stomach holds your low back in an arch for hours, which may be part of why mornings are bad.
- **Sitting:** hips level with or slightly above your knees, back against the chair rather than perched forward in an arch.
- **Red flags:** pain down the leg, numbness or tingling means get it checked by a physical therapist instead of stretching through it.

## Visual design system

FORGE reads as hand-built because of inconsistency, not because it lacks a UI library. The CSS uses 21 font sizes (8–48 px), DM Mono in 138 rules against 8 for DM Sans, 51 uppercase labels, emoji as section icons and five one-off corner radii. The fix keeps your colors and fonts and applies a small set of rules everywhere. Don't adopt Framework7 or Ionic: they would mean rewriting the app. Use Framework7's iOS theme only as a visual reference for proportions.

**Type scale.** Seven sizes replace the current 21. Every `font-size` in the file maps to one of these tokens.

| Token | Size and weight | Font | Use | Replaces today |
| --- | --- | --- | --- | --- |
| `--fs-hero` | 48 px, 700 | Inter Tight | Rest and hold timers | 36–48 px |
| `--fs-display` | 34 px, 700 | Inter Tight | Big stats: streak, weekly volume, weight in workout mode | 26–32 px |
| `--fs-title` | 22 px, 600 | Inter Tight | Screen titles, exercise name | 20–24 px |
| `--fs-headline` | 17 px, 600 | DM Sans | Card titles, list rows, buttons | 16–18 px |
| `--fs-body` | 15 px, 400 | DM Sans | Body text, cues, notes | 14–15 px |
| `--fs-caption` | 13 px, 500 | DM Sans | Secondary info, meta lines | 12–13 px |
| `--fs-label` | 12 px, 500 | DM Mono, uppercase | Column headers (SET, LAST WK) and section eyebrows only | 8–11 px |

**Font rules:**

- DM Sans is the default for all text and buttons.
- Inter Tight is for titles and big numbers.
- DM Mono is only for numbers in set tables, timers and `--fs-label` labels.
- Write everything else in sentence case.
- Use four weights: 400, 500, 600, 700. Drop the 650.

**Color.** Keep the palette: near-black base, electric blue accent `#3b82f6`, green for done, orange for warning, red for danger. One rule: `--text3` (`#52525b`) is about 2.6:1 contrast on the base background. Use it for dividers and disabled states only, never for text someone needs to read. Readable text uses `--text` or `--text2`.

**Spacing and corners.**

- Spacing uses only the existing `--sp-1` to `--sp-10` tokens (4–40 px). Card padding is `--sp-4`; gaps between cards are `--sp-3`.
- Four radii plus pills: `--r-sm` 6 px for chips and inputs, `--r-md` 10 px for buttons, `--r-lg` 14 px for cards, `--r-xl` 18 px for bottom sheets, 999 px for pills. Remove the stray 1, 2, 4, 16 and 20 px values.

**Icons.** Replace emoji with Tabler Icons, outline style, 1.5 px stroke, 20 px inline and 24 px in the tab bar. Paste the needed icons into `index.html` as an inline SVG sprite, so no new CDN link is added. Tabler Icons is MIT-licensed and from the same team as the dashboard template you used. Suggested mapping (confirm names on tabler.io/icons):

| Where | Today | Tabler icon |
| --- | --- | --- |
| Pre-workout block | 🔴 | `flame` |
| Warm-up block | 🔥 | `activity` |
| Main workout block | 💪 | `barbell` |
| Walks, cardio | 🚶 | `walk` |
| Core and cool-down | 🧘 | `stretching` |
| Post-workout block | 🔵 | `rotate-clockwise` |
| Rest day | 😴 | `zzz` |
| Heating pad | 🌡️ | `temperature` |
| Ice | 🧊 | `snowflake` |
| Foam roller, massage gun, ball | 🧱 🪣 🔫 ⚾ | `cylinder`, `bolt`, `circle-dot` |
| Tab bar | text only | `barbell`, `salad`, `chart-line`, `dots` |
| Swap button | ⇄ | `arrows-exchange` |

**Components.**

- **Buttons.** Four variants, all at least 44 × 44 px, sentence case, `--fs-headline` text:
  - Primary: filled accent, 48 px tall. One per screen.
  - Secondary: `--accent-dim` fill with accent text.
  - Quiet: text only.
  - Destructive: red text, filled red only inside a confirm sheet.
- **Set row.** 56 px tall. Columns: set number, last time, reps, weight, ✓. Numbers in DM Mono at 17 px. The ✓ is a 44 px circle.
- **Cards.** `--card` background, 1 px `--border`, `--r-lg` corners, `--sp-4` padding. No cards inside cards.
- **Bottom sheets** for swap, RPE and confirms: `--r-xl` top corners, a grabber bar, and padding for the iPhone's bottom safe area.
- **Motion.** 150–250 ms with the existing `--ease` curve. Turn animations off when the iPhone's Reduce Motion setting is on (`prefers-reduced-motion`).

## Claude Code handoff

Twenty-four changes: three priority tiers plus a design pass. Hand Claude Code this section and the Visual design system section, with the ground rules below. Ship P1 first; the design pass can run alongside P2.

**Ground rules for every change:**

- Keep the app a single `index.html`. No frameworks or build tools, and no new external dependencies beyond Google Fonts and the existing CDN links (Chart.js, Supabase).
- Write ES5: `var`, `function`, string concatenation. No `let`, `const`, arrow functions or template literals.
- Run `node --check` on the extracted inline script and `node tests/swaps-timers.js` before each commit. Add a test for each new behavior to that file or a new one in `tests/`.
- Don't change existing localStorage keys or Supabase tables. New data goes in new keys, synced through `pushPrefToSupabase`.
- Never use `alert`, `confirm` or `prompt`. Use in-app sheets.

### P1 — Fix before the next workout

- [x] **1. One-tap set logging**
  - Why: every set starts blank, so a Full Body day needs about 30 entries, and sets ticked without weight are lost to PRs and suggestions.
  - Change: prefill weight from the suggestion, else the previous set this session, else the same set last time. Prefill reps from the previous set this session, else last time. Show prefilled values in a lighter style until edited. Tapping ✓ saves what's shown.
  - Where: `renderSessionExercise`, `toggleSessionSet`.
  - Done when: a set can be logged by tapping ✓ alone, with weight and reps saved and editable afterward.
- [x] **2. Number keypad**
  - Why: iPhone shows the full keyboard for set inputs.
  - Change: add `inputmode="numeric"` to reps inputs and `inputmode="decimal"` to weight inputs, in workout mode and in log chip editing.
  - Where: `renderSessionExercise`, `openChipEdit`.
  - Done when: tapping a reps or weight field on iPhone opens the number pad.
- [x] **3. Reliable rest timer**
  - Why: it's silent on iPhone (`navigator.vibrate` is unsupported) and it pauses or drifts when the screen locks.
  - Change: store an end timestamp in `startSessionRest` and compute what's left from it, including on `visibilitychange`. Call `hipBeep` at zero. Request a screen wake lock (`navigator.wakeLock`) in `startSession`, re-request it on `visibilitychange`, release it in `endSession`. Wrap all of it in try/catch for unsupported browsers.
  - Where: `startSessionRest`, `_updateRestZone`, `startSession`, `endSession`.
  - Done when: lock the phone for 30 s mid-rest and the remaining time is still correct on unlock; a beep plays at zero; the screen stays on during a workout.
- [x] **4. RPE out of the way**
  - Why: a full-screen popup after every set, and rest doesn't start until you answer it.
  - Change: start rest the moment ✓ is tapped. Replace the popup with an optional row of 6–10 chips under the just-finished set. Tapping a chip saves RPE; ignoring it is fine.
  - Where: `toggleSessionSet`, `showRpePopup`, `selectRpe`.
  - Done when: rest starts immediately on ✓ and RPE can still be logged with one tap.
- [x] **5. Double-progression suggestions**
  - Why: today it says "+5" whenever every set was ticked, even with missed reps, which contradicts the plan.
  - Change: rewrite `getSuggestedWeight` to:
    - Use the most recent session of this exercise in any week, not only last week.
    - Suggest +5 lb only if every working set reached the top of that session's rep range and average RPE was 8.5 or lower (or not logged).
    - Repeat the weight and show "aim for X reps" if reps landed inside the range.
    - Suggest repeating or dropping 5 lb if any set fell below the range or RPE was 9.5 or higher.
    - Suggest +5 to +10 lb when the phase's rep range drops (week 7).
    - At 55 lb, show the next progression step instead (Program review lists the order).
    - Show the suggestion at 14 px or larger.
  - Where: `getSuggestedWeight`, `targetText`, `.session-suggestion` CSS.
  - Done when: tests cover all six cases above.

### P2 — Next round

- [x] **6. Rep PRs and estimated 1RM**
  - Why: PRs count weight only, so reps added at 55 lb never register.
  - Change: track the best reps at each weight plus an estimated 1RM (Epley: weight × (1 + reps / 30)). On the workout summary, show "55 × 14 (was 55 × 12)".
  - Where: `getAllPRs`, `renderPRs`, the PR block in `endSession`.
- [x] **7. Exercise history**
  - Why: there's no way to see one lift over time.
  - Change: tapping an exercise in the PRs list or in workout mode opens a sheet with a Chart.js line of top-set weight and estimated 1RM per week, plus the last 5 sessions as weight × reps.
- [x] **8. Bigger tap targets and text in workout mode**
  - Why: targets are 28–36 px and labels are 9–11 px; Apple's minimum is 44 pt.
  - Change: at least 44 × 44 px for the set ✓, warm-up ✓, START buttons and Finish. Labels at least 12 px.
- [x] **9. Confirm Finish**
  - Why: one tap ends the workout.
  - Change: if any planned sets are unticked, show an in-app sheet: "Finish with N sets left?" with Finish and Keep going.
- [x] **10. Split the hip warm-up and add a hip cool-down (Full Body plan)**
  - Why: keeps the hip work that calms your back before lifting and moves the long holds to after.
  - Change: warm-up = one couch stretch round (45 s per side plus 45 s right), 90/90 switches, banded lateral walks (2 × 10 steps each way, for glute medius), glute bridges, band pull-aparts, box squats. Cool-down = second couch stretch round, figure-4 (45 s per side plus 45 s right), 90/90 right hold, lying band hamstring stretch (30 s per side plus 30 s right), then the foam rolling. The same cool-down every training day: no day-specific chest or lat stretches. A completed cool-down also counts as that day's Daily Hips.
  - Where: `HIP_WARMUP`, the full-body `wu` and `cd` arrays, and the WARM block text in the plan definition.
- [x] **11. Rest between exercises**
  - Change: after the last set of an exercise, start a transition rest (default 90 s) and preview the next exercise.

* [x] **23. Daily Hips upgrade and morning reset**
  - Why: fills the gaps from the self-check (right hip internal rotation, right hamstring) and puts hip work at your pain times.
  - Change: add three moves to `HIP_DAILY` and `HIP_MOVES`: 90/90 hold with the right leg in the back position (30–45 s), lying band hamstring stretch (30 s per side + 30 s right), and 10 glute bridges last. Add a 2-minute "Morning reset" option to the Daily Hips card (windshield wipers + one couch stretch round per side) that counts toward the streak. Add a 0–10 morning stiffness field to the 2-week recheck next to back-bend pain and figure-4 height, with its own history.
  - Where: `HIP_DAILY`, `HIP_MOVES`, `renderHips`, `renderHipsCard`, `renderHipChecks`, `saveHipCheck`.
  - Done when: Daily Hips shows the seven moves with timers, the Morning reset completes and counts toward the streak, and the recheck saves and charts morning stiffness.

- [x] **24. Hip Hook guided move**
  - Why: puts the Hip Hook instructions on screen so they don't need looking up.
  - Change:
    - Add an "I have a Hip Hook" setting, modeled on the kettlebell one (`hasKettlebells`, `setHasKettlebells`).
    - When it's on, add a Hip Hook move to `HIP_MOVES` and show it as an optional first move in Daily Hips and in the training-day cool-down. It never blocks completing Daily Hips or the streak.
    - Timer phases per side: psoas 90 s → beep → iliacus 60 s → switch sides → right side gets 30 s extra. Make the durations editable, since the guidance is to hold until the pressure eases.
    - Hook it into the existing video system (`getVideo`, `setVideo`) so Evan can paste Aletha's official placement video link once. Don't hard-code a link.
    - Show the card text below in the move's info sheet.
  - Card text:
    1. **Find the spot.** Lying on your back, feel the bony point at the front of your pelvis. The target is just inside it, toward your belly button, not in the hip crease. Check it against the placement video the first time.
    2. **Set up.** Base flat on the floor, tip under that spot. Lie face down over it, propped on your forearms.
    3. **Ease on.** Lower your weight gradually to strong but tolerable pressure, about 6/10. Breathe slowly into your belly.
    4. **Psoas.** Relax onto it until the pressure starts to ease.
    5. **Iliacus.** Press the handle to pivot the tip in under the edge of the pelvic bone. Keep breathing.
    6. **Get off slowly.** Roll off to the side, then do the other side.
    - Easier option: do it standing, leaning into a wall, to see the tip and control pressure.
    - Stop or move it if you feel a pulse under the tip, sharp or electric pain, or numbness or tingling down the front of the thigh. Use it on an empty or light stomach.
    - Next: hip stretches, then glute bridges.
  - Where: `HIP_MOVES`, `HIP_DAILY`, the full-body `cd` array, `renderHips`, the More/settings screen, the video helpers.
  - Done when: with the setting on, the Hip Hook appears with its timer, card text and video slot; with it off, it's hidden everywhere.

### P3 — Bigger features and housekeeping

- [x] **12. Supersets**
  - Why: keeps weeks 7–8 under 50 minutes.
  - Change: add an optional `pair` field to plan rows. Paired slots alternate set by set with one rest after each round. Start with incline press + chest-supported row (Day A), shoulder press + pull-ups (Day B) and DB fly + one-arm row (Day C).
- [x] **13. Add chest and hamstring volume (needs Evan's decision first)**
  - Change: add flat DB bench or push-ups to Day B, and band-assisted Nordic curls or slider leg curls to Day A or C. Both get swaps, `EX_INFO` cues and `MUSCLE_MAP` entries.
  - Done: Flat DB Bench Press (accessory, 3-1-1) added to Day B; Slider Leg Curl (accessory, floor-based, back-friendly) added to Day C. Swaps: push-ups, DB floor press, machine press / band-assisted Nordic curl, hamstring walk-out, lying leg curl. Test t26.
- [x] **14. Workout notes**
  - Change: a notes field on the workout summary, saved per week and day, shown in the Log tab, synced through `pushPrefToSupabase`.
- [x] **15. Replace the 4 `const` declarations with `var`**
  - Where: `PHASE_MAP`, `PHASE_CLS`, `BW_EXERCISES`, `TIMED_EXERCISES`, around lines 1306–1311. `new Set` is also post-ES5; keep it, since every iPhone Safari FORGE runs on supports it.
- [x] **16. Put the 35-test regression suite in the repo**
  - Why: it lives outside the repo (`forge-regression-test/scripts/run-tests.js`), so Claude Code can't run it.
  - Change: copy it into `tests/` and document both test commands in `README.md`.
  - Done: the original wasn't available, so `tests/regression.js` is a new 35-check suite (r1–r35) covering the core flows. Both commands are in the README.
- [x] **17. Offline support (low priority)**
  - Change: a web app manifest and a small service worker that caches `index.html` and the CDN files, so the app opens with poor signal at a commercial gym.

### Design pass — apply the Visual design system

Do these in order. Each one touches most of the CSS, so commit after each and check Workouts, workout mode and Progress on an iPhone before moving on.

- [x] **18. Type scale tokens**
  - Change: add the seven `--fs-*` tokens to `:root` and map every `font-size` in the file to one of them, using the "Replaces today" column. Drop `font-weight:650`.
  - Done when: searching the file for `font-size:` followed by a number finds only the token definitions.
- [x] **19. Font roles and sentence case**
  - Change: DM Sans for body text and buttons, Inter Tight for titles and big numbers, DM Mono only for set-table numbers, timers and `--fs-label` labels. Remove `text-transform:uppercase` everywhere except `--fs-label`.
- [x] **20. Icons instead of emoji**
  - Change: add an inline SVG sprite of the Tabler icons in the mapping table (MIT license; note it in a comment) and a small helper that returns an icon by name. Replace the emoji in plan blocks, recovery items and the swap button, and add icons to the tab bar.
  - Where: the `emoji` and `icon` fields in the plan definitions, the plan block rendering (`planBlockHTML`, `planItemHTML`) and the nav bar.
  - Done when: no emoji appears in the app's interface.
- [x] **21. Components, radii and contrast**
  - Change: build the four button variants, the 56 px set row, cards and bottom sheets to spec and replace the one-off styles. Remove the stray 1, 2, 4, 16 and 20 px radii. Stop using `--text3` for readable text. Covers item 8 (tap targets) if done first.
- [x] **22. Reduce Motion**
  - Change: wrap transitions and animations in a `prefers-reduced-motion` check so they turn off when Reduce Motion is on.

## Leave as is

These came up while reviewing and would add complexity without making training better.

- **Calorie or macro logging.** The Nutrition tab's protein target is enough. Full food logging is a different app.
- **Social, sharing or AI coaching features.** FORGE works because it is built around one person's back and equipment.
- **A framework rewrite.** The single file is large (2,938 lines) but organized. The tests are the safety net, not a rewrite. Adopting Framework7 or Ionic counts as a rewrite too.
- **More plans or a plan builder.** Two plans and the timeline cover what you need. Plan Cycle 2 instead.
- **Moving the hip stretches after the workout entirely.** The pre-lift hip work is doing real work for your back. Item 10 splits it rather than moving it.
