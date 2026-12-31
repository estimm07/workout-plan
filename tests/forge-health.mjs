// Usage: node tests/forge-health.mjs   (the Apple Health function, against a stand-in for the database; no network)
import { windows, noteStart, noteEnd, fromSamples, runsOf, better, readSamples, summarize, handler } from '../supabase/functions/forge-health/index.ts';
let fails = 0;
const ok = (c, m) => { if (c) console.log('  ok  ' + m); else { fails++; console.log('  FAIL ' + m); } };
const fill = (...a) => fromSamples(...a).list;
const J = JSON.stringify, MIN = 60000, H = 60 * MIN, T = Date.parse('2026-12-31T18:00:00Z');

console.log('forge-health: which workout');
const shut = { s: T, e: T + H };
const every = (from, to, step, v = 100) => { const o = []; for (let t = from; t <= to; t += step) o.push({ t, v }); return o; };
const rest = (from, to) => every(from, to, 5 * MIN, 60), busy = (from, to) => every(from, to, 5000, 120);
ok(J(noteEnd(noteStart([], T), T + H)) === J([shut]), 'a start and an end');
ok(J(noteEnd([shut], T + 3 * H)) === J([shut]), 'run again later: the end stays');
ok(J(noteEnd([{ s: T }], T + 7 * H)) === J([{ s: T }]), 'an end hours after a start is not its end');
ok(J(noteEnd(noteStart([shut], T + H + MIN), T + 2 * H)) === J([shut, { s: T + H + MIN, e: T + 2 * H }]), 'two workouts a minute apart stay two');
ok(windows([shut, { s: T + 40 * H }, null, {}], T + 41 * H).length === 1 && windows({ s: T }, T).length === 0, 'old and broken entries are dropped');
let day = rest(T - 5 * H, T).concat(busy(T, T + H), rest(T + H + 5 * MIN, T + 4 * H));
ok(J(runsOf(day)) === J([shut]), 'resting heart rates are not a workout ' + J(runsOf(day)));
ok(J(fill([], day, T + 4 * H)) === J([{ ...shut, d: 1 }]), 'start and end both missing: found in the samples');
ok(J(fill([shut], day, T + 4 * H)) === J([shut]) && fill([{ ...shut, d: 1 }], day.filter(x => x.t > T + 20 * MIN), T + 24.3 * H).length === 1, 'a known workout is not found twice, also when its beginning is older than the samples');
ok(J(fill([{ s: T }], day, T + 4 * H)) === J([shut]), 'only the end missing: it ends where the samples do');
ok(J(fill([{ s: T }], day.filter(x => x.t < T + 20 * MIN), T + 20 * MIN)) === J([{ s: T }]), 'a workout still running is left open');
ok(J(fill([shut, { s: T + H + MIN }], busy(T, T + H), T + H + 2 * MIN)) === J([shut, { s: T + H + MIN }]), 'the samples of one workout never close the next');
ok(J(fill([{ s: T, e: T + 3 * H }], day, T + 3 * H)) === J([shut]), 'an end sent hours late moves back to where the workout stopped');
ok(J(fill([shut], busy(T, T + 45 * MIN), T + H + MIN)) === J([shut]), 'an end is not moved while samples are still arriving');
ok(J(fill([shut], busy(T, T + 48 * MIN).concat(rest(T + 70 * MIN, T + 3 * H)), T + 3 * H)) === J([shut]), 'nor because the Watch lost the heart rate for the last minutes');
let f = fromSamples([], busy(T, T + 20 * MIN), T + H + MIN);
ok(f.wait && !f.list.length, 'start missing and half the samples here: waits');
ok(J(fill([{ s: T, e: T + 45 * MIN }], busy(T, T + 95 * MIN).concat(rest(T + 100 * MIN, T + 3 * H)), T + 3 * H).map(w => (w.e - w.s) / MIN)) === '[45,50]', 'a second workout right after a known one is found');
ok(fill([], day.filter(x => x.t > T + 40 * MIN), T + 24.6 * H).length === 0, 'a workout cut off by the last day is not taken for a short one');
ok(runsOf(busy(T, T + 20 * MIN).concat(busy(T + 26 * MIN, T + H))).length === 1, 'a loose Watch does not split a workout');

console.log('forge-health: samples');
const r = readSamples('2026-12-31T12:00:00-06:00\n2026-12-31T18:01:00Z\n', '80\n120.5 count/min');
ok(J(r) === J([{ t: T, v: 80 }, { t: T + MIN, v: 120.5 }]), 'dates with a time zone, values with a unit ' + J(r));
ok(/2 dates and 1 values/.test(readSamples('a\nb', '1')), 'uneven lists are refused');
ok(/ISO 8601/.test(readSamples('Dec 31, 2026 at 12:13 PM', '1')) && /ISO 8601/.test(readSamples('2026-12-31T12:13:00', '1')), 'dates without ISO format or time zone are refused');
ok(/number/.test(readSamples('2026-12-31T18:01:00Z', 'x')) && /number/.test(readSamples('2026-12-31T18:01:00Z', '1.133,95')), 'a value that is no plain number is refused');
ok(/text/.test(readSamples(undefined, '1')), 'missing lists are refused');
ok(J(readSamples('', '')) === '[]', 'empty lists are fine');

