// Usage: node tests/forge-health.mjs   (the Apple Health function, against a stand-in for the database; no network)
import { closeWindow, readSamples, summarize, handler } from '../supabase/functions/forge-health/index.ts';
let fails = 0;
const ok = (c, m) => { if (c) console.log('  ok  ' + m); else { fails++; console.log('  FAIL ' + m); } };
const J = JSON.stringify, MIN = 60000, H = 60 * MIN, T = Date.parse('2026-12-31T18:00:00Z');

console.log('forge-health: which workout');
ok(J(closeWindow({ s: T }, [], T + H)) === J({ s: T, e: T + H }), 'an open workout gets its end');
const shut = { s: T, e: T + H };
ok(closeWindow(shut, [T + 5 * MIN, T + 40 * MIN, T + H + 5 * MIN], T + 5 * H) === shut, 'run again later: the end stays, also with a set ticked after the Watch stopped');
ok(J(closeWindow(shut, [T + 20 * H, T + 20.5 * H], T + 20.6 * H)) === J({ s: T + 20 * H, e: T + 20.6 * H }), 'a newer workout whose start never arrived uses its first set');
ok(J(closeWindow({ s: T - 30 * H }, [T, T + 30 * MIN], T + 3 * H)) === J({ s: T, e: T + 40 * MIN }), 'an old start is not used; run hours later, it ends soon after the last set');
ok(closeWindow(null, [], T) === null, 'nothing known: no workout');

console.log('forge-health: samples');
const r = readSamples('2026-12-31T12:00:00-06:00\n2026-12-31T18:01:00Z\n', '80\n120.5 count/min');
ok(J(r) === J([{ t: T, v: 80 }, { t: T + MIN, v: 120.5 }]), 'dates with a time zone, values with a unit ' + J(r));
ok(/2 dates and 1 values/.test(readSamples('a\nb', '1')), 'uneven lists are refused');
ok(/ISO 8601/.test(readSamples('Dec 31, 2026 at 12:13 PM', '1')) && /ISO 8601/.test(readSamples('2026-12-31T12:13:00', '1')), 'dates without ISO format or time zone are refused');
ok(/number/.test(readSamples('2026-12-31T18:01:00Z', 'x')) && /number/.test(readSamples('2026-12-31T18:01:00Z', '1.133,95')), 'a value that is no plain number is refused');
ok(/text/.test(readSamples(undefined, '1')), 'missing lists are refused');
ok(J(readSamples('', '')) === '[]', 'empty lists are fine');

const hr = [{ t: T - MIN, v: 200 }, { t: T, v: 100 }, { t: T + 30 * MIN, v: 131 }, { t: T + 58 * MIN, v: 120 }, { t: T + 59 * MIN, v: 0 }, { t: T + 61 * MIN, v: 199 }];
const cal = [{ t: T - H, v: 900 }, { t: T + MIN, v: 100.4 }, { t: T + 50 * MIN, v: 50.3 }];
ok(J(summarize(shut, hr, cal, T + H)) === J({ s: T, e: T + H, n: 3, avg: 117, max: 131, cal: 151 }), 'only what lies inside the workout counts');
ok(/whole workout/.test(summarize(shut, hr.slice(0, 3), cal, T + H + MIN)), 'half a workout is not reported');
ok(summarize(shut, hr.slice(0, 3), cal, T + 3 * H).avg === 116, 'an hour later, what there is counts');
ok(/No heart rate/.test(summarize(shut, [], cal, T + H)) && summarize(shut, hr, [], T + H).cal === null, 'no heart rate: nothing; no calories: heart rate only');

console.log('forge-health: requests');
const prefs = {}; let sets = [], down = false, calls = 0;
globalThis.fetch = async (u, o = {}) => {
  calls++; const q = new URL(u);
  if (down) return new Response('', { status: 500 });
  if (o.method === 'POST') { const b = JSON.parse(o.body); prefs[b.key] = b.value; return new Response(null, { status: 201 }); }
  if (q.pathname.endsWith('workout_sets')) return Response.json(sets.map(ts => ({ ts })));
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
ok(a[0] === 200 && a[1] === 'Sent to FORGE: average 117, max 131, 151 calories.', 'start, end, samples: ' + a);
ok(J(Object.keys(prefs).sort()) === J(['healthWindow', 'hk:' + T]) && JSON.parse(prefs['hk:' + T]).e === T + H, 'one row, ending when the Watch did ' + J(prefs));
a = await send(samples(hr.slice(2)), T + 8 * H);
ok(JSON.parse(prefs['hk:' + T]).n === 3 && /117/.test(a[1]) && Object.keys(prefs).length === 2, 'sending less later changes nothing and adds no second row');
ok((await send({ ...samples(), hr: '1' }, T + 8 * H))[0] === 400, 'broken lists are refused with a reason');
down = true; ok((await send({ event: 'start' }, T))[0] === 502, 'the database is down: says so'); down = false;
for (const k in prefs) delete prefs[k];
a = await send(samples(), T + H); ok(/saved nothing/.test(a[1]) && !Object.keys(prefs).length, 'no start and no sets: nothing saved');
sets = [T + MIN, T + 30 * MIN]; await send(samples(), T + H);
ok(JSON.parse(prefs['hk:' + (T + MIN)]).avg === 126, 'no start: from the first set ticked');
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
