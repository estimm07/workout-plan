// Usage: node tests/forge-status.mjs   (checks the widget status function's summary logic; no network)
import { buildStatus } from '../supabase/functions/forge-status/index.ts';
let fails = 0;
const ok = (c, m) => { if (c) console.log('  ok  ' + m); else { fails++; console.log('  FAIL ' + m); } };
const J = JSON.stringify;
const now = new Date('2026-12-20T15:00:00Z');
const rows = [
  { key: 'hips:2026-12-20', value: J({ d: [true, true, false, true], p: 1 }) },
  { key: 'hips:2026-12-19', value: J({ d: [true, true, true, true, true, true, true, false, false], c: 1, k: 1, p: 1 }) },
  { key: 'hips:2025-09-01', value: J({ d: [true], c: 1 }) },
  { key: 'posture:2026-12-20', value: J({ d: [true, null, null, null, null, null, true] }) },
  { key: 'posture:2026-12-19', value: J({ d: [true, true, true, true, true, true, true], c: 1 }) },
  { key: 'posture:bad', value: '{}' },
  { key: 'hips:2026-12-18', value: 'not json' },
  { key: 'postureFreq', value: 'maint' },
  { key: 'hipsPhase', value: '2' },
  { key: 'postureChecks', value: J([{ date: '2026-12-19', flags: 4 }, { date: '2026-12-05', flags: 1 }]) },
  { key: 'hipChecks', value: J([{ date: '2026-12-13', bend: 1 }]) },
  { key: 'wlog:w1:d1:goblet-squat:s0', value: J({ weight: '35' }) },
  { key: 'appTheme', value: 'dark' }
];
console.log('forge-status summary');
const s = buildStatus(rows, now);
ok(J(s.hips.days) === J({ '2026-12-20': [3, 0], '2026-12-19': [7, 1] }), 'hips days: ticks and done, old and broken days dropped ' + J(s.hips.days));
ok(J(s.posture.days) === J({ '2026-12-20': [2, 0], '2026-12-19': [7, 1] }), 'posture days ' + J(s.posture.days));
ok(s.posture.freq === 'maint' && J(s.posture.maintDays) === '[2,4,6]' && s.posture.lastCheck === '2026-12-19' && s.posture.lastFlags === 4, 'posture settings and newest check by date');
ok(s.hips.phase === 2 && s.hips.minutes === 12 && s.hips.lastCheck === '2026-12-13' && s.hips.moves === 9, 'hips phase and last recheck');
ok(!/goblet|wlog|appTheme|weight/.test(J(s)), 'nothing but routine status is returned');
const e = buildStatus([], now);
ok(e.posture.freq === null && e.posture.lastCheck === null && e.hips.lastCheck === '2026-11-29' && J(e.hips.days) === '{}', 'no data: empty days, hips baseline date ' + J(e));
console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
process.exit(fails ? 1 : 0);