const hr = [{ t: T - MIN, v: 200 }, { t: T, v: 100 }, { t: T + 30 * MIN, v: 131 }, { t: T + 58 * MIN, v: 120 }, { t: T + 59 * MIN, v: 0 }, { t: T + 61 * MIN, v: 199 }];
const cal = [{ t: T - H, v: 900 }, { t: T + MIN, v: 100.4 }, { t: T + 58 * MIN, v: 50.3 }];
ok(J(summarize(shut, hr, cal, T + H)) === J({ s: T, e: T + H, n: 3, avg: 117, max: 131, cal: 151 }), 'only what lies inside the workout counts');
ok(/whole workout/.test(summarize(shut, hr.slice(0, 3), cal, T + H + MIN)), 'half a workout is not reported');
ok(summarize(shut, hr.slice(0, 3), cal, T + 3 * H).avg === 116, 'an hour later, what there is counts');
ok(/whole workout/.test(summarize(shut, hr, cal.slice(0, 2), T + H)), 'nor are half the calories');
ok(/more than a day/.test(summarize(shut, hr.slice(2), cal, T + 24.4 * H)), 'nor is the end of a workout whose beginning is too old');
ok(/No heart rate/.test(summarize(shut, [], cal, T + 3 * H)) && summarize(shut, hr, [], T + 3 * H).cal === null, 'no heart rate: nothing; no calories an hour later: heart rate only');
const A = { s: T, e: T + H, avg: 110, max: 150, cal: 300, n: 9 };
ok(better(A, { ...A, avg: 90, n: 3, cal: 400 }).avg === 110 && better(A, { ...A, avg: 90, n: 3, cal: 400 }).cal === 400 && better({ ...A, cal: null }, A).cal === 300 && better(A, { ...A, cal: null }).cal === 300, 'heart rate and calories each keep the fuller copy');

console.log('forge-health: requests');
const prefs = {}; let down = false, calls = 0;
globalThis.fetch = async (u, o = {}) => {
  calls++; const q = new URL(u);
  if (down) return new Response('', { status: 500 });
  if (o.method === 'POST') { const b = JSON.parse(o.body); prefs[b.key] = b.value; return new Response(null, { status: 201 }); }
  const k = q.searchParams.get('key').slice(3); return Response.json(prefs[k] ? [{ value: prefs[k] }] : []);
};
const vars = { SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: 's', FORGE_USER_ID: 'u', FORGE_HEALTH_KEY: 'right' };
const send = async (body, now, key = 'right', env = vars, method = 'POST') => {
  const x = await handler(new Request('http://f', { method, headers: key ? { 'x-forge-key': key } : {}, body: method === 'POST' ? (typeof body === 'string' ? body : J(body)) : undefined }), { get: k => env[k] }, now);
  return [x.status, (await x.json()).message];
};
ok((await send({ event: 'start' }, T, 'wrong'))[0] === 401 && (await send({ event: 'start' }, T, ''))[0] === 401 && calls === 0, 'without the key nothing is read or written');
ok((await send({ event: 'start' }, T, '', { ...vars, FORGE_HEALTH_KEY: '' }))[0] === 500, 'no key set up: closed, not open');
ok((await send('', T, 'right', vars, 'GET'))[0] === 405 && (await send('nope', T))[0] === 400 && (await send({ event: 'x' }, T))[0] === 400, 'other requests are refused');
ok((await send(' '.repeat(1000001), T))[0] === 413, 'too large is refused');
const iso = l => l.map(x => new Date(x.t).toISOString()).join('\n'), val = l => l.map(x => x.v).join('\n');
const samples = (h = hr) => ({ event: 'samples', hrDates: iso(h), hr: val(h), calDates: iso(cal), cal: val(cal) });
await send({ event: 'start' }, T); await send({ event: 'end' }, T + H);
let a = await send(samples(), T + H + 2 * MIN);
ok(a[0] === 200 && a[1] === 'Sent to FORGE: average 117, max 131, 151 calories. Workout of 60 min, ended 2 minutes ago.', 'start, end, samples: ' + a);
ok(J(Object.keys(prefs).sort()) === J(['healthWindow', 'hk:' + T]) && JSON.parse(prefs['hk:' + T]).e === T + H, 'one row, ending when the Watch did ' + J(prefs));
a = await send(samples(hr.slice(2)), T + 8 * H);
ok(JSON.parse(prefs['hk:' + T]).n === 3 && /117/.test(a[1]) && Object.keys(prefs).length === 2, 'sending less later changes nothing and adds no second row');
ok((await send({ ...samples(), hr: '1' }, T + 8 * H))[0] === 400, 'broken lists are refused with a reason');
down = true; ok((await send({ event: 'start' }, T))[0] === 502, 'the database is down: says so'); down = false;
for (const k in prefs) delete prefs[k];
a = await send(samples(), T + H); ok(/saved nothing/.test(a[1]) && prefs.healthWindow === '[]' && Object.keys(prefs).length === 1, 'no workout: nothing saved ' + a);
// Two workouts a minute apart: the first one's samples arrive while the second runs.
for (const k in prefs) delete prefs[k];
await send({ event: 'start' }, T); await send({ event: 'end' }, T + H); await send({ event: 'start' }, T + H + MIN);
await send(samples(), T + H + 1.2 * MIN); await send({ event: 'end' }, T + 2 * H);
const two = JSON.parse(prefs.healthWindow);
ok(prefs['hk:' + T] && two.length === 2 && two[1].e === T + 2 * H, 'both workouts keep their own times ' + prefs.healthWindow);
// No signal all day: one run in the evening finds it.
for (const k in prefs) delete prefs[k];
await send({ ...samples(day), calDates: '', cal: '' }, T + 4 * H);
ok(JSON.parse(prefs['hk:' + T]).avg === 120 && JSON.parse(prefs['hk:' + T]).cal === null, 'one late run makes up for a day without signal');
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
