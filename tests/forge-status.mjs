// Usage: node tests/forge-status.mjs   (checks the widget status function's summary logic; no network)
import { buildStatus, applyTick } from '../supabase/functions/forge-status/index.ts';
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
ok(s.hips.names.length === 9 && s.hips.names[6] === 'Single-Leg Glute Bridge' && e.hips.names[6] === 'Glute Bridges' && s.posture.names.length === 7, 'move names follow the hip phase');
ok(J(s.hips.ticked['2026-12-20']) === '[1,1,0,1,0,0,0,0,0]' && J(s.posture.ticked['2026-12-20']) === '[1,0,0,0,0,0,1]' && !('2026-12-18' in s.hips.ticked), 'ticked moves for the days around now ' + J(s.hips.ticked));

console.log('forge-status tick');
const T = (stored, body, ph = 1) => applyTick(stored, body, now, ph);
const P = r => JSON.parse(r.value);
let r = T(null, { routine: 'hips', day: '2026-12-20', index: 2, value: true }, 2);
ok(J(P(r)) === J({ d: [null, null, true], p: 2 }), 'a new hips day gets the current phase ' + r.value);
r = T(J({ d: [true, true, true, true, true, true, true, true, false], p: 1, k: 1 }), { routine: 'hips', day: '2026-12-20', index: 8, value: true });
ok(P(r).c === 1 && P(r).k === 1 && P(r).p === 1, 'hips: last tick completes the day, other fields kept');
r = T(J({ d: [true, true, true, true, true, true, true, true, true], c: 1, p: 1 }), { routine: 'hips', day: '2026-12-20', index: 0, value: false });
ok(P(r).c === 1 && P(r).d[0] === false, 'hips: unticking keeps c, as the app does');
r = T(J({ d: [true, true, true, true, true, true, false] }), { routine: 'posture', day: '2026-12-21', index: 6, value: true });
ok(P(r).c === 1, 'posture: last tick completes the day (tomorrow by UTC is allowed)');
r = T(r.value, { routine: 'posture', day: '2026-12-21', index: 3, value: false });
ok(!('c' in P(r)), 'posture: unticking undoes the day, as the app does');
r = T(J({ d: [null, null, null, null, null, null, true], c: 1, k: 1 }), { routine: 'posture', day: '2026-12-20', index: 2, value: true });
ok(P(r).c === 1 && P(r).k === 1 && P(r).d[2] === true, 'posture: a day the workout covered stays done when another move is ticked');
r = T(r.value, { routine: 'posture', day: '2026-12-20', index: 2, value: false });
ok(P(r).c === 1, 'and when it is unticked');
ok(T(null, { routine: 'hips', day: '2026-12-17', index: 0, value: true }).error === 'day must be today', 'refuses an old day');
ok(T(null, { routine: 'workout', day: '2026-12-20', index: 0, value: true }).error, 'refuses another routine');
ok(T(null, { routine: 'hips', day: '2026-12-20', index: 9, value: true }).error && T(null, { routine: 'posture', day: '2026-12-20', index: 1.5, value: true }).error, 'refuses a bad index');
ok(T(null, { routine: 'hips', day: '2026-12-20', index: 0, value: 'yes' }).error, 'refuses a value that is not true or false');
console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
process.exit(fails ? 1 : 0);
