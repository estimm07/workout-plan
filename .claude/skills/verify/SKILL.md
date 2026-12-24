---
name: verify
description: Use when a change to FORGE is about to be called done, committed for review or handed to Evan, when asked to check or test the app, or when something works in the tests but not on the phone.
---

# Verify a FORGE change

Passing tests are half of it: they have passed with real bugs in the app. Do all four steps, then report.

If only docs or this skill changed, check that every command, path and link you wrote works, and skip to the report.

## 1. Run every automated check

```
bash tests/run-all.sh
```

About a minute. It must end in `ALL PASS`. It needs Playwright with Chromium and no network.

- While fixing, rerun only what failed: `node tests/swaps-timers.js t41` or `node tests/regression.js r12`. Run everything once more after the last edit.
- `swaps-timers.js` with no test names runs nothing and still says `ALL PASS`.
- A test listed as passing on the second try: look in *Known gaps* in `docs/PROJECT_NOTES.md` before blaming the change or the test.
- New behavior needs a new `t` test, in the same pull request.

## 2. Use the change as Evan would

Write a throwaway script outside the repo and drive the real screens by tapping. `open-app.js`, next to this file, opens FORGE at iPhone size, signed in, with a stand-in for the cloud:

```js
const { openApp } = require('/home/user/workout-plan/.claude/skills/verify/open-app.js'); // your checkout's path
(async () => {
  const app = await openApp({ prefs: { lastSetup: 'gym' } });
  const p = app.page;
  await p.click('#d1 button:has-text("Start Day 1")');
  await p.waitForSelector('#sessionModal.open');
  await p.click('.session-ex-pill >> nth=1');            // the first lift
  await p.click('[id^="sdone-"] >> nth=0');              // tick a set
  await app.shot('set-ticked');
  await app.reload();                                    // like closing and reopening FORGE
  console.log(await p.evaluate(() => stubCloud().workout_sets)); // what was synced
  await app.close();                                     // prints page errors and browser dialogs
})().catch(e => { console.error(e); process.exit(1); });
```

Do the whole task the change is for, from the Workouts tab to the end, and look at the screenshots. `p.evaluate` is for reading state and for setting up old data. Tap for everything the change is about, because calling the function skips the button.

## 3. Try to break it

Go through the ones that can touch the change:

| Try | Because |
| --- | --- |
| Tap twice quickly; tick, untick, tick | Double saves and toggles that flip the wrong way |
| Reload halfway; leave the page and come back | Lost place, lost sets, timers still running |
| Time away: `await p.clock.install()`, start the timer, `await p.clock.fastForward(60000)` | iPhones stop a page's ticks in the background |
| Nothing logged yet, and a set logged under the old version | First use, and history that must keep its name and numbers |
| Home, Home + KB and Gym; Full, Medium and Short; weeks 1, 4 and 7 | The plan differs in each |
| An empty box, `0`, very long text, `Child's <b>Pose` | Names are HTML and go inside `onclick` |
| No signal: `p.evaluate(() => { stubDown = true; })` | Sets must still save on the phone |

For a new screen or a noticeable layout change, also do the design critique in `docs/DESIGN_CHECKLIST.md`.

## 4. Check what this kind of change can break

- **Saved data:** no renamed keys or exercise ids. A new key is synced, in Sync Now and in backups, or is meant for this phone only, and `docs/PROJECT_NOTES.md` says which.
- **Exercises or the plan:** *Lower-back care* in `docs/full-body-plan.md`.
- **Daily Hips or Posture moves:** their names are copied in `supabase/functions/forge-status/index.ts`, which then has to be redeployed.
- **Widgets or `supabase/functions/`:** merging does not update these. Say what still has to be deployed.
- **Charts:** the tests never draw them. Run `npm pack chart.js@4.4.1` in a temporary folder, unpack it, and pass its `dist/chart.umd.js` as `chart` to `openApp`.
- **Offline (`sw.js`):** `openApp` turns the service worker off. The offline tests in `swaps-timers.js` cover it: `grep -n setOffline tests/swaps-timers.js`.
- **Security:** the *Security* part of `docs/PRINCIPLES.md`.

## Never

- Never test against the real Supabase project or the live widget addresses: they hold Evan's own training history. Use `openApp` or the stubs in the tests.
- Never skip, loosen or delete a test to get it passing. If the change makes an old expected number wrong, update it and say so.

## Report

Put this in the pull request, and the short version in the reply to Evan:

- **Tests:** the closing lines of `run-all.sh`, and any test that needed a second try.
- **Tried by hand:** what you did and what happened, including the attempts to break it.
- **Not tested:** always filled in. Chromium at iPhone size is not an iPhone: say so if the change touches sound, vibration, the keyboard, the lock screen, the widgets, or FORGE opened from the Home Screen.
