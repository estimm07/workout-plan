// Usage: node tests/forge-workout.mjs   (checks the workout widget function's logic; no network)
import { buildWorkout, applySet } from '../supabase/functions/forge-workout/index.ts';
let fails = 0;
const ok = (c, m) => { if (c) console.log('  ok  ' + m); else { fails++; console.log('  FAIL ' + m); } };
const J = JSON.stringify, now = 1797000000000, set = (w, r) => ({ w, r });
const pub = (o = {}) => ({ v: 1, id: 7, week: 4, day: 'd1', title: 'Day A', live: 1, ts: now - 60000, at: 0, atTs: now - 60000, restEnd: 0, restTotal: 0, restTs: now - 60000, cards: [
  { rest: 120, trans: 90, ex: [{ id: 'squat', label: 'Squat', sets: [set('90', '8'), set('90', '8')] }] },
  { rest: 75, trans: 60, ex: [{ id: 'press', label: 'Press', tag: 'A', sets: [set('45', '10'), set('45', '10')] }, { id: 'row', label: 'Row', tag: 'B', sets: [set('50', '12')] }] },
  { rest: 45, trans: 0, ex: [{ id: 'plank', label: 'Plank', hold: 1, sets: [set('', '45')] }] }], ...o });
// Plays taps against an in-memory table, as the handler does.
const play = (p = pub()) => { const db = { rows: [], rest: null, p };
  db.see = (t = now) => buildWorkout(db.p, db.rest, db.rows, t);
  db.tap = (o = {}, t = now) => { const c = db.see(t).cur || {}, r = applySet(db.p, db.rest, db.rows, { id: 7, ex: c.ex, s: c.s, reps: c.r, value: true, at: t, ...o }, t);
    if (r.set) { db.rows = db.rows.filter((x) => !(x.exercise_id === r.set.exercise_id && x.set_index === r.set.set_index)).concat([r.set]); db.rest = r.rest; } return r; };
  return db; };
