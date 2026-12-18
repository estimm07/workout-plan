# workout-plan
Evans custom workout plan via Claude

## Offline support

FORGE opens with poor or no signal once it has been loaded online one time. `sw.js` (a small service worker) saves `index.html`, the icons, the manifest and the CDN files (Supabase JS, Chart.js, Google Fonts). It tries the network first for the app files, so updates still arrive, and falls back to the saved copy after 3 seconds. Workouts are logged locally and sync when the signal is back. It needs https (or localhost), so it does nothing when `index.html` is opened as a file.

Deploy `index.html`, `sw.js`, `manifest.webmanifest`, `FORGE.png`, `icon-192.png` and `icon-512.png` together. Bump `CACHE` in `sw.js` if you change its `PRECACHE` list.

## Tests

```
node tests/swaps-timers.js t1 t2 t3 ...   # run the named tests (t1 to t25)
```

Also syntax-check the inline script before committing (extract it and run `node --check`). See `docs/FORGE_HANDOFF.md`.
