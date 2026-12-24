# workout-plan
Evans custom workout plan via Claude

## Offline support

FORGE opens with poor or no signal once it has been loaded online one time. `sw.js` (a small service worker) saves `index.html`, the icons, the manifest and the CDN files (Supabase JS, Chart.js, Google Fonts). It tries the network first for the app files, so updates still arrive, and falls back to the saved copy after 3 seconds. Workouts are logged locally and sync when the signal is back. It needs https (or localhost), so it does nothing when `index.html` is opened as a file.

Deploy `index.html`, `sw.js`, `manifest.webmanifest`, `FORGE.png`, `icon-192.png` and `icon-512.png` together. Bump `CACHE` in `sw.js` if you change its `PRECACHE` list.

## Tests

Two Playwright suites (Chromium) live in `tests/`. Both stub the CDN scripts, so they run offline.

```
bash tests/run-all.sh                     # everything, about a minute
node tests/regression.js                  # the 35-check regression suite (about 1 minute)
node tests/regression.js r5 r12 ...       # run only the named checks (r1 to r35)
node tests/swaps-timers.js t1 t2 t3 ...   # feature tests, named by test (t1, t2, ...); with no names it runs nothing
```

`regression.js` covers plan data, set logging, PRs and suggestions, workout mode, hips, notes, backup and restore, navigation and the ground rules (ES5 only, no `alert` or `prompt`, only the allowed hosts). `swaps-timers.js` has one detailed test per feature.

Before calling a change done, follow `.claude/skills/verify/SKILL.md`: the tests, then using the change in the real app.