console.log('forge-workout');
let d = play(), s = d.see();
ok(s.live && s.cur.ex === 'squat' && s.cur.s === 0 && s.cur.n === 2 && s.cur.w === '90' && s.cur.r === '8' && s.done === 0 && s.total === 6 && !s.last, 'starts on the first set, pre-filled ' + J(s));
const seq = []; for (let i = 0, t = now; i < 6; i++, t += 200000) { const c = d.see(t).cur; d.tap({}, t); seq.push(c.ex + c.s + ':' + d.rest.restTotal); }
ok(seq.join() === 'squat0:120,squat1:90,press0:0,row0:75,press1:60,plank0:0', 'order and rests: set rest, change of exercise, none inside a superset round without a changeover, none at the end ' + seq);
s = d.see(now + 1000001); ok(s.live && !s.cur && s.done === 6 && !s.restEnd, 'all sets done');
ok(s.list.map((x) => x.label + x.done + '/' + x.n).join() === 'Squat2/2,Press2/2,Row1/1,Plank1/1' && !s.list.some((x) => x.on), 'the exercise list with sets done');
d = play(); let r = d.tap({ reps: '6' });
ok(J(r.set) === J({ week: 4, day: 'd1', exercise_id: 'squat', set_index: 0, weight: '90', reps: '6', done: true, rpe: '', ts: now }), 'the row it logs ' + J(r.set));
s = d.see(now + 30000); ok(s.restEnd === now + 120000 && s.cur.s === 1 && s.last.ex === 'squat' && s.last.r === '6', 'rest runs, last set can be undone');
ok(d.see(now + 120000).restEnd === 0, 'rest over');
ok(!d.tap({ ex: 'squat', s: 0 }, now + 5000).set && d.rest.ts === now, 'a second tap on the same set changes nothing, rest included');
d.tap({ ex: 'squat', s: 0, reps: undefined, value: false }, now + 9000); s = d.see(now + 9000);
ok(s.cur.s === 0 && s.cur.r === '6' && !s.restEnd && !s.last && s.done === 0, 'undo: open again, reps kept, rest stopped');
d = play(); ok(!d.tap({ id: 6 }).set && !d.tap({ ex: 'curl' }).set && !d.tap({ s: 5 }).set, 'another workout, exercise or set: nothing');
ok([{ value: 'yes' }, { reps: '8x' }, { reps: -1 }, { s: '0' }, { ex: 3 }].every((o) => d.tap(o).error) && applySet(pub(), null, [], null, now).error, 'bad input is refused');
d = play(pub({ live: 0 })); ok(J(d.see()) === '{"v":1,"live":false}' && !d.tap({ ex: 'squat', s: 0 }).set, 'finished or discarded: not live, takes no sets');
ok(!play(pub({ ts: now - 7 * 3600000 })).see().live && !buildWorkout(null, null, [], now).live && !buildWorkout({ v: 2 }, null, [], now).live, 'forgotten, missing or unknown: not live');
d = play(pub({ at: 1, atTs: now - 1000 })); ok(d.see().cur.ex === 'press', 'starts at the exercise open in FORGE');
d.rows = ['press0', 'press1', 'row0', 'plank0'].map((x) => ({ exercise_id: x.slice(0, -1), set_index: +x.slice(-1), done: true })); ok(d.see().cur.ex === 'squat', 'then comes back to what was passed over');
d = play(); d.rest = { id: 7, card: 1, restEnd: now + 5000, restTotal: 75, ts: now - 90000 }; ok(d.see().cur.ex === 'squat' && !d.see().restEnd, 'FORGE moved later than the widget: FORGE wins');
d.rest = { id: 3, card: 2, restEnd: now + 5000, restTotal: 75, ts: now }; ok(d.see().cur.ex === 'squat' && !d.see().restEnd, 'the rest of an older workout is ignored');
ok(play(pub({ restEnd: now + 40000, restTotal: 90, restTs: now - 50000 })).see().restEnd === now + 40000, 'a rest started in FORGE shows');
d = play(); d.rows = [{ exercise_id: 'squat', set_index: 0, weight: '95', reps: '7', done: false, rpe: '8' }]; r = d.tap(); ok(r.set.weight === '95' && r.set.reps === '7' && r.set.rpe === '8', 'values typed in FORGE beat the pre-fill');
d = play(); r = d.tap({ at: now - 3000 }); ok(d.rest.restEnd === now - 3000 + 120000, 'rest counts from the tap'); d = play(); d.tap({ at: 5 }); ok(d.rest.ts === now, 'a wrong phone clock is not used');
d = play(); d.p.cards[1].swap = 30; d.rows = [0, 1].map((s) => ({ exercise_id: 'squat', set_index: s, done: true })); d.tap(); ok(d.rest.restTotal === 30 && d.see(now + 1000).cur.ex === 'row' && d.see(now + 1000).restEnd === now + 30000, 'the changeover inside a round, when FORGE sends one'); d.tap({}, now + 40000); ok(d.rest.restTotal === 75, 'then the full rest');
d = play(); d.p.cards[1].ex[0].sets.length = 1; d.rows = [{ exercise_id: 'row', set_index: 0, done: true }]; d.p.at = 1; d.tap(); ok(d.rest.restTotal === 60, 'superset ticked B first: rest comes when A completes the round');
// The handler itself, against an in-memory stand-in for the database's REST address.
{
  const db = { user_preferences: [{ key: 'widgetSession', value: J(pub({ ts: Date.now(), atTs: 1, restTs: 1 })) }], workout_sets: [] }; let h, down = false; const calls = [];
  globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: 'k', FORGE_USER_ID: 'u' })[k] }, serve: (f) => { h = f; } };
  globalThis.fetch = async (url, o = {}) => { const u = new URL(url), table = u.pathname.split('/').pop(); calls.push((o.method || 'GET') + ' ' + table); if (down) return new Response('', { status: 500 });
    if (o.method === 'POST') { const r = JSON.parse(o.body), ks = u.searchParams.get('on_conflict').split(',').filter((k) => k !== 'user_id'); if (r.user_id !== 'u') throw new Error('user'); db[table] = db[table].filter((x) => !ks.every((k) => x[k] === r[k])).concat([r]); return new Response(null, { status: 201 }); }
    if (u.searchParams.get('user_id') !== 'eq.u') throw new Error('user'); return new Response(J(db[table].filter((x) => table !== 'workout_sets' || ('eq.' + x.week === u.searchParams.get('week') && 'eq.' + x.day === u.searchParams.get('day'))))); };
  await import('../supabase/functions/forge-workout/index.ts?handler');
  const call = async (b) => { const r = await h(new Request('http://x', b === undefined ? {} : { method: 'POST', body: typeof b === 'string' ? b : J(b) })); return [r.status, await r.json()]; };
  let [c, j] = await call(); ok(c === 200 && j.cur.ex === 'squat' && j.done === 0, 'GET');
  [c, j] = await call({ id: 7, ex: 'squat', s: 0, reps: '9', value: true }); ok(c === 200 && j.cur.s === 1 && j.restEnd > Date.now() && db.workout_sets.length === 1 && db.workout_sets[0].reps === '9', 'POST logs the set and answers what is next');
  [c, j] = await call(); ok(j.done === 1 && j.last.r === '9' && j.restEnd > Date.now(), 'the next GET agrees');
  [c, j] = await call({ id: 7, ex: 'squat', s: 0, value: false }); ok(j.done === 0 && !j.restEnd && db.workout_sets.length === 1, 'undo');
  ok((await call('{'))[0] === 400 && (await call({ id: 7 }))[0] === 400, 'bad requests: 400'); db.user_preferences[0].value = J({ v: 1, id: 7, live: 0, ts: Date.now(), cards: [] }); calls.length = 0;
  [c, j] = await call({ id: 7, ex: 'squat', s: 0, value: true }); ok(c === 200 && !j.live && calls.join() === 'GET user_preferences', 'closed workout: reads once, writes nothing'); down = true; ok((await call())[0] === 502, 'database down: 502');
}
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
