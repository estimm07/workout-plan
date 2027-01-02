// Usage: node tests/swaps-timers.js t1 t2 t3   (Playwright checks for lift swaps + hold timers)
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
const which = process.argv.slice(2);
let fails = 0;
function ok(cond, msg) { if (cond) console.log('  ok  ' + msg); else { fails++; console.log('  FAIL ' + msg); } }
async function fresh(browser, prep) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000); // a missing element fails fast
  const errs = [];
  page.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) errs.push(String(e)); });
  await page.route(/jsdelivr/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
  await page.addInitScript(p => { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastLength', 'full'); localStorage.setItem('lastSetup', 'home'); (p || []).forEach(([k, v]) => localStorage.setItem(k, v)); sessionStorage.setItem('init', '1'); } }, prep);
  await page.goto(URL);
  await page.waitForTimeout(200);
  await page.evaluate(() => { hideLoginScreen(); initApp(); buildTrackers(); renderDay(); });
  return { page, ctx, errs };
}
// A signed-in Supabase client backed by an in-memory user_preferences table (window._cloud); upserts are recorded in
// window._upserts, reads (the key lists asked for) in window._reads. window._fail = true makes reads fail.
async function cloudStub(page) {
  await page.evaluate(() => {
    window._cloud = {}; window._upserts = []; window._reads = []; window._fail = false;
    var from = function (table) {
      var f = {};
      var b = {
        select: function () { return b; },
        eq: function (c, v) { f[c] = v; return b; },
        in: function (c, v) { f.keys = v; return b; },
        order: function () { return b; }, range: function () { return b; }, // fetchAllRows (pullFromSupabase)
        then: function (res, rej) {
          if (window._fail) return Promise.resolve({ data: null, error: { message: 'offline' } }).then(res, rej);
          if (table === 'user_preferences') window._reads.push(f.keys || [f.key]);
          var rows = table !== 'user_preferences' ? [] : Object.keys(window._cloud).filter(function (k) { return f.keys ? f.keys.indexOf(k) >= 0 : !f.key || k === f.key; }).map(function (k) { return { key: k, value: window._cloud[k] }; });
          return Promise.resolve({ data: rows, error: null }).then(res, rej);
        },
        upsert: function (r) { (Array.isArray(r) ? r : [r]).forEach(function (x) { if (table !== 'user_preferences') return; window._upserts.push(x); window._cloud[x.key] = x.value; }); return Promise.resolve({ error: null }); }
      };
      return b;
    };
    supaClient = { auth: supaClient && supaClient.auth, from: from };
    currentUser = { id: 'u1', email: 'test@example.com' };
  });
}
// cloudStub plus a workout_sets table (window._sets, keyed 'w:day:ex:s'), deletes on both tables, and window._down = true
// for no signal at all (reads and writes fail).
async function setsStub(page) {
  await cloudStub(page);
  await page.evaluate(() => {
    window._sets = {}; window._down = false;
    var bad = function () { return Promise.resolve({ data: null, error: { message: 'offline' } }); };
    supaClient.from = function (table) {
      var f = [], keys = null, op = 'read', data = null, store = table === 'workout_sets' ? _sets : table === 'user_preferences' ? _cloud : {};
      var rows = function () { return Object.keys(store).map(function (k) { return { k: k, r: table === 'workout_sets' ? store[k] : { key: k, value: store[k] } }; }).filter(function (x) { return (!keys || keys.indexOf(x.r.key) >= 0) && f.every(function (t) { return t(x.r); }); }); };
      var cond = function (fn) { return function (c, v) { if (c !== 'user_id') f.push(function (r) { return fn(r[c], v); }); return b; }; };
      var b = { select: function () { return b; }, order: function () { return b; }, range: function () { return b; }, eq: cond(function (a, v) { return a === v; }), gte: cond(function (a, v) { return a >= v; }), lte: cond(function (a, v) { return a <= v; }),
        in: function (c, v) { keys = v; return b; }, delete: function () { op = 'del'; return b; }, upsert: function (d) { op = 'put'; data = Array.isArray(d) ? d : [d]; return b; },
        then: function (res, rej) {
          if (_down) return bad().then(res, rej);
          if (op === 'put') data.forEach(function (x) { if (table === 'workout_sets') store[[x.week, x.day, x.exercise_id, x.set_index].join(':')] = x; else if (table === 'user_preferences') store[x.key] = x.value; });
          else if (op === 'del') rows().forEach(function (x) { delete store[x.k]; });
          return Promise.resolve({ data: op === 'read' ? rows().map(function (x) { return x.r; }) : null, error: null }).then(res, rej); } };
      return b;
    };
  });
}
const tests = {
  async t1(b) {
    console.log('t1 swap data + resolution');
    const { page, ctx, errs } = await fresh(b);
    const r = await page.evaluate(() => {
      const plan = PLANS['full-body'];
      const slot = (d, ex) => { let f; planRows(plan, (day, r) => { if (day.id === d && r.ex === ex) f = r; }); return f; };
      const out = {};
      const pr = slot('d3', 'pullups');
      out.home = swapAltsFor(pr, 1, 'd3').map(a => a.name);
      localStorage.setItem(setupKey(1, 'd3'), 'gym'); _exCache = {};
      out.gym = swapAltsFor(pr, 1, 'd3').map(a => a.name);
      localStorage.setItem(setupKey(1, 'd3'), 'home'); _exCache = {};
      setSlotSwap(1, 'd3', 'pullups', 'one-arm-row'); applyPlanForWeek(1);
      out.homeEx = EXERCISES.d3.map(e => e.id);
      localStorage.setItem(setupKey(1, 'd3'), 'gym'); _exCache = {}; applyPlanForWeek(1);
      out.gymEx = EXERCISES.d3.map(e => e.id);
      // week 2: logged pullups set, no wswap -> stays original under home
      localStorage.setItem(setupKey(2, 'd3'), 'home'); saveSet(2, 'd3', 'pullups', 0, '', true, '8', '');
      out.w2 = exercisesForWeek(2).d3.map(e => e.id);
      out.w3 = exercisesForWeek(3).d3.map(e => e.id);
      // duplicate guard: d3 core slots
      localStorage.setItem(setupKey(1, 'd3'), 'home'); _exCache = {};
      setSlotSwap(1, 'd3', 'dead-bug', 'plank');
      out.sideAlts = swapAltsFor(slot('d3', 'side-plank'), 1, 'd3').map(a => a.ex);
      out.plankTargets = exercisesForWeek(1).d3.filter(e => e.id === 'plank')[0];
      // plan-view logging of a swapped core lift must not pull a second slot onto it
      localStorage.setItem(setupKey(5, 'd3'), 'home');
      localStorage.setItem(swapKey('full-body', 'home', 'd3', 'side-plank'), 'plank');
      localStorage.setItem(swapKey('full-body', 'home', 'd3', 'dead-bug'), '');
      saveSet(5, 'd3', 'plank', 0, '', true, '30', ''); _exCache = {};
      out.w5 = exercisesForWeek(5).d3.map(e => e.id);
      out.info = ['band-pulldown', 'assisted-pullup', 'bear-hold', 'suitcase-hold'].every(id => EX_INFO[id] && MUSCLE_MAP[id]);
      out.allHas = plan.session.exercises.d3.some(e => e.id === 'band-pulldown');
      return out;
    });
    ok(JSON.stringify(r.home) === JSON.stringify(['One-Arm DB Row', 'Band Lat Pulldown', 'Chest-Supported Row']), 'home alts ' + r.home);
    ok(r.gym.includes('Assisted Pull-Up Machine') && r.gym.includes('Pull-Ups') && !r.gym.includes('Machine Lat Pulldown'), 'gym alts ' + r.gym);
    ok(r.homeEx.includes('one-arm-row') && !r.homeEx.includes('pullups'), 'home swap applied');
    ok(r.gymEx.includes('lat-pulldown') && !r.gymEx.includes('one-arm-row'), 'gym unaffected');
    ok(r.w2.includes('pullups'), 'logged week keeps original');
    ok(r.w3.includes('one-arm-row'), 'future week uses standing swap');
    ok(!r.sideAlts.includes('plank'), 'alt used by another slot hidden');
    ok(r.plankTargets && r.plankTargets.targets && /sec/.test(r.plankTargets.targets[0]), 'core alt has own targets');
    ok(r.w5.filter(x => x === 'plank').length === 1 && r.w5.includes('dead-bug'), 'no duplicate after plan-view log ' + r.w5);
    ok(r.info, 'EX_INFO + MUSCLE_MAP for new ids');
    ok(r.allHas, 'alts in all-exercises list');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t2(b) {
    console.log('t2 swap sheet');
    const { page, ctx, errs } = await fresh(b);
    await page.evaluate(() => { showDay('d3', document.querySelector('.week-tab[data-day="d3"]')); document.querySelectorAll('#trk-d3-pullups').forEach(t => { const b = t.closest('.block-body'); if (b) b.style.display = 'block'; }); });
    await page.click('#trk-d3-pullups >> xpath=ancestor::tr/preceding-sibling::tr[1] >> .swap-btn');
    await page.waitForSelector('.swap-sheet.open');
    await page.click('.swap-opt[data-ex="one-arm-row"]');
    ok(await page.evaluate(() => !!document.getElementById('trk-d3-one-arm-row') && !document.getElementById('trk-d3-pullups')), 'plan row swapped');
    ok(!(await page.isVisible('.swap-sheet.open')), 'sheet closed');
    await page.evaluate(() => startSession('d3'));
    const idx = await page.evaluate(() => session.exercises.findIndex(e => e.id === 'one-arm-row'));
    ok(idx === 2, 'session uses swap, idx ' + idx);
    await page.evaluate(i => renderSessionNav(i + 1), idx);
    ok((await page.textContent('.session-ex-name >> nth=1')).includes('One-Arm DB Row'), 'session name');
    await page.evaluate(() => { saveSet(session.week, 'd3', 'one-arm-row', 0, '30', true, '10', ''); startSessionRest(90); });
    await page.click('.ss-ex .swap-btn >> nth=1');
    await page.click('.swap-opt[data-ex="chest-row"]');
    const st = await page.evaluate(() => ({ rest: session.restActive && session.restRemaining > 0, name: document.querySelectorAll('.session-ex-name')[1].textContent, pill: document.querySelector('.session-ex-pill.active').textContent, logged: loadSet(session.week, 'd3', 'one-arm-row', 0).done, open: document.getElementById('sessionModal').classList.contains('open') }));
    ok(st.rest, 'rest still running');
    ok(st.name.includes('Chest-Supported Row') && st.pill.includes('Chest-Supported'), 'name + pill updated ' + st.pill);
    ok(st.logged, 'earlier logged set kept');
    ok(st.open, 'session still open');
    await page.click('.ss-ex .swap-btn >> nth=1');
    await page.click('.swap-opt[data-ex=""]');
    ok((await page.textContent('.session-ex-name >> nth=1')).includes('Pull-Ups'), 'back to original');
    await page.click('.ss-ex .swap-btn >> nth=1');
    await page.keyboard.press('Escape');
    ok(!(await page.isVisible('.swap-sheet.open')), 'escape closes');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t3(b) {
    console.log('t3 hold timers');
    const { page, ctx, errs } = await fresh(b);
    const h = await page.evaluate(() => [holdPhases('2 × 20 sec/side'), holdPhases('3 × 30–40 sec'), holdPhases('3 × 10/side')]);
    ok(JSON.stringify(h[0]) === JSON.stringify([{ side: 'L', secs: 20 }, { side: 'switch', secs: 5 }, { side: 'R', secs: 20 }]) || (h[0] && h[0].length >= 2 && h[0][0].secs === 20), 'side phases ' + JSON.stringify(h[0]));
    ok(h[1] && h[1].length === 1 && h[1][0].secs === 40, 'range uses top ' + JSON.stringify(h[1]));
    ok(h[2] === null, 'reps -> null');
    await page.clock.install();
    await page.evaluate(() => { startSession('d3'); const i = session.exercises.findIndex(e => e.id === 'side-plank'); renderSessionNav(i + 1); });
    ok(await page.isVisible('[data-timer-key="hold-side-plank-0"] .pt-btn'), 'start button shown');
    ok(!(await page.isVisible('#sinp-side-plank-0')), 'no lbs input');
    await page.click('[data-timer-key="hold-side-plank-0"] .pt-btn');
    await page.clock.runFor(47000);
    const s = await page.evaluate(() => loadSet(session.week, 'd3', 'side-plank', 0));
    ok(s.done && String(s.reps) === '40', 'set done with 40s ' + JSON.stringify(s));
    // stop early
    await page.click('[data-timer-key="hold-side-plank-1"] .pt-btn');
    await page.clock.runFor(8000);
    await page.click('[data-timer-key="hold-side-plank-1"] .pt-btn');
    const s1 = await page.evaluate(() => loadSet(session.week, 'd3', 'side-plank', 1));
    ok(!s1.done && +s1.reps >= 7 && +s1.reps <= 9, 'stop early saves secs ' + JSON.stringify(s1));
    await page.click('[data-timer-key="hold-side-plank-1"] .pt-btn');
    await page.clock.runFor(3000);
    await page.evaluate(() => renderSessionNav(1));
    ok(await page.evaluate(() => !phaseTimer), 'nav stops timer');
    await page.evaluate(() => { endSession(); closeSession(); renderLogHistory(); });
    ok(await page.evaluate(() => /40s/.test(document.body.innerHTML)), 'history shows seconds');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t4(b) {
    console.log('t4 one-tap set logging');
    const { page, ctx, errs } = await fresh(b);
    const vals = (w, i) => page.evaluate(([w, i]) => { const a = document.getElementById('sinp-goblet-squat-' + i), r = document.getElementById('sreps-goblet-squat-' + i); return { w: a.value, r: r.value, wp: a.classList.contains('prefilled'), rp: r.classList.contains('prefilled') }; }, [w, i]);
    await page.evaluate(() => { startSession('d1'); renderSessionNav(1); });
    let v = await vals(1, 0);
    ok(v.w === '' && v.r === '' && !v.wp && !v.rp, 'week 1 first set blank ' + JSON.stringify(v));
    await page.fill('#sinp-goblet-squat-0', '30');
    await page.fill('#sreps-goblet-squat-0', '15');
    await page.click('#sdone-goblet-squat-0');
    await page.evaluate(() => renderSessionNav(1));
    v = await vals(1, 1);
    ok(v.w === '30' && v.r === '15' && v.wp && v.rp, 'set 2 prefilled from set 1, lighter style ' + JSON.stringify(v));
    ok(await page.evaluate(() => loadSet(session.week, 'd1', 'goblet-squat', 1).weight === ''), 'prefill not saved until ticked');
    await page.click('#sdone-goblet-squat-1');
    const s1 = await page.evaluate(() => loadSet(session.week, 'd1', 'goblet-squat', 1));
    ok(s1.done && s1.weight === '30' && String(s1.reps) === '15', 'tap ✓ alone saves shown values ' + JSON.stringify(s1));
    ok(await page.evaluate(() => !document.getElementById('sinp-goblet-squat-1').classList.contains('prefilled')), 'logged set no longer lighter');
    await page.evaluate(() => { closeSession(); activeWeek = 2; startSession('d1'); renderSessionNav(1); });
    v = await vals(2, 0);
    ok(v.w === '35' && v.r === '15' && v.wp && v.rp, 'week 2 weight from suggestion, reps from last time ' + JSON.stringify(v));
    v = await vals(2, 1);
    ok(v.w === '35' && v.r === '15', 'week 2 set 2 follows ' + JSON.stringify(v));
    await page.fill('#sinp-goblet-squat-1', '37.5');
    ok(await page.evaluate(() => !document.getElementById('sinp-goblet-squat-1').classList.contains('prefilled') && document.getElementById('sreps-goblet-squat-1').classList.contains('prefilled')), 'editing weight clears only its own lighter style');
    await page.click('#sdone-goblet-squat-0');
    const w2 = await page.evaluate(() => loadSet(2, 'd1', 'goblet-squat', 0));
    ok(w2.done && w2.weight === '35' && String(w2.reps) === '15', 'week 2 one-tap saved ' + JSON.stringify(w2));
    await page.fill('#sreps-goblet-squat-0', '12');
    ok(await page.evaluate(() => String(loadSet(2, 'd1', 'goblet-squat', 0).reps) === '12'), 'editable afterward');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t5(b) {
    console.log('t5 number keypad');
    const { page, ctx, errs } = await fresh(b);
    await page.evaluate(() => { startSession('d1'); renderSessionNav(1); });
    const m = await page.evaluate(() => [document.getElementById('sreps-goblet-squat-0').inputMode, document.getElementById('sinp-goblet-squat-0').inputMode]);
    ok(m[0] === 'numeric' && m[1] === 'decimal', 'workout inputs reps numeric, weight decimal ' + m);
    await page.evaluate(() => { saveSet(1, 'd1', 'goblet-squat', 0, '30', true, '10', ''); closeSession(); renderLogHistory(); });
    await page.evaluate(() => document.getElementById('chip-1-d1-goblet-squat-0').click());
    const c = await page.evaluate(() => { const w = document.querySelector('[id^="chipw-"]'), r = document.querySelector('[id^="chipr-"]'); return w && r ? [r.inputMode, w.inputMode] : null; });
    ok(c && c[0] === 'numeric' && c[1] === 'decimal', 'chip edit inputs ' + c);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t6(b) {
    console.log('t6 reliable rest timer');
    const { page, ctx, errs } = await fresh(b);
    await page.clock.install();
    await page.evaluate(() => {
      window.wl = { req: 0, rel: 0, locks: [] }; window.beeps = 0;
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: function () { wl.req++; const l = { release: function () { wl.rel++; return Promise.resolve(); }, addEventListener: function (e, cb) { l.cb = cb; } }; wl.locks.push(l); return Promise.resolve(l); } } });
      hipBeep = function () { window.beeps++; };
      startSession('d1'); renderSessionNav(1);
    });
    await page.waitForTimeout(0);
    ok(await page.evaluate(() => wl.req === 1 && !!session.wakeLock), 'wake lock requested on start');
    await page.evaluate(() => startSessionRest(60));
    await page.clock.runFor(10000);
    let r = await page.evaluate(() => session.restRemaining);
    ok(r >= 49 && r <= 51, 'ticking ' + r);
    // phone locked 30 s: no timers run, then unlock
    await page.clock.fastForward(30000);
    await page.evaluate(() => { wl.locks[0].cb(); document.dispatchEvent(new Event('visibilitychange')); });
    r = await page.evaluate(() => session.restRemaining);
    ok(r >= 19 && r <= 21, 'time correct after lock ' + r);
    ok(await page.evaluate(() => document.getElementById('sessionRestCount').textContent) !== '', 'countdown shown');
    ok(await page.evaluate(() => wl.req === 2 && !!session.wakeLock), 'wake lock re-requested on return');
    ok(await page.evaluate(() => beeps === 0), 'no beep before zero');
    await page.clock.runFor(21000);
    await page.waitForTimeout(0);
    ok(await page.evaluate(() => beeps >= 1 && session.restRemaining === 0 && !session.restActive), 'beep at zero, rest done');
    ok(await page.evaluate(() => document.getElementById('sessionRestCount').textContent) === 'GO!', 'shows GO');
    // rest that ended long ago while locked: no stale beep
    await page.evaluate(() => { beeps = 0; startSessionRest(20); });
    await page.clock.fastForward(60000);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    ok(await page.evaluate(() => beeps === 0 && session.restRemaining === 0), 'no stale beep after long lock');
    // skip clears the end time
    await page.evaluate(() => { startSessionRest(30); skipRest(); });
    ok(await page.evaluate(() => session.restEnd === 0 && !session.restActive), 'skip clears timer');
    await page.evaluate(() => { endSession(); });
    ok(await page.evaluate(() => wl.rel >= 1 && !session.wakeLock && !session.wakeWanted), 'wake lock released on finish');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t8(b) {
    console.log('t8 RPE chips');
    const { page, ctx, errs } = await fresh(b);
    await page.evaluate(() => { startSession('d1'); renderSessionNav(1); });
    await page.fill('#sinp-goblet-squat-0', '30');
    await page.fill('#sreps-goblet-squat-0', '12');
    await page.click('#sdone-goblet-squat-0');
    ok(await page.evaluate(() => !document.getElementById('rpePopup') && !document.querySelector('.rpe-overlay')), 'no popup');
    ok(await page.evaluate(() => session.restActive && session.restRemaining > 0), 'rest started on tick, before any RPE');
    ok(await page.evaluate(() => document.getElementById('srow-goblet-squat-0').nextElementSibling.id === 'rperow-goblet-squat-0'), 'chip row sits under the finished set');
    ok((await page.$$eval('#rperow-goblet-squat-0 .rpe-chip', c => c.map(x => x.textContent).join(','))) === '6,7,8,9,10', 'chips 6-10');
    ok(await page.evaluate(() => Array.from(document.querySelectorAll('.rpe-chip')).every(c => c.getBoundingClientRect().height >= 44)), 'chips are 44px tall');
    await page.click('#rperow-goblet-squat-0 .rpe-chip:nth-of-type(3)');
    ok(await page.evaluate(() => loadSet(session.week, 'd1', 'goblet-squat', 0).rpe === '8'), 'one tap saves RPE 8');
    ok(await page.evaluate(() => document.querySelector('#rperow-goblet-squat-0 .rpe-chip.sel').textContent === '8'), 'chip highlighted');
    ok(await page.evaluate(() => { const s = loadSet(session.week, 'd1', 'goblet-squat', 0); return s.done && s.weight === '30' && String(s.reps) === '12'; }), 'rest of the set untouched');
    await page.waitForFunction(() => !document.querySelector('.rpe-row'));
    ok(await page.evaluate(() => session.restActive), 'the row closes after a pick, rest goes on');
    await page.click('#sdone-goblet-squat-0'); await page.click('#sdone-goblet-squat-0');
    ok(await page.evaluate(() => document.querySelector('#rperow-goblet-squat-0 .rpe-chip.sel').textContent === '8'), 'unticking and ticking brings the row back with the choice');
    await page.click('#rperow-goblet-squat-0 .rpe-chip.sel');
    ok(await page.evaluate(() => loadSet(session.week, 'd1', 'goblet-squat', 0).rpe === ''), 'tapping the chosen chip clears it');
    // ignoring RPE is fine: next set moves the row on
    await page.click('#sdone-goblet-squat-1');
    ok(await page.evaluate(() => { const s = loadSet(session.week, 'd1', 'goblet-squat', 1); return s.done && s.rpe === '' && !document.getElementById('rperow-goblet-squat-0') && !!document.getElementById('rperow-goblet-squat-1'); }), 'ignored RPE saves blank, row moves to new set');
    // last set of an exercise: no rest, chips still offered
    ok(await page.evaluate(() => { skipRest(); return !session.restActive; }), 'rest skipped');
    await page.click('#sdone-goblet-squat-1');
    ok(await page.evaluate(() => !document.getElementById('rperow-goblet-squat-1')), 'unticking removes the row');
    // timed hold set
    await page.evaluate(() => { closeSession(); startSession('d3'); const i = session.exercises.findIndex(e => e.id === 'side-plank'); renderSessionNav(i + 1); saveHold('side-plank', 0, 30, true); });
    ok(await page.evaluate(() => !!document.getElementById('rperow-side-plank-0') && session.restActive), 'hold set: chips + rest');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t9(b) {
    console.log('t9 double-progression suggestions');
    const { page, ctx, errs } = await fresh(b);
    const sug = (logs, week, setup) => page.evaluate(([logs, week, setup]) => {
      localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastSetup', setup || 'home'); _exCache = {};
      logs.forEach(l => saveSet(l[0], 'd1', 'goblet-squat', l[1], String(l[2]), l[5] === undefined ? true : l[5], String(l[3] === null ? '' : l[3]), l[4] === undefined ? '' : String(l[4])));
      return getSuggestedWeight('d1', 'goblet-squat', 3, week);
    }, [logs, week, setup]);
    // week 1 range 12-15, 2 sets; week 4-6 range 8-12, 3 sets; week 7-8 range 5-8
    let r = await sug([[1, 0, 30, 15], [1, 1, 30, 15]], 3);
    ok(r && r.weight === 35 && /\+5/.test(r.label), '1 uses a session from any week; top of range -> +5 ' + (r && r.label));
    r = await sug([[1, 0, 30, 15, 8], [1, 1, 30, 15, 8]], 2);
    ok(r.weight === 35, '2a +5 at RPE 8');
    r = await sug([[1, 0, 30, 15, 9], [1, 1, 30, 15, 9]], 2);
    ok(r.weight === 30 && /hard/.test(r.label), '2b holds at RPE 9 ' + r.label);
    r = await sug([[1, 0, 30, 15], [1, 1, 30, 14]], 2);
    ok(r.weight === 30 && /aim for 15 reps/.test(r.label), '2c one set short of top -> repeat ' + r.label);
    r = await sug([[1, 0, 30, 15]], 2);
    ok(r.weight === 30, '2d a planned set left undone -> repeat');
    r = await sug([[1, 0, 30, 13], [1, 1, 30, 14]], 2);
    ok(r.weight === 30 && /aim for 15 reps/.test(r.label), '3 inside range -> repeat + aim for X reps ' + r.label);
    r = await sug([[1, 0, 30, 15], [1, 1, 30, 11]], 2);
    ok(r.weight === 30 && /short of 12/.test(r.label), '4a below range -> repeat ' + r.label);
    r = await sug([[1, 0, 30, 11, 10], [1, 1, 30, 11, 10]], 2);
    ok(r.weight === 25 && /Drop to 25/.test(r.label), '4b below range and RPE 10 -> drop 5 ' + r.label);
    r = await sug([[1, 0, 30, 15, 10], [1, 1, 30, 15, 10]], 2);
    ok(r.weight === 30 && /RPE 10/.test(r.label), '4c RPE 10 alone -> repeat ' + r.label);
    const six = [[6, 0, 30, 9], [6, 1, 30, 9], [6, 2, 30, 9]];
    r = await sug(six, 7);
    ok(r.weight === 35 && /35–40/.test(r.label), '5 range drops in week 7 -> +5 to +10 ' + r.label);
    const cap = [[6, 0, 55, 12], [6, 1, 55, 12], [6, 2, 55, 12]];
    r = await sug(cap, 7);
    ok(r.weight === 55 && /At 55 lb: add reps/.test(r.label) && /aim for 13 reps/.test(r.label), '6a at 55 lb -> add reps first (up to 5 past the range) ' + r.label);
    const maxed = [[7, 0, 55, 13], [7, 1, 55, 13], [7, 2, 55, 13]];
    r = await sug(maxed, 8);
    ok(r.weight === 55 && /4-second lowering/.test(r.label), '6b reps maxed at 55 lb -> next step is a 4-second lowering ' + r.label);
    r = await sug(maxed, 8, 'gym');
    ok(r.weight === 60, '6c the 55 lb cap is for dumbbell setups, not gym ' + r.label);
    r = await sug(six.map(x => [6, x[1], 30, null]), 7);
    ok(r.weight === 30 && /log your reps/.test(r.label), 'no reps logged -> asks for reps ' + r.label);
    ok(await page.evaluate(() => BW_EXERCISES.has('pullups') && getSuggestedWeight('d1', 'pullups', 3, 3) === null), 'bodyweight lifts get no suggestion');
    ok(await page.evaluate(() => parseFloat(getComputedStyle(Object.assign(document.body.appendChild(document.createElement('div')), { className: 'session-suggestion' })).fontSize) >= 14), 'suggestion text is 14px or larger');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t10(b) {
    console.log('t10 rep PRs and estimated 1RM');
    const { page, ctx, errs } = await fresh(b);
    const seed = (logs, week) => page.evaluate(([logs, week]) => {
      localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastLength', 'full'); localStorage.setItem('lastSetup', 'home'); _exCache = {};
      logs.forEach(l => saveSet(l[0], 'd1', 'goblet-squat', l[1], String(l[2]), true, String(l[3]), ''));
      activeWeek = week;
    }, [logs, week]);
    const summary = async (logs, week) => {
      await seed(logs, week);
      await page.evaluate(() => { startSession('d1'); endSession(); });
      return page.evaluate(() => { const prs = document.querySelector('#sessionBody .summary-prs'); return prs ? prs.textContent : ''; });
    };
    // PR list: more reps at the top weight, plus est. 1RM
    await seed([[1, 0, 55, 12], [2, 0, 55, 14]], 2);
    let pr = await page.evaluate(() => getAllPRs()['goblet-squat']);
    ok(pr.val === 55 && pr.topReps === 14 && pr.e1rm === 81, 'best reps + Epley 1RM ' + JSON.stringify(pr));
    ok(pr.repsNew && pr.e1rmNew && pr.anyNew && !pr.isNew, 'reps PR counts as new this week even though weight is not');
    await page.evaluate(() => renderPRs());
    const html = await page.evaluate(() => document.getElementById('prsContainer').textContent);
    ok(/Week 2 · 14 reps/.test(html) && /New55lb/.test(html) && !/1RM/.test(html), 'PR row shows the week, reps and badge ' + html);
    await seed([[1, 0, 55, 12], [2, 0, 55, 14]], 3);
    ok(await page.evaluate(() => !getAllPRs()['goblet-squat'].anyNew), 'not new in a later week');
    await seed([[1, 0, 55, 12], [2, 0, 55, 14], [2, 1, 50, 20]], 2);
    pr = await page.evaluate(() => getAllPRs()['goblet-squat']);
    ok(pr.val === 55 && pr.topReps === 14 && pr.e1rm === 83, 'est. 1RM takes the best across weights ' + pr.e1rm);
    // workout summary
    ok((await summary([[1, 0, 55, 12], [2, 0, 55, 14]], 2)).includes('55 × 14 (was 55 × 12)'), 'summary shows "55 × 14 (was 55 × 12)"');
    ok((await summary([[1, 0, 30, 12], [2, 0, 35, 8]], 2)).includes('35 lbs'), 'heavier weight is still a PR');
    ok((await summary([[1, 0, 55, 12], [2, 0, 55, 12]], 2)) === '', 'same reps is not a PR');
    ok((await summary([[1, 0, 55, 12], [2, 0, 55, 10]], 2)) === '', 'fewer reps is not a PR');
    ok((await summary([[1, 0, 55, 12], [2, 0, 50, 20]], 2)) === '', 'lighter weight, never lifted at before, is not a PR');
    ok((await summary([[2, 0, 55, 12]], 2)).includes('55 lbs'), 'first time lifting counts as a weight PR');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t11(b) {
    console.log('t11 exercise history sheet');
    const { page, ctx, errs } = await fresh(b);
    // Chart.js comes from a CDN: stub it and record what the sheet asks it to draw.
    await page.route(/cdnjs/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.__charts=[];window.__destroyed=0;window.Chart=function(el,cfg){window.__charts.push(cfg);this.destroy=function(){window.__destroyed++;};};' }));
    const seed = logs => page.evaluate(logs => {
      localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastLength', 'full'); localStorage.setItem('lastSetup', 'home'); _exCache = {};
      logs.forEach(l => saveSet(l[0], l[4] || 'd1', l[5] || 'goblet-squat', l[1], l[2] === null ? '' : String(l[2]), true, String(l[3]), ''));
      activeWeek = 7;
    }, logs);
    await seed([[1, 0, 30, 12], [1, 1, 30, 12], [2, 0, 35, 10], [3, 0, 35, 12], [3, 1, 35, 11]]);
    await page.evaluate(() => openExHistory('goblet-squat'));
    await page.waitForFunction(() => window.__charts && window.__charts.length === 1);
    ok(await page.evaluate(() => document.getElementById('exHistSheet').classList.contains('open')), 'sheet opens');
    ok((await page.textContent('#exHistTitle')).includes('Goblet Squat'), 'title is the lift');
    const cfg = await page.evaluate(() => { const c = __charts[0]; return { type: c.type, labels: c.data.labels, sets: c.data.datasets.map(d => [d.label, d.data]) }; });
    ok(cfg.type === 'line' && JSON.stringify(cfg.labels) === '["Wk 1","Wk 2","Wk 3"]', 'line chart, one point per week ' + cfg.labels);
    ok(JSON.stringify(cfg.sets[0]) === '["Top set (lb)",[30,35,35]]', 'top-set weight per week ' + JSON.stringify(cfg.sets[0]));
    ok(JSON.stringify(cfg.sets[1]) === '["Est. 1RM (lb)",[42,47,49]]', 'Epley 1RM per week ' + JSON.stringify(cfg.sets[1]));
    const rows = await page.$$eval('.hist-session', r => r.map(x => x.textContent));
    ok(rows.length === 3 && /Wk 3/.test(rows[0]) && /35 × 12 · 35 × 11/.test(rows[0]) && /Wk 1/.test(rows[2]), 'sessions newest first as weight × reps ' + JSON.stringify(rows[0]));
    await page.click('#exHistSheet .info-modal-close');
    ok(await page.evaluate(() => !document.getElementById('exHistSheet').classList.contains('open') && __destroyed === 1), 'close button closes and frees the chart');
    await page.evaluate(() => openExHistory('goblet-squat'));
    await page.waitForFunction(() => __charts.length === 2);
    await page.keyboard.press('Escape');
    ok(await page.evaluate(() => !document.getElementById('exHistSheet').classList.contains('open')), 'escape closes');
    // only the last 5 sessions are listed
    await seed([1, 2, 3, 4, 5, 6, 7].map(w => [w, 0, 30 + w, 10]));
    await page.evaluate(() => openExHistory('goblet-squat'));
    ok((await page.$$('.hist-session')).length === 5 && /Wk 7/.test(await page.textContent('.hist-session')), 'last 5 sessions only');
    await page.evaluate(() => closeExHistory());
    // from the PRs list
    await page.evaluate(() => { showSection('progress', document.querySelector('[onclick*="showSection(\'progress\'"]')); showProgTab('prs', null); renderPRs(); });
    await page.click('#prsContainer .pr-row');
    ok(/Goblet Squat/.test(await page.textContent('#exHistTitle')) && await page.evaluate(() => document.getElementById('exHistSheet').classList.contains('open')), 'tapping a PR card opens its history');
    await page.evaluate(() => closeExHistory());
    // from workout mode
    await page.evaluate(() => { startSession('d1'); renderSessionNav(1); });
    await page.click('.session-ex-card .session-ex-hist-btn');
    ok(/Goblet Squat/.test(await page.textContent('#exHistTitle')) && await page.evaluate(() => document.getElementById('exHistSheet').classList.contains('open')), 'history button in workout mode');
    await page.evaluate(() => closeExHistory());
    // nothing logged
    await page.evaluate(() => openExHistory('rdl'));
    ok(/No sets logged/.test(await page.textContent('#exHistBody')), 'empty state');
    await page.evaluate(() => closeExHistory());
    // bodyweight lift charts reps
    await seed([[1, 0, null, 8, 'd3', 'pullups'], [2, 0, null, 10, 'd3', 'pullups']]);
    const before = await page.evaluate(() => __charts.length);
    await page.evaluate(() => openExHistory('pullups'));
    await page.waitForFunction(n => __charts.length === n + 1, before);
    const bw = await page.evaluate(() => { const c = __charts[__charts.length - 1]; return c.data.datasets.map(d => [d.label, d.data]); });
    ok(bw.length === 1 && JSON.stringify(bw[0]) === '["Best reps",[8,10]]', 'bodyweight lift charts reps ' + JSON.stringify(bw));
    ok(/8 reps/.test(await page.textContent('.hist-session-sets')) || /10 reps/.test(await page.textContent('.hist-session-sets')), 'bodyweight sets shown as reps');
    await page.evaluate(() => closeExHistory());
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    // offline: chart fails, list still shown
    const c2 = await b.newContext(); const p2 = await c2.newPage();
    await p2.route(/jsdelivr/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
    await p2.route(/cdnjs/, r => r.abort());
    await p2.addInitScript(() => { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastLength', 'full'); localStorage.setItem('lastSetup', 'home'); sessionStorage.setItem('init', '1'); } });
    await p2.goto(URL); await p2.waitForTimeout(200);
    await p2.evaluate(() => { hideLoginScreen(); initApp(); buildTrackers(); renderDay(); saveSet(1, 'd1', 'goblet-squat', 0, '30', true, '12', ''); openExHistory('goblet-squat'); });
    await p2.waitForSelector('#exHistChartWrap.hist-note');
    ok(/needs a connection/.test(await p2.textContent('#exHistChartWrap')) && (await p2.$$('.hist-session')).length === 1, 'offline: message shown, sessions still listed');
    await c2.close();
    await ctx.close();
  },
  async t12(b) {
    console.log('t12 workout-mode tap targets and text size (390px wide)');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    const boxes = sel => page.$$eval(sel, els => els.filter(e => e.getBoundingClientRect().width > 0).map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    const big = (list, what) => ok(list.length > 0 && list.every(([w, h]) => w >= 44 && h >= 44), what + ' >= 44x44 ' + JSON.stringify(list.slice(0, 3)));
    // text under 12px, among visible elements that hold their own text
    const small = root => page.evaluate(root => { const out = []; const el0 = document.querySelector(root); if (!el0) return ['missing ' + root]; el0.querySelectorAll('*').forEach(el => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') return; const own = Array.prototype.some.call(el.childNodes, n => n.nodeType === 3 && n.textContent.trim()); if (own && parseFloat(cs.fontSize) < 12) out.push((el.className || el.tagName) + ' ' + cs.fontSize + ' "' + el.textContent.trim().slice(0, 18) + '"'); }); return out; }, root);
    const noOverflow = what => page.evaluate(() => { const m = document.getElementById('sessionModal'); return m.scrollWidth <= m.clientWidth + 1 && document.getElementById('sessionBody').scrollWidth <= document.getElementById('sessionBody').clientWidth + 1; }).then(v => ok(v, what + ' fits the screen width'));
    await page.evaluate(() => startSession('d1'));
    // warm-up
    big(await boxes('#sessionBody .wu-check'), 'warm-up check');
    big(await boxes('#sessionBody .wu-timer-btn'), 'warm-up START');
    big(await boxes('.session-end-btn'), 'Finish');
    let sm = await small('#sessionModal'); ok(sm.length === 0, 'warm-up text >= 12px ' + sm.slice(0, 4).join(' | '));
    await noOverflow('warm-up');
    // lift with a finished set, so rest strip and RPE chips show too
    await page.evaluate(() => renderSessionNav(1));
    await page.fill('#sinp-goblet-squat-0', '30'); await page.fill('#sreps-goblet-squat-0', '12');
    await page.click('#sdone-goblet-squat-0');
    big(await boxes('.session-done-btn'), 'set check');
    sm = await small('#sessionModal'); ok(sm.length === 0, 'lift screen text >= 12px ' + sm.slice(0, 4).join(' | '));
    await noOverflow('lift screen');
    ok(await page.evaluate(() => { const r = document.getElementById('srow-goblet-squat-0').getBoundingClientRect(), c = document.getElementById('sdone-goblet-squat-0').getBoundingClientRect(); return c.right <= r.right + 1 && c.left >= r.left; }), 'check button stays inside its row');
    // swap sheet
    await page.click('.session-ex-card .swap-btn');
    sm = await small('#swapSheet'); ok(sm.length === 0, 'swap sheet text >= 12px ' + sm.slice(0, 4).join(' | '));
    await page.keyboard.press('Escape');
    // timed hold
    await page.evaluate(() => { const i = session.exercises.findIndex(e => e.id === 'side-plank'); if (i < 0) { closeSession(); startSession('d3'); } const j = session.exercises.findIndex(e => e.id === 'side-plank'); renderSessionNav(j + 1); });
    big(await boxes('.hold-row .pt-btn'), 'hold START');
    big(await boxes('.hold-row .session-done-btn'), 'hold set check');
    sm = await small('#sessionModal'); ok(sm.length === 0, 'hold screen text >= 12px ' + sm.slice(0, 4).join(' | '));
    await noOverflow('hold screen');
    // cardio + summary
    await page.evaluate(() => { if (hasCardio()) renderSessionNav(session.exercises.length + 1); });
    sm = await small('#sessionModal'); ok(sm.length === 0, 'cardio screen text >= 12px ' + sm.slice(0, 4).join(' | '));
    await page.evaluate(() => { endSession(); });
    big(await boxes('#sessionBody .cd-btn'), 'cool-down START');
    sm = await small('#sessionModal'); ok(sm.length === 0, 'summary text >= 12px ' + sm.slice(0, 4).join(' | '));
    await noOverflow('summary');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t13(b) {
    console.log('t13 confirm Finish');
    const { page, ctx, errs } = await fresh(b);
    const open = () => page.evaluate(() => document.getElementById('finishSheet').classList.contains('open'));
    const ended = () => page.evaluate(() => !!document.querySelector('#sessionBody .session-summary'));
    const planned = () => page.evaluate(() => session.exercises.reduce((n, e) => n + setsFor(e, session.week), 0));
    await page.evaluate(() => startSession('d1'));
    const total = await planned();
    // nothing ticked: all sets are left
    await page.click('.session-end-btn');
    ok(await open() && !(await ended()), 'Finish opens the sheet and does not end the workout');
    ok((await page.textContent('#finishTitle')) === 'Finish with ' + total + ' sets left?', 'title counts every unticked set: ' + (await page.textContent('#finishTitle')));
    ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 'finishKeep'), 'Keep going has focus');
    await page.click('#finishKeep');
    ok(!(await open()) && !(await ended()), 'Keep going closes the sheet, workout continues');
    await page.click('.session-end-btn');
    await page.keyboard.press('Escape');
    ok(!(await open()) && !(await ended()), 'Escape = Keep going');
    await page.click('.session-end-btn');
    await page.mouse.click(5, 5);
    ok(!(await open()) && !(await ended()), 'tapping outside = Keep going');
    // tick one set: one fewer
    await page.evaluate(() => { renderSessionNav(1); });
    await page.fill('#sinp-goblet-squat-0', '30'); await page.fill('#sreps-goblet-squat-0', '12');
    await page.click('#sdone-goblet-squat-0');
    await page.click('.session-end-btn');
    ok((await page.textContent('#finishTitle')) === 'Finish with ' + (total - 1) + ' sets left?', 'count drops as sets are ticked');
    await page.click('#finishKeep');
    // exactly one left: singular
    await page.evaluate(() => { let skip = true; session.exercises.forEach(ex => { for (let s = 0; s < setsFor(ex, session.week); s++) { if (ex.id === 'goblet-squat' && s === 1 && skip) { skip = false; continue; } saveSet(session.week, 'd1', ex.id, s, '20', true, '10', ''); } }); });
    await page.click('.session-end-btn');
    ok((await page.textContent('#finishTitle')) === 'Finish with 1 set left?', 'singular: ' + (await page.textContent('#finishTitle')));
    // Up next / cardio entry points ask too
    await page.click('#finishKeep');
    await page.evaluate(() => renderSessionNav(session.exercises.length));
    const entry = await page.$('#sessionBody [onclick*="requestFinish"]');
    ok(!!entry, 'last exercise has a finish shortcut');
    if (entry) { await entry.click(); ok(await open() && !(await ended()), 'the shortcut asks too'); await page.click('#finishKeep'); }
    // confirm
    await page.click('.session-end-btn');
    await page.click('.confirm-btn.destructive');
    ok(await ended() && !(await open()), 'Finish in the sheet ends the workout and shows the summary');
    ok(await page.evaluate(() => loadDuration(session.week, 'd1') >= 1), 'duration saved');
    // after the summary, nothing to confirm
    await page.evaluate(() => requestFinish());
    ok(!(await open()), 'no sheet over the summary');
    // everything ticked: no sheet
    await page.evaluate(() => { closeSession(); startSession('d1'); session.exercises.forEach(ex => { for (let s = 0; s < setsFor(ex, session.week); s++) saveSet(session.week, 'd1', ex.id, s, '20', true, '10', ''); }); });
    await page.click('.session-end-btn');
    ok(!(await open()) && await ended(), 'all sets ticked: finishes straight away');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t14(b) {
    console.log('t14 rest between exercises');
    const { page, ctx, errs } = await fresh(b);
    const rest = () => page.evaluate(() => ({ on: session.restActive && session.restRemaining > 0, total: session.restTotal, nav: session.currentExIdx, next: (document.querySelector('.session-rest-next') || {}).textContent || '' }));
    await page.evaluate(() => { startSession('d1'); renderSessionNav(1); });
    // a set with another set to follow: ordinary rest, no preview
    await page.click('#sdone-goblet-squat-0');
    let r = await rest();
    ok(r.on && r.next === '', 'mid-exercise rest has no next-exercise line');
    // last set of the exercise: transition rest + preview
    await page.click('#sdone-goblet-squat-1');
    r = await rest();
    ok(r.on && r.total === 90, 'transition rest runs, 90 s ' + r.total);
    ok(/Rest, then/.test(r.next) && /Incline DB Press/.test(r.next) && /2 × 12–15/.test(r.next), 'rest strip previews the next exercise ' + r.next);
    // tap it: go there, rest keeps running, preview goes away
    await page.click('.session-rest-next');
    r = await rest();
    ok(r.nav === 2 && r.on && r.next === '', 'tapping goes to the next exercise, rest continues, no repeat preview');
    ok((await page.textContent('.session-ex-name')).includes('Incline DB Press'), 'now on the next exercise');
    // between accessories and core the transition is 60 s
    await page.evaluate(() => { skipRest(); renderSessionNav(session.exercises.findIndex(e => e.id === 'pallof-press') + 1); });
    await page.click('#sdone-pallof-press-0');
    r = await rest();
    ok(r.on && r.total === 45 && r.next === '', 'pallof between-set rest is its own 45 s ' + r.total);
    await page.click('#sdone-pallof-press-1');
    r = await rest();
    ok(r.on && r.total === 60 && /Plank/.test(r.next), 'core to core: 60 s and Plank is next ' + r.total + ' ' + r.next);
    // the final exercise has nothing to rest before
    await page.evaluate(() => { skipRest(); renderSessionNav(session.exercises.findIndex(e => e.id === 'plank') + 1); saveHold('plank', 1, 30, true); });
    r = await rest();
    ok(!r.on && r.next === '', 'no transition rest after the last exercise');
    ok(await page.evaluate(() => !document.querySelector('#sessionRestZone .session-rest-strip')), 'no rest strip');
    // a stale preview doesn't leak into a normal rest
    await page.evaluate(() => { startSessionRest(30); });
    ok(await page.evaluate(() => session.restNext === null), 'plain rest clears the preview');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t15(b) {
    console.log('t15 hip warm-up and cool-down split');
    const { page, ctx, errs } = await fresh(b);
    const d = await page.evaluate(() => {
      var tm = function (id) { return JSON.stringify(HIP_MOVES[id].timer || null); };
      var cd = {};
      ['d1', 'd3', 'd5'].forEach(function (k) { startSession(k); cd[k] = (COOLDOWN_DATA[k] || []).map(function (c) { return c.name + '|' + !!c.hip; }); });
      return { wu: HIP_WARMUP.slice(), cu: HIP_COOLDOWN.slice(), couchW: tm('couch-stretch-warm'), couchC: tm('couch-stretch-cool'), fig: tm('figure-4'), n90: tm('hip-90-90-hold'), ham: tm('ham-stretch-band'), walks: tm('lateral-walks'), info: !!(EX_INFO['lateral-walks'] && EX_INFO['ham-stretch-band']), cd: cd };
    });
    ok(d.wu.join() === 'couch-stretch-warm,hip-90-90,lateral-walks', 'warm-up hip moves ' + d.wu);
    ok(d.cu.join() === 'couch-stretch-cool,figure-4,hip-90-90-hold,ham-stretch-band', 'cool-down hip moves ' + d.cu);
    ok(d.couchW === '[["L",45],["R",45],["R",45]]', 'warm-up couch stretch L45 R45 R45 ' + d.couchW);
    ok(d.couchC === '[["L",45],["R",45]]', 'cool-down couch stretch round 2 L45 R45 ' + d.couchC);
    ok(d.fig === '[["L",45],["R",45],["R",45]]', 'figure-4 ' + d.fig);
    ok(d.n90 === '[["H",30]]' || /30/.test(d.n90), '90/90 right hold 30 s ' + d.n90);
    ok(d.ham === '[["L",30],["R",30],["R",30]]', 'band hamstring L30 R30 R30 ' + d.ham);
    ok(d.walks === 'null', 'lateral walks are rep-based, no timer');
    ok(d.info, 'new moves have info entries');
    ['d1', 'd3', 'd5'].forEach(function (k) {
      var rows = d.cd[k];
      ok(rows.length === 9 && rows.slice(0, 4).every(function (r) { return /\|true$/.test(r); }) && rows.slice(4).every(function (r) { return /\|false$/.test(r); }), k + ' cool-down: 4 hip stretches, then the 2 upper-body stretches (t35), foam rolls and child pose ' + rows.length);
    });
    // completing only some hip rows doesn't count; all of them does
    const r = await page.evaluate(() => {
      var ds = hipDateStr(); localStorage.removeItem('hips:' + ds);
      startSession('d1'); endSession();
      var rows = document.querySelectorAll('.summary-cooldown-row[data-hip="1"]');
      var out = { n: rows.length };
      rows[0].classList.add('cd-done'); rows[1].classList.add('cd-done'); checkCooldownHips();
      out.partial = localStorage.getItem('hips:' + ds);
      for (var i = 0; i < rows.length; i++) rows[i].classList.add('cd-done');
      checkCooldownHips();
      var st = JSON.parse(localStorage.getItem('hips:' + ds) || 'null');
      out.full = !!(st && st.c === 1 && st.d.slice(0, 7).every(Boolean)); // stretch moves only; the strength finish is t31
      return out;
    });
    ok(r.n === 4, 'summary has 4 hip rows ' + r.n);
    ok(r.partial === null, 'partial cool-down does not mark Daily Hips');
    ok(r.full, 'full hip cool-down marks Daily Hips complete');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t16(b) {
    console.log('t16 Daily Hips: nine moves, Morning reset, morning stiffness');
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) errs.push(String(e)); });
    await page.route(/jsdelivr/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
    await page.route(/cdnjs/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.__charts=[];window.Chart=function(el,cfg){window.__charts.push(cfg);this.destroy=function(){};};' }));
    await page.addInitScript(() => { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastLength', 'full'); localStorage.setItem('lastSetup', 'home'); sessionStorage.setItem('init', '1'); } });
    await page.goto(URL); await page.waitForTimeout(200);
    await page.evaluate(() => { hideLoginScreen(); initApp(); buildTrackers(); renderDay(); openHips(); });
    // nine moves (seven stretches + the t31 strength finish) with timers where they should have them
    let r = await page.evaluate(() => ({ ids: HIP_DAILY.join(), rows: document.querySelectorAll('#hipsList .wu-row').length, timers: document.querySelectorAll('#hipsList .pt-btn').length, back: JSON.stringify(HIP_MOVES['hip-90-90-back'].timer), ham: JSON.stringify(HIP_MOVES['ham-stretch-band'].timer), last: HIP_DAILY[6], info: !!EX_INFO['hip-90-90-back'] }));
    ok(r.rows === 9, 'nine moves listed ' + r.rows);
    ok(r.last === 'glute-bridges' && /hip-90-90-hold,hip-90-90-back,ham-stretch-band,glute-bridges,/.test(r.ids), 'order: 90/90 front, 90/90 back, hamstring, bridges ' + r.ids);
    ok(r.timers === 5, 'timers on the five timed moves ' + r.timers);
    ok(r.back === '[["H",45]]', '90/90 back-position hold 45 s ' + r.back);
    ok(r.ham === '[["L",30],["R",30],["R",30]]', 'band hamstring 30 s per side + 30 s right');
    ok(r.info, '90/90 back has an info entry');
    // Morning reset: one move alone does not count, both do, and the streak counts it
    r = await page.evaluate(() => { localStorage.removeItem('hips:' + hipDateStr()); renderHips(); return { rows: document.querySelectorAll('#hipsMorning .wu-row').length }; });
    ok(r.rows === 2, 'morning reset has two rows ' + r.rows);
    await page.click('#hipsMorning .wu-check >> nth=0');
    ok(await page.evaluate(() => !hipsDoneOn(hipDateStr())), 'one reset move is not enough');
    await page.click('#hipsMorning .wu-check >> nth=1');
    r = await page.evaluate(() => { var st = loadHipDay(hipDateStr()); return { c: st.c, rr: st.r, d: st.d.length, streak: hipStreak(), banner: document.getElementById('hipsDoneNote').textContent }; });
    ok(r.c === 1 && r.rr === 1 && r.d === 0, 'both reset moves complete the day without ticking the nine ' + JSON.stringify(r));
    ok(r.streak === 1, 'counts toward the streak ' + r.streak);
    ok(/morning reset/.test(r.banner), 'banner says morning reset ' + r.banner);
    // the reset timer path (couch round L/R)
    r = await page.evaluate(() => { localStorage.removeItem('hips:' + hipDateStr()); renderHips(); return JSON.stringify(hipMove('couch-stretch-cool').phases.map(function (p) { return p.secs; })); });
    ok(r === '[45,5,45]', 'reset couch round is 45 s per side ' + r);
    // recheck: morning stiffness saves, shows in history, and charts
    await page.fill('#hipBendIn', '2'); await page.fill('#hipFaberIn', '1.5');
    await page.click('.hips-save');
    ok((await page.textContent('#hipCheckMsg')).includes('three'), 'all three numbers are required');
    await page.fill('#hipBendIn', '2'); await page.fill('#hipFaberIn', '1.5'); await page.fill('#hipStiffIn', '6');
    await page.click('.hips-save');
    await page.waitForTimeout(150);
    r = await page.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('hipChecks')), cells: [].map.call(document.querySelectorAll('.hips-table tbody tr:last-child td'), function (t) { return t.textContent; }), charts: window.__charts.length, data: window.__charts.length ? window.__charts[window.__charts.length - 1].data.datasets[0].data : null, vis: getComputedStyle(document.querySelector('.hips-chart-wrap')).display, wide: document.documentElement.scrollWidth <= 390 }));
    ok(r.saved.length === 1 && r.saved[0].stiff === 6 && r.saved[0].bend === 2, 'saved with stiffness ' + JSON.stringify(r.saved));
    ok(r.cells.length === 4 && r.cells[3] === '6', 'history shows the morning column ' + r.cells);
    ok(r.charts >= 1 && JSON.stringify(r.data) === '[6]' && r.vis === 'block', 'stiffness chart drawn ' + JSON.stringify(r.data));
    ok(r.wide, 'page fits 390 px');
    // old checks without stiffness still render
    ok(await page.evaluate(() => document.querySelector('.hips-table tbody tr:first-child td:last-child').textContent.trim() === '—'), 'baseline row shows a dash');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t17(b) {
    console.log('t17 Hip Hook guided move');
    const { page, ctx, errs } = await fresh(b);
    await page.evaluate(() => { openHips(); });
    // off: hidden everywhere
    let r = await page.evaluate(() => { startSession('d1'); endSession(); return { daily: getComputedStyle(document.getElementById('hipsHookPanel')).display, daily7: document.querySelectorAll('#hipsList .wu-row').length, cd: document.querySelectorAll('.summary-cooldown-row').length, hookCd: !!document.querySelector('.summary-cooldown-name .hip-info[onclick*="hip-hook"]'), box: !!document.getElementById('hasHipHookIn') && !document.getElementById('hasHipHookIn').checked }; });
    ok(r.daily === 'none' && r.cd === 9 && !r.hookCd && r.box, 'off: no Hip Hook in Daily Hips or the cool-down ' + JSON.stringify(r));
    // turn on in the setting
    await page.evaluate(() => { closeSession(); openHips(); });
    await page.check('#hasHipHookIn');
    r = await page.evaluate(() => ({ pref: localStorage.getItem('hasHipHook'), vis: getComputedStyle(document.getElementById('hipsHookPanel')).display, first: document.querySelector('#hipsHook .wu-name').textContent, daily: document.querySelectorAll('#hipsList .wu-row').length, above: document.getElementById('hipsHookPanel').compareDocumentPosition(document.getElementById('hipsList')) & Node.DOCUMENT_POSITION_FOLLOWING, phases: hipHookPhases().map(function (p) { return p.label + ':' + p.secs; }).join(), fields: document.querySelectorAll('#hipsHookSettings input[type=number]').length }));
    ok(r.pref === '1' && r.vis === 'block' && /Hip Hook/.test(r.first) && r.above, 'on: Hip Hook shows first in Daily Hips ' + JSON.stringify(r));
    ok(r.daily === 9, 'the nine daily moves are unchanged ' + r.daily);
    ok(r.phases === 'Right · Psoas:90,Right · Iliacus:60,Switch:5,Left · Psoas:90,Left · Iliacus:60,Switch:5,Right · Extra:30', 'phases start right, then left, then the right extra ' + r.phases);
    ok(r.fields === 3, 'three editable durations');
    // editable durations
    await page.fill('#hipHook_psoas', '120'); await page.dispatchEvent('#hipHook_psoas', 'change');
    await page.fill('#hipHook_extra', '0'); await page.dispatchEvent('#hipHook_extra', 'change');
    r = await page.evaluate(() => ({ saved: localStorage.getItem('hipHookSecs'), phases: hipHookPhases().map(function (p) { return p.label + ':' + p.secs; }).join(), dur: document.querySelector('#hipsHook .wu-duration').textContent }));
    ok(/"psoas":120/.test(r.saved) && /Right · Psoas:120/.test(r.phases) && !/Extra/.test(r.phases), 'edited durations are used ' + r.phases);
    ok(/^120s\+60s\/side/.test(r.dur), 'row shows the edited dose ' + r.dur);
    // never blocks Daily Hips: all nine moves done without the hook completes the day
    r = await page.evaluate(() => { localStorage.removeItem('hips:' + hipDateStr()); renderHips(); for (var i = 0; i < HIP_DAILY.length; i++) toggleHipItem(i); var st = loadHipDay(hipDateStr()); return { c: st.c, h: !!st.h, streak: hipStreak() }; });
    ok(r.c === 1 && !r.h && r.streak === 1, 'hook not done, day still completes ' + JSON.stringify(r));
    // the hook has its own tick, separate from the day
    await page.evaluate(() => { localStorage.removeItem('hips:' + hipDateStr()); renderHips(); });
    await page.click('#hipsHook .wu-check');
    r = await page.evaluate(() => { var st = loadHipDay(hipDateStr()); return { h: st.h, c: !!st.c }; });
    ok(r.h === true && !r.c, 'ticking the hook does not complete the day ' + JSON.stringify(r));
    // info sheet: card text, video slot, no hard-coded link
    await page.evaluate(() => showExInfo('hip-hook', 'Hip Hook'));
    r = await page.evaluate(() => { var t = document.getElementById('exInfoBody').textContent; return { steps: ['Find the spot', 'Set up', 'Ease on', 'Psoas', 'Iliacus', 'Get off slowly'].every(function (x) { return t.indexOf(x) >= 0; }), stop: /pulse under the tip/.test(t), easy: /leaning into a wall/.test(t), slot: !!document.querySelector('#exInfoBody .ex-video-block'), dv: !!DEFAULT_VIDEOS['Hip Hook'] }; });
    ok(r.steps && r.stop && r.easy, 'info sheet has the six steps and the safety text ' + JSON.stringify(r));
    ok(r.slot && !r.dv, 'video slot present, no default link');
    await page.evaluate(() => closeExInfo && closeExInfo());
    // cool-down: hook row first, not counted
    r = await page.evaluate(() => { localStorage.removeItem('hips:' + hipDateStr()); startSession('d1'); endSession(); var rows = document.querySelectorAll('.summary-cooldown-row'); return { n: rows.length, first: rows[0].querySelector('.summary-cooldown-name').textContent, firstHip: rows[0].getAttribute('data-hip'), hips: document.querySelectorAll('.summary-cooldown-row[data-hip="1"]').length, btn: !!rows[0].querySelector('.pt-btn') }; });
    ok(r.n === 10 && /Hip Hook/.test(r.first) && r.firstHip === null && r.hips === 4 && r.btn, 'cool-down: optional hook first, still 4 counted hip rows ' + JSON.stringify(r));
    r = await page.evaluate(() => { var rows = document.querySelectorAll('.summary-cooldown-row[data-hip="1"]'); for (var i = 0; i < rows.length; i++) rows[i].classList.add('cd-done'); checkCooldownHips(); return !!loadHipDay(hipDateStr()).c; });
    ok(r, 'finishing the four hip stretches completes Daily Hips without the hook');
    // the hook's cool-down timer uses its phases
    r = await page.evaluate(() => { var c = cooldownList('d1')[0]; return cooldownPhases(c).length; });
    ok(r === 5, 'cool-down hook timer phases (extra disabled) ' + r);
    // synced and backed up
    ok(await page.evaluate(() => isBackupKey('hasHipHook') && isBackupKey('hipHookSecs')), 'settings are in backups');
    // turning it off hides it again
    await page.evaluate(() => { closeSession(); openHips(); });
    await page.uncheck('#hasHipHookIn');
    r = await page.evaluate(() => { startSession('d1'); endSession(); return { vis: getComputedStyle(document.getElementById('hipsHookPanel')).display, cd: document.querySelectorAll('.summary-cooldown-row').length }; });
    ok(r.vis === 'none' && r.cd === 9, 'off again: hidden everywhere ' + JSON.stringify(r));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t18(b) {
    console.log('t18 workout notes');
    const { page, ctx, errs } = await fresh(b);
    // log a set so the Log tab has a card, then finish the workout
    await page.evaluate(() => { startSession('d1'); saveSet(1, 'd1', EXERCISES.d1[0].id, 0, '50', true, '10', ''); endSession(); });
    let r = await page.evaluate(() => { var t = document.getElementById('summaryNote'); return { has: !!t, fs: parseFloat(getComputedStyle(t).fontSize), h: t.getBoundingClientRect().height, wide: document.getElementById('sessionBody').scrollWidth <= document.getElementById('sessionBody').clientWidth }; });
    ok(r.has && r.fs >= 16 && r.h >= 44, 'summary has a note field, 16 px so iOS does not zoom ' + JSON.stringify(r));
    await page.fill('#summaryNote', 'Felt strong. <b>Left</b> shoulder tight & "clicky"');
    await page.dispatchEvent('#summaryNote', 'change');
    r = await page.evaluate(() => ({ saved: localStorage.getItem('wnote:w1:d1'), key: isBackupKey('wnote:w1:d1') }));
    ok(r.saved === 'Felt strong. <b>Left</b> shoulder tight & "clicky"', 'saved under wnote:w1:d1 ' + r.saved);
    ok(r.key, 'note keys are in backups');
    // it is pushed through pushPrefToSupabase
    r = await page.evaluate(() => { var calls = []; var orig = window.pushPrefToSupabase; window.pushPrefToSupabase = function (k, v) { calls.push(k + '=' + v); }; saveNote(1, 'd1', 'x'); window.pushPrefToSupabase = orig; return calls; });
    ok(r.length === 1 && r[0] === 'wnote:w1:d1=x', 'synced via pushPrefToSupabase ' + r);
    await page.evaluate(() => saveNote(1, 'd1', 'Felt strong. <b>Left</b> shoulder tight & "clicky"'));
    // reopening the summary shows the saved note
    await page.evaluate(() => { startSession('d1'); endSession(); });
    ok(await page.inputValue('#summaryNote') === 'Felt strong. <b>Left</b> shoulder tight & "clicky"', 'summary reloads the note');
    // Log tab shows it (escaped), and it can be edited there
    await page.evaluate(() => { closeSession(); showSection('progress', null); showProgTab('rawlog', null); renderLogHistory(); });
    r = await page.evaluate(() => { var n = document.querySelector('.log-note-text'); return { txt: n && n.textContent, html: n && n.innerHTML.indexOf('<b>') >= 0 }; });
    ok(r.txt === 'Felt strong. <b>Left</b> shoulder tight & "clicky"' && !r.html, 'Log shows the note as text, not HTML ' + r.txt);
    await page.click('.log-note');
    await page.fill('.log-note-input', 'Edited in the log');
    await page.click('.log-note-save');
    r = await page.evaluate(() => ({ saved: localStorage.getItem('wnote:w1:d1'), shown: document.querySelector('.log-note-text').textContent }));
    ok(r.saved === 'Edited in the log' && r.shown === 'Edited in the log', 'edit from the Log tab saves ' + JSON.stringify(r));
    // clearing removes it
    await page.click('.log-note');
    await page.fill('.log-note-input', '');
    await page.click('.log-note-save');
    r = await page.evaluate(() => ({ saved: localStorage.getItem('wnote:w1:d1'), add: !!document.querySelector('.log-note-add') }));
    ok(r.saved === null && r.add, 'clearing removes the note and shows Add a note ' + JSON.stringify(r));
    // notes are per week and day
    r = await page.evaluate(() => { saveNote(1, 'd1', 'a'); saveNote(1, 'd3', 'b'); saveNote(2, 'd1', 'c'); return [loadNote(1, 'd1'), loadNote(1, 'd3'), loadNote(2, 'd1'), loadNote(3, 'd1')].join('|'); });
    ok(r === 'a|b|c|', 'kept per week and day ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t19(b) {
    console.log('t19 supersets');
    const { page, ctx, errs } = await fresh(b);
    const st = () => page.evaluate(() => { const q = s => document.querySelector(s), all = (s, f) => [].map.call(document.querySelectorAll(s), f), tx = n => n.textContent; return { rest: session.restActive, total: session.restTotal, next: session.restNext, tag: q('.session-ss-tag') ? tx(q('.session-ss-tag')) : '', names: all('.session-ex-name', tx), count: tx(q('.session-ex-count')), pill: tx(q('.session-ex-pill.active')), pillDone: q('.session-ex-pill.active').classList.contains('done'), pills: document.querySelectorAll('.session-ex-pill').length, rows: all('.session-set-row', n => n.id.slice(5)), rounds: all('.ss-round', tx), nextRow: q('.next-row') ? q('.next-row').id.slice(5) : '', rpe: q('.rpe-row') ? q('.rpe-row').id : '', note: q('.session-rest-note') ? tx(q('.session-rest-note')) : '' }; });
    // pairs exist on all three days, nothing else is paired
    const pairs = await page.evaluate(() => { var out = {}; ['d1', 'd3', 'd5'].forEach(function (d) { out[d] = exercisesForWeek(1, true)[d].filter(function (e) { return e.pair; }).map(function (e) { return e.slot + '>' + e.pair; }).filter(function (x, i, arr) { return arr.indexOf(x) === i; }).join(); }); return out; });
    ok(pairs.d1 === 'incline-press>chest-row' && pairs.d3 === 'shoulder-press>pullups' && pairs.d5 === 'db-fly>one-arm-row', 'pairs defined ' + JSON.stringify(pairs));
    await page.evaluate(() => { startSession('d1'); renderSessionNav(2); });
    let r = await st();
    ok(/Superset/.test(r.tag) && r.names.length === 2 && /Incline/.test(r.names[0]) && /Chest-Supported/.test(r.names[1]), 'one card shows both lifts ' + r.names);
    ok(r.count === 'Exercises 2–3 of 8' && /Incline.* \+ .*Chest-Supported/.test(r.pill) && r.pills === 8, 'one stop, one pill ' + r.count + ' ' + r.pill + ' ' + r.pills);
    ok(r.rows.join() === 'incline-press-0,chest-row-0,incline-press-1,chest-row-1' && r.rounds.join() === 'Round 1,Round 2', 'rows run round by round ' + r.rows);
    ok(r.nextRow === 'incline-press-0', 'first row is next');
    ok(await page.evaluate(() => { renderSessionNav(3); return session.currentExIdx === 2 && !!document.querySelector('.ss-card'); }), 'the second lift\'s position leads to the same card');
    ok(await page.evaluate(() => { renderSessionNav(1); return !document.querySelector('.session-ss-tag') && /Incline.* \+ .*Row/.test(document.querySelector('.session-next-name').textContent); }), 'unpaired lift has no tag; Up next names the pair');
    await page.click('.session-ex-arrow >> nth=1');
    await page.click('#sdone-incline-press-0');
    r = await st();
    ok(r.rest && r.total === 30 && /^Chest-Supported/.test(r.note) && r.nextRow === 'chest-row-0' && r.rpe === 'rperow-incline-press-0', 'A set 1: 30 s to change over, naming B, RPE under A ' + JSON.stringify(r));
    await page.click('#sdone-chest-row-0');
    r = await st();
    ok(r.rest && r.total === 90 && /^Round 2 · .*Incline/.test(r.note) && r.nextRow === 'incline-press-1', 'round done: one 90 s rest naming round 2 ' + r.note);
    // the other way round: B first, rest still comes once the round is complete
    await page.click('#sdone-chest-row-1');
    r = await st();
    ok(r.rest && r.total === 30 && /^Incline/.test(r.note) && r.nextRow === 'incline-press-1', 'B ticked first: 30 s, naming A');
    await page.click('#sdone-incline-press-1');
    r = await st();
    ok(r.rest && r.total === 90 && r.next && r.next.id === 'hip-thrust' && r.nextRow === '', 'last round: rest leads to the next exercise ' + JSON.stringify(r.next));
    ok(r.pillDone, 'pill is done when both lifts are');
    ok(await page.evaluate(() => loadSet(1, 'd1', 'incline-press', 1).done && loadSet(1, 'd1', 'chest-row', 1).done), 'sets log normally');
    await page.click('.session-rest-next');
    ok(await page.evaluate(() => session.currentExIdx === 4), 'goes past the pair');
    await page.click('.session-ex-arrow >> nth=0');
    ok(await page.evaluate(() => session.currentExIdx === 2 && document.querySelectorAll('.ss-card').length === 1), 'back arrow returns to the pair');
    // other days
    for (const [day, a, bb] of [['d3', 'Shoulder Press', 'Pull-Ups'], ['d5', 'Fly', 'Row']]) {
      r = await page.evaluate((d) => { startSession(d); renderSessionNav(2); return [].map.call(document.querySelectorAll('.ss-card .session-ex-name'), n => n.textContent).join('|'); }, day);
      ok(r.indexOf(a) >= 0 && r.indexOf(bb) > r.indexOf(a), day + ' pair on one card ' + r);
    }
    // a timed hold inside a pair keeps its timer, and finishing it counts as that side of the round
    r = await page.evaluate(() => { localStorage.removeItem(sKey(1, 'd1', 'incline-press', 0)); startSession('d1'); var e = session.exercises[2]; session.exercises[2] = Object.assign({}, e, { id: 'side-plank', label: 'Side Plank', targets: ['2 × 30 sec', '3 × 30 sec', '3 × 45 sec'] }); renderSessionNav(2);
      var o = { btn: document.querySelectorAll('.ss-card .hold-row .pt-btn').length }; toggleSessionSet('d1', 'incline-press', 0, 90, true); o.rest0 = session.restTotal; saveHold('side-plank', 0, 30, true); o.rest1 = session.restTotal; o.card = !!document.querySelector('.ss-card'); o.done = document.getElementById('sdone-side-plank-0').classList.contains('done'); return o; });
    ok(r.btn === 2 && r.rest0 === 30 && r.rest1 === 90 && r.card && r.done, 'timed hold in a pair ' + JSON.stringify(r));
    // a swapped lift keeps its pairing (pairs follow the slot)
    r = await page.evaluate(() => { startSession('d1'); var e = session.exercises[1]; var copy = Object.assign({}, e, { id: 'push-up', label: 'Push-Ups' }); session.exercises[1] = copy; var pt = ssPartner(copy); return pt ? pt.ex.slot : null; });
    ok(r === 'chest-row', 'swapped lift still finds its partner ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t20(b) {
    console.log('t20 offline support');
    const http = require('http'), fs = require('fs'), path = require('path');
    const root = path.join(__dirname, '..');
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
    const srv = http.createServer((q, res) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); res.end(d); } }); });
    await new Promise(r => srv.listen(0, r));
    const base = 'http://localhost:' + srv.address().port + '/';
    try {
      const ctx = await b.newContext({ serviceWorkers: 'allow' });
      const errs = [];
      const page = await ctx.newPage();
      page.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) errs.push(String(e)); });
      await ctx.route(/jsdelivr|cdnjs|googleapis|gstatic|supabase\.co/, r => r.fulfill({ contentType: /css/.test(r.request().url()) ? 'text/css' : 'text/javascript', body: /jsdelivr/.test(r.request().url()) ? 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' : '' }));
      await page.addInitScript(() => { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastLength', 'full'); localStorage.setItem('lastSetup', 'home'); sessionStorage.setItem('init', '1'); } });
      await page.goto(base); await page.waitForTimeout(200);
      // manifest is linked and valid
      let r = await page.evaluate(async () => { var l = document.querySelector('link[rel=manifest]'); var m = l ? await (await fetch(l.href)).json() : null; return { link: !!l, name: m && m.name, display: m && m.display, icons: m && m.icons.map(function (i) { return i.sizes; }).join(), start: m && m.start_url }; });
      ok(r.link && r.name === 'FORGE' && r.display === 'standalone' && r.icons === '192x192,512x512', 'manifest linked and valid ' + JSON.stringify(r));
      const icons = await page.evaluate(async () => { var a = await fetch('icon-192.png'), c = await fetch('icon-512.png'); return a.ok && c.ok; });
      ok(icons, 'icons are served');
      // the worker installs and saves the app
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.waitForFunction(async () => { var k = await caches.keys(); if (!k.length) return false; var c = await caches.open(k[0]); return !!(await c.match('index.html')); }, null, { timeout: 8000 });
      r = await page.evaluate(async () => { var k = await caches.keys(); var c = await caches.open(k[0]); var keys = (await c.keys()).map(function (x) { return new URL(x.url).pathname + (new URL(x.url).host); }); return { names: k, keys: keys.join() }; });
      ok(r.names.length === 1 && /index\.html/.test(r.keys) && /FORGE\.png/.test(r.keys) && /manifest\.webmanifest/.test(r.keys), 'app files are saved ' + r.keys);
      // reload once under the worker so the page is controlled, then go offline
      await page.reload(); await page.waitForTimeout(300);
      ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'page is controlled by the worker');
      await ctx.setOffline(true);
      await page.reload(); await page.waitForTimeout(300);
      await page.evaluate(() => { hideLoginScreen(); initApp(); buildTrackers(); renderDay(); });
      r = await page.evaluate(() => { startSession('d1'); renderSessionNav(1); return { title: document.title, ex: document.querySelector('.session-ex-name') && document.querySelector('.session-ex-name').textContent }; });
      ok(/FORGE|Forge/i.test(r.title) && r.ex, 'offline: app opens and a workout starts ' + JSON.stringify(r));
      await page.evaluate(() => { saveSet(1, 'd1', EXERCISES.d1[0].id, 0, '45', true, '10', ''); });
      ok(await page.evaluate(() => loadSet(1, 'd1', EXERCISES.d1[0].id, 0).done), 'offline: sets log locally');
      await ctx.setOffline(false);
      // worker never handles writes or other hosts
      const src = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
      ok(/req\.method !== 'GET'\) return/.test(src) && !/supabase\.co/.test(src.replace(/\/\/.*$/gm, '')), 'worker skips writes and never caches the Supabase API');
      ok(errs.length === 0, 'no page errors ' + errs.join('|'));
      await ctx.close();
    } finally { srv.close(); }
  },
  async t21(b) {
    console.log('t21 type scale tokens');
    const fs = require('fs'), path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    ok(!/font-size:\s*\d/.test(src), 'no font-size is a raw number');
    ok(!/font-weight:\s*650/.test(src), 'no font-weight 650');
    const used = [...new Set((src.match(/font-size:var\(--fs-[a-z]+\)/g) || []).map(x => x.slice(14, -1)))].sort().join();
    ok(used === '--fs-body,--fs-caption,--fs-display,--fs-headline,--fs-hero,--fs-label,--fs-title', 'only the seven tokens are used ' + used);
    const { page, ctx, errs } = await fresh(b);
    const tok = await page.evaluate(() => { var cs = getComputedStyle(document.documentElement); return ['hero', 'display', 'title', 'headline', 'body', 'caption', 'label'].map(function (n) { return cs.getPropertyValue('--fs-' + n).trim(); }).join(); });
    ok(tok === '48px,34px,22px,17px,15px,13px,12px', 'token values ' + tok);
    const sizes = await page.evaluate(() => { var set = {}; document.querySelectorAll('body *').forEach(function (e) { if (e.offsetParent !== null || e.tagName === 'BODY') set[getComputedStyle(e).fontSize] = 1; }); return Object.keys(set).sort().join(); });
    ok(sizes.split(',').every(function (x) { return ['48px', '34px', '22px', '17px', '15px', '13px', '12px', '16px'].indexOf(x) >= 0; }), 'rendered sizes are only token sizes (plus the 16 px browser default) ' + sizes);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t22(b) {
    console.log('t22 font roles and sentence case');
    const fs = require('fs'), path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const css = src.slice(src.indexOf('<style>'), src.indexOf('</style>'));
    const rules = css.match(/[^{}]+\{[^{}]*\}/g) || [];
    const upBad = rules.filter(r => /text-transform:\s*uppercase/.test(r) && !(/--fs-label/.test(r) && /DM Mono/.test(r)));
    ok(upBad.length === 0, 'uppercase only on mono label rules ' + upBad.slice(0, 3).join(' | ').slice(0, 200));
    const noLiteralCaps = !/START WORKOUT|SHOW DETAILS|'START'|'STOP'/.test(src);
    ok(noLiteralCaps, 'no all-caps button text left in the source');
    const { page, ctx, errs } = await fresh(b);
    const sweep = async (label) => {
      const bad = await page.evaluate(() => { var out = []; document.querySelectorAll('body *').forEach(function (e) { var r = e.getBoundingClientRect(); if (!r.width || !r.height) return; var c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden') return;
        if (c.textTransform === 'uppercase' && !(c.fontSize === '12px' && /DM Mono/.test(c.fontFamily))) out.push('upper ' + e.tagName + '.' + e.className + ' ' + c.fontSize + ' ' + c.fontFamily.slice(0, 12) + ' "' + e.textContent.trim().slice(0, 20) + '"');
        if (/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && /monospace/.test(c.fontFamily) && !/set|weight|reps|rpe|hold|rest|timer|bw-|log-chip|dur|pt-|countdown/.test(e.className + ' ' + e.id)) out.push('mono control ' + e.className); }); return out.slice(0, 6); });
      ok(bad.length === 0, label + ': no stray uppercase or mono controls ' + bad.join(', '));
    };
    await sweep('Workouts');
    await page.evaluate(() => { startSession('d1'); renderSessionNav(2); });
    await sweep('workout mode');
    await page.evaluate(() => { endSession(); });
    await sweep('summary');
    await page.evaluate(() => { closeSession(); openHips(); });
    await sweep('Daily Hips');
    await page.evaluate(() => { showSection('progress', null); });
    await sweep('Progress');
    const fonts = await page.evaluate(() => ({ body: getComputedStyle(document.body).fontFamily, btn: getComputedStyle(document.querySelector('.nav-btn')).fontFamily }));
    ok(/DM Sans/.test(fonts.body) && /DM Sans/.test(fonts.btn), 'body and buttons use DM Sans ' + JSON.stringify(fonts));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t23(b) {
    console.log('t23 icons instead of emoji');
    const fs = require('fs'), path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const EMOJI = /[\u{1F300}-\u{1FAFF}\u2600-\u26FF\u2705\u274C\u23E9-\u23FF\u2B50\u21C4\u25B6]\uFE0F?/u;
    ok(!EMOJI.test(src), 'no emoji characters in the source ' + (src.match(EMOJI) || [''])[0]);
    ok(/Tabler Icons.*MIT/.test(src), 'license note for Tabler Icons');
    const { page, ctx, errs } = await fresh(b);
    const check = async (label) => {
      const r = await page.evaluate((re) => { var E = new RegExp(re, 'u'); var bad = []; var t = document.body.innerText; if (E.test(t)) bad.push('text has emoji: ' + (t.match(E) || [''])[0]);
        document.querySelectorAll('use').forEach(function (u) { var id = (u.getAttribute('href') || '').slice(1); if (!document.getElementById(id)) bad.push('missing ' + id); });
        document.querySelectorAll('svg.ic').forEach(function (s) { var r = s.getBoundingClientRect(); if (s.getClientRects().length && (r.width < 10 || r.width > 40)) bad.push('icon size ' + Math.round(r.width) + ' in ' + (s.parentNode.className || s.parentNode.tagName)); });
        return bad; }, EMOJI.source);
      ok(r.length === 0, label + ': no emoji, every icon exists and is sized ' + r.slice(0, 4).join('; '));
    };
    await check('Workouts');
    await page.evaluate(() => { document.querySelectorAll('.block-header').forEach(function (h) { toggleBlock(h); }); });
    await check('plan blocks open');
    const nav = await page.evaluate(() => [].map.call(document.querySelectorAll('.nav-btn'), function (b) { var s = b.querySelector('svg.ic'); return (s ? Math.round(s.getBoundingClientRect().width) : 0) + ':' + b.textContent.trim(); }).join());
    ok(nav === '24:Workouts,24:Nutrition,24:Progress,24:More', 'tab bar has 24 px icons ' + nav);
    await page.evaluate(() => { startSession('d1'); renderSessionNav(2); });
    await check('workout mode');
    ok(await page.evaluate(() => !!document.querySelector('.session-ex-info-btn svg.ic') || !!document.querySelector('.swap-btn svg.ic, .session-swap-btn svg.ic')), 'swap button uses an icon');
    await page.evaluate(() => { renderSessionNav(0); });
    await check('warm-up');
    await page.evaluate(() => { endSession(); });
    await check('summary');
    await page.evaluate(() => { closeSession(); showSection('more', null); });
    await check('More');
    await page.evaluate(() => { openHips(); });
    await check('Daily Hips');
    for (const id of ['nutrition', 'checklist', 'safety', 'recoverymode', 'syncdata', 'themes']) { await page.evaluate((i) => showSubSection(i), id); await check(id); }
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t24(b) {
    console.log('t24 components, radii and contrast');
    const fs = require('fs'), path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const css = src.slice(src.indexOf('<style>'), src.indexOf('</style>'));
    ok(!/border-radius:\s*(1|2|4|16|20)px/.test(css + src), 'no stray 1, 2, 4, 16 or 20 px radii');
    const radii = [...new Set((css.match(/border-radius:\s*[^;}]+/g) || []).map(x => x.replace(/border-radius:\s*/, '')))].sort().join(' | ');
    ok(/^(0 \| )?(50%|999px|var\(--r-(sm|md|lg|xl)\)( var\(--r-xl\) 0 0)?)( \| |$)/.test(radii) && !/\d+px(?!\))/.test(radii.replace(/999px/g, '')), 'radii are tokens, pills, circles or square (0, full-width bars) ' + radii);
    const t3 = (css.match(/[^{}]+\{[^{}]*[^-]color:var\(--text3\)[^{}]*\}/g) || []).filter(r => !/disabled|\.disabled/.test(r));
    ok(t3.length === 0, '--text3 is not used for readable text ' + t3.join('|').slice(0, 120));
    ok(/env\(safe-area-inset-bottom\)/.test(css), 'sheets pad for the iPhone safe area');
    const { page, ctx, errs } = await fresh(b);
    const small = async (label, sel) => {
      const r = await page.evaluate((sel) => [].filter.call(document.querySelectorAll(sel || 'button.btn'), function (e) { return e.getClientRects().length; }).map(function (e) { var b = e.getBoundingClientRect(); var min = e.classList.contains('btn-primary') ? 47.5 : 43.5; return (b.height < min || b.width < 43.5) ? (e.className + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)) : null; }).filter(Boolean), sel);
      ok(r.length === 0, label + ': every variant button is at least 44 px (primary 48) ' + r.slice(0, 4).join('; '));
    };
    await small('Workouts');
    ok(await page.evaluate(() => { var b = document.querySelector('.start-session-btn'); return !!b && b.classList.contains('btn-primary') && b.getBoundingClientRect().height >= 48; }), 'Start workout is the primary button, 48 px');
    await page.evaluate(() => { startSession('d1'); renderSessionNav(1); });
    const rows = await page.evaluate(() => { var r = document.querySelector('.session-set-row'), d = document.querySelector('.session-done-btn'), n = document.querySelector('.session-set-num'); var rb = r.getBoundingClientRect(), db = d.getBoundingClientRect(); var cs = getComputedStyle(n); return { h: Math.round(rb.height), d: Math.round(db.width) + 'x' + Math.round(db.height), round: getComputedStyle(d).borderRadius, font: cs.fontSize + ' ' + cs.fontFamily.slice(0, 9) }; });
    ok(rows.h >= 56 && rows.h <= 60, 'set row is 56 px ' + rows.h);
    ok(rows.d === '44x44' && rows.round === '50%', 'done check is a 44 px circle ' + JSON.stringify(rows));
    ok(/^17px "DM Mono"/.test(rows.font), 'set numbers are DM Mono 17 px ' + rows.font);
    await small('workout mode');
    await page.evaluate(() => { requestFinish(); });
    const sheet = await page.evaluate(() => { var m = document.querySelector('#finishSheet .info-modal'); var cs = getComputedStyle(m); return { tl: cs.borderTopLeftRadius, tr: cs.borderTopRightRadius, bl: cs.borderBottomLeftRadius, handle: !!m.querySelector('.info-modal-handle'), danger: document.querySelectorAll('.btn-danger.filled').length, dangerIn: document.querySelectorAll('#finishSheet .btn-danger.filled, #askSheet .btn-danger.filled').length }; });
    ok(sheet.tl === '18px' && sheet.tr === '18px' && sheet.bl === '0px' && sheet.handle, 'bottom sheet: 18 px top corners and a grabber ' + JSON.stringify(sheet));
    ok(sheet.danger === 2 && sheet.dangerIn === 2, 'filled red only inside the confirm sheets');
    await page.evaluate(() => { closeFinishSheet(); endSession(); });
    await small('summary');
    await page.evaluate(() => { closeSession(); openHips(); });
    await small('Daily Hips');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t25(b) {
    console.log('t25 Reduce Motion');
    const probe = () => ({ tr: (() => { var out = []; document.querySelectorAll('body *').forEach(function (e) { var c = getComputedStyle(e); var d = c.transitionDuration.split(',').map(parseFloat).filter(function (x) { return x > 0.001; }); var a = c.animationName !== 'none' ? c.animationDuration.split(',').map(parseFloat).filter(function (x) { return x > 0.001; }) : []; if (d.length || a.length) out.push(e.className || e.tagName); }); return out; })(), scroll: getComputedStyle(document.documentElement).scrollBehavior });
    // normal: motion exists
    let { page, ctx, errs } = await fresh(b);
    let r = await page.evaluate(probe);
    ok(r.tr.length > 0 && r.scroll === 'smooth', 'motion on by default: ' + r.tr.length + ' elements animate, smooth scrolling');
    await ctx.close();
    // reduce: nothing moves
    const ctx2 = await b.newContext({ reducedMotion: 'reduce' });
    const page2 = await ctx2.newPage();
    const errs2 = [];
    page2.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) errs2.push(String(e)); });
    await page2.route(/jsdelivr/, x => x.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
    await page2.addInitScript(() => { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastLength', 'full'); localStorage.setItem('lastSetup', 'home'); sessionStorage.setItem('init', '1'); } });
    await page2.goto(URL); await page2.waitForTimeout(200);
    await page2.evaluate(() => { hideLoginScreen(); initApp(); buildTrackers(); renderDay(); });
    r = await page2.evaluate(probe);
    ok(r.tr.length === 0 && r.scroll === 'auto', 'Reduce Motion: no transitions, animations or smooth scroll ' + r.tr.slice(0, 4).join(','));
    await page2.evaluate(() => { startSession('d1'); renderSessionNav(2); requestFinish(); });
    r = await page2.evaluate(probe);
    ok(r.tr.length === 0, 'Reduce Motion: workout mode and the Finish sheet too ' + r.tr.slice(0, 4).join(','));
    ok(await page2.evaluate(() => document.getElementById('finishSheet').classList.contains('open')), 'sheets still open and close');
    ok(errs2.length === 0, 'no page errors ' + errs2.join('|'));
    await ctx2.close();
  },
  async t26(b) {
    console.log('t26 chest and hamstring volume');
    const { page, ctx, errs } = await fresh(b);
    const r = await page.evaluate(() => {
      var out = {};
      ['d3', 'd5'].forEach(function (d) { out[d] = exercisesForWeek(1, true)[d].filter(function (e) { return !e.setup || e.setup === 'home'; }).map(function (e) { return e.slot; }); });
      var info = ['bench-press', 'slider-curl', 'floor-press', 'ham-walkout', 'leg-curl'].map(function (id) { return id + ':' + !!EX_INFO[id] + ':' + MUSCLE_MAP[id]; });
      var alts = {};
      [PLANS['full-body']].forEach(function (pl) { pl.days.forEach(function (day) { (day.blocks || []).forEach(function (bl) { (bl.items || []).forEach(function (it) { if (it.table) it.table.rows.forEach(function (rw) { if (rw && (rw.ex === 'bench-press' || rw.ex === 'slider-curl')) alts[rw.ex] = { day: day.id, alts: (rw.alts || []).map(function (a) { return a.ex; }), gym: !!rw.gym, sets: rw.sets }; }); }); }); }); });
      return { out: out, info: info, alts: alts };
    });
    ok(r.out.d3.indexOf('bench-press') >= 0 && r.out.d5.indexOf('slider-curl') >= 0, 'bench on Day B, slider curl on Day C: ' + JSON.stringify(r.out));
    ok(r.info.join() === 'bench-press:true:Chest,slider-curl:true:Hamstrings,floor-press:true:Chest,ham-walkout:true:Hamstrings,leg-curl:true:Hamstrings', 'cues and muscle map: ' + r.info.join());
    ok(r.alts['bench-press'] && r.alts['bench-press'].alts.length === 3 && r.alts['slider-curl'] && r.alts['slider-curl'].alts.length === 3, 'both have 3 swaps: ' + JSON.stringify(r.alts));
    // they show up in workout mode and can be swapped
    await page.evaluate(() => { startSession('d3'); });
    const names = await page.evaluate(() => session.exercises.map(function (e) { return e.slot; }));
    ok(names.indexOf('bench-press') >= 0, 'Day B session has the bench: ' + names.join());
    await page.evaluate(() => { startSession('d5'); });
    ok(await page.evaluate(() => session.exercises.some(function (e) { return e.slot === 'slider-curl'; })), 'Day C session has the slider curl');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t27(b) {
    console.log('t27 in-app confirm sheets');
    const { page, ctx, errs } = await fresh(b);
    const dialogs = [];
    page.on('dialog', d => { dialogs.push(d.type()); d.accept(); });
    const open = () => page.evaluate(() => document.getElementById('askSheet').classList.contains('open'));
    // remove a saved video: sheet first, Keep does nothing, Remove removes
    await page.evaluate(() => { setVideo('Goblet Squat', 'https://youtu.be/abc12345678'); removeVideoFromModal('Goblet Squat'); });
    ok(await open(), 'removing a video asks first');
    ok(await page.evaluate(() => document.getElementById('askTitle').textContent === 'Remove this video?' && document.getElementById('askOk').textContent === 'Remove' && document.getElementById('askCancel').textContent === 'Keep'), 'sheet has its own title and button labels');
    await page.evaluate(() => document.getElementById('askCancel').click());
    ok(!(await open()) && await page.evaluate(() => !!loadVideos()['Goblet Squat']), 'Keep closes the sheet and leaves the video');
    await page.evaluate(() => removeVideoFromModal('Goblet Squat'));
    await page.keyboard.press('Escape');
    ok(!(await open()) && await page.evaluate(() => !!loadVideos()['Goblet Squat']), 'Escape cancels too');
    await page.evaluate(() => { removeVideoFromModal('Goblet Squat'); document.getElementById('askOk').click(); });
    ok(await page.evaluate(() => !loadVideos()['Goblet Squat']) && !(await open()), 'Remove deletes the video and closes the sheet');
    // switching plan: nothing changes until confirmed
    const plans = await page.evaluate(() => Object.keys(PLANS));
    const other = plans.filter(id => id !== 'full-body')[0];
    if (other) {
      await page.evaluate(id => switchToPlan(id), other);
      ok(await open() && await page.evaluate(() => document.getElementById('askText').textContent.length > 20 && loadPlanTimeline().length === 1 && loadPlanTimeline()[0].plan === 'full-body'), 'switching plan asks first and changes nothing yet');
      await page.evaluate(() => document.getElementById('askOk').click());
      ok(await page.evaluate(id => loadPlanTimeline()[loadPlanTimeline().length - 1].plan === id, other), 'confirming switches the plan');
    }
    // tapping the dim area closes it
    await page.evaluate(() => askConfirm('T', 'x', 'Go', function () { window.__ran = 1; }));
    await page.evaluate(() => document.getElementById('askSheet').click());
    ok(!(await open()) && await page.evaluate(() => !window.__ran), 'tapping outside cancels without running the action');
    ok(dialogs.length === 0, 'no browser dialog ever opened: ' + dialogs.join());
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t28(b) {
    console.log('t28 every tap target is at least 44 px (390px wide)');
    const { page, ctx, errs } = await fresh(b);
    const small = () => page.evaluate(() => {
      var out = [];
      document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[onclick],[role=button],summary').forEach(function (e) {
        var r = e.getBoundingClientRect();
        if (!e.getClientRects().length || r.width === 0 || r.height === 0) return;
        var cs = getComputedStyle(e);
        if (cs.visibility === 'hidden' || cs.pointerEvents === 'none') return;
        if (e.tagName === 'INPUT' && e.type === 'checkbox') return;
        if (r.width < 43.5 || r.height < 43.5) out.push(e.tagName.toLowerCase() + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).trim().split(/\s+/).join('.') + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      });
      return out;
    });
    const views = [
      ['Workouts tab', () => { }],
      ['Nutrition', () => { showSection('nutrition', document.querySelectorAll('.nav-btn')[1]); }],
      ['Progress', () => { showSection('progress', document.querySelectorAll('.nav-btn')[2]); }],
      ['More', () => { showSection('more', document.querySelectorAll('.nav-btn')[3]); }],
      ['Daily Hips', () => { showSection('workouts', document.querySelectorAll('.nav-btn')[0]); openHips(); }],
      ['Daily Posture', () => { closeHips(); openPosture(); }],
      ['warm-up', () => { closePosture(); startSession('d1'); }],
      ['an exercise', () => { renderSessionNav(2); }],
      ['the rest timer', () => { startSessionRest(30); }],
      ['the Finish sheet', () => { requestFinish(); }],
      ['the confirm sheet', () => { closeFinishSheet(); askConfirm('T', 'x', 'Go'); }],
      ['the summary', () => { closeAskSheet(); endSession(); }]
    ];
    for (const [name, fn] of views) {
      await page.evaluate(fn);
      await page.waitForTimeout(100);
      const s = await small();
      ok(s.length === 0, name + ': no control under 44 px ' + s.join(', '));
    }
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t29(b) {
    console.log('t29 plan tables lay out cleanly on a phone and on desktop');
    for (const [w, label] of [[390, 'phone'], [1100, 'desktop']]) {
      const { page, ctx, errs } = await fresh(b);
      await page.setViewportSize({ width: w, height: 900 });
      const r = await page.evaluate(() => {
        var bad = [], rows = 0, over = 0;
        document.querySelectorAll('.block-body').forEach(function (x) { x.style.display = 'block'; });
        document.querySelectorAll('.exercise-table').forEach(function (t) {
          var body = t.closest('.block-body').getBoundingClientRect();
          if (t.getBoundingClientRect().right > body.right + 1) over++;
          t.querySelectorAll('tr.exercise-main-row').forEach(function (tr) {
            rows++;
            var row = tr.getBoundingClientRect();
            var cells = [].slice.call(tr.children).filter(function (c) { return c.getClientRects().length; }).map(function (c) { return c.getBoundingClientRect(); });
            cells.forEach(function (c, i) {
              if (c.right > row.right + 1 || c.left < row.left - 1) bad.push('outside row');
              for (var j = i + 1; j < cells.length; j++) { var o = cells[j]; if (c.left < o.right - 1 && o.left < c.right - 1 && c.top < o.bottom - 1 && o.top < c.bottom - 1) bad.push('overlap'); }
            });
            // cells sitting side by side keep a visible gap
            var els = [].slice.call(tr.children).filter(function (c) { return c.getClientRects().length; });
            for (var i = 0; i < cells.length - 1; i++) { var a = cells[i], c2 = cells[i + 1]; var gap = (c2.left + parseFloat(getComputedStyle(els[i + 1]).paddingLeft)) - (a.right - parseFloat(getComputedStyle(els[i]).paddingRight)); if (Math.abs(a.top - c2.top) < 4 && gap < 6) bad.push('cells touch'); }
          });
        });
        return { bad: bad, rows: rows, over: over };
      });
      ok(r.rows > 15, label + ': checked ' + r.rows + ' rows');
      ok(r.bad.length === 0, label + ': no overlapping or touching cells ' + r.bad.slice(0, 3).join());
      ok(r.over === 0, label + ': no table wider than its block');
      ok(errs.length === 0, label + ': no page errors ' + errs.join('|'));
      await ctx.close();
    }
  },
  async t30(b) {
    console.log('t30 swapping changes only the swapped exercise (plan view, workout mode, equipment picker)');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    // ---- plan view: every swappable slot on every day, to each alternative and back
    await page.evaluate(() => { showDay('d3', document.querySelector('.week-tab[data-day="d3"]')); var bh = document.querySelectorAll('.day-panel.active .block-header'); toggleBlock(bh[1]); toggleBlock(bh[2]); window.scrollTo(0, 300); document.querySelectorAll('.day-panel').forEach(function (p) { p.__mark = 1; }); document.getElementById('weekTabs').__mark = 1; });
    const slots = await page.evaluate(() => { var out = []; planRows(planForWeek(1), function (d, r) { if (r.alts) out.push({ day: d.id, slot: r.ex, n: swapAltsFor(r, 1, d.id).length }); }); return out; });
    ok(slots.length >= 17, 'found ' + slots.length + ' swappable slots in the plan');
    let swaps = 0, bad = [];
    for (const sl of slots) {
      if (sl.day !== 'd3') await page.evaluate(d => { showDay(d, document.querySelector('.week-tab[data-day="' + d + '"]')); var bh = document.querySelectorAll('.day-panel.active .block-header'); if (getComputedStyle(bh[2].nextElementSibling).display === 'none') toggleBlock(bh[2]); }, sl.day);
      for (let k = 1; k <= sl.n; k++) {
        const r = await page.evaluate(a => {
          var y0 = window.scrollY, tab = document.querySelector('.week-tab.active').dataset.day;
          var open = [].slice.call(document.querySelectorAll('.day-panel.active .block-body')).map(function (x) { return getComputedStyle(x).display !== 'none' ? 1 : 0; }).join('');
          var otherRow = document.querySelector('.day-panel.active tr.exercise-main-row.has-tracker:not([data-slot="' + a.slot + '"])');
          var otherTrk = otherRow && otherRow.nextElementSibling.querySelector('.set-tracker'); if (otherTrk) otherTrk.__mark = 1;
          openSwapSheet(a.day, a.slot, 'plan');
          var opt = document.querySelectorAll('#swapList .swap-opt')[a.k]; var want = opt.querySelector('.swap-opt-name').firstChild.textContent;
          opt.click();
          var row = document.querySelector('#' + a.day + ' tr[data-slot="' + a.slot + '"]');
          var nm = row.querySelector('.ex-name').firstChild.textContent;
          var sets = row.nextElementSibling.querySelectorAll('.set-bubble').length;
          return { want: want, nm: nm, sets: sets, y: Math.abs(window.scrollY - y0) < 2, tab: document.querySelector('.week-tab.active').dataset.day === tab,
            open: [].slice.call(document.querySelectorAll('.day-panel.active .block-body')).map(function (x) { return getComputedStyle(x).display !== 'none' ? 1 : 0; }).join('') === open,
            marks: [].slice.call(document.querySelectorAll('.day-panel')).every(function (p) { return p.__mark; }) && !!document.getElementById('weekTabs').__mark,
            other: !otherTrk || otherTrk.__mark === 1, sheet: document.getElementById('swapSheet').classList.contains('open') };
        }, { day: sl.day, slot: sl.slot, k });
        swaps++;
        if (!(r.nm === r.want && r.sets >= 2 && r.y && r.tab && r.open && r.marks && r.other && !r.sheet)) bad.push(sl.day + ' ' + sl.slot + '#' + k + ' ' + JSON.stringify(r));
      }
      await page.evaluate(a => { openSwapSheet(a.day, a.slot, 'plan'); document.querySelectorAll('#swapList .swap-opt')[0].click(); }, sl);
    }
    ok(swaps >= 40, 'made ' + swaps + ' swaps in the plan view');
    ok(bad.length === 0, 'plan view: only the swapped row changes (same scroll, tab, open sections, other rows and panels) ' + bad.slice(0, 2).join(' | '));
    // ---- equipment picker redraws only its own day
    const eq = await page.evaluate(() => {
      showDay('d1', document.querySelector('.week-tab[data-day="d1"]'));
      var bh = document.querySelectorAll('.day-panel.active .block-header'); toggleBlock(bh[2]); window.scrollTo(0, 200);
      var panel = document.getElementById('d1'), d3 = document.getElementById('d3'), tabs = document.getElementById('weekTabs'); var y0 = window.scrollY;
      var open0 = [].slice.call(panel.querySelectorAll('.block-body')).map(function (x) { return getComputedStyle(x).display !== 'none' ? 1 : 0; }).join('');
      setWorkoutSetup('d1', 'gym');
      return { same: document.getElementById('d1') === panel && document.getElementById('d3') === d3 && document.getElementById('weekTabs') === tabs, y: Math.abs(window.scrollY - y0) < 2,
        open: [].slice.call(panel.querySelectorAll('.block-body')).map(function (x) { return getComputedStyle(x).display !== 'none' ? 1 : 0; }).join('') === open0,
        tab: document.querySelector('.week-tab.active').dataset.day === 'd1', hack: !!panel.querySelector('tr[data-slot="goblet-squat"] .ex-name') && /Hack Squat/.test(panel.querySelector('tr[data-slot="goblet-squat"] .ex-name').textContent),
        picked: panel.querySelector('.setup-opt.active .setup-opt-name').textContent, trackers: panel.querySelectorAll('.set-tracker .set-bubble').length > 4 };
    });
    ok(eq.same && eq.y && eq.open && eq.tab, 'equipment picker: page, tab, scroll and open sections stay put ' + JSON.stringify(eq));
    ok(eq.hack && eq.picked === 'Gym' && eq.trackers, 'equipment picker: exercises and trackers switch to the Gym versions');
    // ---- workout mode: swap the exercise on screen, for every slot on every training day
    const sess = [];
    for (const day of ['d1', 'd3', 'd5']) {
      await page.evaluate(d => { setWorkoutSetup(d, 'home'); startSession(d); }, day);
      const n = await page.evaluate(() => session.exercises.length);
      for (let i = 1; i <= n; i++) {
        const info = await page.evaluate(i0 => { renderSessionNav(i0); var e = session.exercises[i0 - 1]; var r = findSlot(session.week, session.day, e.slot); return { slot: e.slot, alts: r && r.alts ? swapAltsFor(r, session.week, session.day).length : 0 }; }, i);
        if (!info.alts) continue;
        const r = await page.evaluate(a => {
          startSessionRest(60); var t0 = session.startTime, pills = document.querySelectorAll('.session-ex-pill').length, idx0 = session.currentExIdx;
          var elapsed = session.elapsedInterval;
          openSwapSheet(session.day, a.slot, 'session');
          var opt = document.querySelectorAll('#swapList .swap-opt')[1]; var want = opt.querySelector('.swap-opt-name').firstChild.textContent; opt.click();
          var plan = document.querySelector('#' + session.day + ' tr[data-slot="' + a.slot + '"] .ex-name');
          var r = { nm: [].some.call(document.querySelectorAll('.session-ex-name'), function (n) { return n.textContent === want; }), idx: session.currentExIdx === idx0, rest: session.restActive === true && session.restRemaining > 50, t: session.startTime === t0, el: session.elapsedInterval === elapsed, pills: document.querySelectorAll('.session-ex-pill').length === pills, planNm: !!plan && plan.firstChild.textContent === want, sheet: document.getElementById('swapSheet').classList.contains('open') };
          openSwapSheet(session.day, a.slot, 'session'); document.querySelectorAll('#swapList .swap-opt')[0].click();
          return r;
        }, info);
        sess.push(r);
        if (!(r.nm && r.idx && r.rest && r.t && r.el && r.pills && r.planNm && !r.sheet)) bad.push('session ' + day + ' ' + info.slot + ' ' + JSON.stringify(r));
      }
      await page.evaluate(() => { endSession(); });
    }
    ok(sess.length >= 15, 'workout mode: swapped ' + sess.length + ' exercises');
    ok(bad.filter(x => /^session/.test(x)).length === 0, 'workout mode: same exercise position, rest timer, clock and nav; plan page updated too ' + bad.filter(x => /^session/.test(x)).slice(0, 2).join(' | '));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t31(b) {
    console.log('t31 Daily Hips strength finish: lift-offs last, nine to complete, old 7-move days, cool-down');
    const { page, ctx, errs } = await fresh(b);
    const day = (off) => page.evaluate(o => { var d = new Date(); d.setDate(d.getDate() + o); return hipDateStr(d); }, off);
    const today = await day(0), yest = await day(-1), before = await day(-2);
    await page.evaluate(() => { openHips(); });
    // both moves render last, rep-based (no timer), with info entries, muscle group and a video slot
    let r = await page.evaluate(() => {
      var rows = document.querySelectorAll('#hipsList .wu-row');
      var name = i => rows[i].querySelector('.wu-name').textContent;
      return { n: rows.length, a: name(7), b: name(8), timers: rows[7].querySelectorAll('.pt-btn').length + rows[8].querySelectorAll('.pt-btn').length,
        dur: rows[7].querySelector('.wu-duration').textContent + '|' + rows[8].querySelector('.wu-duration').textContent,
        vid: rows[7].querySelector('.hip-info').textContent + '|' + rows[8].querySelector('.hip-info').textContent,
        ids: HIP_DAILY.slice(0, 7).join(), card: document.getElementById('hipsCard') ? true : false,
        meta: ['hip-flexor-liftoff', 'hip-90-90-liftoff'].map(id => !!EX_INFO[id] && MUSCLE_MAP[id] && /burning feeling/.test(EX_INFO[id].back) && /Easier/.test(EX_INFO[id].notes)).join() };
    });
    ok(r.n === 9, 'nine moves on the page ' + r.n);
    ok(r.a === 'Seated Hip Flexor Lift-Off' && r.b === '90/90 Lift-Offs', 'lift-off then 90/90 lift-offs render last ' + r.a + ' / ' + r.b);
    ok(r.ids === 'windshield-wipers,couch-stretch,figure-4,hip-90-90-hold,hip-90-90-back,ham-stretch-band,glute-bridges', 'first seven unchanged (d indexes line up)');
    ok(r.timers === 0, 'rep-based, no timer');
    ok(r.dur === '2 × 5/side|2 × 5/side + 5 R', 'doses ' + r.dur);
    ok(r.vid === '+ Add video|+ Add video', 'video slots left for the user');
    ok(r.meta === 'true,true', 'EX_INFO (regressions + safety copy) and MUSCLE_MAP for both');
    ok(await page.evaluate(() => /weakest near the top/.test(EX_INFO['hip-flexor-liftoff'].notes) && /above 90°/.test(EX_INFO['hip-flexor-liftoff'].notes) && /expected/.test(EX_INFO['hip-flexor-liftoff'].notes)), 'lift-off note: weakest above 90°, struggling expected');
    // info sheet opens with the safety copy
    await page.click('#hipsList .wu-row >> nth=7 >> .hip-info');
    ok(await page.evaluate(() => document.getElementById('exInfoOverlay').classList.contains('open') && /Back Safety/.test(document.getElementById('exInfoBody').textContent) && /pain that runs down a leg/.test(document.getElementById('exInfoBody').textContent)), 'info sheet shows the safety copy');
    await page.evaluate(() => { document.getElementById('exInfoOverlay').classList.remove('open'); });
    // a day stored with seven moves before the change (complete) still counts and keeps the streak
    await page.evaluate(([y, bf]) => {
      localStorage.setItem('hips:' + bf, JSON.stringify({ d: [true, true, true, true, true, true, true], c: 1 }));
      localStorage.setItem('hips:' + y, JSON.stringify({ d: [true, true, true, true, true, true, true], c: 1 }));
      localStorage.removeItem('hips:' + hipDateStr()); renderHips(); renderHipsCard();
    }, [yest, before]);
    r = await page.evaluate(([y]) => ({ y: hipsDoneOn(y), streak: hipStreak(), card: document.getElementById('hipsCard').textContent }), [yest]);
    ok(r.y && r.streak === 2, 'old 7-move days stay done, streak 2 ' + r.streak);
    ok(/Daily Hips · Phase 1 · 13 min/.test(r.card), 'card shows 13 min ' + r.card);
    // ticking eight is not enough; the ninth completes the day and extends the streak
    for (let i = 0; i < 8; i++) await page.click('#hipsList .wu-check >> nth=' + i);
    ok(await page.evaluate(() => !hipsDoneOn(hipDateStr())), 'eight of nine does not complete the day');
    await page.click('#hipsList .wu-check >> nth=8');
    r = await page.evaluate(() => { var st = loadHipDay(hipDateStr()); return { c: st.c, n: st.d.length, all: st.d.every(Boolean), streak: hipStreak(), banner: document.getElementById('hipsDoneNote').textContent }; });
    ok(r.c === 1 && r.n === 9 && r.all, 'all nine complete the day ' + JSON.stringify(r));
    ok(r.streak === 3, 'streak counts it ' + r.streak);
    ok(/Done for today/.test(r.banner) && !/\(/.test(r.banner), 'plain done banner ' + r.banner);
    // today stored by the old version (seven ticked, complete) renders: done, last two unticked
    await page.evaluate(() => { localStorage.setItem('hips:' + hipDateStr(), JSON.stringify({ d: [true, true, true, true, true, true, true], c: 1 })); renderHips(); });
    r = await page.evaluate(() => ({ done: hipsDoneOn(hipDateStr()), ticked: document.querySelectorAll('#hipsList .wu-check.done').length, rows: document.querySelectorAll('#hipsList .wu-row').length, banner: document.getElementById('hipsDoneNote').textContent }));
    ok(r.done && r.rows === 9 && r.ticked === 7 && /Done for today/.test(r.banner), 'stored 7-move day renders as done with 9 rows ' + JSON.stringify(r));
    // finishing the training-day cool-down completes Daily Hips without the strength moves
    r = await page.evaluate(() => {
      localStorage.removeItem('hips:' + hipDateStr());
      startSession('d1'); endSession();
      var rows = document.querySelectorAll('.summary-cooldown-row[data-hip="1"]');
      for (var i = 0; i < rows.length; i++) rows[i].classList.add('cd-done');
      checkCooldownHips(); closeSession(); openHips();
      var st = loadHipDay(hipDateStr());
      return { n: rows.length, c: st.c, k: st.k, d: JSON.stringify(st.d), banner: document.getElementById('hipsDoneNote').textContent, ticked: document.querySelectorAll('#hipsList .wu-check.done').length };
    });
    ok(r.n === 4 && r.c === 1 && r.k === 1, 'cool-down completes Daily Hips ' + JSON.stringify(r));
    ok(r.d === '[true,true,true,true,true,true,true,false,false]' && r.ticked === 7, 'cool-down ticks the stretches, not the lift-offs ' + r.d);
    ok(/\(workout\)/.test(r.banner), 'banner says workout ' + r.banner);
    // morning reset unchanged: two moves complete the day without ticking any of the nine
    r = await page.evaluate(() => { localStorage.removeItem('hips:' + hipDateStr()); renderHips(); toggleMorningItem(0); toggleMorningItem(1); var st = loadHipDay(hipDateStr()); return { c: st.c, r: st.r, d: st.d.length }; });
    ok(r.c === 1 && r.r === 1 && r.d === 0, 'morning reset unchanged ' + JSON.stringify(r));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t32(b) {
    console.log('t32 hip slots: Day A hip flexors, Day C hip stability, Hips muscle group');
    // week 1 on the old plan (clamshell logged there), full-body from week 2 (its week 1)
    const { page, ctx, errs } = await fresh(b, [['planTimeline', JSON.stringify([{ plan: 'forge-ul', start: 1 }, { plan: 'full-body', start: 2 }])]]);
    await page.setViewportSize({ width: 390, height: 844 });
    let r = await page.evaluate(() => {
      var o = {}, W = 2;
      saveSet(1, 'd5', 'clamshell', 0, '', true, '15', ''); saveSet(1, 'd5', 'clamshell', 1, '', true, '15', '');
      o.oldClam = getMuscleVolume('all').Hips || 0; o.glutesClam = MUSCLE_MAP.clamshell;
      var plan = PLANS['full-body'], main = d => plan.days.filter(x => x.id === d)[0].blocks[2].items[1].table.rows;
      o.aLifts = main('d1').length; o.cLifts = main('d5').length;
      o.aLast = main('d1')[5].ex; o.cLast = main('d5')[6].ex; o.pairs = [main('d1')[5].pair, main('d5')[6].pair].join('');
      localStorage.setItem(setupKey(W, 'd1'), 'home'); localStorage.setItem(setupKey(W, 'd5'), 'home'); _exCache = {};
      o.homeA = exercisesForWeek(W).d1.slice(5, 6).map(e => e.id + ':' + targetText('', e, W)).join();
      localStorage.setItem(setupKey(W, 'd1'), 'gym'); _exCache = {};
      o.gymA = exercisesForWeek(W).d1.slice(5, 6).map(e => e.id + ':' + targetText('', e, W)).join();
      o.gymAlts = swapAltsFor(findSlot(W, 'd1', 'psoas-march'), W, 'd1').map(a => a.ex).join();
      localStorage.setItem(setupKey(W, 'd1'), 'home'); _exCache = {};
      o.homeAlts = swapAltsFor(findSlot(W, 'd1', 'psoas-march'), W, 'd1').map(a => a.ex).join();
      o.cAlts = swapAltsFor(findSlot(W, 'd5', 'side-hip-abduction'), W, 'd5').map(a => a.ex).join();
      o.cEx = exercisesForWeek(W).d5.map(e => e.id).join();
      o.w5 = targetText('', exercisesForWeek(5).d1[5], 5) + '|' + targetText('', exercisesForWeek(8).d5[6], 8);
      o.meta = ['psoas-march', 'hanging-knee-raise', 'standing-knee-drive', 'hip-flexor-liftoff', 'side-hip-abduction', 'copenhagen-short', 'clamshell', 'banded-lateral-walk'].filter(id => MUSCLE_MAP[id] !== 'Hips' || !EX_INFO[id]).join();
      o.safety = ['psoas-march', 'hanging-knee-raise', 'standing-knee-drive', 'side-hip-abduction', 'copenhagen-short', 'banded-lateral-walk'].every(id => /pain that runs down a leg/.test(EX_INFO[id].back));
      o.color = MUSCLE_COLORS.Hips; o.unique = Object.keys(MUSCLE_COLORS).filter(k => k !== 'Hips').every(k => MUSCLE_COLORS[k] !== o.color);
      return o;
    });
    ok(r.aLifts === 6 && r.aLast === 'psoas-march', 'Day A has 6 lifts, hip flexor slot last ' + r.aLifts + ' ' + r.aLast);
    ok(r.cLifts === 7 && r.cLast === 'side-hip-abduction', 'Day C has 7 lifts, hip abduction last ' + r.cLifts + ' ' + r.cLast);
    ok(r.pairs === '', 'neither slot is in a superset');
    ok(r.homeA === 'psoas-march:2 × 8/side', 'Home: psoas march 2 × 8/side ' + r.homeA);
    ok(r.gymA === 'hanging-knee-raise:2 × 8', 'Gym: hanging knee raise 2 × 8 ' + r.gymA);
    ok(r.w5 === '3 × 8/side|3 × 15/side', 'phase doses ' + r.w5);
    ok(r.homeAlts === 'standing-knee-drive,hip-flexor-liftoff,hanging-knee-raise', 'Home swaps ' + r.homeAlts);
    ok(r.gymAlts === 'standing-knee-drive,hip-flexor-liftoff,psoas-march', 'Gym swaps ' + r.gymAlts);
    ok(r.cAlts === 'copenhagen-short,clamshell,banded-lateral-walk', 'Day C swaps ' + r.cAlts);
    ok(r.meta === '', 'EX_INFO + Hips for all hip ids ' + r.meta);
    ok(r.safety, 'safety copy on the new moves');
    ok(r.glutesClam === 'Hips' && r.oldClam === 2, 'existing clamshell logs count under Hips ' + r.oldClam);
    ok(/^#[0-9a-f]{6}$/.test(r.color || '') && r.unique, 'Hips has its own color ' + r.color);
    // plan view: Day A on Gym shows the knee raise with its own dose; Home shows the march
    r = await page.evaluate(() => {
      setActiveWeek(2);
      var row = d => document.querySelector('#d1 tr[data-slot="psoas-march"]');
      showDay('d1', document.querySelector('.week-tab[data-day="d1"]'));
      var home = row().innerText;
      localStorage.setItem(setupKey(2, 'd1'), 'gym'); _exCache = {}; refreshDayPanel('d1');
      var gym = row().innerText;
      localStorage.setItem(setupKey(2, 'd1'), 'home'); _exCache = {}; refreshDayPanel('d1');
      return { home: home, gym: gym, a: document.querySelectorAll('#d1 tr[data-slot]').length, c: document.querySelectorAll('#d5 tr[data-slot]').length };
    });
    ok(/Banded Psoas March/.test(r.home) && /2 × 8\/side/.test(r.home), 'plan view Home row ' + r.home.replace(/\s+/g, ' ').slice(0, 60));
    ok(/Hanging Knee Raise/.test(r.gym) && /2 × 8(?!\/)/.test(r.gym), 'plan view Gym row ' + r.gym.replace(/\s+/g, ' ').slice(0, 60));
    ok(r.a === 8 && r.c === 9, 'plan view rows (lifts + core) A ' + r.a + ' C ' + r.c);
    // plan view swap to Copenhagen keeps other sections open
    r = await page.evaluate(() => {
      showDay('d5', document.querySelector('.week-tab[data-day="d5"]'));
      var bh = document.querySelectorAll('.day-panel.active .block-header'); toggleBlock(bh[1]); if (getComputedStyle(bh[2].nextElementSibling).display === 'none') toggleBlock(bh[2]);
      var open = () => [].slice.call(document.querySelectorAll('.day-panel.active .block-body')).map(x => getComputedStyle(x).display !== 'none' ? 1 : 0).join('');
      var before = open();
      openSwapSheet('d5', 'side-hip-abduction', 'plan');
      document.querySelector('#swapList .swap-opt[data-ex="copenhagen-short"]').click();
      var row = document.querySelector('#d5 tr[data-slot="side-hip-abduction"]');
      return { before: before, after: open(), nm: row.querySelector('.ex-name').firstChild.textContent, txt: row.innerText };
    });
    ok(r.before === r.after && /1.*1/.test(r.after), 'sections stay open after the swap ' + r.before + ' -> ' + r.after);
    ok(r.nm === 'Copenhagen Side Plank (Short Lever)' && /2 × 15 sec\/side/.test(r.txt), 'Copenhagen row with its hold dose ' + r.nm);
    // workout mode: Copenhagen gets the per-side hold timer, no lbs input
    await page.clock.install();
    await page.evaluate(() => { startSession('d5'); const i = session.exercises.findIndex(e => e.id === 'copenhagen-short'); renderSessionNav(i + 1); });
    ok(await page.isVisible('[data-timer-key="hold-copenhagen-short-0"] .pt-btn'), 'hold timer shown for Copenhagen');
    ok(!(await page.isVisible('#sinp-copenhagen-short-0')), 'no lbs input');
    r = await page.evaluate(() => JSON.stringify(holdPhases(targetText(EX_PRESCRIPTIONS['copenhagen-short'], session.exercises.filter(e => e.id === 'copenhagen-short')[0], session.week)).map(p => p.label + p.secs)));
    ok(r === '["Left15","Switch5","Right15"]', 'per-side phases ' + r);
    await page.click('[data-timer-key="hold-copenhagen-short-0"] .pt-btn');
    await page.clock.runFor(37000);
    r = await page.evaluate(() => loadSet(session.week, 'd5', 'copenhagen-short', 0));
    ok(r.done && String(r.reps) === '30', 'hold logged (15 s × 2 sides) ' + JSON.stringify(r));
    // summary lists the hip slot
    r = await page.evaluate(() => { endSession(); var v = [].map.call(document.querySelectorAll('#sessionBody .summary-stat-val'), x => x.textContent); closeSession(); renderLogHistory(); return { sets: v[1], exs: v[2], log: /Copenhagen Side Plank/.test(document.body.innerHTML) }; });
    ok(r.exs === '1' && r.sets === '1', 'summary counts the one exercise done and its hold set ' + JSON.stringify(r));
    ok(r.log, 'workout log shows the hip slot');
    // clamshell swap shares the old clamshell history
    r = await page.evaluate(() => {
      setSlotSwap(2, 'd5', 'side-hip-abduction', 'clamshell'); _exCache = {};
      var ex = exercisesForWeek(2).d5.map(e => e.id);
      saveSet(2, 'd5', 'clamshell', 0, '', true, '12', '');
      var h = exerciseHistory('clamshell');
      return { ex: ex.indexOf('clamshell') >= 0, weeks: h.weeks.map(x => x.w || x.week).join() };
    });
    ok(r.ex, 'clamshell swap uses the clamshell id');
    ok(/1/.test(r.weeks) && /2/.test(r.weeks), 'clamshell history spans the old and new plan ' + r.weeks);
    // volume by muscle group: a Hips bar after logging the march (Home) and the knee raise (Gym)
    r = await page.evaluate(() => {
      saveSet(2, 'd1', 'psoas-march', 0, '', true, '8', ''); saveSet(3, 'd1', 'hanging-knee-raise', 0, '', true, '8', '');
      var v = getMuscleVolume('all'); renderMuscles();
      var rows = [].slice.call(document.querySelectorAll('#muscleContainer .muscle-row'));
      var hips = rows.filter(x => x.querySelector('.muscle-name').textContent === 'Hips')[0];
      return { n: v.Hips, bar: !!hips, color: hips ? hips.querySelector('.muscle-fill').style.background || hips.querySelector('.muscle-fill').getAttribute('style') : '' };
    });
    ok(r.n === 2 + 1 + 1 + 1 + 1 && r.bar, 'Hips bar counts clamshell (2 old + 1), Copenhagen, march and knee raise ' + r.n);
    ok(/202, 138, 4|ca8a04/i.test(r.color), 'Hips bar uses its color ' + r.color);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t33(b) {
    console.log('t33 Hip Phase 2: gate on two rechecks, switch, per-day doses, return prompt');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    const ago = n => page.evaluate(n => { var d = new Date(); d.setDate(d.getDate() - n); return hipDateStr(d); }, n);
    const d28 = await ago(28), d21 = await ago(21), d14 = await ago(7), yest = await ago(1);
    const view = () => page.evaluate(() => {
      var rows = [].slice.call(document.querySelectorAll('#hipsList .wu-row'));
      var dur = i => rows[i].querySelector('.wu-duration').textContent, nm = i => rows[i].querySelector('.wu-name').textContent;
      return { ready: !!document.querySelector('#hipsPhase .hips-phase.ready'), back: !!document.querySelector('#hipsPhase .hips-phase.back'), panel: document.getElementById('hipsPhase').textContent,
        card: document.getElementById('hipsCard').textContent, intro: document.getElementById('hipsIntroMins').textContent, couch: dur(1), back90: dur(4), bridge: nm(6) + '|' + dur(6), lift: dur(7), lift90: dur(8), phase: hipsPhase() };
    });
    await page.evaluate(() => { openHips(); renderHipsCard(); });
    let r = await view();
    ok(!r.ready && /Phase 1/.test(r.panel), 'no prompt with no rechecks ' + r.panel);
    ok(/Daily Hips · Phase 1 · 13 min/.test(r.card) && r.intro === 'about 13 minutes', 'card shows Phase 1 · 13 min');
    ok(r.couch === '2 × 45s/side + 45s R' && r.back90 === '45 sec' && r.bridge === 'Glute Bridges|10 reps' && r.lift === '2 × 5/side', 'Phase 1 doses ' + JSON.stringify(r));
    // one post-baseline recheck at <= 1 is not enough (the baseline doesn't count)
    await page.evaluate(d => { saveHipChecks([{ date: d, bend: 1, faber: 1.5, stiff: 3 }]); renderHips(); }, d14);
    r = await view();
    ok(!r.ready && /One down/.test(r.panel), 'one recheck at 1: no prompt yet ' + r.panel);
    // two rechecks, but the earlier one was 2: still no prompt
    await page.evaluate(([a, b]) => { saveHipChecks([{ date: a, bend: 2, faber: 1.5, stiff: 3 }, { date: b, bend: 1, faber: 1.5, stiff: 3 }]); renderHips(); }, [d21, d14]);
    ok(!(await view()).ready, 'last two not both <= 1: no prompt');
    // last two at <= 1: prompt, card chip, still Phase 1 until the user taps
    await page.evaluate(([a, b]) => { saveHipChecks([{ date: a, bend: 1, faber: 1.5, stiff: 3 }, { date: b, bend: 0.5, faber: 1, stiff: 2 }]); renderHips(); renderHipsCard(); }, [d21, d14]);
    r = await view();
    ok(r.ready && /Ready for Phase 2/.test(r.panel), 'prompt after two rechecks at <= 1');
    ok(/Phase 2 ready/.test(r.card) && r.phase === 1, 'card chip, no automatic switch ' + r.card);
    // a past Phase 1 day and an old day with no phase stored
    await page.evaluate(([y, o]) => {
      localStorage.setItem('hips:' + y, JSON.stringify({ d: [true, true, true, true, true, true, true, true, true], c: 1, p: 1 }));
      localStorage.setItem('hips:' + o, JSON.stringify({ d: [true, true, true, true, true, true, true], c: 1 }));
    }, [yest, d28]);
    // today partly done in Phase 1, then switch: cancel keeps Phase 1, confirm switches
    await page.click('#hipsList .wu-check >> nth=0');
    await page.click('#hipsPhase .hips-phase-btn');
    ok(await page.isVisible('#askSheet.open'), 'askConfirm sheet opens');
    await page.click('#askCancel');
    ok(await page.evaluate(() => hipsPhase() === 1), 'cancel keeps Phase 1');
    await page.click('#hipsPhase .hips-phase-btn');
    await page.click('#askOk');
    r = await view();
    ok(r.phase === 2 && (await page.evaluate(() => localStorage.getItem('hipsPhase'))) === '2', 'switched to Phase 2, stored as hipsPhase');
    ok(r.couch === '1 × 45s/side + 45s R' && r.back90 === '30 sec' && r.bridge === 'Single-Leg Glute Bridge|2 × 8/side' && r.lift === '3 × 6/side' && r.lift90 === '3 × 6/side + 5 R', 'Phase 2 doses ' + JSON.stringify(r));
    ok(/Daily Hips · Phase 2 · 12 min/.test(r.card) && r.intro === 'about 12 minutes', 'card shows Phase 2 · 12 min ' + r.card);
    r = await page.evaluate(() => {
      var st = loadHipDay(hipDateStr()), ph = hipDayPhase(st);
      var t = id => hipPhasesTotal(hipMove(id, ph).phases.filter(p => !p.sw));
      return { p: st.p, d0: !!st.d[0], couch: t('couch-stretch'), back: t('hip-90-90-back'), fig: t('figure-4'), lift: !!hipMove('hip-flexor-liftoff', 2).phases, info: !!EX_INFO['sl-glute-bridge'] && MUSCLE_MAP['sl-glute-bridge'] && /pain that runs down a leg/.test(EX_INFO['sl-glute-bridge'].back), cue: /Hold 3 s/.test(hipMove('hip-flexor-liftoff', 2).cue) };
    });
    ok(r.p === 2 && r.d0, 'today moved to Phase 2, ticked move kept ' + JSON.stringify(r));
    ok(r.couch === 135 && r.back === 30 && r.fig === 135 && !r.lift, 'Phase 2 timers: couch 135 s, 90/90 back 30 s, figure-4 unchanged ' + JSON.stringify(r));
    ok(r.cue && r.info, 'lift-off 3 s hold cue; single-leg bridge info sheet');
    // the Phase 2 couch timer runs its three holds
    await page.clock.install();
    await page.click('#hipsList .wu-row >> nth=1 >> .pt-btn');
    await page.clock.runFor(147000);
    ok(await page.evaluate(() => loadHipDay(hipDateStr()).d[1] === true), 'Phase 2 couch timer finishes and ticks the move');
    // past days keep their own doses
    r = await page.evaluate(([y, o]) => { var a = hipDayPhase(loadHipDay(y)), b = hipDayPhase(loadHipDay(o)); return { a: a, b: b, ca: hipMove('couch-stretch', a).duration, cb: hipMove('glute-bridges', b).name, done: hipsDoneOn(y) && hipsDoneOn(o), streak: hipStreak() }; }, [yest, d28]);
    ok(r.a === 1 && r.b === 1 && r.ca === '2 × 45s/side + 45s R' && r.cb === 'Glute Bridges' && r.done, 'Phase 1 days keep Phase 1 doses after the switch ' + JSON.stringify(r));
    // a finished Phase 1 day, viewed in Phase 2, shows its Phase 1 doses with a note
    await page.evaluate(() => { localStorage.setItem('hips:' + hipDateStr(), JSON.stringify({ d: [true, true, true, true, true, true, true, true, true], c: 1, p: 1 })); renderHips(); });
    r = await view();
    ok(r.couch === '2 × 45s/side + 45s R' && r.bridge === 'Glute Bridges|10 reps' && /done at Phase 1 doses/.test(r.panel), 'finished Phase 1 day renders Phase 1 doses ' + r.panel);
    // a recheck in Phase 2 at 2: soft prompt to go back; at 1 it goes away
    await page.evaluate(() => { localStorage.removeItem('hips:' + hipDateStr()); renderHips(); });
    ok(!(await view()).back, 'no return prompt before a Phase 2 recheck');
    await page.fill('#hipBendIn', '2'); await page.fill('#hipFaberIn', '1'); await page.fill('#hipStiffIn', '3');
    await page.click('.hips-save');
    r = await view();
    ok(r.back && /back-bend pain at 2/.test(r.panel) && r.phase === 2, 'return prompt after a Phase 2 recheck at 2 ' + r.panel);
    ok(await page.evaluate(() => { var a = loadHipChecks(); return a[a.length - 1].p === 2; }), 'recheck stores the phase');
    await page.click('#hipsPhase .hips-phase-btn');
    ok(await page.isVisible('#askSheet.open'), 'going back asks first');
    await page.click('#askOk');
    r = await view();
    ok(r.phase === 1 && r.couch === '2 × 45s/side + 45s R' && !r.back && !r.ready, 'back to Phase 1: Phase 1 doses, no prompts ' + JSON.stringify(r));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t34(b) {
    console.log('t34 plan-view set boxes: lbs for weighted lifts, reps for bodyweight, seconds for holds');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { showDay('d1', document.querySelector('.week-tab[data-day="d1"]')); document.querySelectorAll('#d1 .block-body').forEach(x => { x.style.display = 'block'; }); });
    const box = (day, ex) => page.evaluate(([d, e]) => { var t = document.getElementById('trk-' + d + '-' + e), b = t.querySelector('.set-bubble'); return { unit: b.querySelector('.set-unit').textContent, val: b.querySelector('.set-weight-input').value, aria: b.querySelector('.set-weight-input').getAttribute('aria-label'), hint: t.querySelector('.tracker-hint').textContent }; }, [day, ex]);
    let r = await box('d1', 'goblet-squat');
    ok(r.unit === 'lb' && /^Enter weight \(lbs\)/.test(r.hint), 'weighted lift: lb box ' + JSON.stringify(r));
    r = await box('d1', 'psoas-march');
    ok(r.unit === 'reps' && /^Enter reps/.test(r.hint) && /reps$/.test(r.aria), 'bodyweight lift: reps box ' + JSON.stringify(r));
    r = await box('d1', 'plank');
    ok(r.unit === 's' && /^Enter seconds held/.test(r.hint), 'hold: seconds box ' + JSON.stringify(r));
    // typing and ticking save to the right field, and keep the other one
    await page.evaluate(() => saveSet(1, 'd1', 'psoas-march', 0, '10', false, '', ''));
    await page.fill('#trk-d1-psoas-march .set-bubble >> nth=0 >> .set-weight-input', '8');
    await page.click('#trk-d1-psoas-march .set-bubble >> nth=0 >> .set-done-btn');
    r = await page.evaluate(() => loadSet(1, 'd1', 'psoas-march', 0));
    ok(r.reps === '8' && r.weight === '10' && r.done === true, 'reps saved, added weight kept, set done ' + JSON.stringify(r));
    await page.fill('#trk-d1-goblet-squat .set-bubble >> nth=0 >> .set-weight-input', '35');
    await page.evaluate(() => saveSet(1, 'd1', 'goblet-squat', 0, '35', false, '12', ''));
    await page.click('#trk-d1-goblet-squat .set-bubble >> nth=0 >> .set-done-btn');
    r = await page.evaluate(() => loadSet(1, 'd1', 'goblet-squat', 0));
    ok(r.weight === '35' && r.reps === '12' && r.done === true, 'weighted lift unchanged: weight saved, reps kept ' + JSON.stringify(r));
    await page.fill('#trk-d1-plank .set-bubble >> nth=0 >> .set-weight-input', '30');
    await page.click('#trk-d1-plank .set-bubble >> nth=0 >> .set-done-btn');
    r = await page.evaluate(() => loadSet(1, 'd1', 'plank', 0));
    ok(r.reps === '30' && !r.weight && r.done === true, 'hold seconds saved as reps ' + JSON.stringify(r));
    // the same numbers show in workout mode, and a hold timed there shows in the plan box
    r = await page.evaluate(() => { startSession('d1'); var i = session.exercises.findIndex(e => e.id === 'psoas-march'); renderSessionNav(i + 1); var v = document.getElementById('sreps-psoas-march-0').value; saveHold('plank', 1, 40, true); closeSession(); buildTrackers('d1'); return { v: v, plank: document.querySelectorAll('#trk-d1-plank .set-weight-input')[1].value }; });
    ok(r.v === '8' && r.plank === '40', 'plan and workout mode read the same field ' + JSON.stringify(r));
    // pull-ups (bodyweight) on Day B and a per-side hold on Day B both switch too; history shows the reps
    await page.evaluate(() => { showDay('d3', document.querySelector('.week-tab[data-day="d3"]')); document.querySelectorAll('#d3 .block-body').forEach(x => { x.style.display = 'block'; }); });
    r = { pu: (await box('d3', 'pullups')).unit, sp: (await box('d3', 'side-plank')).unit, rdl: (await box('d3', 'rdl')).unit };
    ok(r.pu === 'reps' && r.sp === 's' && r.rdl === 'lb', 'Day B: pull-ups reps, side plank seconds, RDL lb ' + JSON.stringify(r));
    // a swap to a hold redraws that slot's box as seconds
    await page.evaluate(() => { localStorage.setItem(setupKey(1, 'd5'), 'home'); _exCache = {}; showDay('d5', document.querySelector('.week-tab[data-day="d5"]')); document.querySelectorAll('#d5 .block-body').forEach(x => { x.style.display = 'block'; }); openSwapSheet('d5', 'side-hip-abduction', 'plan'); document.querySelector('#swapList .swap-opt[data-ex="copenhagen-short"]').click(); });
    r = await box('d5', 'copenhagen-short');
    ok(r.unit === 's', 'swapped to Copenhagen: seconds box ' + r.unit);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t35(b) {
    console.log('t35 upper-body cool-down: chest and lat stretches after the hips, timed, no Daily Hips credit, no volume');
    const { page, ctx, errs } = await fresh(b);
    // shared cool-down: four hip stretches, then the two new moves, then foam rolling (same list on all three days)
    let r = await page.evaluate(() => ['d1', 'd3', 'd5'].map(d => cooldownList(d).map(c => c.name + (c.hip ? '*' : '')).join('|')));
    const want = 'Couch Stretch — Round 2*|Figure-4 Stretch*|90/90 Hold — Right*|Lying Band Hamstring Stretch*|Doorway Chest Stretch|Bench Lat Stretch|Foam Roll — Quads & Glutes|Foam Roll — Upper Back & Lats|Child\'s Pose';
    ok(r.every(x => x === want), 'order: hips, chest, lats, foam roll; only hips marked ' + r[0]);
    r = await page.evaluate(() => { var l = cooldownList('d1'); return { pec: cooldownPhases(l[4]).map(p => p.label + p.secs).join(','), lat: cooldownPhases(l[5]).map(p => p.label + p.secs).join(',') }; });
    ok(r.pec === 'Left30,Switch5,Right30' && r.lat === 'Hold30', 'timers: 30 s/side left then right, 30 s hold ' + JSON.stringify(r));
    r = await page.evaluate(() => ['doorway-pec-stretch', 'bench-lat-stretch'].map(id => !!(EX_INFO[id] && EX_INFO[id].cues.length) + ':' + MUSCLE_MAP[id]).join(','));
    ok(r === 'true:Chest,true:Back', 'EX_INFO cues and MUSCLE_MAP Chest / Back ' + r);
    // plan view lists them in the Post-Workout table right after the hip stretches
    r = await page.evaluate(() => { showDay('d1', document.querySelector('.week-tab[data-day="d1"]')); var t = document.getElementById('d1').textContent; var h = t.indexOf('Lying Band Hamstring Stretch'), p = t.indexOf('Doorway Chest Stretch', h), l = t.indexOf('Bench Lat Stretch', h); return { h: h, p: p, l: l }; });
    ok(r.h > 0 && r.p > r.h && r.l > r.p, 'plan view: chest then lat stretch after the hamstring stretch ' + JSON.stringify(r));
    // log a set so the volume chart has something; the cool-down must not change it
    const vol0 = await page.evaluate(() => { saveSet(getActiveWeek(), 'd1', 'goblet-squat', 0, '35', true, '12', ''); var k = sKey(getActiveWeek(), 'd1', 'goblet-squat', 0), s = JSON.parse(localStorage.getItem(k)); s.ts -= 2 * 86400000; localStorage.setItem(k, JSON.stringify(s)); /* logged earlier: a set today would mark the routines done */ return JSON.stringify(getMuscleVolume('all')); });
    // workout summary: new rows have timers and no data-hip; running them alone doesn't complete Daily Hips
    await page.clock.install();
    r = await page.evaluate(() => { localStorage.removeItem('hips:' + hipDateStr()); startSession('d1'); endSession(); var rows = document.querySelectorAll('.summary-cooldown-row'); return { hip: document.querySelectorAll('.summary-cooldown-row[data-hip="1"]').length, pecHip: rows[4].hasAttribute('data-hip'), latHip: rows[5].hasAttribute('data-hip'), pecBtn: !!rows[4].querySelector('.pt-btn'), latBtn: !!rows[5].querySelector('.pt-btn'), pecName: rows[4].querySelector('.summary-cooldown-name').firstChild.textContent.trim() }; });
    ok(r.hip === 4 && !r.pecHip && !r.latHip && r.pecBtn && r.latBtn && r.pecName === 'Doorway Chest Stretch', 'summary rows: 4 hip rows, new rows unmarked with timers ' + JSON.stringify(r));
    await page.click('[data-timer-key="cd-4"] .pt-btn');
    await page.clock.runFor(67000);
    await page.click('[data-timer-key="cd-5"] .pt-btn');
    await page.clock.runFor(32000);
    r = await page.evaluate(() => ({ pec: document.querySelector('[data-timer-key="cd-4"]').classList.contains('cd-done'), lat: document.querySelector('[data-timer-key="cd-5"]').classList.contains('cd-done'), hips: hipsDoneOn(hipDateStr()), st: localStorage.getItem('hips:' + hipDateStr()) }));
    ok(r.pec && r.lat, 'both new timers run to done');
    ok(!r.hips && !r.st, 'new moves alone do not complete Daily Hips ' + r.st);
    // info button on a new row opens its own sheet (not the Hip Hook one)
    r = await page.evaluate(() => { document.querySelector('[data-timer-key="cd-4"] .hip-info').click(); var t = document.getElementById('exInfoTitle').textContent, body = document.getElementById('exInfoBody').innerText; closeExInfo(); return { t: t, door: /door frame/i.test(body) }; });
    ok(r.t === 'Doorway Chest Stretch' && r.door, 'info sheet shows the chest stretch cues ' + JSON.stringify(r));
    // the four hip timers alone still complete Daily Hips (fresh summary, new moves not run)
    await page.evaluate(() => { closeSession(); localStorage.removeItem('hips:' + hipDateStr()); startSession('d1'); endSession(); });
    for (const [i, ms] of [[0, 97000], [1, 147000], [2, 32000], [3, 102000]]) { await page.click('[data-timer-key="cd-' + i + '"] .pt-btn'); await page.clock.runFor(ms); }
    r = await page.evaluate(() => { var st = loadHipDay(hipDateStr()); return { c: st.c, k: st.k, d: JSON.stringify(st.d), pec: document.querySelector('[data-timer-key="cd-4"]').classList.contains('cd-done') }; });
    ok(r.c === 1 && r.k === 1 && !r.pec, 'four hip timers complete Daily Hips without the new moves ' + JSON.stringify(r));
    ok(r.d === '[true,true,true,true,true,true,true,false,false]', 'same hip ticks as before ' + r.d);
    // volume by muscle unchanged by the cool-down
    const vol1 = await page.evaluate(() => { closeSession(); return JSON.stringify(getMuscleVolume('all')); });
    ok(vol0 === vol1 && !/Chest|Back/.test(vol1), 'volume by muscle unchanged ' + vol0 + ' -> ' + vol1);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t36(b) {
    console.log('t36 Posture Check: card, four tests, save sets the frequency, override asks, 14-day due, history, hips untouched');
    const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    // existing Daily Hips data, to prove it is untouched
    const today = daysAgo(0);
    const hipPrep = [['hips:' + today, JSON.stringify({ d: [true, true], p: 1 })], ['hips:' + daysAgo(1), JSON.stringify({ d: [true, true, true, true, true, true, true, true, true], c: 1, p: 1 })], ['hipChecks', JSON.stringify([{ date: daysAgo(3), bend: 1, faber: 1, stiff: 2, p: 1 }])], ['hipsPhase', '1']];
    const { page, ctx, errs } = await fresh(b, hipPrep);
    await page.setViewportSize({ width: 390, height: 844 });
    const hipSnap = () => page.evaluate(() => { var o = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^hip/.test(k)) o[k] = localStorage.getItem(k); } renderHipsCard(); return JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]])) + '#' + document.getElementById('hipsCard').textContent; });
    const hips0 = await hipSnap();
    // card under Daily Hips, before any check
    let r = await page.evaluate(() => { renderPostureCard(); var c = document.getElementById('postureCard'); return { txt: c.textContent, after: document.getElementById('hipsCard').nextElementSibling === c, vis: c.getClientRects().length > 0 }; });
    ok(r.after && r.vis && /Take your Posture Check \(3 min\)/.test(r.txt), 'card under Daily Hips says take the check ' + r.txt);
    // record syncs
    await page.evaluate(() => { window._pushed = []; window.pushPrefToSupabase = function (k, v) { window._pushed.push(k); }; });
    await page.click('#postureCard');
    r = await page.evaluate(() => ({ active: document.getElementById('posture').classList.contains('active'), tests: [].map.call(document.querySelectorAll('.posture-test'), x => x.getAttribute('data-test')).join(','), steps: document.querySelectorAll('.posture-test .hip-info').length, disc: /quick home checks, not a diagnosis\. If you have arm numbness or tingling, or shoulder or neck pain that doesn't settle, see a physical therapist\./.test(document.getElementById('posture').textContent), status: document.getElementById('postureStatus').textContent }));
    ok(r.active && r.tests === 'head,shoulder,angel,knuckles' && r.steps === 4, 'page: four test cards, each with an info button ' + JSON.stringify(r));
    ok(r.disc, 'disclaimer line on the check page');
    ok(/No check yet/.test(r.status), 'status before a check: no check yet');
    // info sheet per test
    r = await page.evaluate(() => { document.querySelector('.posture-test[data-test="angel"] .hip-info').click(); var o = { t: document.getElementById('exInfoTitle').textContent, open: document.getElementById('exInfoOverlay').classList.contains('open'), body: /Partial/.test(document.getElementById('exInfoBody').textContent) }; closeExInfo(); return o; });
    ok(r.t === 'Wall angel' && r.open && r.body, 'wall angel info sheet ' + JSON.stringify(r));
    ok(await page.evaluate(() => ['posture-head', 'posture-shoulder', 'posture-angel', 'posture-knuckles'].every(k => EX_INFO[k] && EX_INFO[k].cues.length)), 'EX_INFO for all four tests');
    // incomplete: nothing saved
    await page.fill('#postureHeadIn', '3');
    await page.click('.posture-save');
    r = await page.evaluate(() => ({ msg: document.getElementById('postureCheckMsg').textContent, st: localStorage.getItem('postureChecks'), f: localStorage.getItem('postureFreq') }));
    ok(/Fill in all four tests/.test(r.msg) && !r.st && !r.f, 'incomplete check is not saved ' + JSON.stringify(r));
    // the user's first check: all four flagged -> Daily (head 3, shoulders 3 / 1, angel fail, knuckles yes)
    await page.fill('#postureShLIn', '3'); await page.fill('#postureShRIn', '1');
    await page.click('.posture-opt[data-k="angel"][data-v="partial"]');
    await page.click('.posture-opt[data-k="angel"][data-v="fail"]');
    await page.click('.posture-opt[data-k="knuckles"][data-v="yes"]');
    r = await page.evaluate(() => ({ pressed: [].map.call(document.querySelectorAll('.posture-opt[data-k][aria-pressed="true"]'), x => x.getAttribute('data-k') + '=' + x.getAttribute('data-v')).join(',') }));
    ok(r.pressed === 'angel=fail,knuckles=yes', 'one answer per choice ' + r.pressed);
    await page.click('.posture-save');
    r = await page.evaluate(() => ({ checks: JSON.parse(localStorage.getItem('postureChecks')), f: localStorage.getItem('postureFreq'), m: localStorage.getItem('postureFreqManual'), status: document.getElementById('postureStatus').textContent, msg: document.getElementById('postureCheckMsg').textContent, pushed: window._pushed.slice() }));
    const c0 = r.checks && r.checks[0];
    ok(r.checks.length === 1 && c0.date === today && c0.head === 3 && c0.shL === 3 && c0.shR === 1 && c0.angel === 'fail' && c0.knuckles === 'yes' && c0.flags === 4, 'check stored {date, head, shL, shR, angel, knuckles, flags} ' + JSON.stringify(c0));
    ok(r.f === 'daily' && r.m === '0', '4 flags -> Daily ' + r.f);
    ok(/Worth working on · 4 of 4 flagged/.test(r.status) && /Wall head test, Lying shoulder test, Wall angel, Hands at your sides/.test(r.status) && /Daily/.test(r.status), 'result names every flagged test ' + r.status);
    ok(/Saved\. Worth working on: 4 of 4/.test(r.msg), 'saved message ' + r.msg);
    ok(['postureChecks', 'postureFreq', 'postureFreqManual'].every(k => r.pushed.includes(k)), 'synced through pushPrefToSupabase ' + r.pushed.join());
    r = await page.evaluate(() => { closePosture(); return document.getElementById('postureCard').textContent; });
    ok(/Daily Posture · Daily/.test(r) && /4 of 4 flagged/.test(r) && !/Recheck due/.test(r), 'card after the check (verdict on the page; the card shows today, t37) ' + r);
    // same-day recheck replaces today's; 1 flag (knuckles only) -> Maintenance
    r = await page.evaluate(() => {
      openPosture();
      document.getElementById('postureHeadIn').value = '0'; document.getElementById('postureShLIn').value = '1'; document.getElementById('postureShRIn').value = '1';
      setPostureOpt('angel', 'pass'); setPostureOpt('knuckles', 'yes'); savePostureCheck();
      return { n: loadPostureChecks().length, flags: loadPostureChecks()[0].flags, f: postureFreq(), status: document.getElementById('postureStatus').textContent };
    });
    ok(r.n === 1 && r.flags === 1 && r.f === 'maint' && /Looks fine · 1 of 4/.test(r.status) && /Maintenance/.test(r.status), '0-1 flags -> Maintenance, same day replaced ' + JSON.stringify(r));
    // flag rules: 1.5 everywhere flags nothing; shoulders 0 / 1.5 are under 2 and under 2 apart; 3.5 / 1.5 flags; head 2 flags
    r = await page.evaluate(() => [postureFlagged({ head: 1.5, shL: 1.5, shR: 1.5, angel: 'pass', knuckles: 'no' }).join(), postureFlagged({ head: 0, shL: 0, shR: 1.5, angel: 'pass', knuckles: 'no' }).join(), postureFlagged({ head: 0, shL: 3.5, shR: 1.5, angel: 'partial', knuckles: 'no' }).join(), postureFlagged({ head: 2, shL: 0, shR: 0, angel: 'pass', knuckles: 'no' }).join()]);
    ok(JSON.stringify(r) === JSON.stringify(['', '', 'shoulder,angel', 'head']), 'flag rules ' + JSON.stringify(r));
    // hand-set frequency: the next check asks before changing it
    await page.evaluate(() => { setPostureFreq('daily', true); });
    r = await page.evaluate(() => { document.getElementById('postureHeadIn').value = '0'; document.getElementById('postureShLIn').value = '0'; document.getElementById('postureShRIn').value = '0'; setPostureOpt('angel', 'pass'); setPostureOpt('knuckles', 'no'); savePostureCheck(); return { open: document.getElementById('askSheet').classList.contains('open'), title: document.getElementById('askTitle').textContent, keep: document.getElementById('askCancel').textContent, f: postureFreq(), stored: loadPostureChecks()[0].flags }; });
    ok(r.open && /Switch Daily Posture to Maintenance\?/.test(r.title) && r.keep === 'Keep Daily' && r.f === 'daily' && r.stored === 0, 'override: check saved, asks before switching ' + JSON.stringify(r));
    await page.click('#askCancel');
    r = await page.evaluate(() => ({ f: postureFreq(), m: postureFreqManual() }));
    ok(r.f === 'daily' && r.m === true, 'keep: stays Daily, still set by hand ' + JSON.stringify(r));
    await page.evaluate(() => { document.getElementById('postureHeadIn').value = '0'; document.getElementById('postureShLIn').value = '0'; document.getElementById('postureShRIn').value = '0'; setPostureOpt('angel', 'pass'); setPostureOpt('knuckles', 'no'); savePostureCheck(); });
    await page.click('#askOk');
    r = await page.evaluate(() => ({ f: postureFreq(), m: postureFreqManual(), open: document.getElementById('askSheet').classList.contains('open') }));
    ok(r.f === 'maint' && r.m === false && !r.open, 'switch: Maintenance, back to check-driven ' + JSON.stringify(r));
    // due 14 days after the newest check by date (stored out of order on purpose)
    r = await page.evaluate(([d15, d40, d13]) => {
      var mk = function (date, head, flags) { return { date: date, head: head, shL: 1, shR: 1, angel: 'pass', knuckles: 'no', flags: flags }; };
      localStorage.setItem('postureChecks', JSON.stringify([mk(d15, 1, 0), mk(d40, 3, 1)]));
      renderPostureCard(); openPosture();
      var o = { due: postureRecheckDue().isDue, card: document.getElementById('postureCard').textContent, page: document.getElementById('postureCheck').textContent };
      localStorage.setItem('postureChecks', JSON.stringify([mk(d13, 0, 0), mk(d40, 3, 1)]));
      renderPostureCard(); openPosture();
      o.due13 = postureRecheckDue().isDue; o.card13 = document.getElementById('postureCard').textContent; o.page13 = document.getElementById('postureCheck').textContent;
      return o;
    }, [daysAgo(15), daysAgo(40), daysAgo(13)]);
    ok(r.due && /Recheck due/.test(r.card) && /Recheck is due/.test(r.page), '15 days after the newest: due ' + r.card);
    ok(!r.due13 && !/Recheck due/.test(r.card13) && /Next check:/.test(r.page13), '13 days: not due yet ' + r.card13);
    // history: sorted by date, first is the baseline, flagged cells marked, chart area present
    r = await page.evaluate(([a, b2, c]) => {
      localStorage.setItem('postureChecks', JSON.stringify([
        { date: c, head: 1, shL: 1, shR: 1, angel: 'pass', knuckles: 'no', flags: 0 },
        { date: a, head: 3, shL: 3, shR: 1, angel: 'fail', knuckles: 'yes', flags: 4 },
        { date: b2, head: 2, shL: 1.5, shR: 1, angel: 'partial', knuckles: 'yes', flags: 3 }]));
      openPosture();
      var rows = [].map.call(document.querySelectorAll('#postureHistory tbody tr'), tr => [].map.call(tr.children, td => td.textContent));
      return { rows: rows, flagTags: document.querySelectorAll('#postureHistory td.posture-flagged').length, chart: !!document.getElementById('postureChartCanvas'), card: document.getElementById('postureCard').textContent };
    }, [daysAgo(30), daysAgo(16), daysAgo(2)]);
    ok(r.rows.length === 3 && r.rows.map(x => x[1]).join() === '4,3,0' && /Baseline/.test(r.rows[0][0]) && !/Baseline/.test(r.rows[1][0] + r.rows[2][0]) && r.rows[0][3] === '3 / 1!', 'history oldest first, first check is the baseline ' + JSON.stringify(r.rows));
    ok(r.flagTags === 4 + 3 + 0, 'flagged cells marked ' + r.flagTags);
    ok(r.chart && /0 of 4 flagged/.test(r.card), 'chart canvas present; card follows the newest check ' + r.card);
    // tap targets on the page
    r = await page.evaluate(() => { var out = []; document.querySelectorAll('#posture button, #posture input').forEach(function (e) { var b = e.getBoundingClientRect(); if (!e.getClientRects().length) return; if (b.width < 43.5 || b.height < 43.5) out.push(e.className + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)); }); return out; });
    ok(r.length === 0, 'posture page tap targets 44 px ' + r.join(', '));
    // backup and the sync lists know the new keys
    ok(await page.evaluate(() => ['postureChecks', 'postureFreq', 'postureFreqManual'].every(isBackupKey)), 'new keys in the backup');
    // Daily Hips data and card unchanged
    await page.evaluate(() => { closePosture(); window.pushPrefToSupabase = function () { }; });
    const hips1 = await hipSnap();
    ok(hips0 === hips1, 'Daily Hips keys and card unchanged');
    ok(await page.evaluate(() => { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^posture/.test(k) && !/^posture(Checks|Freq|FreqManual)$/.test(k)) return false; } return true; }), 'only the three new posture keys written');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t38(b) {
    console.log('t38 recovery room after Gym workouts: rows, timers, sheets, ticks, Home hidden, plan view');
    const { page, ctx, errs } = await fresh(b, [['wsetup:w1:d1', 'gym']]);
    let r = await page.evaluate(() => {
      startSession('d1'); endSession();
      var sec = document.querySelector('.recovery-room'), cd = document.querySelector('.summary-cooldown:not(.recovery-room)');
      var rows = sec ? sec.querySelectorAll('.rec-row') : [];
      return { sec: !!sec, after: !!(sec && cd && (cd.compareDocumentPosition(sec) & Node.DOCUMENT_POSITION_FOLLOWING)),
        names: Array.prototype.map.call(rows, x => x.querySelector('.wu-name').textContent).join('|'),
        durs: Array.prototype.map.call(rows, x => x.querySelector('.wu-duration').textContent).join('|'),
        timers: Array.prototype.filter.call(rows, x => x.querySelector('.pt-btn')).length,
        infos: Array.prototype.filter.call(rows, x => x.querySelector('.hip-info')).length,
        ticks: Array.prototype.filter.call(rows, x => x.querySelector('.wu-check')).length,
        title: sec ? sec.querySelector('.summary-cooldown-title').textContent : '' };
    });
    ok(r.sec && r.after, 'Gym workout shows the recovery section after the cool-down');
    ok(r.names === 'HydroMassage Bed|Sauna|RedZone Infrared Sauna', 'three machines in order ' + r.names);
    ok(r.durs === '10–15 min|10–15 min|15–20 min', 'doses ' + r.durs);
    ok(r.timers === 3 && r.infos === 3 && r.ticks === 3, 'each row has a timer, an info button and a tick box');
    ok(/optional/i.test(r.title), 'section is marked optional ' + r.title);
    ok(await page.evaluate(() => !document.querySelector('.recovery-room [data-rec="polarwave"]') && RECOVERY_AFTER_GYM.indexOf('polarwave') < 0), 'no cold plunge after a workout');
    // info sheet: title, sections, shared footer
    await page.click('.recovery-room .rec-row >> nth=0 >> .hip-info');
    r = await page.evaluate(() => ({ open: document.getElementById('exInfoOverlay').classList.contains('open'), title: document.getElementById('exInfoTitle').textContent, body: document.getElementById('exInfoBody').textContent }));
    ok(r.open && /HydroMassage Bed/.test(r.title), 'sheet opens with the machine name ' + r.title);
    ok(/When/.test(r.body) && /How/.test(r.body) && /Skip it if/.test(r.body) && /Stop if/.test(r.body) && /do this first/.test(r.body), 'sheet has When / How / Skip it if / Stop if');
    ok(/check with your doctor first/.test(r.body) && /posted rules/.test(r.body), 'shared footer on the sheet');
    await page.evaluate(() => { document.getElementById('exInfoOverlay').classList.remove('open'); });
    r = await page.evaluate(() => { showRecoveryInfo('sauna'); var a = document.getElementById('exInfoBody').textContent; showRecoveryInfo('redzone'); var t = document.getElementById('exInfoTitle').textContent, c = document.getElementById('exInfoBody').textContent; document.getElementById('exInfoOverlay').classList.remove('open'); return { sauna: /16 oz/.test(a) && /Get out if/.test(a) && /not both/.test(a), redzone: /preset/.test(t) && /red lights/.test(c) }; });
    ok(r.sauna && r.redzone, 'sauna and RedZone sheet copy');
    // tick by hand: stored, marked done, untick removes
    r = await page.evaluate(() => {
      document.querySelector('.recovery-room [data-rec="sauna"] .wu-check').click();
      var a = localStorage.getItem('rec:w1:d1'), row = document.querySelector('.recovery-room [data-rec="sauna"]').classList.contains('wu-done');
      document.querySelector('.recovery-room [data-rec="hydromassage"] .wu-check').click();
      var both = loadRecovery(1, 'd1').slice().sort().join();
      document.querySelector('.recovery-room [data-rec="hydromassage"] .wu-check').click();
      return { a: a, row: row, both: both, after: loadRecovery(1, 'd1').join(), backup: isBackupKey('rec:w1:d1') };
    });
    ok(r.a === '["sauna"]' && r.row, 'ticking stores the id and marks the row ' + r.a);
    ok(r.both === 'hydromassage,sauna' && r.after === 'sauna', 'untick removes only that one');
    ok(r.backup, 'rec: keys are in backups');
    // finishing the timer ticks the row
    await page.evaluate(() => { document.querySelector('.recovery-room [data-rec="redzone"] .pt-btn').click(); phaseTimer.end = Date.now() + 1000; });
    ok(await page.evaluate(() => phaseTimer && phaseTimer.phases[0].secs === 900), 'RedZone timer is 15 min');
    await page.waitForTimeout(1300);
    ok(await page.evaluate(() => loadRecovery(1, 'd1').indexOf('redzone') >= 0 && document.querySelector('.recovery-room [data-rec="redzone"]').classList.contains('wu-done')), 'finished timer ticks the row');
    ok(await page.evaluate(() => { document.querySelector('.recovery-room [data-rec="hydromassage"] .pt-btn').click(); var s = phaseTimer.phases[0].secs; stopPhaseTimer(); return s === 600; }), 'HydroMassage timer is 10 min');
    // survives a reload (second page in the same context, as t37 does)
    const p2 = await ctx.newPage();
    await p2.goto(URL); await p2.waitForTimeout(200);
    ok(await p2.evaluate(() => loadRecovery(1, 'd1').slice().sort().join()) === 'redzone,sauna', 'ticks survive a reload');
    await p2.close();
    // not exercises: no muscle map, not logged sets, workout still finishes
    r = await page.evaluate(() => ({ mm: ['hydromassage', 'sauna', 'redzone'].some(id => MUSCLE_MAP[id] || EX_INFO[id]), ex: session.exercises.some(e => RECOVERY_ROOM[e.id]), sets: Object.keys(localStorage).filter(k => /^wlog:/.test(k) && /hydromassage|sauna|redzone/.test(k)).length }));
    ok(!r.mm && !r.ex && r.sets === 0, 'recovery is not an exercise (no muscle map, no sets)');
    // Home workout: no section; a day with ticks keeps showing them after a setup change
    r = await page.evaluate(() => {
      closeSession(); localStorage.setItem('wsetup:w1:d3', 'home'); startSession('d3'); endSession();
      var home = !!document.querySelector('.recovery-room'); closeSession();
      localStorage.setItem('rec:w1:d3', '["sauna"]'); startSession('d3'); endSession();
      var kept = !!document.querySelector('.recovery-room [data-rec="sauna"].wu-done'); closeSession();
      return { home: home, kept: kept };
    });
    ok(!r.home, 'Home workout has no recovery section');
    ok(r.kept, 'a day with recovery ticks still shows them after the setup changes');
    // plan view: a read-only block after the cool-down on Days A, B and C
    r = await page.evaluate(() => ['d1', 'd3', 'd5'].map(id => { var p = document.getElementById(id), t = Array.prototype.map.call(p.querySelectorAll('.block-title'), x => x.textContent); var i = t.findIndex(x => /Recovery Room/.test(x)); var blk = i >= 0 ? p.querySelectorAll('.workout-block')[i] : null; return i === t.length - 1 && /Post-Workout/.test(t[i - 1]) && blk.querySelectorAll('.recovery-item').length === 3 && blk.querySelectorAll('.recovery-item .hip-info').length === 3 && !blk.querySelector('.wu-check'); }).join());
    ok(r === 'true,true,true', 'plan view lists the three machines after Post-Workout on A, B and C ' + r);
    r = await page.evaluate(() => ['d2', 'd4', 'd6', 'd7'].some(id => /Recovery Room/.test(document.getElementById(id).textContent)));
    ok(!r, 'rest days have no Recovery Room block');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t39(b) {
    console.log('t39 cold plunge on walk and rest days only: row, timer, sheet, ticks per day and week');
    const { page, ctx, errs } = await fresh(b);
    const REST = ['d2', 'd4', 'd6', 'd7'];
    let r = await page.evaluate(rest => rest.map(id => { var p = document.getElementById(id), row = p.querySelector('[data-rec="polarwave"][data-rec-day="' + id + '"]');
      return !!row && !!row.querySelector('.pt-btn') && !!row.querySelector('.hip-info') && !!row.querySelector('.wu-check') && /PolarWave Cold Plunge/.test(row.querySelector('.wu-name').textContent) && /3–5 min/.test(row.querySelector('.wu-duration').textContent) && Array.prototype.some.call(p.querySelectorAll('.block-title'), x => /Cold Plunge/.test(x.textContent)); }).join(), REST);
    ok(r === 'true,true,true,true', 'each rest day has the cold plunge row with timer, sheet and tick ' + r);
    r = await page.evaluate(() => ['d1', 'd3', 'd5'].some(id => document.getElementById(id).querySelector('[data-rec="polarwave"]') || /Cold Plunge \(/.test(document.getElementById(id).textContent)));
    ok(!r, 'no training day shows it in the plan view');
    r = await page.evaluate(() => ['home', 'kb', 'gym'].map(st => { localStorage.setItem('wsetup:w1:d5', st); startSession('d5'); endSession(); var x = !!document.querySelector('#sessionBody [data-rec="polarwave"]'); closeSession(); return x; }).some(Boolean));
    ok(!r, 'no workout summary shows it under Home, Home + KB or Gym');
    // sheet
    r = await page.evaluate(() => { document.querySelector('#d2 [data-rec="polarwave"] .hip-info').click(); var o = { open: document.getElementById('exInfoOverlay').classList.contains('open'), t: document.getElementById('exInfoTitle').textContent, b: document.getElementById('exInfoBody').textContent }; document.getElementById('exInfoOverlay').classList.remove('open'); return o; });
    ok(r.open && r.t === 'PolarWave Cold Plunge · 3–5 min (2–3 min the first few times)', 'sheet title ' + r.t);
    ok(/6 hours/.test(r.b) && /walk or rest days only/i.test(r.b) && /Raynaud/.test(r.b) && /Stop if/.test(r.b) && /sauna afterwards is fine/.test(r.b), 'sheet copy: timing, skip, stop');
    ok(/check with your doctor first/.test(r.b), 'shared footer');
    // tick on d2: stored for that day and week, rest day completion untouched, other days unaffected
    r = await page.evaluate(() => { var w = getActiveWeek(); document.querySelector('#d2 [data-rec="polarwave"] .wu-check').click();
      return { w: w, v: localStorage.getItem('rec:w' + w + ':d2'), rdc: loadRestDayComplete(w, 'd2'), d2: document.querySelector('#d2 [data-rec="polarwave"]').classList.contains('wu-done'), d4: document.querySelector('#d4 [data-rec="polarwave"]').classList.contains('wu-done') }; });
    ok(r.v === '["polarwave"]' && r.d2 && !r.d4, 'ticking d2 stores it and marks only that day ' + r.v);
    ok(!r.rdc, 'rest day completion is unchanged');
    r = await page.evaluate(w => { toggleRestDayComplete('d2'); var a = loadRecovery(w, 'd2').join(); toggleRestDayComplete('d2'); return a; }, r.w);
    ok(r === 'polarwave', 'marking the rest day complete leaves the tick alone');
    // timer: 3 min, finishing ticks that day only
    await page.evaluate(() => { document.querySelector('#d4 [data-rec="polarwave"] .pt-btn').click(); });
    ok(await page.evaluate(() => phaseTimer && phaseTimer.phases[0].secs === 180 && phaseTimer.key === 'rec-d4-polarwave'), 'timer is 3 min, keyed to the day');
    await page.evaluate(() => { phaseTimer.end = Date.now() + 1000; });
    await page.waitForTimeout(1300);
    r = await page.evaluate(() => { var w = getActiveWeek(); return { d4: loadRecovery(w, 'd4').join(), row: document.querySelector('#d4 [data-rec="polarwave"]').classList.contains('wu-done'), d6: loadRecovery(w, 'd6').length }; });
    ok(r.d4 === 'polarwave' && r.row && r.d6 === 0, 'finished timer ticks d4 only');
    // another week: rows show that week's state, ticks land in that week
    r = await page.evaluate(() => { var sel = document.getElementById('activeWeekSelect'), go = w => { sel.value = String(w); onWeekChange(); }; go(2); var aw = getActiveWeek(); var a = document.querySelector('#d2 [data-rec="polarwave"]').classList.contains('wu-done'); document.querySelector('#d6 [data-rec="polarwave"] .wu-check').click(); var b = loadRecovery(2, 'd6').join(), c = loadRecovery(1, 'd6').length; setActiveWeek(1); var d = document.querySelector('#d2 [data-rec="polarwave"]').classList.contains('wu-done'), e = document.querySelector('#d6 [data-rec="polarwave"]').classList.contains('wu-done'); return { aw: aw, a: a, b: b, c: c, d: d, e: e }; });
    ok(r.aw === 2 && !r.a && r.d && !r.e, 'rows follow the week picker (week 2 unticked, week 1 ticked) ' + JSON.stringify(r));
    ok(r.b === 'polarwave' && r.c === 0, 'a tick in week 2 is stored for week 2 only');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t37(b) {
    console.log('t37 Daily Posture routine: seven moves, timers, completion and streak, Maintenance schedule, frequency toggle, cool-down chest stretch');
    const check = JSON.stringify([{ date: '2026-12-10', head: 3, shL: 3, shR: 1, angel: 'fail', knuckles: 'yes', flags: 4 }]);
    let { page, ctx, errs } = await fresh(b, [['postureChecks', check], ['postureFreq', 'daily'], ['postureFreqManual', '0']]);
    // Thu 2026-12-24 (a Maintenance day), before 10 am
    await page.clock.install({ time: new Date('2026-12-24T09:00:00') });
    await cloudStub(page); // routine days reach the cloud through routineWrite; other prefs through pushPrefToSupabase
    await page.evaluate(() => { window._pushed = []; var orig = window.pushPrefToSupabase; window.pushPrefToSupabase = function (k, v) { window._pushed.push(k); }; renderPostureCard(); openPosture(); });
    let r = await page.evaluate(() => ({
      names: [].map.call(document.querySelectorAll('#postureList .wu-row'), x => x.querySelector('.wu-name').textContent),
      timers: [].map.call(document.querySelectorAll('#postureList .wu-row'), x => !!x.querySelector('.pt-btn')),
      ph0: postureMove('thoracic-roller').phases.map(p => p.label + p.secs).join(','), ph6: postureMove('doorway-pec-stretch').phases.map(p => p.label + p.secs).join(',')
    }));
    ok(r.names.join('|') === 'Foam Roller Thoracic Extension|Open Books|Chin Tucks|Wall Slides|Prone Y-T Raises|Band Face Pulls|Doorway Chest Stretch', 'seven moves in order ' + r.names.join('|'));
    ok(r.timers.join() === 'true,false,false,false,false,false,true', 'timers on the two timed moves only ' + r.timers.join());
    ok(r.ph0 === 'First spot30,Switch5,One spot higher30' && r.ph6 === 'Left30,Switch5,Right30', 'timer phases ' + JSON.stringify(r));
    ok(await page.evaluate(() => ['thoracic-roller', 'open-books', 'chin-tucks', 'wall-slides', 'prone-y-t'].every(id => EX_INFO[id] && EX_INFO[id].cues.length && MUSCLE_MAP[id])), 'EX_INFO and MUSCLE_MAP for the new moves');
    // info sheets carry the safety copy; face pulls reuse the face-pull EX_INFO
    r = await page.evaluate(() => { var out = []; document.querySelectorAll('#postureList .hip-info').forEach(function (bt) { bt.click(); var body = document.getElementById('exInfoBody').textContent; out.push(/never pinching\. Stop if you feel tingling or numbness in the arm or hand, or sharp pain in the neck or shoulder\./.test(body) + ':' + /Pull to your face/.test(body)); closeExInfo(); }); return out; });
    ok(r.length === 7 && r.every(x => /^true/.test(x)) && r[5] === 'true:true', 'every info sheet has the safety copy; face pulls use the face-pull cues ' + r.join());
    ok(await page.evaluate(() => { showExInfo('face-pull', 'Face Pulls (Band)'); var t = /tingling/.test(document.getElementById('exInfoBody').textContent); closeExInfo(); return !t; }), 'the lift\'s own face-pull sheet is unchanged');
    // the thoracic timer ticks its move; the rest by hand; six of seven is not done
    await page.click('[data-timer-key="posture-0"] .pt-btn');
    await page.clock.runFor(67000);
    r = await page.evaluate(() => loadPostureDay(hipDateStr()).d[0]);
    ok(r === true, 'thoracic timer ticks its move');
    for (let i = 1; i < 6; i++) await page.click('#postureList .wu-check >> nth=' + i);
    r = await page.evaluate(() => ({ c: postureDoneOn(hipDateStr()), card: document.getElementById('postureCard').textContent }));
    ok(!r.c && /Not done yet today/.test(r.card), 'six of seven: not done ' + r.card);
    await page.click('#postureList .wu-check >> nth=6');
    r = await page.evaluate(() => ({ st: localStorage.getItem('posture:2026-12-24'), streak: postureStreak(), card: document.getElementById('postureCard').textContent, banner: document.getElementById('postureDoneNote').textContent, cls: document.getElementById('postureCard').classList.contains('done'), pushed: _upserts.some(function (u) { return u.key === 'posture:2026-12-24' && u.value === localStorage.getItem('posture:2026-12-24'); }) }));
    ok(r.st === '{"d":[true,true,true,true,true,true,true],"c":1}', 'all seven complete the day, stored as posture:YYYY-MM-DD ' + r.st);
    ok(r.streak === 1 && /✓ Done today/.test(r.card) && /1 day in a row/.test(r.card) && r.cls && /Done for today/.test(r.banner), 'card and streak ' + r.card);
    ok(r.pushed, 'day synced to the cloud (routineWrite)');
    // unticking one makes the day not done again
    await page.click('#postureList .wu-check >> nth=3');
    ok(await page.evaluate(() => !postureDoneOn(hipDateStr())), 'unticking undoes the day');
    await page.click('#postureList .wu-check >> nth=3');
    // Daily: a missed day breaks the streak
    r = await page.evaluate(() => {
      var done = JSON.stringify({ d: [true, true, true, true, true, true, true], c: 1 });
      ['2026-12-23', '2026-12-22', '2026-12-19', '2026-12-17'].forEach(d => localStorage.setItem('posture:' + d, done));
      return postureStreak();
    });
    ok(r === 3, 'Daily: 24, 23, 22 done, 21 missed -> 3 ' + r);
    // Maintenance (Tue/Thu/Sat): Sun 20 and Mon 21 are not scheduled and don't break it; Tue 15 missed does
    await page.click('#postureSchedule .posture-opt[data-freq="maint"]');
    r = await page.evaluate(() => ({ f: localStorage.getItem('postureFreq'), m: localStorage.getItem('postureFreqManual'), streak: postureStreak(), card: document.getElementById('postureCard').textContent, pushed: window._pushed.filter(k => /^postureFreq/.test(k)).join(), pressed: document.querySelector('#postureSchedule .posture-opt[aria-pressed="true"]').getAttribute('data-freq') }));
    ok(r.f === 'maint' && r.m === '1' && r.pressed === 'maint', 'toggle sets Maintenance by hand ' + JSON.stringify(r));
    ok(/postureFreq/.test(r.pushed) && /postureFreqManual/.test(r.pushed), 'frequency synced ' + r.pushed);
    ok(r.streak === 4 && /Maintenance/.test(r.card) && /4 days in a row/.test(r.card), 'Maintenance: Thu 24, Tue 22, Sat 19, Thu 17 (Wed 23 not counted, gaps not missed) -> 4 ' + r.streak);
    // an unscheduled day: not shown as missed, still openable, streak kept
    await page.clock.setSystemTime(new Date('2026-12-25T09:00:00')); // Fri
    r = await page.evaluate(() => { renderPostureCard(); openPosture(); return { card: document.getElementById('postureCard').textContent, note: document.getElementById('postureSchedule').textContent, rows: document.querySelectorAll('#postureList .wu-row').length, streak: postureStreak() }; });
    ok(/Not scheduled today/.test(r.card) && !/Not done yet/.test(r.card) && /4 days in a row/.test(r.card), 'Friday: card says not scheduled, streak kept ' + r.card);
    ok(/Not scheduled today/.test(r.note) && r.rows === 7, 'Friday: page still opens with the routine ' + r.rows);
    await page.clock.setSystemTime(new Date('2026-12-27T09:00:00')); // Sun, after Sat 26 was missed
    r = await page.evaluate(() => { renderPostureCard(); return { streak: postureStreak(), card: document.getElementById('postureCard').textContent }; });
    ok(r.streak === 0 && /Not scheduled today/.test(r.card) && !/in a row/.test(r.card), 'missing scheduled Sat 26 breaks it ' + JSON.stringify(r));
    // the hand-set frequency survives a reload
    // the hand-set frequency survives a reload: a second page in the same context (same localStorage, without
    // fresh()'s init script, which can re-seed storage on a file:// reload)
    const p2 = await ctx.newPage();
    p2.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) errs.push(String(e)); });
    await p2.route(/jsdelivr/, rt => rt.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
    await p2.goto(URL); await p2.waitForTimeout(200);
    r = await p2.evaluate(() => { hideLoginScreen(); initApp(); renderPostureCard(); openPosture(); return { f: postureFreq(), m: postureFreqManual(), day: !!localStorage.getItem('posture:2026-12-24'), pressed: document.querySelector('#postureSchedule .posture-opt[aria-pressed="true"]').getAttribute('data-freq'), card: document.getElementById('postureCard').textContent }; });
    ok(r.f === 'maint' && r.m === true && r.day && r.pressed === 'maint' && /Maintenance/.test(r.card), 'Maintenance survives a reload ' + JSON.stringify(r));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
    // cool-down: the Doorway Chest Stretch ticks that move only; the lat stretch and Daily Hips don't touch it
    ({ page, ctx, errs } = await fresh(b, [['postureChecks', check], ['postureFreq', 'daily']]));
    await page.clock.install();
    await page.evaluate(() => { startSession('d1'); endSession(); });
    await page.click('[data-timer-key="cd-5"] .pt-btn'); await page.clock.runFor(32000);
    r = await page.evaluate(() => localStorage.getItem('posture:' + hipDateStr()));
    ok(r === null, 'lat stretch leaves the routine alone ' + r);
    await page.click('[data-timer-key="cd-4"] .pt-btn'); await page.clock.runFor(67000);
    r = await page.evaluate(() => ({ st: loadPostureDay(hipDateStr()), hips: localStorage.getItem('hips:' + hipDateStr()), card: document.getElementById('postureCard').textContent }));
    ok(JSON.stringify(r.st.d) === '[null,null,null,null,null,null,true]' && !r.st.c, 'chest stretch ticks the routine\'s chest stretch only ' + JSON.stringify(r.st));
    ok(r.hips === null, 'no Daily Hips credit from it ' + r.hips);
    r = await page.evaluate(() => { closeSession(); openPosture(); return { ticked: document.querySelectorAll('#postureList .wu-check.done').length, last: document.querySelectorAll('#postureList .wu-check')[6].classList.contains('done') }; });
    ok(r.ticked === 1 && r.last, 'routine shows it ticked ' + JSON.stringify(r));
    ok(await page.evaluate(() => isBackupKey('posture:2026-12-24') && !isBackupKey('postureX')), 'posture: days in the backup');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t40(b) {
    console.log('t40 rest-day notes give the current Daily Hips length');
    const { page, ctx, errs } = await fresh(b);
    const r = await page.evaluate(() => {
      var txt = [];
      PLANS['full-body'].days.forEach(function (d) { if (d.start) return; d.blocks.forEach(function (bl) { (bl.items || []).forEach(function (it) { if (it.note && /Daily Hips/.test(it.note)) txt.push(it.note); }); }); });
      var lo = Math.min(HIP_PHASE_MINS[1], HIP_PHASE_MINS[2]), hi = Math.max(HIP_PHASE_MINS[1], HIP_PHASE_MINS[2]);
      return { n: txt.length, ok: txt.every(function (x) { return x.indexOf('Daily Hips (' + lo + '–' + hi + ' min)') >= 0; }), old: txt.some(function (x) { return /6 min/.test(x); }) };
    });
    ok(r.n >= 3 && r.ok && !r.old, 'rest-day notes (the recovery block is on two days) say Daily Hips (12–13 min) ' + JSON.stringify(r));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t41(b) {
    console.log('t41 Today strip: rings, counts and the last 7 days of both routines');
    const { page, ctx, errs } = await fresh(b);
    const r = await page.evaluate(() => {
      var ds = hipDateStr(), y = new Date(); y.setDate(y.getDate() - 1); var ys = hipDateStr(y);
      localStorage.setItem('hips:' + ds, JSON.stringify({ d: [true, true, false, true, true], p: 1 }));
      localStorage.setItem('hips:' + ys, JSON.stringify({ d: [], c: 1, p: 1 }));
      localStorage.setItem('posture:' + ds, JSON.stringify({ d: [true, false, true] }));
      var keys = localStorage.length;
      renderHipsCard();
      var el = document.getElementById('todayStrip'), out = {};
      out.title = el.querySelector('.today-title').textContent;
      out.sub = el.querySelector('.today-sub').textContent;
      out.arcs = el.querySelectorAll('.today-arc').length;
      out.hipsDots = el.querySelectorAll('.today-dot.h').length;
      out.now = el.querySelectorAll('.today-dot.now').length;
      out.label = el.getAttribute('aria-label');
      out.wrote = localStorage.length !== keys;
      out.before = el.compareDocumentPosition(document.getElementById('hipsCard')) & Node.DOCUMENT_POSITION_FOLLOWING;
      return out;
    });
    ok(r.title === '2 to go', 'two routines to go ' + r.title);
    ok(/Hips 4\/9/.test(r.sub) && /Posture 2\/7/.test(r.sub), 'moves ticked of each ' + r.sub);
    ok(r.arcs === 2 && r.hipsDots === 1 && r.now === 2, 'two arcs, yesterday\'s hips dot, today marked in both rows ' + JSON.stringify(r));
    ok(/Daily Hips 4\/9, Daily Posture 2\/7/.test(r.label), 'spoken summary ' + r.label);
    ok(!r.wrote && r.before, 'writes nothing and sits above the Daily Hips card');
    const r2 = await page.evaluate(() => {
      for (var i = 0; i < POSTURE_DAILY.length; i++) { var st = loadPostureDay(hipDateStr()); if (!st.d[i]) togglePostureItem(i); }
      var a = document.querySelector('#todayStrip .today-title').textContent;
      markHipsDoneToday();
      var el = document.getElementById('todayStrip');
      return { a: a, b: el.querySelector('.today-title').textContent, sub: el.querySelector('.today-sub').textContent, pDots: el.querySelectorAll('.today-dot.p').length };
    });
    ok(r2.a === '1 to go' && r2.b === 'All done' && /Hips done/.test(r2.sub) && /Posture done/.test(r2.sub) && r2.pDots === 1, 'ticks update it live ' + JSON.stringify(r2));
    const r3 = await page.evaluate(() => {
      localStorage.setItem('postureFreq', 'maint');
      var off = null, d = new Date();
      for (var i = 1; i < 7; i++) { d.setDate(d.getDate() - 1); if (POSTURE_MAINT_DAYS.indexOf(d.getDay()) < 0) { off = 6 - i; break; } }
      renderTodayStrip();
      var dots = document.querySelectorAll('#todayStrip .today-dot');
      return { off: off, cls: off === null ? '' : dots[7 + off].className };
    });
    ok(/off/.test(r3.cls), 'a day off the Maintenance schedule is an empty dot ' + JSON.stringify(r3));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t42(b) {
    console.log('t42 per-side timers with an extra right set start on the right; timer rows fit a 320 px phone');
    const { page, ctx, errs } = await fresh(b, [['hasHipHook', '1']]);
    const r = await page.evaluate(() => {
      var seq = function (id) { return hipMove(id).phases.filter(function (p) { return !p.sw; }).map(function (p) { return p.label[0]; }).join(''); };
      return { couch: seq('couch-stretch'), fig: seq('figure-4'), ham: seq('ham-stretch-band'), warm: seq('couch-stretch-warm'), even: seq('couch-stretch-cool'), p2: hipMove('couch-stretch', 2).phases.filter(function (p) { return !p.sw; }).map(function (p) { return p.label[0]; }).join('') };
    });
    ok(r.couch === 'RLRLR' && r.fig === 'RLR' && r.ham === 'RLR' && r.warm === 'RLR' && r.p2 === 'RLR', 'extra-right timers start and end on the right ' + JSON.stringify(r));
    ok(r.even === 'LR', 'even sets still go left then right ' + r.even);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.evaluate(() => { openHips(); document.querySelectorAll('#hipsChecks .pt-btn').forEach(function (x) { x.click(); }); });
    await page.waitForTimeout(50);
    const over = await page.evaluate(() => { var out = []; document.querySelectorAll('.wu-row').forEach(function (row) { if (!row.offsetParent) return; var rr = row.getBoundingClientRect(); row.querySelectorAll('*').forEach(function (el) { var rc = el.getBoundingClientRect(); if (rc.width && rc.right > rr.right + 0.5) out.push(el.className + ':' + Math.round(rc.right - rr.right)); }); }); return out; });
    ok(over.length === 0, 'nothing in a Daily Hips row spills past its row at 320 px ' + over.join());
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t43(b) {
    console.log('t43 running timers keep the clock beside the label on a 320 px phone (Daily Hips, warm-up, summary cool-down, recovery)');
    const { page, ctx, errs } = await fresh(b, [['hasHipHook', '1'], ['wsetup:w1:d1', 'gym']]);
    await page.setViewportSize({ width: 320, height: 700 });
    // Starts each visible timer in turn and reports any whose clock sits below its label or spills past its row.
    const scan = () => page.evaluate(async () => {
      var bad = [], n = 0, btns = [].filter.call(document.querySelectorAll('.pt-btn'), function (x) { return x.offsetParent; });
      for (var i = 0; i < btns.length; i++) {
        var row = btns[i].closest('[data-timer-key]'); btns[i].click(); await new Promise(function (r) { setTimeout(r, 20); });
        var d = row.querySelector('.pt-display'), l = d && d.querySelector('.pt-label'), c = d && d.querySelector('.pt-clock');
        if (l && c) { n++; var lr = l.getBoundingClientRect(), cr = c.getBoundingClientRect(), rr = row.getBoundingClientRect();
          if (cr.top >= lr.bottom || cr.right > rr.right + 0.5 || lr.right > rr.right + 0.5) bad.push(row.getAttribute('data-timer-key') + ' "' + l.textContent + '"'); }
        btns[i].click();
      }
      return { n: n, bad: bad };
    });
    await page.evaluate(() => openHips());
    let r = await scan();
    ok(r.n >= 7 && r.bad.length === 0, 'Daily Hips timers ' + JSON.stringify(r));
    await page.evaluate(() => startSession('d1'));
    r = await scan();
    ok(r.n >= 1 && r.bad.length === 0, 'workout-mode timers ' + JSON.stringify(r));
    await page.evaluate(() => endSession());
    r = await scan();
    ok(r.n >= 4 && r.bad.length === 0, 'summary cool-down and recovery timers ' + JSON.stringify(r));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t44(b) {
    console.log('t44 routine days refresh from the cloud when the app comes back on screen');
    const { page, ctx, errs } = await fresh(b);
    await cloudStub(page);
    const r = await page.evaluate(async () => {
      var ds = hipDateStr(), all = HIP_DAILY.map(function () { return true; }), eight = all.slice(); eight[8] = false;
      localStorage.setItem('hips:' + ds, JSON.stringify({ d: eight, p: 1 }));
      localStorage.setItem('posture:' + ds, JSON.stringify({ d: [] }));
      _cloud['hips:' + ds] = JSON.stringify({ d: all, p: 1, c: 1 });
      _cloud['posture:' + ds] = JSON.stringify({ d: [true, true] });
      renderHipsCard(); renderPostureCard();
      var out = { before: document.querySelector('#todayStrip .today-sub').textContent, cardBefore: document.querySelector('#hipsCard .hips-card-title').textContent };
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise(function (r) { setTimeout(r, 50); });
      out.vis = document.visibilityState;
      out.card = document.querySelector('#hipsCard .hips-card-title').textContent;
      out.sub = document.querySelector('#todayStrip .today-sub').textContent;
      out.local = JSON.parse(localStorage.getItem('hips:' + ds)).c;
      out.reads = _reads.slice();
      out.upserts = _upserts.length;
      // pageshow from the back/forward cache (iOS resuming from memory) does the same, and redraws an open page
      _cloud['posture:' + ds] = JSON.stringify({ d: [true, true, true] });
      openPosture();
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      await new Promise(function (r) { setTimeout(r, 50); });
      out.page = document.querySelectorAll('#postureList .wu-check.done').length;
      return out;
    });
    ok(r.vis === 'visible' && r.cardBefore === 'Not done yet today' && /Hips 8\/9/.test(r.before), 'starts with the older local copy ' + JSON.stringify(r));
    ok(r.card === '✓ Done today' && r.local === 1, 'Daily Hips card shows the cloud tick ' + r.card);
    ok(/Hips done/.test(r.sub) && /Posture 2\/7/.test(r.sub), 'Today strip shows the cloud ticks ' + r.sub);
    ok(r.reads.length === 1 && r.reads[0].length === 4 && r.upserts === 0, 'one small read of today and yesterday, nothing written ' + JSON.stringify(r.reads));
    ok(r.page === 3, 'pageshow (persisted) refreshes the open Daily Posture page ' + r.page);
    const off = await page.evaluate(async () => {
      var ds = hipDateStr(), keep = localStorage.getItem('hips:' + ds);
      _fail = true; document.dispatchEvent(new Event('visibilitychange'));
      await new Promise(function (r) { setTimeout(r, 50); });
      return localStorage.getItem('hips:' + ds) === keep;
    });
    ok(off, 'a failed read leaves localStorage as it is');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t45(b) {
    console.log('t45 a tick in the app merges into the fresh cloud copy before it is saved');
    const { page, ctx, errs } = await fresh(b);
    await cloudStub(page);
    const r = await page.evaluate(async () => {
      var ds = hipDateStr(), wait = function () { return new Promise(function (r) { setTimeout(r, 80); }); };
      localStorage.setItem('hips:' + ds, JSON.stringify({ d: [], p: 1 }));
      _cloud['hips:' + ds] = JSON.stringify({ d: [false, true], p: 1 });   // ticked in the widget
      openHips();
      toggleHipItem(3);
      var out = { instant: JSON.parse(localStorage.getItem('hips:' + ds)).d[3] === true };
      await wait();
      var up = _upserts.filter(function (u) { return u.key === 'hips:' + ds; });
      out.n = up.length; out.d = up.length ? JSON.parse(up[up.length - 1].value).d : null;
      out.page = document.querySelectorAll('#hipsList .wu-check.done').length;
      // quick taps never race: both land, with the widget tick kept
      toggleHipItem(4); toggleHipItem(5); toggleHipItem(3);
      await wait();
      out.after = JSON.parse(_cloud['hips:' + ds]).d;
      out.local = localStorage.getItem('hips:' + ds) === _cloud['hips:' + ds];
      // posture: an untick drops c, as applyTick does; a stale local tick never flips a cloud untick back
      _cloud['posture:' + ds] = JSON.stringify({ d: POSTURE_DAILY.map(function () { return true; }), c: 1 });
      localStorage.setItem('posture:' + ds, JSON.stringify({ d: [] }));
      togglePostureItem(0);   // local had 0 unticked, so this is a tick: the cloud copy stays all ticked
      await wait();
      out.p1 = JSON.parse(_cloud['posture:' + ds]);
      togglePostureItem(1);   // now an untick
      await wait();
      out.p2 = JSON.parse(_cloud['posture:' + ds]);
      return out;
    });
    ok(r.instant, 'the app shows its own tick at once');
    ok(r.n === 1 && r.d[1] === true && r.d[3] === true, 'the upserted row has both ticks ' + JSON.stringify(r.d));
    ok(r.page === 2, 'the open Daily Hips page is redrawn with the widget tick ' + r.page);
    ok(r.after[1] === true && !r.after[3] && r.after[4] === true && r.after[5] === true && r.local, 'quick taps are queued, none lost ' + JSON.stringify(r.after));
    ok(r.p1.c === 1 && r.p1.d.every(Boolean), 'posture tick on a stale copy keeps the cloud day complete ' + JSON.stringify(r.p1));
    ok(!r.p2.c && r.p2.d[1] === false && r.p2.d[0] === true, 'posture untick drops c ' + JSON.stringify(r.p2));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t46(b) {
    console.log('t46 Sync Now refreshes routine days before it pushes');
    const { page, ctx, errs } = await fresh(b);
    await cloudStub(page);
    const r = await page.evaluate(async () => {
      var ds = hipDateStr(), old = new Date(); old.setDate(old.getDate() - 5); var os = hipDateStr(old);
      var newer = JSON.stringify({ d: [true, true, true], p: 1 });
      localStorage.setItem('hips:' + ds, JSON.stringify({ d: [true], p: 1 }));
      localStorage.setItem('posture:' + ds, JSON.stringify({ d: [true] }));   // no cloud row yet
      localStorage.setItem('hips:' + os, JSON.stringify({ d: [], c: 1, k: 1, p: 1 }));
      _cloud['hips:' + ds] = newer;
      forceSyncNow();
      await new Promise(function (r) { setTimeout(r, 100); });
      var keys = _upserts.map(function (u) { return u.key; });
      return { pushedToday: keys.indexOf('hips:' + ds) >= 0, cloud: _cloud['hips:' + ds] === newer, local: localStorage.getItem('hips:' + ds) === newer,
        posture: keys.indexOf('posture:' + ds) >= 0, old: keys.indexOf('hips:' + os) >= 0, sub: document.querySelector('#todayStrip .today-sub').textContent };
    });
    ok(!r.pushedToday && r.cloud, 'the older local copy is not upserted over the newer cloud day');
    ok(r.local && /Hips 3\/9/.test(r.sub), 'the app takes the cloud copy and redraws ' + r.sub);
    ok(r.posture && r.old, 'days with no fresh cloud row are still pushed');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t47(b) {
    console.log('t47 catalog data');
    const { page, ctx, errs } = await fresh(b);
    const r = await page.evaluate(() => {
      var groups = ['Chest', 'Back', 'Shoulders', 'Arms', 'Quads', 'Hamstrings', 'Glutes', 'Hips', 'Core'], seen = {}, out = { dup: [], bad: [], core: [] };
      Y_CATALOG.forEach(function (c) {
        if (seen[c.ex]) out.dup.push(c.ex); seen[c.ex] = 1;
        if (groups.indexOf(c.group) < 0 || Y_MOVES.indexOf(c.move) < 0 || Y_AREAS.indexOf(c.area) < 0 || typeof c.cue !== 'string' || !c.cue.trim()) out.bad.push(c.ex);
        if (c.group === 'Core' && !(Array.isArray(c.targets) && c.targets.length === 3 && c.targets.every(function (t) { return typeof t === 'string' && t; }))) out.core.push(c.ex);
      });
      out.n = Y_CATALOG.length; out.moves = Y_MOVES.length; out.areas = Y_AREAS.join();
      var name = function (id) { var e = catalogEntry(id); return e ? e.name : null; };
      out.elite = name('machine-hip-thrust'); out.latMachine = (catalogEntry('lat-pulldown') || {}).machine;
      out.missing = ['machine-press', 'machine-shoulder-press', 'leg-press', 'leg-curl', 'cable-row', 'cable-pushdown', 'cable-lat-raise', 'cable-pull-through', 'landmine-press'].filter(function (id) { return !catalogEntry(id); });
      out.none = catalogEntry('no-such-exercise');
      var egym = Y_CATALOG.filter(function (c) { return c.area === 'EGYM'; });
      out.egym = egym.length; out.egymIds = egym.every(function (c) { return c.ex.indexOf('egym-') === 0; });
      out.egymElsewhere = Y_CATALOG.filter(function (c) { return c.area !== 'EGYM' && c.ex.indexOf('egym-') === 0; }).length;
      out.walking = name('walking-lunge');
      out.forward = Y_CATALOG.filter(function (c) { return /Forward Lunge/.test(c.name) && c.area === 'Dumbbells'; }).map(function (c) { return c.ex; });
      var plan = PLANS['full-body'], slots = [];
      planRows(plan, function (d, row) { if (row.alts) slots.push(row.ex); });
      out.slots = slots.length;
      out.badSlots = slots.filter(function (s) { var m = SLOT_MOVES[s]; return !Array.isArray(m) || !m.length || m.some(function (t) { return Y_MOVES.indexOf(t) < 0; }); });
      var slot = function (d, ex) { var f; planRows(plan, function (day, row) { if (day.id === d && row.ex === ex) f = row; }); return f; };
      out.hip = catalogForSlot(slot('d1', 'hip-thrust')).map(function (c) { return c.name; });
      out.hipMoves = catalogForSlot(slot('d1', 'hip-thrust')).every(function (c) { return c.move === 'hip-thrust'; });
      // in Y_AREAS order, then catalog order
      var core = catalogForSlot(slot('d1', 'pallof-press')), ai = core.map(function (c) { return Y_AREAS.indexOf(c.area); });
      out.ordered = ai.every(function (a, i) { return i === 0 || a > ai[i - 1] || (a === ai[i - 1] && Y_CATALOG.indexOf(core[i]) > Y_CATALOG.indexOf(core[i - 1])); });
      out.coreMoves = core.every(function (c) { return c.move === 'anti-rotation' || c.move === 'anti-extension'; });
      return out;
    });
    ok(r.n >= 385, 'catalog has ' + r.n + ' entries (every non-cardio row of EQUIPMENT_CATALOG.md, slash rows split)');
    ok(r.dup.length === 0, 'ids are unique ' + r.dup.join());
    ok(r.bad.length === 0, 'every entry has a known group, move, area and a cue ' + r.bad.join());
    ok(r.core.length === 0, 'every Core entry has its own 3-phase targets ' + r.core.join());
    ok(r.moves === 29 && r.areas === 'Glute Builder,Precor,EGYM,Cables,Racks & barbells,Benches & stations,Dumbbells,Curl bars,Kettlebells,Balls,TRX,Bands,BOSU & boxes', 'Y_MOVES has 29 tags, Y_AREAS in display order');
    ok(/Hip Thrust Elite/.test(r.elite) && /Diverging Lat Pulldown/.test(r.latMachine), 'reused ids are named for the Y machines: ' + r.elite + ' / ' + r.latMachine);
    ok(r.missing.length === 0 && r.none === null, 'reused ids found ' + r.missing.join());
    ok(r.egym >= 21 && r.egymIds && r.egymElsewhere === 0, 'EGYM entries all have egym- ids (' + r.egym + ')');
    ok(/Walking Lunge/.test(r.walking || '') && r.forward.length === 1 && r.forward[0] !== 'walking-lunge', 'walking-lunge is the walking lunge, the forward lunge has its own id ' + r.walking + ' / ' + r.forward);
    ok(r.slots === 25 && r.badSlots.length === 0, 'every Full Body slot has movement tags (' + r.slots + ') ' + r.badSlots.join());
    ok(['Banded Hip Thrust', 'Hip Thrust Elite Glute Bridge', 'Barbell Hip Thrust'].every(function (n) { return r.hip.some(function (x) { return x.indexOf(n) >= 0; }); }) && r.hipMoves, 'hip-thrust slot matches the Y hip-thrust exercises (' + r.hip.length + ')');
    ok(r.ordered && r.coreMoves, 'slot matches come in area order, then catalog order');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t48(b) {
    console.log('t48 catalog wiring and old history');
    const { page, ctx, errs } = await fresh(b);
    let r = await page.evaluate(() => ({
      mm: MUSCLE_MAP['egym-chest-press'], cues: EX_INFO['egym-chest-press'] && EX_INFO['egym-chest-press'].cues.length,
      rdl: EX_INFO['rdl'].cues.length, rdl0: EX_INFO['rdl'].cues[0], trx: BW_EXERCISES.has('trx-row'), trxCat: !!(catalogEntry('trx-row') || {}).bw,
      notBw: BW_EXERCISES.has('egym-chest-press'), timed: ['pallof-hold', 'dead-hang', 'trx-side-plank'].every(function (id) { return TIMED_EXERCISES.has(id); }), notTimed: TIMED_EXERCISES.has('cable-dead-bug') || TIMED_EXERCISES.has('farmer-carry'),
      legCurl: (catalogEntry('leg-curl') || {}).name, seated: (catalogEntry('precor-seated-leg-curl') || {}).name,
      d1: PLANS['full-body'].session.exercises.d1.map(function (e) { return e.id; }),
      pres: PLANS['full-body'].session.prescriptions['gb-banded-hip-thrust'], slotPres: PLANS['full-body'].session.prescriptions['hip-thrust'], corePres: PLANS['full-body'].session.prescriptions['cable-dead-bug'],
      label: PLANS['full-body'].session.exercises.d1.filter(function (e) { return e.id === 'machine-hip-thrust'; })[0].label
    }));
    ok(r.mm === 'Chest' && r.cues === 1, 'catalog entries are in MUSCLE_MAP and EX_INFO');
    ok(r.rdl === 5 && r.rdl0 === 'Soft bend in the knees throughout', 'existing EX_INFO is kept (rdl: ' + r.rdl + ' cues)');
    ok(r.trx && r.trxCat && !r.notBw, 'weightless catalog entries are in BW_EXERCISES, weighted ones are not');
    ok(r.timed && !r.notTimed, 'catalog holds timed in seconds are in TIMED_EXERCISES, rep and distance entries are not');
    ok(r.legCurl === 'Prone Leg Curl' && r.seated === 'Seated Leg Curl', 'leg-curl is the lying (prone) curl its history means; the seated curl has its own id');
    ok(['gb-banded-hip-thrust', 'gb-machine-glute-bridge', 'barbell-hip-thrust'].every(function (id) { return r.d1.indexOf(id) >= 0; }), 'the hip-thrust slot\'s catalog ids are in session.exercises (history can see them)');
    ok(r.pres && r.pres === r.slotPres, 'catalog entry takes the slot prescription ' + r.pres);
    ok(/^2 × /.test(r.corePres || ''), 'core catalog entry takes its own targets ' + r.corePres);
    ok(r.label === 'Hip Thrust Elite', 'a reused id keeps the plan\'s label in history (now the Y\'s name) ' + r.label);
    // An old set under a reused id: history, volume chart and weight suggestion still find it after a reload.
    await page.evaluate(() => { saveSet(1, 'd1', 'machine-hip-thrust', 0, '135', true, '10', ''); });
    const p2 = await ctx.newPage(); const errs2 = [];
    p2.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) errs2.push(String(e)); });
    await p2.route(/jsdelivr/, x => x.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
    await p2.goto(URL); await p2.waitForTimeout(200);
    r = await p2.evaluate(() => {
      hideLoginScreen(); initApp();
      var s = getSuggestedWeight('d1', 'machine-hip-thrust', 3, 2, null);
      return { hist: historyExercises().some(function (e) { return e.id === 'machine-hip-thrust'; }), vol: getWeekVolume(1), glutes: getMuscleVolume('all').Glutes,
        sugg: s && s.weight, set: loadSet(1, 'd1', 'machine-hip-thrust', 0).weight, label: exLabelFor('machine-hip-thrust'), prs: (getAllPRs()['machine-hip-thrust'] || {}).val };
    });
    ok(r.set === '135' && r.hist, 'the old set is still in history after a reload');
    ok(r.vol === 1350 && r.glutes === 1, 'volume chart counts it (week volume ' + r.vol + ', Glutes sets ' + r.glutes + ')');
    ok(r.sugg === 135, 'weight suggestion reads it (' + r.sugg + ')');
    ok(r.prs === 135 && r.label === 'Hip Thrust Elite', 'PRs and the history sheet name it after the Hip Thrust Elite ' + r.label);
    await p2.close();
    // The info sheet for a catalog exercise: its cue and an empty video slot.
    r = await page.evaluate(() => {
      showExInfo('egym-chest-press', 'EGYM Chest Press');
      var body = document.getElementById('exInfoBody');
      return { open: document.getElementById('exInfoOverlay').classList.contains('open'), cue: body.textContent.indexOf(catalogEntry('egym-chest-press').cue) >= 0,
        add: !!body.querySelector('.ex-video-btn-ghost'), watch: !!body.querySelector('.ex-video-btn-primary') };
    });
    ok(r.open && r.cue && r.add && !r.watch, 'info sheet shows the cue and an "+ Add video" slot');
    ok(errs.length === 0 && errs2.length === 0, 'no page errors ' + errs.concat(errs2).join('|'));
    await ctx.close();
  },
  async t49(b) {
    console.log('t49 More at the Y lists matches');
    const { page, ctx, errs } = await fresh(b);
    // Guard: on a fresh profile the catalog never reaches the shown/logged lists or the PRs.
    let r = await page.evaluate(() => {
      var plan = PLANS['full-body'], out = { bad: [] }, own = {};
      Object.keys(plan.session.exercises).forEach(function (d) { own[d] = {}; plan.session.exercises[d].forEach(function (e) { if (!e.cat) own[d][e.id] = 1; }); });
      ['home', 'kb', 'gym'].forEach(function (st) {
        localStorage.setItem('lastSetup', st); _exCache = {};
        for (var w = 1; w <= plan.weeks; w++) {
          var exs = exercisesForWeek(w), rows = {};
          planRows(plan, function (d, row) { rows[d.id] = (rows[d.id] || 0) + 1; });
          Object.keys(exs).forEach(function (d) { exs[d].forEach(function (e) { if (!own[d][e.id]) out.bad.push(st + ' w' + w + ' ' + d + ' ' + e.id); });
            if (exs[d].length !== (rows[d] || 0)) out.bad.push(st + ' w' + w + ' ' + d + ' has ' + exs[d].length + ' of ' + rows[d]); });
        }
      });
      localStorage.setItem('lastSetup', 'home'); _exCache = {};
      saveSet(1, 'd1', 'hip-thrust', 0, '95', true, '12', '');
      out.prs = Object.keys(getAllPRs());
      return out;
    });
    ok(r.bad.length === 0, 'fresh profile: each week\'s workouts list only the plan\'s own exercises ' + r.bad.slice(0, 5).join());
    ok(r.prs.join() === 'hip-thrust', 'fresh profile: PRs hold no catalog-only entries ' + r.prs.join());
    r = await page.evaluate(() => {
      var slot = findSlot(1, 'd1', 'hip-thrust'), out = {};
      var more = function (st) { localStorage.setItem(setupKey(1, 'd1'), st); _exCache = {}; return yMoreFor(slot, 1, 'd1'); };
      var g = more('gym');
      out.names = g.map(function (c) { return c.name; }); out.ids = g.map(function (c) { return c.ex; });
      out.altIds = slot.alts.map(function (a) { return a.ex; });
      out.home = more('home').length; out.kb = more('kb').length;
      out.hidden = JSON.stringify(yHiddenSet()); localStorage.setItem('yHidden', 'not json'); out.badHidden = JSON.stringify(yHiddenSet());
      localStorage.setItem('yHidden', JSON.stringify(['gb-banded-hip-thrust'])); out.hiddenSet = yHiddenSet()['gb-banded-hip-thrust'];
      localStorage.setItem(setupKey(1, 'd1'), 'gym'); _exCache = {}; out.hiddenGone = yMoreFor(slot, 1, 'd1').every(function (c) { return c.ex !== 'gb-banded-hip-thrust'; });
      localStorage.removeItem('yHidden');
      out.desc = SETUPS.gym.desc;
      return out;
    });
    ok(['Banded Hip Thrust', 'Barbell Hip Thrust'].every(n => r.names.some(x => x.indexOf(n) >= 0)), 'gym: More lists the Y\'s hip-thrust exercises (' + r.names.length + ')');
    ok(r.ids.indexOf('machine-hip-thrust') < 0 && r.altIds.every(id => r.ids.indexOf(id) < 0), 'gym: the slot\'s own alternatives (Hip Thrust Elite) are not repeated under More');
    ok(r.home === 0 && r.kb === 0, 'home and home + KB: nothing more');
    ok(r.hidden === '{}' && r.badHidden === '{}' && r.hiddenSet === 1 && r.hiddenGone, 'yHiddenSet reads yHidden (invalid JSON = empty) and hidden ids leave More');
    ok(/\bY\b/.test(r.desc), 'Gym setup says it is the Y: ' + r.desc);
    // The sheet: a closed "More at the Y (n)" section with area headings in Y_AREAS order.
    await page.evaluate(() => { localStorage.setItem(setupKey(1, 'd1'), 'gym'); _exCache = {}; openSwapSheet('d1', 'hip-thrust', 'plan'); });
    r = await page.evaluate(() => {
      var btn = document.querySelector('#swapList .swap-more-btn'), list = document.querySelector('#swapList .swap-more-list');
      var heads = [].map.call(document.querySelectorAll('#swapList .swap-area'), function (h) { return h.textContent; });
      var want = yMoreFor(findSlot(1, 'd1', 'hip-thrust'), 1, 'd1');
      var areas = []; want.forEach(function (c) { if (areas.indexOf(c.area) < 0) areas.push(c.area); });
      return { btn: btn && btn.textContent, exp: btn && btn.getAttribute('aria-expanded'), ctl: btn && btn.getAttribute('aria-controls') === (list && list.id), shown: !!(list && list.getClientRects().length),
        n: want.length, heads: heads.join('|'), areas: areas.join('|'), ordered: heads.every(function (h, i) { return i === 0 || Y_AREAS.indexOf(h) > Y_AREAS.indexOf(heads[i - 1]); }),
        opts: list ? list.querySelectorAll('.swap-opt').length : 0, top: document.querySelectorAll('#swapList > .swap-opt').length };
    });
    ok(r.btn === 'More at the Y (' + r.n + ')' && r.exp === 'false' && r.ctl && !r.shown, 'sheet: closed "More at the Y (n)" section ' + r.btn);
    ok(r.heads === r.areas && r.ordered && r.opts === r.n, 'sheet: area headings in Y_AREAS order, one option per match ' + r.heads);
    ok(r.top === 4, 'sheet: top list is the original and the three alternatives (' + r.top + ')');
    await page.click('#swapList .swap-more-btn');
    r = await page.evaluate(() => { var btn = document.querySelector('#swapList .swap-more-btn'), list = document.querySelector('#swapList .swap-more-list'); return { exp: btn.getAttribute('aria-expanded'), shown: list.getClientRects().length > 0, open: document.getElementById('swapSheet').classList.contains('open') }; });
    ok(r.exp === 'true' && r.shown && r.open, 'tapping opens it in place');
    await page.evaluate(() => { closeSwapSheet(); localStorage.setItem(setupKey(1, 'd1'), 'home'); _exCache = {}; openSwapSheet('d1', 'hip-thrust', 'plan'); });
    r = await page.evaluate(() => ({ more: document.querySelectorAll('#swapList .swap-more, #swapList .swap-more-btn, #swapList .swap-area').length, opts: [].map.call(document.querySelectorAll('#swapList .swap-opt'), function (o) { return o.getAttribute('data-ex'); }).join() }));
    ok(r.more === 0 && r.opts === ',glute-bridge,sl-hip-thrust', 'home: the sheet is as before, no More section ' + r.opts);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t50(b) {
    console.log('t50 catalog swap behaves like any swap');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { localStorage.setItem(setupKey(1, 'd1'), 'gym'); _exCache = {}; applyPlanForWeek(1); startSession('d1');
      var i = session.exercises.findIndex(function (e) { return e.slot === 'hip-thrust'; }); renderSessionNav(i + 1); startSessionRest(90); });
    const before = await page.evaluate(() => ({ idx: session.currentExIdx, slot: session.exercises.findIndex(function (e) { return e.slot === 'hip-thrust'; }) }));
    await page.click('.session-ex-card .swap-btn');
    await page.click('#swapList .swap-more-btn');
    await page.click('.swap-more-list .swap-opt[data-ex="gb-banded-hip-thrust"]');
    let r = await page.evaluate(() => ({ idx: session.currentExIdx, at: session.exercises.findIndex(function (e) { return e.id === 'gb-banded-hip-thrust'; }), rest: session.restActive && session.restRemaining > 0,
      name: document.querySelector('.session-ex-name').textContent, open: document.getElementById('sessionModal').classList.contains('open'), sets: (session.exercises.filter(function (e) { return e.id === 'gb-banded-hip-thrust'; })[0] || {}).targets }));
    ok(r.at === before.slot && r.idx === before.idx, 'the Banded Hip Thrust takes the hip-thrust position, current exercise unchanged (' + r.at + ', ' + r.idx + ')');
    ok(r.rest && r.open && /Banded Hip Thrust/.test(r.name), 'rest timer and session carry on, the card shows it ' + r.name);
    await page.evaluate(() => { saveSet(session.week, 'd1', 'gb-banded-hip-thrust', 0, '90', true, '12', ''); });
    r = await page.evaluate(() => ({ rec: localStorage.getItem(wswapKey(1, 'd1', 'hip-thrust')), used: yUsedFor(findSlot(1, 'd1', 'hip-thrust'), 'd1').map(function (c) { return c.ex; }) }));
    ok(r.rec === 'gym|gb-banded-hip-thrust', 'the workout records the catalog swap ' + r.rec);
    ok(r.used.join() === 'gb-banded-hip-thrust', 'yUsedFor finds the logged catalog swap ' + r.used.join());
    await page.click('.session-ex-card .swap-btn');
    r = await page.evaluate(() => ({ top: !!document.querySelector('#swapList > .swap-opt.current[data-ex="gb-banded-hip-thrust"]'), more: !!document.querySelector('.swap-more-list .swap-opt[data-ex="gb-banded-hip-thrust"]') }));
    ok(r.top && !r.more, 'reopened: the Banded Hip Thrust is in the top list (current), not under More');
    await page.evaluate(() => { closeSwapSheet(); closeSession(); });
    // Week 2: back to the original. Week 1 keeps what was done; the used catalog swap stays in the top list.
    await page.evaluate(() => { activeWeek = 2; localStorage.setItem(setupKey(2, 'd1'), 'gym'); _exCache = {}; applyPlanForWeek(2); openSwapSheet('d1', 'hip-thrust', 'plan'); });
    ok(await page.evaluate(() => !!document.querySelector('#swapList > .swap-opt.current[data-ex="gb-banded-hip-thrust"]')), 'week 2 follows the standing catalog swap');
    await page.click('#swapList > .swap-opt[data-ex=""]');
    r = await page.evaluate(() => { openSwapSheet('d1', 'hip-thrust', 'plan'); var o = { w1: exercisesForWeek(1).d1.map(function (e) { return e.id; }), w2: exercisesForWeek(2).d1.map(function (e) { return e.id; }),
      top: !!document.querySelector('#swapList > .swap-opt[data-ex="gb-banded-hip-thrust"]:not(.current)'), more: !!document.querySelector('.swap-more-list .swap-opt[data-ex="gb-banded-hip-thrust"]') }; closeSwapSheet(); return o; });
    ok(r.w1.indexOf('gb-banded-hip-thrust') >= 0 && r.w2.indexOf('hip-thrust') >= 0 && r.w2.indexOf('gb-banded-hip-thrust') < 0, 'back to the original: week 1 still shows the Banded Hip Thrust, week 2 the hip thrust');
    ok(r.top && !r.more, 'a catalog exercise logged in this slot stays in the top list');
    // Setup switch with a catalog swap standing (Review Focus 2).
    await page.evaluate(() => { setSlotSwap(2, 'd1', 'hip-thrust', 'gb-banded-hip-thrust'); setWorkoutSetup('d1', 'home'); });
    r = await page.evaluate(() => ({ ex: exercisesForWeek(2).d1.map(function (e) { return e.id; }), plan: !!document.getElementById('trk-d1-hip-thrust') }));
    ok(r.ex.indexOf('hip-thrust') >= 0 && r.ex.indexOf('gb-banded-hip-thrust') < 0 && r.plan, 'week 2 switched to Home: the slot shows the Home version');
    await page.evaluate(() => setWorkoutSetup('d1', 'gym'));
    r = await page.evaluate(() => ({ ex: exercisesForWeek(2).d1.map(function (e) { return e.id; }), plan: !!document.getElementById('trk-d1-gb-banded-hip-thrust') }));
    ok(r.ex.indexOf('gb-banded-hip-thrust') >= 0 && r.plan, 'back to Gym: the Banded Hip Thrust swap is back');
    // A catalog id first listed on d1 (cable-dead-bug, d1 core slots), logged on d3: lookups find it there.
    r = await page.evaluate(() => {
      localStorage.setItem(setupKey(1, 'd3'), 'gym'); localStorage.setItem(setupKey(2, 'd3'), 'gym'); _exCache = {};
      var first = null; eachPlanExercise(PLANS['full-body'].session.exercises, function (d, e) { if (!first && e.id === 'cable-dead-bug') first = d; });
      setSlotSwap(1, 'd3', 'dead-bug', 'cable-dead-bug'); saveSet(1, 'd3', 'cable-dead-bug', 0, '10', true, '8', '');
      setSlotSwap(2, 'd3', 'dead-bug', 'cable-dead-bug'); saveSet(2, 'd3', 'cable-dead-bug', 0, '20', true, '8', '');
      var ch = planLiftChanges(loadPlanTimeline()[0]).filter(function (c) { return /Cable Dead Bug/.test(c.label); })[0];
      var e = exerciseById(1, 'cable-dead-bug', 'd3');
      return { first: first, ch: ch && (ch.from + '>' + ch.to), slot: e && e.slot, w1: exercisesForWeek(1).d3.some(function (x) { return x.id === 'cable-dead-bug'; }), pr: (getAllPRs()['cable-dead-bug'] || {}).val };
    });
    ok(r.first === 'd1' && r.w1, 'cable-dead-bug is first listed on d1 and swapped in on d3');
    ok(r.ch === '10>20', 'plan lift changes find it logged on d3 ' + r.ch);
    ok(r.slot === 'dead-bug' && r.pr === 20, 'exerciseById resolves it to the d3 slot; PRs find it ' + r.slot + ' ' + r.pr);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t51(b) {
    console.log('t51 notes, used and not-seen');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    let r = await page.evaluate(() => {
      _exCache = {}; openSwapSheet('d3', 'rdl', 'plan');
      var o = document.querySelector('.swap-more-list .swap-opt[data-ex="gb-machine-rdl"]'), out = {};
      out.back = o && [].map.call(o.querySelectorAll('.swap-opt-cue'), function (x) { return x.textContent; });
      out.want = [catalogEntry('gb-machine-rdl').cue, catalogEntry('gb-machine-rdl').back];
      out.cueOnly = [].map.call(document.querySelectorAll('.swap-more-list .swap-opt[data-ex="gb-machine-deadlift"] .swap-opt-cue'), function (x) { return x.textContent; }).length;
      out.hasBack = !!catalogEntry('gb-machine-deadlift').back;
      closeSwapSheet();
      // Another d1 slot uses the cable dead bug: the pallof slot doesn't offer it.
      var pal = findSlot(1, 'd1', 'pallof-press');
      out.before = yMoreFor(pal, 1, 'd1').some(function (c) { return c.ex === 'cable-dead-bug'; });
      setSlotSwap(1, 'd1', 'plank', 'cable-dead-bug');
      out.after = yMoreFor(pal, 1, 'd1').some(function (c) { return c.ex === 'cable-dead-bug'; });
      openSwapSheet('d1', 'pallof-press', 'plan'); out.sheet = !!document.querySelector('#swapList .swap-opt[data-ex="cable-dead-bug"]'); closeSwapSheet();
      openSwapSheet('d3', 'pullups', 'plan');
      var a = document.querySelector('#swapList > .swap-opt[data-ex="assisted-pullup"] .swap-opt-tag'); out.tag = a && a.textContent;
      out.lat = (document.querySelector('#swapList > .swap-opt[data-ex="pullups"] .swap-opt-tag') || {}).textContent || '';
      closeSwapSheet();
      out.names = { hip: findSlot(1, 'd1', 'hip-thrust').alts.filter(function (x) { return x.ex === 'machine-hip-thrust'; })[0].name, curl: findSlot(1, 'd5', 'slider-curl').gym.name };
      // Bilateral catalog entries in "/side" slots carry their own doses.
      var side = [], plan = PLANS['full-body'];
      ['precor-hip-abduction', 'precor-hip-adduction', 'egym-hip-abduction', 'egym-hip-adduction', 'precor-back-extension', 'gb-45-back-extension', 'egym-back-extension', 'captains-chair-knee-raise'].forEach(function (id) {
        var c = catalogEntry(id); if (!c.targets || c.targets.length !== 3 || c.targets.some(function (t) { return /side/.test(t); }) || /side/.test(plan.session.prescriptions[id])) side.push(id); });
      out.side = side;
      setSlotSwap(1, 'd5', 'side-hip-abduction', 'precor-hip-abduction'); _exCache = {};
      out.dose = (exercisesForWeek(1).d5.filter(function (e) { return e.id === 'precor-hip-abduction'; })[0] || {}).targets;
      out.cue = catalogEntry('cable-hip-thrust').cue;
      setSlotSwap(1, 'd1', 'psoas-march', 'cable-knee-drive'); _exCache = {};
      out.knee = (exercisesForWeek(1).d1.filter(function (e) { return e.id === 'cable-knee-drive'; })[0] || {}).targets;
      return out;
    });
    ok(r.back && r.back.length === 2 && r.back[0] === r.want[0] && r.back[1] === r.want[1], 'd3 RDL: the machine RDL shows its cue and its back note ' + JSON.stringify(r.back));
    ok(r.cueOnly === (r.hasBack ? 2 : 1), 'options show the back note only when there is one');
    ok(r.before && !r.after && !r.sheet, 'an exercise swapped into another d1 slot leaves this slot\'s More');
    ok(r.tag === 'Not seen at the Y' && r.lat === '', 'the Assisted Pull-Up Machine is tagged "Not seen at the Y" ' + r.tag);
    ok(r.names.hip === 'Hip Thrust Elite' && r.names.curl === 'Prone Leg Curl', 'Gym options reusing a catalog id carry the Y\'s names ' + JSON.stringify(r.names));
    ok(r.side.length === 0 && r.dose && r.dose[0] === '2 × 12', 'bilateral catalog entries in "/side" slots have doses without /side ' + r.side.join() + ' ' + (r.dose || []).join());
    ok(!/bench/i.test(r.cue) && /floor/i.test(r.cue), 'cable hip thrust cue is on the floor: ' + r.cue);
    ok(r.knee && r.knee.length === 3 && r.knee.every(t => /\/side/.test(t)), 'one-side catalog entry in a slot whose Gym version is both legs keeps a /side dose ' + (r.knee || []).join());
    // A video saved under the old Gym name still shows for the renamed exercise; saving or removing goes under the new name.
    r = await page.evaluate(() => {
      localStorage.setItem(VIDEOS_KEY, JSON.stringify({ 'Hip Thrust Machine': { url: 'https://youtu.be/abc123', updated_at: '2026-12-01T00:00:00.000Z' } }));
      var sheet = function () { showExInfo('machine-hip-thrust', 'Hip Thrust Elite'); var b = document.getElementById('exInfoBody'), a = b.querySelector('.ex-video-btn-primary');
        var o = { watch: a && a.getAttribute('href'), edit: !!b.querySelector('.ex-video-edit-link'), add: !!b.querySelector('.ex-video-btn-ghost') }; closeExInfo(); return o; };
      var out = { old: sheet() };
      setVideo('Hip Thrust Elite', 'https://youtu.be/new456'); out.saved = sheet(); out.keys = Object.keys(loadVideos()).sort().join();
      removeVideo('Hip Thrust Elite'); out.removed = sheet();
      out.other = getVideo('Banded Hip Thrust'); return out;
    });
    ok(r.old.watch === 'https://youtu.be/abc123' && r.old.edit && !r.old.add, 'renamed exercise shows the video saved under its old name (Watch + Edit, no "+ Add") ' + JSON.stringify(r.old));
    ok(r.saved.watch === 'https://youtu.be/new456' && r.keys === 'Hip Thrust Elite,Hip Thrust Machine', 'a video saved later goes under the new name');
    ok(r.removed.add && !r.removed.watch && r.other === null, 'removing it under the new name hides the old one too');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t52(b) {
    console.log('t52 hide from swaps');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    await cloudStub(page);
    let r = await page.evaluate(() => {
      var slot = findSlot(1, 'd1', 'hip-thrust'), out = {};
      var more = function () { return yMoreFor(slot, 1, 'd1').some(function (c) { return c.ex === 'gb-banded-hip-thrust'; }); };
      var sheet = function () { openSwapSheet('d1', 'hip-thrust', 'plan'); var o = { more: !!document.querySelector('.swap-more-list .swap-opt[data-ex="gb-banded-hip-thrust"]'), top: !!document.querySelector('#swapList > .swap-opt[data-ex="gb-banded-hip-thrust"]'), cur: !!document.querySelector('#swapList > .swap-opt.current[data-ex="gb-banded-hip-thrust"]') }; closeSwapSheet(); return o; };
      _exCache = {}; out.before = more(); out.sheetBefore = sheet();
      setYHidden('gb-banded-hip-thrust', true);
      out.after = more(); out.sheetAfter = sheet();
      out.stored = localStorage.getItem('yHidden');
      out.cloud = window._upserts.filter(function (x) { return x.key === 'yHidden'; }).map(function (x) { return x.value; }).pop();
      showSubSection('thy');
      var row = document.querySelector('#thy .y-ex[data-ex="gb-banded-hip-thrust"]'), sw = row && row.querySelector('input[type="checkbox"]');
      out.row = !!row; out.on = !!(sw && sw.checked); out.switchLabel = row ? row.textContent : '';
      setYHidden('gb-banded-hip-thrust', false);
      out.back = more(); out.storedBack = localStorage.getItem('yHidden');
      return out;
    });
    ok(r.before && r.sheetBefore.more, 'the Banded Hip Thrust is under More at the Y for d1 hip-thrust');
    ok(!r.after && !r.sheetAfter.more && !r.sheetAfter.top, 'hidden: gone from yMoreFor and the rendered sheet');
    ok(r.stored === '["gb-banded-hip-thrust"]' && r.cloud === r.stored, 'yHidden stored as a JSON array and upserted to the cloud ' + r.stored + ' ' + r.cloud);
    ok(r.row && r.on && /Hide from swaps/.test(r.switchLabel), 'still listed on the Y screen, with its Hide-from-swaps switch on');
    ok(r.back && r.storedBack === '[]', 'setYHidden(false) brings it back ' + r.storedBack);
    // The switch on the screen does the same.
    await page.click('#thy .y-ex[data-ex="gb-single-leg-hip-thrust"] input[type="checkbox"]');
    r = await page.evaluate(() => ({ h: yHiddenSet()['gb-single-leg-hip-thrust'], more: yMoreFor(findSlot(1, 'd1', 'hip-thrust'), 1, 'd1').some(function (c) { return c.ex === 'gb-single-leg-hip-thrust'; }) }));
    ok(r.h === 1 && !r.more, 'tapping the switch on the Y screen hides it from swaps');
    await page.click('#thy .y-ex[data-ex="gb-single-leg-hip-thrust"] input[type="checkbox"]');
    ok(await page.evaluate(() => !yHiddenSet()['gb-single-leg-hip-thrust']), 'tapping it again shows it in swaps again');
    // Review Focus 1: hiding the current swap leaves the swap in place and in the top list.
    r = await page.evaluate(() => {
      setSlotSwap(1, 'd1', 'hip-thrust', 'gb-banded-hip-thrust'); applyPlanForWeek(1); setYHidden('gb-banded-hip-thrust', true);
      openSwapSheet('d1', 'hip-thrust', 'plan');
      var o = { ex: exercisesForWeek(1).d1.map(function (e) { return e.id; }), cur: !!document.querySelector('#swapList > .swap-opt.current[data-ex="gb-banded-hip-thrust"]'), more: !!document.querySelector('.swap-more-list .swap-opt[data-ex="gb-banded-hip-thrust"]') };
      closeSwapSheet(); setYHidden('gb-banded-hip-thrust', false); return o;
    });
    ok(r.ex.indexOf('gb-banded-hip-thrust') >= 0, 'hiding the current swap keeps the swap');
    ok(r.cur && !r.more, 'it shows in the top list as Current, not under More');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t53(b) {
    console.log('t53 your own exercises');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    await cloudStub(page);
    let r = await page.evaluate(() => {
      var out = {}, slot = findSlot(1, 'd1', 'hip-thrust');
      var id = out.id = saveYCustom({ name: 'Barbell Hip Thrust', group: 'Glutes', move: 'hip-thrust', cue: 'Test cue' });
      out.catalogClash = Y_CATALOG.some(function (c) { return c.ex === id; });
      out.catalogHasName = Y_CATALOG.some(function (c) { return c.name === 'Barbell Hip Thrust'; });
      out.id2 = saveYCustom({ name: 'Barbell Hip Thrust', group: 'Glutes', move: 'hip-thrust', cue: 'Second' });
      out.bad = [saveYCustom({ name: '', group: 'Glutes', move: 'hip-thrust', cue: 'x' }), saveYCustom({ name: 'X', group: 'Legs', move: 'hip-thrust', cue: 'x' }), saveYCustom({ name: 'X', group: 'Glutes', move: 'jump', cue: 'x' }), saveYCustom({ name: 'X', group: 'Glutes', move: 'hip-thrust', cue: ' ' })];
      var m = yMoreFor(slot, 1, 'd1').filter(function (c) { return c.ex === id; })[0];
      out.area = m && m.area; out.mm = MUSCLE_MAP[id]; out.cue = EX_INFO[id] && EX_INFO[id].cues[0];
      out.cloud = window._upserts.some(function (x) { return x.key === 'yCustom' && x.value.indexOf(id) >= 0; });
      openSwapSheet('d1', 'hip-thrust', 'plan');
      var heads = [].map.call(document.querySelectorAll('#swapList .swap-area'), function (h) { return h.textContent; });
      out.lastHead = heads[heads.length - 1];
      var opt = document.querySelector('.swap-more-list .swap-opt[data-ex="' + id + '"]');
      out.afterHead = !!opt && opt.previousElementSibling && (function () { var p = opt; while (p && !p.classList.contains('swap-area')) p = p.previousElementSibling; return p && p.textContent; })();
      out.link = (document.querySelector('#swapList .swap-add-link') || {}).textContent || '';
      closeSwapSheet();
      // log a set under it
      setSlotSwap(1, 'd1', 'hip-thrust', id); _exCache = {}; applyPlanForWeek(1);
      out.w1 = exercisesForWeek(1).d1.some(function (e) { return e.id === id; });
      saveSet(1, 'd1', id, 0, '135', true, '10', '');
      out.logged = hasLoggedSet(1, 'd1', id); out.label = exLabelFor(id);
      return out;
    });
    ok(/^y-/.test(r.id) && !r.catalogClash && r.catalogHasName, 'id ' + r.id + ' starts y- and is no catalog id (the catalog has a Barbell Hip Thrust)');
    ok(r.id2 === r.id + '-2', 'the same name again gets a numeric suffix ' + r.id2);
    ok(r.bad.every(x => x === null), 'name, group (one of 9), move and cue are required ' + JSON.stringify(r.bad));
    ok(r.area === 'Your additions' && r.lastHead === 'Your additions' && r.afterHead === 'Your additions', 'it appears in d1 hip-thrust\'s More under "Your additions"');
    ok(r.link === 'Don\'t see it? Add to the Y', 'the sheet ends with "Don\'t see it? Add to the Y" ' + r.link);
    ok(r.mm === 'Glutes' && r.cue === 'Test cue' && r.cloud, 'MUSCLE_MAP, EX_INFO cue, synced to the cloud');
    ok(r.w1 && r.logged && r.label === 'Barbell Hip Thrust', 'a set logs under it ' + r.label);
    const firstId = r.id;
    // "Don't see it?" opens the add sheet prefilled with the slot's group and move.
    await page.evaluate(() => openSwapSheet('d1', 'hip-thrust', 'plan'));
    await page.click('#swapList .swap-add-link');
    r = await page.evaluate(() => { var o = { open: document.getElementById('yAddSheet').classList.contains('open'), swap: document.getElementById('swapSheet').classList.contains('open'), title: document.getElementById('yAddTitle').textContent, g: document.getElementById('yAddGroup').value, m: document.getElementById('yAddMove').value, name: document.getElementById('yAddName').value }; closeYAdd(); return o; });
    ok(r.open && !r.swap && r.title === 'Add to the Y' && r.g === 'Glutes' && r.m === 'hip-thrust' && r.name === '', 'the swap sheet link opens the add sheet prefilled: Glutes / hip-thrust ' + JSON.stringify(r));
    // Edit: same id, new cue shown.
    r = await page.evaluate(id => {
      var e = Object.assign({}, yCustomList().filter(function (x) { return x.ex === id; })[0], { cue: 'New cue' });
      var out = { same: saveYCustom(e) === id, n: yCustomList().length, info: EX_INFO[id].cues[0] };
      openSwapSheet('d1', 'hip-thrust', 'plan'); var o = document.querySelector('#swapList > .swap-opt.current[data-ex="' + id + '"] .swap-opt-cue'); out.sheet = o && o.textContent; closeSwapSheet();
      showSubSection('thy'); var row = document.querySelector('#thy .y-ex[data-ex="' + id + '"]'); out.screen = row ? row.textContent : '';
      return out;
    }, firstId);
    ok(r.same && r.n === 2 && r.info === 'New cue' && r.sheet === 'New cue' && /New cue/.test(r.screen), 'edit keeps the id; the new cue shows in EX_INFO, the sheet and the screen ' + JSON.stringify(r));
    // The add sheet from the screen's +, with a name that looks like markup (it renders as text everywhere).
    await page.click('#thy .y-add-btn');
    await page.waitForSelector('#yAddSheet.open');
    await page.fill('#yAddName', '<b>x</b>');
    await page.fill('#yAddMachine', 'Smith <i>machine</i>');
    await page.selectOption('#yAddGroup', 'Glutes');
    await page.selectOption('#yAddMove', 'hip-thrust');
    await page.fill('#yAddCue', 'Cue with <img src=x onerror="window._xss=1">');
    await page.check('#yAddBw');
    await page.click('#yAddSave');
    r = await page.evaluate(() => {
      var c = yCustomList().filter(function (x) { return x.name === '<b>x</b>'; })[0], id = c && c.ex, out = { id: id, open: document.getElementById('yAddSheet').classList.contains('open'), bw: id && BW_EXERCISES.has(id) };
      var row = document.querySelector('#thy .y-ex[data-ex="' + id + '"]');
      out.screenName = row && row.querySelector('.y-ex-name').textContent; out.screenTags = row ? row.querySelectorAll('b,i,img').length : -1;
      openSwapSheet('d1', 'hip-thrust', 'plan');
      var o = document.querySelector('.swap-more-list .swap-opt[data-ex="' + id + '"]');
      out.sheetName = o && o.querySelector('.swap-opt-name').textContent; out.sheetTags = o ? o.querySelectorAll('b,i,img').length : -1; closeSwapSheet();
      showExInfo(id, '<b>x</b>'); out.infoTags = document.querySelectorAll('#exInfoBody img, #exInfoTitle b').length; out.infoText = document.getElementById('exInfoBody').textContent; closeExInfo();
      setSlotSwap(1, 'd1', 'hip-thrust', id); _exCache = {}; applyPlanForWeek(1, true); saveSet(1, 'd1', id, 0, '', true, '12', '');
      openExHistory(id); out.histTitle = document.getElementById('exHistTitle').textContent; out.histTags = document.querySelectorAll('#exHistTitle b').length; closeExHistory();
      startSession('d1'); var i = session.exercises.findIndex(function (e) { return e.id === id; }); renderSessionNav(i + 1);
      var nm = document.querySelector('.session-ex-name'); out.sessName = nm && nm.textContent; out.sessTags = nm ? nm.querySelectorAll('b').length : -1;
      document.querySelector('.session-ex-info-btn').click(); out.sessInfoTitle = document.getElementById('exInfoTitle').textContent; closeExInfo(); closeSession();
      out.xss = !!window._xss;
      return out;
    });
    ok(r.id && /^y-/.test(r.id) && !r.open && r.bw, 'the add sheet saves a weightless exercise and closes ' + r.id);
    ok(r.screenName === '<b>x</b>' && r.screenTags === 0, 'Y screen: a name like <b>x</b> renders as text');
    ok(r.sheetName === '<b>x</b>' && r.sheetTags === 0, 'swap sheet: renders as text');
    ok(r.infoTags === 0 && /<img src=x/.test(r.infoText), 'info sheet: the cue renders as text');
    ok(r.histTitle === '<b>x</b>' && r.histTags === 0, 'history sheet: the label renders as text ' + r.histTitle);
    ok(r.sessName === '<b>x</b>' && r.sessTags === 0 && r.sessInfoTitle === '<b>x</b>', 'workout mode: name and info title render as text ' + r.sessName + ' / ' + r.sessInfoTitle);
    ok(!r.xss, 'no markup ran');
    // Edit from the screen opens the sheet filled in.
    r = await page.evaluate(id => { showSubSection('thy'); var row = document.querySelector('#thy .y-ex[data-ex="' + id + '"]'); row.querySelector('.y-edit').click();
      return { open: document.getElementById('yAddSheet').classList.contains('open'), name: document.getElementById('yAddName').value, cue: document.getElementById('yAddCue').value, group: document.getElementById('yAddGroup').value, bw: document.getElementById('yAddBw').checked, del: !!document.querySelector('#yAddSheet .y-delete') }; }, r.id);
    ok(r.open && r.name === '<b>x</b>' && /<img/.test(r.cue) && r.group === 'Glutes' && r.bw && r.del, 'Edit opens the sheet filled in, with Delete ' + JSON.stringify(r));
    await page.click('#yAddSheet .y-delete');
    await page.click('#askCancel');
    r = await page.evaluate(() => ({ open: document.getElementById('yAddSheet').classList.contains('open'), ask: document.getElementById('askSheet').classList.contains('open'), kept: yCustomList().filter(function (x) { return x.name === '<b>x</b>' && !x.del; }).length }));
    ok(r.open && !r.ask && r.kept === 1, 'Delete then Keep: nothing deleted, the edit sheet stays open ' + JSON.stringify(r));
    await page.evaluate(() => closeYAdd());
    // Delete (confirm accepted): gone from swaps and the screen; history keeps the name.
    const first = await page.evaluate(() => yCustomList()[0].ex);
    await page.evaluate(id => deleteYCustom(id), first);
    ok(await page.evaluate(() => document.getElementById('askSheet').classList.contains('open')), 'delete asks first (askConfirm)');
    await page.click('#askOk');
    r = await page.evaluate(id => {
      var out = { del: (yCustomList().filter(function (x) { return x.ex === id; })[0] || {}).del, inAll: catalogAll().some(function (c) { return c.ex === id; }) };
      out.more = yMoreFor(findSlot(1, 'd1', 'hip-thrust'), 1, 'd1').some(function (c) { return c.ex === id; });
      openSwapSheet('d1', 'hip-thrust', 'plan'); out.sheet = !!document.querySelector('#swapList .swap-opt[data-ex="' + id + '"]'); closeSwapSheet();
      showSubSection('thy'); out.screen = !!document.querySelector('#thy .y-ex[data-ex="' + id + '"]');
      out.label = exLabelFor(id); out.weeks = exerciseHistory(id).weeks.length; out.mm = MUSCLE_MAP[id];
      showProgTab('rawlog'); out.log = document.getElementById('logHistoryContainer').textContent;
      return out;
    }, first);
    ok(r.del === 1 && !r.inAll && !r.more && !r.sheet && !r.screen, 'deleted: kept with del:1, gone from the catalog, swaps and the screen');
    ok(r.label === 'Barbell Hip Thrust' && r.weeks === 1 && r.mm === 'Glutes' && /Barbell Hip Thrust/.test(r.log), 'the logged set still shows in history with its name');
    // The info sheet's video button with a quote in the name: from workout mode for one of yours, and the catalog's Captain's Chair.
    const quoted = 'Ann\'s x\');window._xss=1;(\'';
    const qid = await page.evaluate(n => saveYCustom({ name: n, group: 'Glutes', move: 'hip-thrust', cue: 'Quote test' }), quoted);
    await page.evaluate(id => { setSlotSwap(1, 'd1', 'hip-thrust', id); _exCache = {}; applyPlanForWeek(1, true); startSession('d1'); var i = session.exercises.findIndex(function (e) { return e.id === id; }); renderSessionNav(i + 1); }, qid);
    await page.click('.session-ex-info-btn');
    const vid = async () => {
      await page.click('#exVideoBlock .ex-video-btn-ghost');
      const open = await page.isVisible('#exVideoInput');
      if (open) { await page.fill('#exVideoInput', 'https://youtu.be/q1'); await page.click('#exVideoSaveBtn'); }
      return open;
    };
    r = { title: await page.textContent('#exInfoTitle'), editor: await vid() };
    r.saved = await page.evaluate(n => (getVideo(n) || {}).url, quoted);
    await page.evaluate(() => { closeExInfo(); closeSession(); showExInfo('captains-chair-knee-raise', 'Captain\'s Chair Knee Raise'); });
    r.capEditor = await vid();
    r.capSaved = await page.evaluate(() => (getVideo('Captain\'s Chair Knee Raise') || {}).url);
    await page.evaluate(() => closeExInfo());
    r.xss = await page.evaluate(() => !!window._xss);
    ok(r.title === quoted && r.editor && r.saved === 'https://youtu.be/q1', 'a name with quotes: the "+ Add Form Video" button opens the editor and saves under the name ' + JSON.stringify(r));
    ok(r.capEditor && r.capSaved === 'https://youtu.be/q1', 'Captain\'s Chair Knee Raise: the video button works');
    ok(!r.xss && errs.length === 0, 'no script ran and no page errors ' + errs.join('|'));
    // A reload keeps the additions; bad stored data loads as empty (Review Focus 3).
    const reload = async (prep) => {
      const p2 = await ctx.newPage(); const e2 = [];
      p2.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) e2.push(String(e)); });
      await p2.route(/jsdelivr/, x => x.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
      if (prep) await p2.addInitScript(prep);
      await p2.goto(URL); await p2.waitForTimeout(200);
      return { p2, e2 };
    };
    let { p2, e2 } = await reload();
    r = await p2.evaluate(id => ({ n: catalogAll().length - Y_CATALOG.filter(function (c) { return !c.gone; }).length, mm: MUSCLE_MAP[id], label: exLabelFor(id) }), first);
    ok(r.n === 3 && r.mm === 'Glutes' && r.label === 'Barbell Hip Thrust', 'after a reload: additions are in the catalog, the deleted one keeps its history ' + JSON.stringify(r));
    await p2.close();
    ({ p2, e2 } = await reload(() => { localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastSetup', 'gym'); localStorage.setItem('yCustom', '{bad'); localStorage.setItem('yHidden', 'nope'); }));
    r = await p2.evaluate(() => { hideLoginScreen(); initApp(); showSubSection('thy'); var w = getActiveWeek(); localStorage.setItem(setupKey(w, 'd1'), 'gym'); _exCache = {}; openSwapSheet('d1', 'hip-thrust', 'plan');
      var o = { w: w, list: yCustomList().length, hidden: Object.keys(yHiddenSet()).length, all: catalogAll().length === Y_CATALOG.filter(function (c) { return !c.gone; }).length, rows: document.querySelectorAll('#thy .y-ex').length, more: document.querySelectorAll('.swap-more-list .swap-opt').length, want: yMoreFor(findSlot(w, 'd1', 'hip-thrust'), w, 'd1').length }; closeSwapSheet(); return o; });
    ok(r.list === 0 && r.hidden === 0 && r.all && r.rows > 0 && r.more > 0 && r.more === r.want && e2.length === 0, 'invalid yCustom / yHidden load as empty, no page errors ' + JSON.stringify(r) + e2.join('|'));
    await p2.close();
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t54(b) {
    console.log('t54 screen, filter, backup');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => showSection('more'));
    const card = page.locator('#more .more-card').filter({ has: page.locator('.more-card-title', { hasText: /^The Y$/ }) });
    ok(await card.count() === 1, 'the More grid has a "The Y" card');
    if (await card.count() === 1) await card.click();
    let r = await page.evaluate(() => {
      var sec = document.getElementById('thy'), out = { active: sec && sec.classList.contains('active') };
      renderYScreen('');
      var heads = [].map.call(document.querySelectorAll('#thy .y-area'), function (h) { return h.textContent; });
      out.areas = heads.filter(function (h) { return Y_AREAS.indexOf(h) >= 0; }).join('|'); out.want = Y_AREAS.join('|');
      out.last = heads[heads.length - 1];
      out.rows = document.querySelectorAll('#thy .y-ex').length; out.n = catalogAll().length;
      out.count = (document.querySelector('#thy .y-count') || {}).textContent;
      out.chips = [].map.call(document.querySelectorAll('#thy .y-filter button'), function (c) { return c.textContent; }).join('|');
      out.allOn = (document.querySelector('#thy .y-filter button[aria-pressed="true"]') || {}).textContent;
      var machines = document.querySelectorAll('#thy .y-machine').length; out.machines = machines;
      var g = document.querySelector('#thy .y-ex[data-ex="gb-45-hip-extension-bent-knee"]'); out.detail = g ? g.textContent : '';
      renderYScreen('Hips');
      var ids = [].map.call(document.querySelectorAll('#thy .y-ex'), function (e) { return e.getAttribute('data-ex'); });
      out.hips = ids.length; out.wantHips = catalogAll().filter(function (c) { return c.group === 'Hips'; }).length;
      out.onlyHips = ids.every(function (id) { return catalogEntry(id).group === 'Hips'; });
      out.hipsOn = (document.querySelector('#thy .y-filter button[aria-pressed="true"]') || {}).textContent;
      return out;
    });
    ok(r.active, 'the card opens the thy section');
    ok(r.areas === r.want && r.last === 'Your additions', 'All: every area in Y_AREAS order, then "Your additions" ' + r.areas);
    ok(r.rows === r.n && r.n > 300 && /\d+ exercises/.test(r.count), 'All: one row per catalog exercise (' + r.rows + ' of ' + r.n + ') ' + r.count);
    ok(r.chips === 'All|Chest|Back|Shoulders|Arms|Glutes|Quads|Hamstrings|Core|Hips' && r.allOn === 'All', 'filter chips: All plus the 9 groups ' + r.chips);
    ok(r.machines > 20, 'machines under each area (' + r.machines + ')');
    ok(/Glute max/.test(r.detail) && /Hamstrings \(less\)/.test(r.detail) && /never arch past it/.test(r.detail) && /Hide from swaps/.test(r.detail), 'a row shows muscles, cue, back note and the switch');
    ok(r.hips === r.wantHips && r.hips > 0 && r.onlyHips && r.hipsOn === 'Hips', 'Hips: only Hips exercises (' + r.hips + ')');
    await page.click('#thy .y-filter button:text-is("Glutes")');
    ok(await page.evaluate(() => [].every.call(document.querySelectorAll('#thy .y-ex'), function (e) { return catalogEntry(e.getAttribute('data-ex')).group === 'Glutes'; }) && document.querySelectorAll('#thy .y-ex').length > 0), 'tapping a chip filters');
    // Backups and Sync Now carry yHidden and yCustom.
    r = await page.evaluate(() => {
      localStorage.setItem('yHidden', '["gb-banded-hip-thrust"]');
      saveYCustom({ name: 'Smith Hip Thrust', group: 'Glutes', move: 'hip-thrust', cue: 'Bar on the hips' });
      var B = window.Blob; window._blob = null; window.Blob = function (parts, o) { window._blob = parts.join(''); return new B(parts, o); };
      exportBackup(); window.Blob = B;
      var keys = JSON.parse(window._blob).keys;
      return { h: keys.yHidden, c: keys.yCustom, isH: isBackupKey('yHidden'), isC: isBackupKey('yCustom') };
    });
    ok(r.h === '["gb-banded-hip-thrust"]' && /Smith Hip Thrust/.test(r.c || '') && r.isH && r.isC, 'exportBackup includes yHidden and yCustom');
    await cloudStub(page);
    await page.evaluate(() => { window._upserts = []; forceSyncNow(); });
    await page.waitForTimeout(400);
    r = await page.evaluate(() => { var k = window._upserts.map(function (x) { return x.key; }); window._upserts = []; localStorage.removeItem('supa_migrated'); var done = false; migrateLocalToSupabase(function () { done = true; });
      return { sync: k }; });
    await page.waitForTimeout(400);
    const mig = await page.evaluate(() => window._upserts.map(function (x) { return x.key; }));
    ok(r.sync.indexOf('yHidden') >= 0 && r.sync.indexOf('yCustom') >= 0, 'Sync Now pushes yHidden and yCustom');
    ok(mig.indexOf('yHidden') >= 0 && mig.indexOf('yCustom') >= 0, 'the first-login push includes them too');
    // An addition pulled from the cloud (or restored from a backup) joins the catalog at the next initUI.
    r = await page.evaluate(() => {
      var list = yCustomList(); list.push({ ex: 'y-cloud-row', name: 'Cloud Row', machine: '', group: 'Back', move: 'horizontal-pull', cue: 'From another device' });
      localStorage.setItem('yCustom', JSON.stringify(list)); initUI();
      return { mm: MUSCLE_MAP['y-cloud-row'], cat: !!catalogEntry('y-cloud-row'), hist: exLabelFor('y-cloud-row') };
    });
    ok(r.mm === 'Back' && r.cat && r.hist === 'Cloud Row', 'an addition from the cloud joins the catalog after initUI ' + JSON.stringify(r));
    // Start-up with a saved session: the pull's own callback (not initUI) must bring in an addition from another device.
    const p2 = await ctx.newPage(), e2 = [];
    p2.on('pageerror', e => e2.push(String(e)));
    const rows = { user_preferences: [{ key: 'planTimeline', value: JSON.stringify([{ plan: 'full-body', start: 1 }]) }, { key: 'yCustom', value: JSON.stringify([{ ex: 'y-start-row', name: 'Start Row', machine: '', group: 'Back', move: 'horizontal-pull', cue: 'Pulled at start-up' }]) }] };
    await p2.route(/jsdelivr/, x => x.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){var rows=' + JSON.stringify(rows) + ';return {auth:{getSession:function(){return Promise.resolve({data:{session:{user:{id:"u1",email:"t@example.com"}}}});}},from:function(t){var b={select:function(){return b;},eq:function(){return b;},order:function(){return b;},range:function(){return b;},in:function(){return b;},upsert:function(){return Promise.resolve({error:null});},then:function(res,rej){return Promise.resolve({data:rows[t]||[],error:null}).then(res,rej);}};return b;}};}};' }));
    await p2.addInitScript(() => { localStorage.removeItem('yCustom'); });
    await p2.goto(URL); await p2.waitForTimeout(600);
    r = await p2.evaluate(() => ({ user: !!currentUser, raw: !!localStorage.getItem('yCustom'), mm: MUSCLE_MAP['y-start-row'], cue: EX_INFO['y-start-row'] && EX_INFO['y-start-row'].cues[0], hist: exLabelFor('y-start-row') }));
    ok(r.user && r.raw && r.mm === 'Back' && r.cue === 'Pulled at start-up' && r.hist === 'Start Row' && e2.length === 0, 'start-up pull: the addition gets its muscle group, cue and history label without initUI ' + JSON.stringify(r) + e2.join('|'));
    await p2.close();
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t55(b) {
    console.log('t55 your exercises: locked once logged, merged on pull and restore, video follows a rename');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    await page.evaluate(() => { localStorage.setItem(setupKey(1, 'd1'), 'gym'); _exCache = {}; });
    // Logged sets lock the group and movement (the reviewer's repro: hip-thrust -> conditioning).
    let r = await page.evaluate(() => {
      var id = saveYCustom({ name: 'Smith Hip Thrust', group: 'Glutes', move: 'hip-thrust', cue: 'Bar on the hips' }), out = { id: id };
      out.free = (openYAdd(id), document.getElementById('yAddMove').disabled); closeYAdd();
      setSlotSwap(1, 'd1', 'hip-thrust', id); _exCache = {}; applyPlanForWeek(1); saveSet(1, 'd1', id, 0, '100', true, '10', '');
      out.vol0 = JSON.stringify(getMuscleVolume('all')); out.pr0 = (getAllPRs()[id] || {}).val;
      openYAdd(id); out.lockedMove = document.getElementById('yAddMove').disabled; out.lockedGroup = document.getElementById('yAddGroup').disabled;
      out.note = !!document.querySelector('#yAddSheet .y-lock-note');
      document.getElementById('yAddMove').disabled = false; document.getElementById('yAddMove').value = 'conditioning'; document.getElementById('yAddGroup').disabled = false; document.getElementById('yAddGroup').value = 'Core';
      document.getElementById('yAddCue').value = 'Bar on the hips, pad it'; saveYAdd();
      var c = yCustomList().filter(function (x) { return x.ex === id; })[0];
      out.move = c.move; out.group = c.group; out.cue = c.cue;
      out.slot = exercisesForWeek(1).d1.some(function (e) { return e.id === id; }); out.plan = !!document.getElementById('trk-d1-' + id);
      out.vol1 = JSON.stringify(getMuscleVolume('all')); out.pr1 = (getAllPRs()[id] || {}).val; out.label = exLabelFor(id);
      return out;
    });
    ok(!r.free && r.lockedMove && r.lockedGroup && r.note, 'before any set the movement is free; once logged, group and movement are locked with a note');
    ok(r.move === 'hip-thrust' && r.group === 'Glutes' && r.cue === 'Bar on the hips, pad it', 'saving keeps the stored group and movement, other edits apply ' + JSON.stringify([r.move, r.group, r.cue]));
    ok(r.slot && r.plan && r.label === 'Smith Hip Thrust', 'the d1 slot still shows the swap; history keeps its name');
    ok(r.vol1 === r.vol0 && /Glutes/.test(r.vol0) && r.pr1 === r.pr0 && r.pr0 === 100, 'volume and PR unchanged ' + r.vol0 + ' ' + r.vol1 + ' ' + r.pr0 + ' ' + r.pr1);
    // A rename takes the saved video along (videos are keyed by the name as typed).
    r = await page.evaluate(id => {
      setVideo('Smith Hip Thrust', 'https://youtu.be/smith');
      var c = Object.assign({}, yCustomList().filter(function (x) { return x.ex === id; })[0], { name: 'Smith Machine Hip Thrust' }); saveYCustom(c);
      return { now: (getVideo('Smith Machine Hip Thrust') || {}).url, old: getVideo('Smith Hip Thrust'), keys: Object.keys(loadVideos()).join() };
    }, r.id);
    ok(r.now === 'https://youtu.be/smith' && r.old === null && r.keys === 'Smith Machine Hip Thrust', 'renaming moves the video to the new name ' + JSON.stringify(r));
    // Start-up pull with a yCustom row already in the cloud: an addition made offline survives and is pushed back;
    // a cloud del:1 wins over a live local copy.
    await cloudStub(page);
    r = await page.evaluate(() => {
      var local = yCustomList(), mine = local[0].ex;
      local.push({ ex: 'y-offline-row', name: 'Offline Row', machine: '', group: 'Back', move: 'horizontal-pull', cue: 'Added offline' });
      localStorage.setItem('yCustom', JSON.stringify(local));
      window._cloud.yCustom = JSON.stringify([Object.assign({}, local[0], { del: 1 }), { ex: 'y-cloud-only', name: 'Cloud Only', machine: '', group: 'Core', move: 'anti-extension', cue: 'From the phone' }]);
      window._upserts = []; return mine;
    });
    const mine = r;
    await page.evaluate(() => new Promise(res => pullFromSupabase(res)));
    r = await page.evaluate(id => {
      var l = yCustomList(), by = {}; l.forEach(function (c) { by[c.ex] = c; });
      var up = window._upserts.filter(function (x) { return x.key === 'yCustom'; }).pop();
      return { ids: l.map(function (c) { return c.ex; }).sort().join(), del: by[id] && by[id].del, pushed: !!up && up.value.indexOf('y-offline-row') >= 0 && up.value.indexOf('y-cloud-only') >= 0,
        offline: !!catalogEntry('y-offline-row'), cloud: MUSCLE_MAP['y-cloud-only'], gone: !catalogEntry(id) };
    }, mine);
    ok(r.ids === [mine, 'y-cloud-only', 'y-offline-row'].sort().join() && r.offline && r.cloud === 'Core', 'pull: the local-only addition survives next to the cloud one ' + r.ids);
    ok(r.pushed, 'the merged list is pushed back');
    ok(r.del === 1 && r.gone, 'a cloud del:1 wins over a live local copy');
    // Restoring a backup merges yCustom too; an old backup without yHidden / yCustom keeps the current ones.
    r = await page.evaluate(() => {
      localStorage.setItem('yHidden', '["gb-banded-hip-thrust"]');
      var before = localStorage.getItem('yCustom'), out = {};
      restoreBackupText(JSON.stringify({ app: 'FORGE', version: 1, exportedAt: '2026-01-01T00:00:00Z', keys: { 'wlog:w1:d3:pullups:s0': JSON.stringify({ weight: '', done: true, reps: '8', ts: 1 }) } }));
      runAskSheet();
      out.oldKept = localStorage.getItem('yCustom') === before && localStorage.getItem('yHidden') === '["gb-banded-hip-thrust"]';
      restoreBackupText(JSON.stringify({ app: 'FORGE', version: 1, exportedAt: '2026-01-01T00:00:00Z', keys: { yCustom: JSON.stringify([{ ex: 'y-backup-row', name: 'Backup Row', machine: '', group: 'Back', move: 'horizontal-pull', cue: 'From the file' }]) } }));
      runAskSheet();
      out.ids = yCustomList().map(function (c) { return c.ex; }).sort().join(); out.backup = !!catalogEntry('y-backup-row');
      return out;
    });
    ok(r.oldKept, 'an old backup without yHidden / yCustom restores and keeps the current ones');
    ok(/y-backup-row/.test(r.ids) && /y-offline-row/.test(r.ids) && /y-cloud-only/.test(r.ids) && r.backup, 'restoring a backup merges yCustom (nothing deleted) ' + r.ids);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t7(b) {
    console.log('t7 no wake lock support');
    const { page, ctx, errs } = await fresh(b);
    await page.evaluate(() => { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined }); startSession('d1'); renderSessionNav(1); startSessionRest(5); endSession(); });
    ok(await page.evaluate(() => !session.wakeLock), 'unsupported browser is fine');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t56(b) {
    console.log('t56 week-dated Gym versions (from week 4)');
    const { page, ctx, errs } = await fresh(b);
    let r = await page.evaluate(() => {
      var ids = function (w, d, st) { localStorage.setItem(setupKey(w, d), st); _exCache = {}; return exercisesForWeek(w)[d].map(function (e) { return e.id; }); };
      var out = {};
      ['home', 'kb', 'gym'].forEach(function (st) { out[st] = {}; [1, 2, 3, 4, 7].forEach(function (w) { out[st][w] = { d1: ids(w, 'd1', st), d5: ids(w, 'd5', st) }; }); });
      localStorage.setItem(setupKey(4, 'd5'), 'gym'); localStorage.setItem(setupKey(7, 'd5'), 'gym'); _exCache = {};
      var ext4 = exercisesForWeek(4).d5.filter(function (e) { return e.id === 'back-extension-45'; })[0], ext7 = exercisesForWeek(7).d5.filter(function (e) { return e.id === 'back-extension-45'; })[0];
      out.t4 = ext4 && targetText(ext4.sets, exerciseById(4, 'back-extension-45', 'd5'), 4); out.t7 = ext7 && targetText(ext7.sets, exerciseById(7, 'back-extension-45', 'd5'), 7);
      var v4 = resolveRow(findSlot(4, 'd5', 'bird-dog'), 4, 'd5'), sq = resolveRow(findSlot(4, 'd1', 'goblet-squat'), 4, 'd1'), ht = resolveRow(findSlot(4, 'd1', 'hip-thrust'), 4, 'd1');
      out.names = [sq.name, ht.name, v4.name]; out.extCue = v4.cue;
      out.labels = ['gb-quad-squat', 'machine-hip-thrust', 'back-extension-45', 'hack-squat'].map(exLabelFor);
      return out;
    });
    ['home', 'kb'].forEach(st => [3, 4, 7].forEach(w => {
      const d1 = r[st][w].d1, d5 = r[st][w].d5;
      ok(d1.indexOf('goblet-squat') >= 0 && d1.indexOf('hip-thrust') >= 0 && d5.indexOf('bird-dog') >= 0 && d1.indexOf('gb-quad-squat') < 0 && d5.indexOf('back-extension-45') < 0, st + ' week ' + w + ' unchanged ' + d1 + ' | ' + d5);
    }));
    [1, 2, 3].forEach(w => {
      const d1 = r.gym[w].d1, d5 = r.gym[w].d5;
      ok(d1[0] === 'hack-squat' && d1.indexOf('hip-thrust') >= 0 && d5.indexOf('bird-dog') >= 0 && d5.indexOf('back-extension-45') < 0, 'Gym week ' + w + ': Hack Squat, DB Hip Thrust, Bird Dog ' + d1 + ' | ' + d5);
    });
    [4, 7].forEach(w => {
      const d1 = r.gym[w].d1, d5 = r.gym[w].d5;
      ok(d1[0] === 'gb-quad-squat' && d1.indexOf('hack-squat') < 0, 'Gym week ' + w + ': squat is the Precor Squat Machine ' + d1);
      ok(d1.indexOf('machine-hip-thrust') >= 0 && d1.indexOf('hip-thrust') < 0, 'Gym week ' + w + ': glutes is the Hip Thrust Elite ' + d1);
      ok(d5[d5.length - 1] === 'back-extension-45' && d5.indexOf('bird-dog') < 0, 'Gym week ' + w + ': core finisher 2 is the 45° Back Extension ' + d5);
    });
    ok(r.t4 === '2 × 10' && r.t7 === '3 × 10', 'back extension has its own dose, no /side: ' + r.t4 + ' / ' + r.t7);
    ok(r.names.join('|') === 'Precor Squat Machine|Hip Thrust Elite|45° Back Extension', 'version names ' + r.names.join('|'));
    ok(r.extCue === 'Hips on the pad, lower slowly, rise until your body is straight, not past. Squeeze the glutes at the top.', 'back extension cue ' + r.extCue);
    ok(r.labels.join('|') === 'Precor Squat Machine|Hip Thrust Elite|45° Back Extension|Hack Squat', 'history labels ' + r.labels.join('|'));
    // Plan view (week 3 then week 4, Gym) and the hip-thrust swap sheet: the version isn't listed twice.
    r = await page.evaluate(() => {
      var out = {};
      [3, 4].forEach(function (w) { ['d1', 'd5'].forEach(function (d) { localStorage.setItem(setupKey(w, d), 'gym'); }); });
      activeWeek = 3; applyPlanForWeek(3);
      out.p3 = { hack: !!document.getElementById('trk-d1-hack-squat'), gb: !!document.getElementById('trk-d1-gb-quad-squat'), bird: !!document.getElementById('trk-d5-bird-dog') };
      activeWeek = 4; applyPlanForWeek(4);
      out.p4 = { hack: !!document.getElementById('trk-d1-hack-squat'), gb: !!document.getElementById('trk-d1-gb-quad-squat'), ht: !!document.getElementById('trk-d1-machine-hip-thrust'), ext: !!document.getElementById('trk-d5-back-extension-45'), bird: !!document.getElementById('trk-d5-bird-dog') };
      var tr = document.getElementById('trk-d5-back-extension-45'), row = tr && tr.closest('tr').previousElementSibling;
      out.extSets = row && row.querySelector('.ex-sets').textContent;
      openSwapSheet('d1', 'hip-thrust', 'plan');
      out.htOpts = [].slice.call(document.querySelectorAll('#swapSheet .swap-opt')).map(function (o) { return o.getAttribute('data-ex'); });
      out.title = document.getElementById('swapTitle').textContent; closeSwapSheet();
      openSwapSheet('d1', 'goblet-squat', 'plan');
      out.sqOpts = [].slice.call(document.querySelectorAll('#swapSheet .swap-opt')).map(function (o) { return o.getAttribute('data-ex'); }); closeSwapSheet();
      startSession('d1'); out.session = session.exercises.map(function (e) { return e.id; }); closeSession();
      return out;
    });
    ok(r.p3.hack && !r.p3.gb && r.p3.bird, 'plan view week 3 (Gym): Hack Squat and Bird Dog ' + JSON.stringify(r.p3));
    ok(!r.p4.hack && r.p4.gb && r.p4.ht && r.p4.ext && !r.p4.bird, 'plan view week 4 (Gym): the Y versions ' + JSON.stringify(r.p4));
    ok(r.extSets === '2 × 10', 'plan view shows the back extension dose ' + r.extSets);
    ok(r.title === 'Swap: Hip Thrust Elite' && r.htOpts.filter(x => x === 'machine-hip-thrust').length === 0 && r.htOpts[0] === '' && r.htOpts.indexOf('glute-bridge') >= 0, 'hip-thrust sheet: the version is the Original only, not listed again ' + r.htOpts.slice(0, 6).join());
    ok(r.sqOpts.filter(x => x === 'gb-quad-squat').length === 0 && r.sqOpts.indexOf('leg-press') >= 0 && r.sqOpts.indexOf('goblet-squat') >= 0, 'squat sheet: Leg Press and Goblet Squat still offered, the version not listed again');
    ok(r.session[0] === 'gb-quad-squat' && r.session.indexOf('machine-hip-thrust') >= 0, 'workout mode week 4 uses the Y versions ' + r.session);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t57(b) {
    console.log('t57 Gym versions from week 4: past Hack Squat sets, Bird Dog as a swap');
    const { page, ctx, errs } = await fresh(b);
    let r = await page.evaluate(() => {
      var out = {};
      localStorage.setItem(setupKey(2, 'd1'), 'gym'); _exCache = {};
      saveSet(2, 'd1', 'hack-squat', 0, '90', true, '10', '');
      localStorage.removeItem(wswapKey(2, 'd1', 'goblet-squat'));
      out.rec = localStorage.getItem(wswapKey(2, 'd1', 'goblet-squat'));
      out.w2 = exercisesForWeek(2).d1.map(function (e) { return e.id; });
      out.label = exLabelFor('hack-squat');
      out.hist = exerciseHistory('hack-squat').weeks.map(function (x) { return x.week + ':' + x.top; }).join();
      out.inAll = PLANS['full-body'].session.exercises.d1.some(function (e) { return e.id === 'hack-squat'; });
      activeWeek = 2; applyPlanForWeek(2); out.plan2 = !!document.getElementById('trk-d1-hack-squat');
      openExHistory('hack-squat'); out.histTitle = document.getElementById('exHistTitle').textContent; closeExHistory();
      return out;
    });
    ok(r.w2[0] === 'hack-squat' && r.plan2, 'week 2 (Gym) still shows Hack Squat in the log ' + r.w2);
    ok(r.label === 'Hack Squat' && r.histTitle === 'Hack Squat' && r.hist === '2:90' && r.inAll, 'Hack Squat history kept ' + JSON.stringify(r));
    r = await page.evaluate(() => {
      var out = {};
      localStorage.setItem(setupKey(4, 'd5'), 'gym'); _exCache = {};
      var slot = findSlot(4, 'd5', 'bird-dog');
      out.alts4 = swapAltsFor(slot, 4, 'd5').map(function (a) { return a.ex; });
      localStorage.setItem(setupKey(2, 'd5'), 'gym'); _exCache = {};
      out.alts2 = swapAltsFor(slot, 2, 'd5').map(function (a) { return a.ex; });
      out.altsHome4 = (function () { localStorage.setItem(setupKey(5, 'd5'), 'home'); _exCache = {}; return swapAltsFor(slot, 5, 'd5').map(function (a) { return a.ex; }); })();
      activeWeek = 4; applyPlanForWeek(4);
      openSwapSheet('d5', 'bird-dog', 'plan');
      out.opts = [].slice.call(document.querySelectorAll('#swapSheet .swap-opt')).map(function (o) { return o.getAttribute('data-ex'); });
      out.title = document.getElementById('swapTitle').textContent;
      chooseSwap('bird-dog');
      out.ex4 = exercisesForWeek(4).d5.map(function (e) { return e.id; });
      out.plan = !!document.getElementById('trk-d5-bird-dog') && !document.getElementById('trk-d5-back-extension-45');
      var bd = exercisesForWeek(4).d5.filter(function (e) { return e.id === 'bird-dog'; })[0];
      out.birdT = bd && targetText(bd.sets, bd, 4);
      startSession('d5'); var i = session.exercises.findIndex(function (e) { return e.id === 'bird-dog'; });
      saveSet(4, 'd5', 'bird-dog', 0, '', true, '8', ''); closeSession();
      out.logged = loadSet(4, 'd5', 'bird-dog', 0).done && !hasLoggedSet(4, 'd5', 'back-extension-45') && i >= 0;
      out.rec = localStorage.getItem(wswapKey(4, 'd5', 'bird-dog'));
      return out;
    });
    ok(r.alts4.indexOf('bird-dog') >= 0, 'week 4 Gym: Bird Dog offered as a swap in its own slot ' + r.alts4);
    ok(r.alts2.indexOf('bird-dog') < 0 && r.altsHome4.indexOf('bird-dog') < 0, 'not offered where Bird Dog is the version (week 2 Gym, Home) ' + r.alts2 + ' / ' + r.altsHome4);
    ok(r.title === 'Swap: 45° Back Extension' && r.opts.filter(x => x === 'bird-dog').length === 1 && r.opts.filter(x => x === 'back-extension-45').length === 0, 'swap sheet: Bird Dog once, the back extension only as Original ' + r.opts.slice(0, 5).join());
    ok(r.ex4.indexOf('bird-dog') >= 0 && r.ex4.indexOf('back-extension-45') < 0 && r.plan, 'choosing Bird Dog swaps the slot ' + r.ex4);
    ok(r.birdT === '3 × 8/side', 'Bird Dog keeps its own dose ' + r.birdT);
    ok(r.logged && r.rec === 'gym|bird-dog', 'logs as bird-dog ' + r.rec);
    // Week-5 Gym workouts logged on the old versions before this change (the workout's record is 'gym|' or none):
    // they keep the old version (log, plan view, workout mode, swap sheet); Original switches to the new one.
    r = await page.evaluate(() => {
      var out = {}, cases = [['d1', 'goblet-squat', 'hack-squat', 'gb-quad-squat', 'gym|'], ['d1', 'hip-thrust', 'hip-thrust', 'machine-hip-thrust', null], ['d5', 'bird-dog', 'bird-dog', 'back-extension-45', 'gym|']];
      localStorage.setItem(setupKey(5, 'd1'), 'gym'); localStorage.setItem(setupKey(5, 'd5'), 'gym'); localStorage.setItem(setupKey(6, 'd1'), 'gym');
      localStorage.removeItem(swapKey('full-body', 'gym', 'd5', 'bird-dog'));
      cases.forEach(function (c) { saveSet(5, c[0], c[2], 0, '40', true, '10', ''); if (c[4] === null) localStorage.removeItem(wswapKey(5, c[0], c[1])); else localStorage.setItem(wswapKey(5, c[0], c[1]), c[4]); });
      lockWorkoutSwaps(5, 'd1'); _exCache = {};
      activeWeek = 5; applyPlanForWeek(5);
      cases.forEach(function (c) {
        var o = out[c[1]] = {};
        o.log = exercisesForWeek(5)[c[0]].map(function (e) { return e.id; }).indexOf(c[2]) >= 0 && exercisesForWeek(5)[c[0]].map(function (e) { return e.id; }).indexOf(c[3]) < 0;
        activeWeek = 5; applyPlanForWeek(5);
        o.plan = !!document.getElementById('trk-' + c[0] + '-' + c[2]) && !document.getElementById('trk-' + c[0] + '-' + c[3]);
        o.set = loadSet(5, c[0], c[2], 0).done;
        startSession(c[0]); o.session = session.exercises.some(function (e) { return e.id === c[2]; }) && !session.exercises.some(function (e) { return e.id === c[3]; }); closeSession(); activeWeek = 5; applyPlanForWeek(5);
        openSwapSheet(c[0], c[1], 'plan');
        o.cur = [].slice.call(document.querySelectorAll('#swapList > .swap-opt.current')).map(function (x) { return x.getAttribute('data-ex'); }).join();
        o.n = [].slice.call(document.querySelectorAll('#swapSheet .swap-opt')).filter(function (x) { return x.getAttribute('data-ex') === c[2]; }).length;
        o.orig = !document.querySelector('#swapList > .swap-opt[data-ex=""]').classList.contains('current');
        chooseSwap(c[2]); o.keep = localStorage.getItem(swapKey('full-body', 'gym', c[0], c[1])); o.still = exercisesForWeek(5)[c[0]].some(function (e) { return e.id === c[2]; });
        openSwapSheet(c[0], c[1], 'plan'); chooseSwap('');
        o.after = exercisesForWeek(5)[c[0]].map(function (e) { return e.id; }).indexOf(c[3]) >= 0 && !!document.getElementById('trk-' + c[0] + '-' + c[3]);
        o.standing = localStorage.getItem(swapKey('full-body', 'gym', c[0], c[1]));
      });
      _exCache = {}; out.w6 = exercisesForWeek(6).d1.map(function (e) { return e.id; });
      localStorage.setItem(setupKey(2, 'd5'), 'gym'); localStorage.setItem(setupKey(3, 'd1'), 'gym'); _exCache = {};
      out.w3 = exercisesForWeek(3).d1.map(function (e) { return e.id; });
      return out;
    });
    ['goblet-squat', 'hip-thrust', 'bird-dog'].forEach(k => {
      const o = r[k];
      ok(o.log && o.plan && o.set && o.session, k + ': a week-5 workout logged on the old version keeps it (log, plan view, workout mode) ' + JSON.stringify(o));
      ok(o.cur === { 'goblet-squat': 'hack-squat', 'hip-thrust': 'hip-thrust', 'bird-dog': 'bird-dog' }[k] && o.n === 1 && o.orig, k + ': swap sheet marks the old version current, once ' + o.cur + ' ' + o.n);
      ok(o.still && o.keep === { 'goblet-squat': '', 'hip-thrust': 'hip-thrust', 'bird-dog': 'bird-dog' }[k], k + ': choosing the old version keeps it; Hack Squat never becomes a standing swap ' + JSON.stringify(o.keep));
      ok(o.after && o.standing === '', k + ': choosing Original switches to the new version; the standing swap stays empty ' + o.standing);
    });
    ok(r.w6[0] === 'gb-quad-squat' && r.w6.indexOf('machine-hip-thrust') >= 0, 'week 6 (nothing logged) uses the new versions ' + r.w6);
    ok(r.w3[0] === 'hack-squat' && r.w3.indexOf('hip-thrust') >= 0, 'week 3 still shows the old versions ' + r.w3);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t58(b) {
    console.log('t58 search on the Y page');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { saveYCustom({ name: 'Rock & Roll "Sled"', group: 'Quads', move: 'conditioning', cue: 'Push it' }); showSubSection('thy'); });
    const box = page.locator('#ySearch');
    const state = () => page.evaluate(() => ({
      ids: [].map.call(document.querySelectorAll('#yScreen .y-ex'), e => e.getAttribute('data-ex')),
      count: document.querySelector('#yScreen .y-count').textContent, chip: document.querySelector('#yScreen .y-filter .active').textContent,
      other: [].map.call(document.querySelectorAll('#yScreen .y-ex'), e => e).findIndex(e => { const d = document.querySelector('#yScreen .search-other'); return d && (d.compareDocumentPosition(e) & 4); }),
      focus: document.activeElement.id, clear: !document.getElementById('ySearchClear').hidden, total: catalogAll().length
    }));
    const find = async q => { await box.fill(q); return state(); };
    await page.click('#yScreen .y-filter button:text-is("Glutes")');
    await box.click(); await page.keyboard.type('squat precor');
    let r = await state();
    ok(r.ids[0] === 'gb-quad-squat' && r.chip === 'All' && r.clear, '"squat precor" with Glutes picked finds the Quads-filed Precor Squat Machine, first ' + r.ids.slice(0, 3));
    ok(r.focus === 'ySearch' && await box.inputValue() === 'squat precor', 'typing keeps the cursor in the box');
    ok(r.count.indexOf(r.ids.length + ' exercise') === 0, 'the count matches ' + r.count);
    r = await find('MACHINE squat precor');
    ok(r.ids.slice(0, 2).join() === 'gb-quad-squat,precor-squat-machine-glutes', 'any order and case ' + r.ids.slice(0, 6) + ' other at ' + r.other);
    r = await find('glute squat'); ok(r.other > 0 && r.ids.indexOf('gb-quad-squat') >= r.other, 'name and machine matches come before muscle matches ' + r.other);
    r = await find('precor sq'); ok(r.ids[0] === 'gb-quad-squat', 'partial words');
    const pu = [];
    for (const q of ['pullup', 'pull up', 'pull-ups']) pu.push((await find(q)).ids.slice(0, 1).join());
    ok(pu[0] && /pull-?up/.test(pu[0]) && pu.every(x => x === pu[0]), 'pullup, pull up and pull-ups find the same ' + pu);
    r = await find('row'); ok(r.ids.length > 3 && await page.evaluate(() => ![].some.call(document.querySelectorAll('#yScreen .y-ex-name'), e => /narrow|throw/i.test(e.textContent) && !/\brow/i.test(e.textContent))), 'words match from their start');
    r = await find('egym'); ok(r.ids.length > 10 && r.ids.every(x => x.indexOf('egym-') === 0), 'an equipment area ' + r.ids.length);
    r = await find('hamstrings'); ok(r.ids.length > 10, 'a muscle ' + r.ids.length);
    r = await find('rock & roll "sled"'); ok(r.ids.length === 1 && /^y-/.test(r.ids[0]), 'your own exercise, by the name as typed');
    r = await find(' &-" '); ok(r.chip === 'Glutes' && r.ids.length > 10, 'punctuation alone is no search ' + r.chip);
    await find('squat'); await page.click('#ySearchClear'); r = await state();
    ok(await box.inputValue() === '' && r.chip === 'Glutes' && !r.clear && r.focus === 'ySearch', 'the clear button empties it and returns to the picked chip');
    await find('squat'); await page.click('#yScreen .y-filter button:text-is("Chest")'); r = await state();
    ok(await box.inputValue() === '' && r.chip === 'Chest', 'a chip clears the search and filters');
    r = await find('<b>zzz"'); 
    const none = await page.evaluate(() => ({ t: document.querySelector('#yScreen .search-none').textContent, b: !!document.querySelector('#yScreen .search-none b') }));
    ok(r.ids.length === 0 && none.t.indexOf('<b>zzz"') >= 0 && !none.b, 'nothing matches: says so, the text is escaped ' + none.t);
    await page.click('#yScreen .search-add');
    ok(await page.locator('#yAddName').inputValue() === '<b>zzz"', 'Add your own is filled in with what was typed');
    await page.evaluate(() => { closeYAdd(); showSubSection(null); showSubSection('thy'); }); r = await state();
    ok(await box.inputValue() === '' && r.ids.length > 0, 'opening the page again starts with no search');
    // The box stays under the nav bar while scrolling, and a new search starts at the top of the results.
    await page.evaluate(() => { renderYScreen(''); window.scrollTo({ top: 6000, behavior: 'instant' }); });
    let pos = await page.evaluate(() => ({ b: document.getElementById('ySearchWrap').getBoundingClientRect().top, n: document.querySelector('#thy .section-back-btn').getBoundingClientRect().bottom, fs: parseFloat(getComputedStyle(document.getElementById('ySearch')).fontSize), h: document.getElementById('ySearch').offsetHeight }));
    ok(Math.abs(pos.b - pos.n) <= 2, 'the box stays put under the back button ' + pos.b + ' ' + pos.n);
    ok(pos.fs >= 16 && pos.h >= 44, '16px or larger text (no iPhone zoom) and a 44px target ' + pos.fs + ' ' + pos.h);
    await box.fill('squat');
    pos = await page.evaluate(() => ({ c: document.querySelector('#yScreen .y-count').getBoundingClientRect().top, w: document.getElementById('ySearchWrap').getBoundingClientRect().bottom, vh: innerHeight }));
    ok(pos.c >= pos.w - 1 && pos.c < pos.vh / 2, 'searching while scrolled down shows the top of the results ' + JSON.stringify(pos));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t59(b) {
    console.log('t59 search in the swap sheet');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    await page.setViewportSize({ width: 390, height: 844 });
    const box = page.locator('#swapSearch');
    const open = (w, d, s) => page.evaluate(([w, d, s]) => { activeWeek = w; applyPlanForWeek(w); openSwapSheet(d, s, 'plan'); }, [w, d, s]);
    const state = () => page.evaluate(() => ({ ids: [].map.call(document.querySelectorAll('#swapList .swap-opt'), e => e.getAttribute('data-ex')).filter((x, i, a) => a.indexOf(x) === i), names: [].map.call(document.querySelectorAll('#swapList .swap-opt-name'), e => e.textContent), vis: [].every.call(document.querySelectorAll('#swapList .swap-opt'), e => e.offsetHeight > 0), more: !!document.querySelector('#swapList .swap-more-btn') }));
    await open(4, 'd1', 'goblet-squat');
    ok(await box.isVisible() && await page.evaluate(() => document.activeElement.id !== 'swapSearch'), 'the box shows, without opening the keyboard');
    const all = await state();
    await box.fill('precor squat'); let r = await state();
    ok(r.ids[0] === '' && /Original/.test(r.names[0]) && !r.more, 'the slot\'s own version is found, still tagged Original ' + r.names[0]);
    await box.fill('front squat'); r = await state();
    ok(r.ids.indexOf('barbell-front-squat') >= 0 && r.vis, 'finds a "More at the Y" exercise without opening the list ' + r.ids);
    ok(r.ids.slice(0, 2).every(x => all.ids.indexOf(x) >= 0), 'exercises the slot offers come first ' + r.ids);
    await box.fill('leg press'); r = await state(); ok(r.ids[0] === 'leg-press', 'finds the hand-picked swaps ' + r.ids);
    await box.fill('zercher <i>'); r = await state();
    const none = await page.evaluate(() => (document.querySelector('#swapList .search-none') || {}).textContent || '');
    ok(r.ids.length === 0 && /zercher <i>/.test(none), 'nothing at the Y matches: says so ' + none);
    await page.click('#swapList .swap-add-link');
    ok(await page.locator('#yAddName').inputValue() === 'zercher <i>', 'Add to the Y is filled in with what was typed');
    await page.evaluate(() => closeYAdd());
    await open(4, 'd1', 'goblet-squat'); r = await state();
    ok(await box.inputValue() === '' && r.ids.join() === all.ids.join() && r.more, 'opening the sheet again starts with no search');
    await box.fill('squat'); await page.click('#swapSearchClear'); r = await state();
    ok(r.ids.join() === all.ids.join() && r.more, 'clearing brings the full list back');
    await box.click(); await box.fill('barbell front');
    const pos = await page.evaluate(() => ({ box: document.getElementById('swapSearch').getBoundingClientRect().bottom, first: document.querySelector('#swapList .swap-opt').getBoundingClientRect().bottom }));
    ok(pos.first < 844 * 0.55, 'the first result is clear of a phone keyboard ' + JSON.stringify(pos));
    await page.click('#swapList .swap-opt[data-ex="barbell-front-squat"]');
    r = await page.evaluate(() => ({ ex: exercisesForWeek(4).d1[0].id, open: document.getElementById('swapSheet').classList.contains('open'), rec: localStorage.getItem(wswapKey(4, 'd1', 'goblet-squat')) }));
    ok(r.ex === 'barbell-front-squat' && !r.open && r.rec === 'gym|barbell-front-squat', 'picking a result swaps the slot ' + JSON.stringify(r));
    await page.evaluate(() => { setYHidden('db-front-squat', true); }); await open(4, 'd1', 'goblet-squat'); await box.fill('db front');
    ok((await state()).ids.indexOf('db-front-squat') < 0, 'an exercise hidden from swaps stays out');
    await page.evaluate(() => { closeSwapSheet(); localStorage.setItem(setupKey(5, 'd1'), 'home'); _exCache = {}; }); await open(5, 'd1', 'goblet-squat');
    ok(!(await box.isVisible()), 'no box at Home, where there are only a few swaps');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t60(b) {
    console.log('t60 only the machines the Y has; sets logged on a retired one are kept');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    let r = await page.evaluate(() => {
      var out = {}, live = catalogAll(), ms = [];
      live.forEach(function (c) { if (c.area === 'Glute Builder' && ms.indexOf(c.machine) < 0) ms.push(c.machine); });
      out.ms = ms.join('|'); out.live = live.length; out.all = catalogAll(true).length;
      out.gone = catalogAll(true).filter(function (c) { return c.gone; }).map(function (c) { return c.ex; });
      showSubSection('thy'); renderYScreen('');
      out.shown = out.gone.filter(function (id) { return document.querySelector('#thy .y-ex[data-ex="' + id + '"]'); });
      out.offered = []; [2, 4].forEach(function (w) { planRows(planForWeek(w), function (d, row) { if (!row.alts) return; localStorage.setItem(setupKey(w, d.id), 'gym'); _exCache = {};
        yMoreFor(row, w, d.id).concat(swapAltsFor(row, w, d.id), [resolveRow(row, w, d.id)]).forEach(function (c) { if (out.gone.indexOf(c.ex) >= 0) out.offered.push(w + c.ex); }); }); });
      out.precor = catalogEntry('gb-quad-squat'); out.info = EX_INFO['gb-quad-squat'];
      out.mention = live.filter(function (c) { return /belt squat|glute press|glute squat|kneeling glute|squat pro/i.test([c.name, c.machine, c.cue, c.back].join(' ')); }).map(function (c) { return c.ex; });
      // A video saved under a name the machine had before still shows.
      localStorage.setItem(VIDEOS_KEY, JSON.stringify({ 'Machine RDL (Squat Pro)': { url: 'https://youtu.be/abc123' } }));
      out.vid = (getVideo(catalogEntry('gb-machine-rdl').name) || {}).url;
      return out;
    });
    ok(r.ms === 'Hip Thrust Elite|Dual 45 Hip Extension Pro|Pendulum Kick Back|Deadlift Elite|Glute Lunge|3D Multi Abductor', 'Glute Builder: the six machines at the Y ' + r.ms);
    ok(r.gone.length === 14 && r.all - r.live === 14 && r.live === 377, '14 exercises retired, 377 left ' + r.live);
    ok(r.shown.length === 0 && r.offered.length === 0 && r.mention.length === 0, 'retired ones are on no list, in no swap sheet and in no cue ' + r.shown + r.offered + r.mention);
    ok(r.precor && r.precor.machine === 'Squat Machine (plate-loaded)' && r.precor.back && /40 lb/.test(r.info.notes) && r.info.cues.length === 4, 'the Precor Squat Machine is in the catalog with its own info');
    ok(r.vid === 'https://youtu.be/abc123', 'renamed Deadlift Elite moves keep their saved video');
    r = await page.evaluate(() => {
      var out = {}, ids = function (w) { _exCache = {}; return exercisesForWeek(w).d1.map(function (e) { return e.id; }); };
      [4, 5, 6].forEach(function (w) { localStorage.setItem(setupKey(w, 'd1'), 'gym'); });
      // Week 4 logged while the app still called this machine the Glute Squat; a standing swap to a retired exercise.
      [0, 1, 2].forEach(function (i) { saveSet(4, 'd1', 'gb-quad-squat', i, '90', true, '15', ''); }); localStorage.setItem(wswapKey(4, 'd1', 'goblet-squat'), 'gym|');
      localStorage.setItem(swapKey('full-body', 'gym', 'd1', 'hip-thrust'), 'gb-glute-press');
      saveSet(5, 'd1', 'gb-glute-press', 0, '80', true, '10', ''); localStorage.setItem(wswapKey(5, 'd1', 'hip-thrust'), 'gym|gb-glute-press');
      out.w4 = ids(4); out.w5 = ids(5); out.w6 = ids(6);
      out.label = exLabelFor('gb-quad-squat'); out.hist = exerciseHistory('gb-quad-squat').weeks.map(function (x) { return x.week + ':' + x.top; }).join(); out.pr = (getAllPRs()['gb-quad-squat'] || {}).val; out.grp = MUSCLE_MAP['gb-quad-squat'];
      var sg = getSuggestedWeight('d1', 'gb-quad-squat', 3, 5, null); out.sugg = sg && sg.weight;
      out.gone = exLabelFor('gb-glute-press'); out.goneGrp = MUSCLE_MAP['gb-glute-press'];
      return out;
    });
    ok(r.w4[0] === 'gb-quad-squat' && r.label === 'Precor Squat Machine' && r.hist === '4:90' && r.pr === 90 && r.grp === 'Quads', 'sets logged under the old Glute Squat name are Precor Squat Machine history and PR ' + r.label + ' ' + r.hist);
    ok(r.sugg >= 90, 'the next weight suggestion builds on them ' + r.sugg);
    ok(r.w5.indexOf('gb-glute-press') >= 0 && r.gone === 'Glute Press' && r.goneGrp === 'Glutes', 'a workout logged on a retired machine keeps it, with its name and muscle group');
    ok(r.w6[0] === 'gb-quad-squat' && r.w6.indexOf('machine-hip-thrust') >= 0 && r.w6.indexOf('gb-glute-press') < 0, 'week 6: a standing swap to a retired machine falls back to the plan ' + r.w6);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t61(b) {
    console.log('t61 every timer keeps counting while FORGE is in the background');
    const { page, ctx, errs } = await fresh(b);
    await page.clock.install();
    await page.evaluate(() => { window.beeps = 0; hipBeep = function () { window.beeps++; }; startSession('d3'); renderSessionNav(session.exercises.findIndex(e => e.id === 'side-plank') + 1); });
    // fastForward = the phone was away: due timers fire once, not once a second
    const away = ms => page.clock.fastForward(ms);
    const clock = key => page.evaluate(k => document.querySelector('[data-timer-key="' + k + '"] .pt-clock').textContent, key);
    // per-side hold (20 + 5 switch + 20): 30 s away lands 5 s into the right side
    await page.evaluate(() => startHoldTimer('side-plank', 0));
    await away(30000);
    let r = await page.evaluate(() => ({ i: phaseTimer.idx, left: phaseTimer.remaining, held: holdElapsed(phaseTimer) }));
    ok(r.i === 2 && r.left === 15 && r.held === 25 && await clock('hold-side-plank-0') === '0:15', 'hold caught up through the switch ' + JSON.stringify(r));
    // finished while away: set saved, rest counted from when the hold ended, no stale beep
    await page.evaluate(() => { beeps = 0; });
    await away(35000);
    r = await page.evaluate(() => ({ t: !!phaseTimer, s: loadSet(session.week, 'd3', 'side-plank', 0), rest: session.restRemaining, total: session.restTotal, beeps: beeps }));
    ok(!r.t && r.s.done && String(r.s.reps) === '40', 'hold finished while away is saved ' + JSON.stringify(r.s));
    ok(r.total > 0 && r.rest === Math.max(0, r.total - 20), 'rest counts from the end of the hold ' + r.rest + '/' + r.total);
    ok(r.beeps === 0, 'no stale beep ' + r.beeps);
    // stopping early after time away keeps all the seconds
    await page.evaluate(() => startHoldTimer('side-plank', 1));
    await away(12000);
    await page.evaluate(() => startHoldTimer('side-plank', 1));
    r = await page.evaluate(() => loadSet(session.week, 'd3', 'side-plank', 1));
    ok(!r.done && String(r.reps) === '12', 'stopped hold keeps 12 s ' + JSON.stringify(r));
    // warm-up single timer
    r = await page.evaluate(() => { WARMUP_DATA.d3 = [{ name: 'A', cue: '', duration: '90 sec', secs: 90 }, { name: 'B', cue: '', duration: '1 min' }]; session.warmupStates = {}; renderSessionNav(0); startWarmupTimer(0, 90); return 1; });
    await away(40000);
    ok(await page.textContent('#wu-timer-0') === '0:50', 'warm-up timer ' + await page.textContent('#wu-timer-0'));
    // cardio chain
    await page.evaluate(() => { CARDIO_DATA.d3 = [{ name: 'A', detail: '', duration: '2 min', secs: 120 }, { name: 'B', detail: '', duration: '1 min', secs: 60 }]; session.cardioStates = {}; renderSessionNav(session.exercises.length + 1); startCardioChain(0); });
    await away(50000);
    ok(await page.textContent('#cd-timer-0') === '1:10', 'cardio timer ' + await page.textContent('#cd-timer-0'));
    await away(100000);
    await page.clock.runFor(1500);
    r = await page.evaluate(() => ({ done: !!session.cardioStates[0], next: document.getElementById('cd-timer-1').textContent }));
    ok(r.done && /^0:[23]\d$/.test(r.next), 'next interval started when the first ended ' + JSON.stringify(r));
    // plan-page rest timer and Recovery Mode timer
    await page.evaluate(() => {
      endSession(); closeSession();
      var el = createRestTimer(90); el.id = 'x-rest'; document.body.appendChild(el); el.querySelector('button').click();
      var rm = document.createElement('div'); rm.id = 'x-rm'; rm.innerHTML = '<button></button><div class="rm-timer-display"></div>'; document.body.appendChild(rm); startRmTimer(rm.querySelector('button'), 45);
    });
    await away(30000);
    r = await page.evaluate(() => [document.querySelector('#x-rest .rest-timer-display').textContent, document.querySelector('#x-rm .rm-timer-display').textContent]);
    ok(r[0] === '1:00' && r[1] === '15s', 'plan rest and recovery-mode timers ' + r);
    await away(120000);
    r = await page.evaluate(() => [document.querySelector('#x-rest .rest-timer-display').textContent, document.querySelector('#x-rm .rm-timer-display').textContent]);
    ok(r[0] === 'GO!' && r[1] === '✓ Done', 'both finish ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t62(b) {
    console.log('t62 the top button leaves the workout from the summary');
    const { page, ctx, errs } = await fresh(b);
    await page.clock.install();
    const open = () => page.evaluate(() => document.getElementById('sessionModal').classList.contains('open'));
    await page.evaluate(() => { startSession('d1'); });
    await page.clock.fastForward(70 * 60000);
    await page.click('#sessionModal .session-end-btn');
    await page.click('#finishSheet button:has-text("Finish")');
    ok(await page.isVisible('#sessionBody .session-summary'), 'summary shown');
    ok(await page.textContent('#sessionModal .session-end-btn') === 'Done' && !(await page.isVisible('#sessionPauseBtn')), 'top button reads Done, no pause');
    await page.clock.fastForward(10 * 60000);
    await page.click('#sessionModal .session-end-btn');
    ok(!(await open()), 'tapping it closes the workout');
    const mins = await page.evaluate(() => loadDuration(session.week, 'd1'));
    ok(mins === 70, 'workout length not counted past the finish ' + mins);
    await page.evaluate(() => { startSession('d1'); });
    ok(await page.textContent('#sessionModal .session-end-btn') === 'Finish' && await page.isVisible('#sessionPauseBtn'), 'next workout has Finish and pause again');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t63(b) {
    console.log('t63 workout length: set counts, target text, default, picker, past workouts, change mid-workout');
    const { page, ctx, errs } = await fresh(b);
    let r = await page.evaluate(() => {
      localStorage.removeItem('lastLength'); localStorage.setItem('lastSetup', 'gym'); _exCache = {};
      var c = function (w, d) { return exercisesForWeek(w)[d].map(function (e) { return setsFor(e, w); }).join(''); }, o = { def: lengthFor(4, 'd1') };
      ['full', 'medium', 'short'].forEach(function (l) { localStorage.setItem('lastLength', l); o[l] = [1, 4, 7].map(function (w) { return ['d1', 'd3', 'd5'].map(function (d) { return c(w, d); }).join('/'); }).join(' '); });
      var ext = exercisesForWeek(4).d5[8], hip = exercisesForWeek(4).d1[3], sq = exercisesForWeek(4).d1[0];
      localStorage.setItem('lastLength', 'medium'); o.txt = [sq, hip, ext].map(function (e) { return targetText('', e, 4); }).join('|');
      localStorage.setItem('lastLength', 'full'); o.txtF = [sq, hip, ext].map(function (e) { return targetText('', e, 4); }).join('|');
      return o;
    });
    ok(r.def === 'medium', 'Medium the first time ' + r.def);
    ok(r.full === '22222222/22222222/222222222 33333333/33333333/333333332 33333333/33333333/333333333', 'Full: the plan, back extension 2 in weeks 4-6 ' + r.full);
    ok(r.medium === '22222222/22222222/222222222 33322222/33322222/333222222 33322222/33322222/333222222', 'Medium: 3 on the first three lifts ' + r.medium);
    ok(r.short === '22222222/22222222/222222222 22222222/22222222/222222222 22222222/22222222/222222222', 'Short: 2 of everything ' + r.short);
    ok(r.txt === '3 × 8–12|2 × 10–12|2 × 10' && r.txtF === '3 × 8–12|3 × 10–12|2 × 10', 'target text follows ' + r.txt + ' / ' + r.txtF);
    // picker on the plan page
    r = await page.evaluate(() => {
      localStorage.removeItem('lastLength'); activeWeek = 1; applyPlanForWeek(1); renderPlanPages(planForWeek(1), 1); buildTrackers();
      var opts = function () { return [].map.call(document.querySelectorAll('#d1 .length-picker .setup-opt'), function (x) { return x.dataset.length + (x.classList.contains('active') ? '*' : ''); }).join(); }, o = { w1: opts() };
      activeWeek = 4; applyPlanForWeek(4); buildTrackers(); o.w4 = opts(); o.t4 = document.querySelectorAll('#trk-d1-lat-raise .set-bubble').length;
      document.querySelector('#d1 .length-picker [data-length="full"]').click(); o.after = opts(); o.t4f = document.querySelectorAll('#trk-d1-lat-raise .set-bubble').length; o.other = document.querySelectorAll('#trk-d3-oh-tricep .set-bubble').length;
      o.cell = document.getElementById('trk-d1-lat-raise').closest('tr').previousElementSibling.querySelector('.ex-sets').textContent; o.keys = [localStorage.getItem('wlen:w4:d1'), localStorage.getItem('wlen:w4:d3'), localStorage.getItem('lastLength')];
      localStorage.setItem('lastLength', 'short'); o.w1short = lengthFor(1, 'd1'); return o;
    });
    ok(r.w1 === 'full,medium*' && r.w4 === 'full,medium*,short' && r.after === 'full*,medium,short', 'picker: Short only from week 4 ' + JSON.stringify(r));
    ok(r.t4 === 2 && r.t4f === 3 && r.other === 3 && /^3 ×/.test(r.cell), 'plan page follows, other days too ' + JSON.stringify(r));
    ok(r.keys[0] === 'full' && r.keys[1] === null && r.keys[2] === 'full' && r.w1short === 'medium', 'saved with that workout; last used is the default; Short falls back to Medium in week 1');
    // a workout logged before lengths existed
    r = await page.evaluate(() => {
      ['lastLength', 'wlen:w4:d1'].forEach(function (k) { localStorage.removeItem(k); });
      exercisesForWeek(4).d1.forEach(function (e) { for (var s = 0; s < 3; s++) localStorage.setItem(sKey(4, 'd1', e.id, s), JSON.stringify({ weight: '30', done: s < 2 || e.kind === 'main', reps: '10', rpe: '' })); });
      var o = { len: lengthFor(4, 'd1'), n: setsFor(exercisesForWeek(4).d1[4], 4), done: isDayComplete(4, 'd1'), other: lengthFor(4, 'd3') };
      saveSet(4, 'd1', 'lat-raise', 0, '35', true, '10', ''); o.lock = localStorage.getItem('wlen:w4:d1'); return o;
    });
    ok(r.len === 'full' && r.n === 3 && r.done && r.lock === 'full' && r.other === 'medium', 'past workout stays Full, also when edited ' + JSON.stringify(r));
    // mid-workout
    r = await page.evaluate(() => {
      Object.keys(localStorage).forEach(function (k) { if (/^(wlog|wlen|wskip)/.test(k)) localStorage.removeItem(k); }); localStorage.setItem('lastLength', 'full');
      startSession('d1'); var o = { lock: localStorage.getItem('wlen:w4:d1'), btn: document.getElementById('sessionLenBtn').textContent };
      saveSet(4, 'd1', 'lat-raise', 2, '15', true, '12', ''); renderSessionNav(5); o.before = document.querySelectorAll('.session-set-row').length; return o;
    });
    ok(r.lock === 'full' && r.btn === 'Full ▾' && r.before === 3, 'recorded at the start ' + JSON.stringify(r));
    await page.click('#sessionLenBtn'); await page.click('#lengthSheet [data-length="short"]');
    r = await page.evaluate(() => { var o = { rows: document.querySelectorAll('.session-set-row').length, third: loadSet(4, 'd1', 'lat-raise', 2).done, idx: session.currentExIdx, btn: document.getElementById('sessionLenBtn').textContent, left: setsLeft(), open: document.getElementById('lengthSheet').classList.contains('open') }; renderSessionNav(1); o.sq = document.querySelectorAll('.session-set-row').length; endSession(); o.hid = document.getElementById('sessionLenBtn').hidden; return o; });
    ok(r.rows === 3 && r.third && r.idx === 5 && r.btn === 'Short ▾' && !r.open, 'shorter keeps the ticked third set on screen ' + JSON.stringify(r));
    ok(r.sq === 2 && r.left === 16 && r.hid, 'the rest go to 2 sets; no length button on the summary ' + JSON.stringify(r));
    // other plan: no lengths
    r = await page.evaluate(() => { closeSession(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'forge-ul', start: 1 }])); localStorage.setItem('lastLength', 'short'); _exCache = {}; applyPlanForWeek(4); return [setsFor(exercisesForWeek(4).d1[0], 4) - setsFor(exercisesForWeek(1).d1[0], 1), document.querySelectorAll('.length-picker').length, localStorage.getItem('wlen:w4:d1')]; });
    ok(r[0] === 1 && r[1] === 0, 'Upper / Lower plan is untouched ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t64(b) {
    console.log('t64 skip the last set or round, undo, Finish, sync and backup of the new keys');
    const { page, ctx, errs } = await fresh(b);
    await page.evaluate(() => { activeWeek = 4; applyPlanForWeek(4); startSession('d1'); renderSessionNav(1); });
    const st = () => page.evaluate(() => ({ rows: document.querySelectorAll('.session-set-row').length, txt: (document.querySelector('.set-skip') || {}).textContent || '', left: setsLeft(), rpe: (document.querySelector('.rpe-row') || {}).id || '', next: session.restNext && session.restNext.id, rest: session.restActive }));
    let r = await st(); const all = r.left;
    ok(r.rows === 3 && r.txt === 'Skip last set', 'skip offered ' + r.txt);
    await page.click('#sdone-goblet-squat-0'); await page.click('#sdone-goblet-squat-1');
    await page.click('.set-skip-btn');
    r = await st();
    ok(r.rows === 2 && r.txt === '1 set skippedUndo' && r.left === all - 3, 'row gone, not left over ' + JSON.stringify(r));
    ok(r.rpe === 'rperow-goblet-squat-1' && r.rest && r.next === 'incline-press', 'RPE chips stay; the rest now leads to the next exercise');
    ok(await page.evaluate(() => document.querySelectorAll('.session-ex-pill')[1].classList.contains('done') && /^2 ×/.test(document.querySelector('.session-ex-prescription').textContent)), 'exercise done, target says 2');
    await page.click('.set-skip-btn');
    r = await st();
    ok(r.rows === 3 && r.txt === 'Skip last set' && r.left === all - 2, 'undo brings it back');
    await page.click('#sdone-goblet-squat-2');
    ok((await st()).txt === '', 'no skip once the last set is ticked');
    await page.click('#sdone-goblet-squat-2');
    ok((await st()).txt === 'Skip last set', 'offered again after unticking');
    // superset: the round
    await page.evaluate(() => renderSessionNav(2));
    await page.click('.set-skip-btn');
    r = await st();
    ok(r.rows === 4 && /1 round skipped/.test(r.txt), 'last round goes for both ' + r.txt);
    await page.click('.set-skip-btn >> nth=0');
    r = await st();
    ok(r.rows === 2 && r.txt === '2 rounds skippedUndo', 'down to one, no further ' + r.txt);
    ok(await page.evaluate(() => setsFor(exercisesForWeek(4).d1[0], 4) === 3 && skipCount(4, 'd3', 'incline-press') === 0), 'other lifts and days untouched');
    await page.evaluate(() => setWorkoutLength(4, 'd1', 'full'));
    ok(await page.evaluate(() => setsFor(session.exercises[1], 4) === 1), 'picking the same length keeps skips');
    await page.evaluate(() => { pickSessionLength('medium'); });
    r = await st();
    ok(r.rows === 6, 'changing the length clears skips ' + r.rows);
    // sync lists and backup
    r = await page.evaluate(() => {
      skipLastSet(); var sent = []; supaClient = { from: function (tb) { return { upsert: function (x) { [].concat(x).forEach(function (y) { if (y.key) sent.push(y.key); }); return { then: function (f) { f({}); } }; } }; } }; currentUser = { id: 'u' };
      forceSyncPush([], null, null); supaClient = null; currentUser = null;
      return ['wlen:w4:d1', 'wskip:w4:d1', 'lastLength'].map(function (k) { return isBackupKey(k) + ':' + (sent.indexOf(k) >= 0); }).join();
    });
    ok(r === 'true:true,true:true,true:true', 'Sync Now and backups carry the new keys ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t65(b) {
    console.log('t65 weight suggestions with lengths and skips; later rows take the weight used');
    const { page, ctx, errs } = await fresh(b);
    const sug = (hist, week, len, id) => page.evaluate(a => {
      Object.keys(localStorage).forEach(function (k) { if (/^(wlog|wlen|wskip)/.test(k)) localStorage.removeItem(k); });
      a.hist.forEach(function (h) { localStorage.setItem('wlen:w' + h.w + ':d1', h.len || 'full'); if (h.skip) localStorage.setItem('wskip:w' + h.w + ':d1', JSON.stringify(h.skip)); h.sets.forEach(function (x, s) { localStorage.setItem(sKey(h.w, 'd1', a.id, s), JSON.stringify({ weight: '35', done: true, reps: String(x[0]), rpe: String(x[1] || '') })); }); });
      localStorage.setItem('wlen:w' + a.week + ':d1', a.len); var e = exercisesForWeek(a.week).d1.filter(function (x) { return x.id === a.id; })[0]; var s = getSuggestedWeight('d1', a.id, setsFor(e, a.week), a.week, e); return s.weight + '|' + s.label;
    }, { hist, week, len, id: id || 'incline-press' });
    const two = [[15, 7], [15, 7]];
    let r = await sug([{ w: 3, sets: two }], 4, 'medium');
    ok(r === "35|Stay at 35 lbs — you're adding a 3rd set this week", 'week 4, third set added: stay ' + r);
    r = await sug([{ w: 3, sets: two }], 4, 'short');
    ok(/^40\|Try 40–45 lbs — reps drop to 8–12/.test(r), 'Short in week 4: same sets, fewer reps, so heavier ' + r);
    r = await sug([{ w: 3, sets: [[9, 10], [9, 10]] }], 4, 'full');
    ok(/^30\|Drop to 30/.test(r), 'too heavy last time still wins ' + r);
    r = await sug([{ w: 4, len: 'short', sets: [[12, 8], [12, 8]] }], 5, 'short');
    ok(/^40\|Try 40 lbs \(\+5\) — every set hit 12 reps/.test(r), '2-set day at the top earns +5 ' + r);
    r = await sug([{ w: 4, len: 'full', skip: { 'incline-press': 1 }, sets: [[12, 8], [12, 8]] }], 5, 'short');
    ok(/^40\|/.test(r), 'so does a day with the third set skipped ' + r);
    r = await sug([{ w: 4, len: 'full', sets: [[12, 8], [12, 8]] }], 5, 'short');
    ok(/^35\|Repeat/.test(r), 'an unticked set (not skipped) does not ' + r);
    r = await sug([{ w: 4, sets: [[12, 8], [12, 8], [12, 8]] }, { w: 5, len: 'short', sets: [[12, 8], [12, 8]] }], 6, 'full');
    ok(/^40\|Try 40/.test(r), 'back to 3 sets after a 2-set day: 3 sets are not new ' + r);
    r = await sug([{ w: 6, sets: [[12, 8], [12, 8], [12, 8]] }], 7, 'medium');
    ok(/^40\|Try 40–45 lbs — reps drop to 5–8/.test(r), 'week 7 still goes heavier ' + r);
    // later rows
    await sug([{ w: 6, sets: [[12, 8], [12, 8], [12, 8]] }], 7, 'medium', 'goblet-squat');
    await page.evaluate(() => { activeWeek = 7; applyPlanForWeek(7); startSession('d1'); renderSessionNav(1); });
    const w = () => page.evaluate(() => [0, 1, 2].map(s => document.getElementById('sinp-goblet-squat-' + s).value).join());
    ok(await w() === '40,40,40', 'all rows start at the suggestion ' + await w());
    await page.fill('#sinp-goblet-squat-0', '35');
    ok(await w() === '35,35,35', 'typing a weight fills the rows below');
    await page.click('#sdone-goblet-squat-0');
    await page.evaluate(() => { renderSessionNav(2); renderSessionNav(1); });
    ok(await w() === '35,35,35' && await page.evaluate(() => document.getElementById('sinp-goblet-squat-1').classList.contains('prefilled') && !loadSet(7, 'd1', 'goblet-squat', 1).weight), 'still there after a redraw, not saved until used');
    await page.fill('#sinp-goblet-squat-1', '45'); await page.fill('#sinp-goblet-squat-0', '30');
    ok(await w() === '30,45,45', 'a row with its own weight is left alone ' + await w());
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t66(b) {
    console.log('t66 rest between exercises: 60 s between accessories and core, 90 s around main lifts');
    const { page, ctx, errs } = await fresh(b);
    const r = await page.evaluate(() => { startSession('d1'); return session.exercises.map(function (e) { var t = transitionTo(e.id); return e.id + ':' + (t ? t.secs + '>' + t.id : '-'); }); });
    ok(r.join(' ') === 'goblet-squat:90>incline-press incline-press:90>hip-thrust chest-row:90>hip-thrust hip-thrust:60>lat-raise lat-raise:60>psoas-march psoas-march:60>pallof-press pallof-press:60>plank plank:-', 'transitions ' + r.join(' '));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t67(b) {
    console.log('t67 short cool-down and "If you have time"');
    const { page, ctx, errs } = await fresh(b, [['lastLength', 'medium'], ['wsetup:w1:d1', 'gym'], ['wsetup:w1:d3', 'gym']]);
    let r = await page.evaluate(() => { startSession('d1'); endSession(); var n = function (s) { return [].map.call(document.querySelectorAll(s), function (x) { return x.querySelector('.summary-cooldown-name').firstChild.textContent.trim(); }); }; return { all: n('.summary-cooldown-row'), more: n('.cooldown-more-body .summary-cooldown-row').length, rec: !!document.querySelector('.cooldown-more-body .recovery-room'), hid: document.querySelector('.cooldown-more-body').hidden }; });
    ok(r.all[0] === 'Figure-4 Stretch' && r.all[1] === 'Doorway Chest Stretch' && r.all.length - r.more === 2, 'two stretches first ' + r.all.slice(0, 3));
    ok(r.more === 7 && r.rec && r.hid, 'the rest and the recovery room are folded ' + r.more);
    ok(!(await page.isVisible('.recovery-room')), 'not visible');
    await page.click('.cooldown-more-btn');
    ok(await page.isVisible('.recovery-room') && await page.getAttribute('.cooldown-more-btn', 'aria-expanded') === 'true', 'opens on tap');
    await page.click('.recovery-room .wu-check >> nth=0');
    ok(await page.evaluate(() => { closeSession(); startSession('d1'); endSession(); return !document.querySelector('.cooldown-more-body').hidden; }), 'opens by itself when something in it was ticked');
    ok(await page.evaluate(() => { closeSession(); setWorkoutLength(1, 'd3', 'full'); startSession('d3'); endSession(); return !document.querySelector('.cooldown-more') && document.querySelectorAll('.summary-cooldown-row').length === 9 && !!document.querySelector('.recovery-room'); }), 'Full shows everything');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t68(b) {
    console.log('t68 a workout covers Daily Hips and Daily Posture');
    const check = JSON.stringify([{ date: '2026-12-22', head: 3, shL: 3, shR: 1, angel: 'fail', knuckles: 'yes', flags: 4 }]);
    const { page, ctx, errs } = await fresh(b, [['lastLength', 'medium'], ['postureChecks', check], ['postureFreq', 'daily']]);
    await page.clock.install({ time: new Date('2026-12-23T22:30:00') }); // a Wednesday
    const cards = () => page.evaluate(() => { renderHipsCard(); renderPostureCard(); return { h: document.getElementById('hipsCard').textContent, p: document.getElementById('postureCard').textContent }; });
    const day = ds => page.evaluate(d => [localStorage.getItem('hips:' + d), localStorage.getItem('posture:' + d)], ds);
    let r = await cards();
    ok(/Lifting today\? Your workout covers this/.test(r.h) && /Lifting today\?/.test(r.p) && !/chin tucks/.test(r.p), 'Wednesday hint ' + r.h);
    // cool-down alone: nothing counts but the chest stretch move
    const figure4 = async () => { await page.click('[data-timer-key="cd-1"] .pt-btn'); await page.clock.runFor(147000); }, chest = async () => { await page.click('[data-timer-key="cd-4"] .pt-btn'); await page.clock.runFor(67000); };
    await page.evaluate(() => { startSession('d1'); endSession(); });
    await figure4(); await chest();
    r = await day('2026-12-23');
    ok(r[0] === null && JSON.parse(r[1]).d[6] === true && !JSON.parse(r[1]).c, 'figure-4 without the warm-up, chest without the pulling lift: neither counts ' + r);
    // warm-up couch stretch, then a reload
    await page.evaluate(() => { closeSession(); startSession('d1'); });
    await page.click('#sessionBody .wu-check >> nth=0');
    r = await day('2026-12-23');
    ok(JSON.parse(r[0]).w === 1 && !JSON.parse(r[0]).c, 'warm-up stretch is remembered, not enough alone ' + r[0]);
    r = await cards();
    ok(/Covered by today's workout/.test(r.h) && /Marked done when you finish it/.test(r.h) && /Marked done when you finish it/.test(r.p), 'cards mid-workout ' + r.h + ' | ' + r.p);
    // one set logged, then Finish past midnight: both done for the day it started, no move ticked that wasn't done
    await page.evaluate(() => { saveSet(1, 'd1', 'chest-row', 0, '30', true, '12', ''); });
    await page.clock.runFor(100 * 60000);
    await page.evaluate(() => endSession());
    r = await day('2026-12-23'); let next = await day('2026-12-24');
    let h = JSON.parse(r[0]), p = JSON.parse(r[1]);
    ok(h.c === 1 && h.k === 1 && !h.d.some(Boolean), 'Finish marks hips done, nothing ticked ' + r[0]);
    ok(p.c === 1 && p.k === 1 && p.d.filter(Boolean).length === 1 && p.d[6], 'Finish marks posture done, with one set logged ' + r[1]);
    // the cool-down still ticks its own moves afterwards
    await figure4(); await page.evaluate(() => togglePostureItem(6)); await chest();
    r = await day('2026-12-23'); next = await day('2026-12-24');
    h = JSON.parse(r[0]); p = JSON.parse(r[1]);
    ok(h.c === 1 && h.d.filter(Boolean).length === 2 && h.d[1] && h.d[2], 'then the stretches tick their two moves ' + r[0]);
    ok(p.c === 1 && p.k === 1 && p.d[6], 'posture stays done ' + r[1]);
    ok(next[0] === null, 'nothing on the next day for hips');
    await page.evaluate(() => localStorage.removeItem('posture:2026-12-24'));
    // unticking keeps the day; cards
    r = await page.evaluate(() => { var o = {}; session.ds = null; var d = hipDateStr(); localStorage.setItem('hips:' + d, localStorage.getItem('hips:2026-12-23')); localStorage.setItem('posture:' + d, localStorage.getItem('posture:2026-12-23')); togglePostureItem(2); togglePostureItem(2); o.c = postureDoneOn(d); renderHipsCard(); renderPostureCard(); o.h = document.getElementById('hipsCard').textContent; o.p = document.getElementById('postureCard').textContent; return o; });
    ok(r.c && /✓ Done · workout/.test(r.h) && /✓ Done · workout/.test(r.p) && /10 chin tucks/.test(r.p), 'stays done; cards say workout; chin tucks when the head test was flagged ' + r.p);
    // a cloud copy without the warm-up mark still gets the credit
    r = await page.evaluate(() => { session.ds = '2026-12-23'; localStorage.setItem('hips:2026-12-23', '{"d":[],"w":1,"p":1}'); var seen = null, orig = routineWrite; routineWrite = function (k, ds, op) { var c = { d: [] }; op(c); seen = c; return orig(k, ds, op); }; creditHipsFromWorkout(); routineWrite = orig; return seen.c === 1; });
    ok(r, 'credit does not depend on the cloud copy');
    // Maintenance too; a day already done by hand keeps its own record; finishing an older workout again marks nothing
    r = await page.evaluate(() => {
      var o = {}, d = hipDateStr(), get = k => JSON.parse(localStorage.getItem(k + ':' + d) || 'null'), clear = () => { localStorage.removeItem('hips:' + d); localStorage.removeItem('posture:' + d); };
      closeSession(); clear(); localStorage.setItem('postureFreq', 'maint'); localStorage.setItem('hips:' + d, '{"d":[true],"c":1,"p":1}');
      startSession('d1'); saveSet(1, 'd1', 'chest-row', 0, '30', true, '12', ''); endSession();
      o.p = get('posture'); o.h = get('hips'); closeSession(); clear();
      localStorage.setItem('postureFreq', 'daily');
      Object.keys(localStorage).filter(k => k.indexOf('wlog:') === 0).forEach(k => { var s = JSON.parse(localStorage.getItem(k)); s.ts = Date.now() - 3 * 86400000; localStorage.setItem(k, JSON.stringify(s)); });
      startSession('d1'); endSession(); o.old = [get('hips'), get('posture')]; closeSession(); clear();
      startSession('d1'); saveSet(1, 'd1', 'chest-row', 1, '30', true, '12', ''); endSession(); o.on = get('hips').c + get('posture').c; discardWorkout(); o.off = [get('hips'), get('posture')].map(x => !!(x && x.c)); return o; });
    ok(r.p.c === 1 && r.p.k === 1, 'Maintenance: a finished workout marks posture too');
    ok(r.h.c === 1 && !r.h.k && r.h.d.length === 1, 'hips already done by hand is left alone ' + JSON.stringify(r.h));
    ok(r.old[0] === null && r.old[1] === null, 'an older workout finished again marks nothing ' + JSON.stringify(r.old));
    ok(r.on === 2 && !r.off[0] && !r.off[1], 'Discard takes both back ' + JSON.stringify(r));
    // finished and closed without a set or a stretch
    r = await page.evaluate(() => { localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); startSession('d1'); endSession(); closeSession(); renderHipsCard(); return document.getElementById('hipsCard').textContent; });
    ok(/Not done yet today/.test(r) && !/Covered/.test(r), 'a workout with nothing logged leaves hips to do ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t69(b) {
    console.log('t69 the back button stays in reach on every page that has one');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 500 });
    const ids = await page.evaluate(() => [].map.call(document.querySelectorAll('.section-back-btn'), x => x.closest('.section').id));
    ok(ids.length === 13 && ids.indexOf('hips') >= 0 && ids.indexOf('posture') >= 0, 'pages with a back button: ' + ids);
    for (const id of ids) {
      await page.evaluate(id => { if (id === 'hips') openHips(); else if (id === 'posture') openPosture(); else showSubSection(id); window.scrollTo({ top: 0, behavior: 'instant' }); window.scrollTo({ top: 1e6, behavior: 'instant' }); }, id);
      const r = await page.evaluate(id => { var x = document.querySelector('#' + id + ' .section-back-btn'), q = x.getBoundingClientRect(); var n = document.querySelector('.nav-bar').getBoundingClientRect();
        var at = function (px) { return document.elementFromPoint(px, q.top + q.height / 2) === x; };
        return { y: scrollY, gap: Math.round(q.top), tabs: Math.round(innerHeight - n.bottom), h: q.height, l: q.left, r: q.right, hit: at(20) && at(370), bg: getComputedStyle(x).backgroundColor, wide: document.documentElement.scrollWidth }; }, id);
      ok(r.y > 0 && Math.abs(r.gap) <= 1 && r.tabs === 0 && r.h >= 44 && r.hit, id + ': at the bottom of the page the button is at the top, the tabs at the bottom ' + JSON.stringify(r));
      ok(r.l <= 0 && r.r >= 390 && r.wide <= 390 && !/, 0\)$|transparent/.test(r.bg), id + ': a solid full-width bar, no sideways scroll');
      await page.click('#' + id + ' .section-back-btn');
      ok(await page.evaluate(() => document.querySelector('.section.active').id) === (id === 'hips' || id === 'posture' ? 'workouts' : 'more'), id + ': tapping it there goes back');
    }
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t70(b) {
    console.log('t70 pages open at the top; a back button returns to where you were');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 500 });
    const y = () => page.evaluate(() => Math.round(scrollY)), to = (n) => page.evaluate((n) => scrollTo({ top: n, behavior: 'instant' }), n);
    for (const [open, id] of [['openHips()', 'hips'], ['openPosture()', 'posture']]) {
      await to(400); await page.evaluate(open); ok(await y() === 0, id + ' opens at the top ' + await y());
      await to(300); await page.click('#' + id + ' .section-back-btn'); ok(Math.abs(await y() - 400) <= 2, id + ': back to 400 on Workouts ' + await y());
    }
    await page.evaluate(() => showSection('more', document.querySelectorAll('.nav-btn')[3])); ok(await y() === 0, 'a tab opens at the top');
    for (const id of ['plans', 'schedule', 'safety', 'themes', 'syncdata']) {
      await to(120); const was = await y(); await page.evaluate((i) => showSubSection(i), id); ok(was > 0 && await y() === 0, id + ' opens at the top');
      await to(200); await page.evaluate((i) => document.querySelector('#' + i + ' .section-back-btn').click(), id); ok(Math.abs(await y() - was) <= 2, id + ': back to the same place in More ' + await y() + '/' + was);
    }
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t71(b) {
    console.log('t71 sheets: the bar with the close button stays put, and swiping down closes');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 380 });
    const n = await page.evaluate(() => [].map.call(document.querySelectorAll('.info-modal-overlay'), (o) => !!o.querySelector('.info-modal > .info-modal-head .info-modal-title')));
    ok(n.length >= 6 && n.every(Boolean), 'every sheet has the fixed bar ' + n);
    const at = (sel) => page.evaluate((sel) => { var m = document.querySelector(sel + ' .info-modal'), x = m.querySelector('.info-modal-close'); m.scrollTop = 1e6;
      var r = x.getBoundingClientRect(), q = m.getBoundingClientRect(); return { s: m.scrollTop, in: r.top >= q.top && r.bottom <= q.bottom, hit: document.elementFromPoint(r.left + 22, r.top + 22) === x }; }, sel);
    const openers = { '#swapSheet': "openSwapSheet('d1',EXERCISES.d1[0].slot||EXERCISES.d1[0].id,'plan')", '#yAddSheet': "openYAdd()" };
    for (const sel in openers) {
      await page.evaluate(openers[sel]); await page.waitForTimeout(350);
      const r = await at(sel); ok(r.s > 0 && r.in && r.hit, sel + ' scrolled to the bottom: close button in reach ' + JSON.stringify(r));
      await page.click(sel + ' .info-modal-close'); ok(await page.evaluate((s) => !document.querySelector(s).classList.contains('open'), sel), sel + ' closes');
    }
    // swipe: from (selector inside the sheet), distance, scrolled first?
    const swipe = (sheet, from, dy, scrolled) => page.evaluate(async ([sheet, from, dy, scrolled]) => {
      var o = document.querySelector(sheet), m = o.querySelector('.info-modal'), t = o.querySelector(from); m.scrollTop = scrolled || 0;
      var ev = (type, y) => { var h = new Touch({ identifier: 1, target: t, clientX: 100, clientY: y }); t.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [h], changedTouches: [h] })); };
      ev('touchstart', 200); await new Promise((r) => setTimeout(r, 200)); for (var i = 1; i <= 5; i++) ev('touchmove', 200 + dy * i / 5);
      var mid = m.style.transform; ev('touchend', 200 + dy); return { mid, open: o.classList.contains('open'), after: m.style.transform };
    }, [sheet, from, dy, scrolled]);
    const sw = openers['#swapSheet']; await page.evaluate(sw);
    let r = await swipe('#swapSheet', '.info-modal-title', 40); ok(r.mid === 'translateY(40px)' && r.open && r.after === '', 'a small drag follows the finger, then snaps back ' + JSON.stringify(r));
    r = await swipe('#swapSheet', '.swap-list', -150); ok(r.open && r.mid === '', 'swiping up scrolls');
    r = await swipe('#swapSheet', '.swap-list', 150, 60); ok(r.open && r.mid === '', 'down while scrolled just scrolls back up');
    r = await swipe('#swapSheet', '.info-modal-title', 150, 60); ok(!r.open, 'down on the bar closes, scrolled or not');
    await page.evaluate(sw); r = await swipe('#swapSheet', '.swap-list', 150); ok(!r.open && await page.evaluate(() => _swapCtx === null), 'down on the list at the top closes, properly');
    await page.evaluate(openers['#yAddSheet']); r = await swipe('#yAddSheet', '#yAddBody', 150); ok(r.open, 'Add sheet: not from the form');
    r = await swipe('#yAddSheet', '.info-modal-title', 150); ok(!r.open, 'Add sheet: from its bar');
    await page.evaluate(() => { window.__x = 0; askConfirm('T', 'x', 'OK', () => { __x++; }, 'No', () => { __x += 10; }); }); r = await swipe('#askSheet', '.info-modal-title', 150);
    ok(!r.open && await page.evaluate(() => __x) === 0, 'swiping a question away answers nothing');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t72(b) {
    console.log('t72 the exercise strip follows along; a workout left partway can be resumed');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 700 });
    const start = () => page.evaluate(() => { document.querySelector('#d1 .start-session-btn').click(); });
    const st = () => page.evaluate(() => ({ ask: document.getElementById('askSheet').classList.contains('open'), txt: document.getElementById('askText').textContent, live: document.getElementById('sessionModal').classList.contains('open'),
      idx: session.currentExIdx, wu: Object.keys(session.warmupStates).filter((k) => session.warmupStates[k]).length, el: session.startTime ? Math.round((Date.now() - session.startTime) / 1000) : 0 }));
    const reload = async () => { await page.reload(); await page.waitForTimeout(400); await page.evaluate(() => { hideLoginScreen(); initApp(); buildTrackers(); renderDay(); }); };
    await start(); let r = await st(); ok(!r.ask && r.live && r.idx === 0, 'first start: no question');
    const seen = await page.evaluate(() => { var n = document.getElementById('sessionExNav'), out = []; [].forEach.call(n.querySelectorAll('.session-ex-pill'), (p) => { renderSessionNav(+p.getAttribute('data-nav'));
      var a = n.querySelector('.active').getBoundingClientRect(); out.push(a.left >= 0 && a.right <= 390); buildSessionNav(); a = n.querySelector('.active').getBoundingClientRect(); out.push(a.left >= 0 && a.right <= 390); }); return { out, wide: n.scrollWidth }; });
    ok(seen.wide > 390 && seen.out.length > 8 && seen.out.every(Boolean), 'every exercise is in view in the strip when it is current ' + JSON.stringify(seen));
    r = await page.evaluate(() => { var b = document.getElementById('sessionBody'); b.scrollTop = 200; renderSessionNav(1); return b.scrollTop; }); ok(r === 0, 'the next exercise opens at its top');
    // nothing done: no question
    await page.evaluate(() => { startSession('d1'); }); await reload(); await start(); r = await st(); ok(!r.ask && r.live, 'nothing done yet: starts without asking');
    // reload partway
    await page.evaluate(() => { session.warmupStates[0] = true; session.warmupStates[1] = true; session.startTime = Date.now() - 754000; renderSessionNav(2); });
    const idx = (await st()).idx, label = await page.evaluate(() => decodeLabel(session.exercises[session.currentExIdx - 1].label));
    await reload(); await start(); r = await st();
    ok(r.ask && !r.live && r.txt.includes(label) && /13 min in/.test(r.txt), 'after a reload it asks, naming the exercise and time ' + JSON.stringify(r));
    await page.evaluate(() => closeAskSheet()); r = await st(); ok(!r.live && !r.ask, 'tapping outside starts nothing');
    await start(); await page.click('#askCancel'); r = await st(); ok(r.live && r.idx === idx && r.wu === 2 && r.el >= 754 && r.el < 775, 'Resume: same exercise, warm-up ticks and clock ' + JSON.stringify(r));
    // finish early, come back
    await page.evaluate(() => { endSession(); closeSession(); }); await start(); r = await st(); ok(r.ask, 'finished early: asks too');
    await page.click('#askOk'); r = await st(); ok(r.live && r.idx === 0 && r.wu === 0 && r.el < 5, 'Start over: from the warm-up at 0:00 ' + JSON.stringify(r));
    // rules
    r = await page.evaluate(() => { var w = getActiveWeek(), put = (o) => { localStorage.setItem('sessionResume', JSON.stringify(Object.assign({ week: w, day: 'd1', idx: 3, wu: {}, cd: {}, secs: 600, ts: Date.now() }, o))); return resumeFor('d1'); }, m = 60000, o = {};
      o.short = put({ ts: Date.now() - 10 * m }).secs; o.long = put({ ts: Date.now() - 60 * m }).secs; o.stop = put({ ts: Date.now() - 10 * m, stop: true }).secs; o.none = [put({ ts: Date.now() - 13 * 60 * m }), put({ week: w + 1 }), put({ day: 'd3' }), put({ idx: 0 })].every((x) => x === null);
      localStorage.setItem('sessionResume', '{bad'); o.bad = resumeFor('d1'); return o; });
    ok(r.short === 1200 && r.long === 600 && r.stop === 600 && r.none && r.bad === null, 'a short gap counts, a long one, a pause or a finish does not; old, other week or day: no ' + JSON.stringify(r));
    // everything ticked: nothing to resume
    r = await page.evaluate(() => { startSession('d1'); renderSessionNav(1); session.exercises.forEach((ex) => { for (var s = 0; s < 6; s++) saveSet(session.week, 'd1', ex.id, s, '50', true, '10', ''); }); var left = setsLeft(); endSession(); closeSession(); return [left, localStorage.getItem('sessionResume')]; });
    ok(r[0] === 0 && r[1] === null, 'a complete workout leaves nothing to resume ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t73(b) {
    console.log('t73 fields 16px or more, the schedule fits a phone, Nutrition only as a tab');
    const { page, ctx, errs } = await fresh(b);
    for (const w of [390, 320]) {
      await page.setViewportSize({ width: w, height: 800 });
      const r = await page.evaluate(() => { startSession('d1'); renderSessionNav(1); openYAdd(); openHips(); openPosture();
        var bad = []; [].forEach.call(document.querySelectorAll('input:not([type=checkbox]):not([type=color]):not([type=range]):not([type=file]):not([type=radio]),select,textarea'), (x) => { if (parseFloat(getComputedStyle(x).fontSize) < 16) bad.push(x.id || x.className); });
        closeYAdd(); document.getElementById('sessionModal').classList.remove('open'); showSubSection('schedule');
        var box = document.querySelector('.week-overview'), rows = [].map.call(document.querySelectorAll('#scheduleBody tr'), (t) => t.querySelectorAll('.ov-day').length), over = [].filter.call(document.querySelectorAll('#scheduleBody td, #scheduleBody td *'), (t) => t.scrollWidth > t.clientWidth + 1 && getComputedStyle(t).display !== 'inline').length;
        return { bad, side: box.scrollWidth - box.clientWidth, page: document.documentElement.scrollWidth, rows: rows.join(''), over, day: getComputedStyle(document.querySelector('.ov-day'), '::before').content }; });
      ok(!r.bad.length, w + 'px: no field under 16px ' + r.bad.join());
      ok(r.side <= 0 && r.page <= w && !r.over && /^7+$/.test(r.rows) && r.day === '"Mon"', w + 'px: all seven days of every week without sideways scroll ' + JSON.stringify(r));
    }
    const m = await page.evaluate(() => [].map.call(document.querySelectorAll('#more .more-card-title'), (x) => x.textContent));
    ok(m.length > 3 && m.indexOf('Nutrition') < 0, 'no Nutrition card under More ' + m);
    await page.click('.nav-btn[aria-label="Show nutrition section"]'); ok(await page.evaluate(() => document.getElementById('nutrition').classList.contains('active')), 'the Nutrition tab still opens it');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t74(b) {
    console.log('t74 the open workout is published for the widget');
    const { page, ctx, errs } = await fresh(b); await setsStub(page);
    const pub = () => page.evaluate(async () => { await new Promise((r) => setTimeout(r, 30)); return JSON.parse(_cloud.widgetSession || 'null'); });
    ok(await pub() === null, 'nothing published before a workout');
    await page.evaluate(() => { saveSet(1, 'd1', 'x', 0, '', false, '', ''); localStorage.removeItem('wlog:w1:d1:x:s0'); startSession('d1'); });
    let p = await pub(); const shown = await page.evaluate(() => { var out = []; session.exercises.forEach((ex, i) => { if (ssIndexOf(cardExercises(i)[0]) !== i) return; renderSessionNav(i + 1); out.push(cardExercises(i).map((e) => ({ id: e.id, rows: document.querySelectorAll('[id^="srow-' + e.id + '-"]').length }))); }); renderSessionNav(0); return out; });
    ok(p.live === 1 && p.v === 1 && p.at === 0 && p.day === 'd1' && p.week === 1 && JSON.stringify(p.cards.map((c) => c.ex.map((e) => ({ id: e.id, rows: e.sets.length })))) === JSON.stringify(shown), 'cards, supersets and set counts as on screen');
    ok(p.cards.some((c) => c.ex.length === 2 && c.ex[0].tag === 'A' && c.ex[1].tag === 'B') && p.cards.every((c) => c.rest > 0 && c.ex.every((e) => e.sets.every((s) => /^\d+$/.test(s.r)) && !/[&<]/.test(e.label))) && p.cards[p.cards.length - 1].trans === 0 && p.cards[0].trans > 0, 'tags, rests, reps for every set, plain names');
    ok(p.cards.every((c) => c.swap === (c.ex.length === 2 ? 30 : undefined)), 'the changeover is published on supersets only');
    ok(p.cards.some((c) => c.ex.some((e) => e.hold && !e.sets[0].w)), 'holds are marked');
    // typing a weight and ticking: carried to the later sets, and the rest is there
    await page.evaluate(() => { renderSessionNav(1); }); const ex = p.cards[0].ex[0].id;
    await page.fill('#sinp-' + ex + '-0', '95'); await page.fill('#sreps-' + ex + '-0', '7'); await page.click('#sdone-' + ex + '-0'); p = await pub();
    const typed = await page.evaluate((id) => document.getElementById('sinp-' + id + '-1').value + 'x' + document.getElementById('sreps-' + id + '-1').value, ex);
    ok(p.cards[0].ex[0].sets[1].w === '95' && p.cards[0].ex[0].sets[1].w === typed.split('x')[0] && p.restEnd > Date.now() - 1000 && p.restTotal === p.cards[0].rest, 'next set carries the weight, rest published ' + typed);
    await page.evaluate(() => skipRest()); p = await pub(); ok(p.restEnd === 0, 'skipping the rest clears it');
    const n = p.cards[0].ex[0].sets.length; await page.evaluate(() => { skipLastSet(); renderSessionNav(3); }); p = await pub(); ok(p.cards[0].ex[0].sets.length === n - 1 && p.at > 0, 'a skipped set and the open exercise follow');
    await page.evaluate(() => endSession()); p = await pub(); ok(p.live === 0 && !p.cards.length, 'finished: not live');
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t75(b) {
    console.log('t75 sets logged in the widget are taken over on return');
    const { page, ctx, errs } = await fresh(b); await setsStub(page);
    // what the widget's function writes: set rows, and its rest and place
    const widget = (sets, rest) => page.evaluate(({ sets, rest }) => { var t = Date.now() + 5; sets.forEach((x) => { _sets['1:d1:' + x[0] + ':' + x[1]] = { week: 1, day: 'd1', exercise_id: x[0], set_index: x[1], weight: '80', reps: '9', done: true, rpe: '', ts: t }; }); _cloud.widgetRest = JSON.stringify(Object.assign({ id: session.wid, ts: t, restTotal: 90 }, rest, { restEnd: rest.left ? Date.now() + rest.left * 1000 : 0 })); }, { sets, rest });
    const back = async () => { await page.waitForTimeout(10); await page.evaluate(async () => { document.dispatchEvent(new Event('visibilitychange')); await new Promise((r) => setTimeout(r, 40)); }); };
    const st = () => page.evaluate(() => ({ idx: session.currentExIdx, rest: session.restRemaining, done: document.querySelectorAll('#sessionBody .session-set-row.done-row').length, zone: !!document.getElementById('sessionRestCount') }));
    await page.evaluate(() => { startSession('d1'); }); const id = await page.evaluate(() => session.exercises[0].id), n = await page.evaluate(() => setsFor(session.exercises[0], 1));
    await widget([[id, 0]], { card: 0, left: 70 }); await back(); let r = await st();
    ok(r.idx === 1 && r.done === 1 && r.rest > 60 && r.rest <= 70 && r.zone, 'from the warm-up to the exercise you are on, set ticked, rest running ' + JSON.stringify(r));
    ok(await page.evaluate((id) => loadSet(1, 'd1', id, 0).reps, id) === '9', 'stored as logged');
    await widget([...Array(n).keys()].map((s) => [id, s]), { card: 0, left: 0 }); await back(); r = await st(); ok(r.idx === 2 && r.rest === 0, 'exercise finished in the widget: opens the next one ' + JSON.stringify(r));
    // newest wins
    await page.evaluate((id) => { saveSet(1, 'd1', id, 0, '100', true, '5', ''); _sets['1:d1:' + id + ':0'] = Object.assign({}, _sets['1:d1:' + id + ':0'], { weight: '80', ts: Date.now() - 60000 }); }, id); await back();
    ok(await page.evaluate((id) => loadSet(1, 'd1', id, 0).weight, id) === '100', 'an older widget set does not overwrite');
    await page.evaluate(() => { renderSessionNav(4); }); await back(); r = await st(); ok(r.idx === await page.evaluate(() => { renderSessionNav(4); return session.currentExIdx; }), 'moved on in FORGE since: it stays there');
    await page.evaluate(() => { _down = true; }); await back(); ok((await st()).idx > 0, 'no signal: nothing changes');
    // resume keeps the same workout for the widget
    r = await page.evaluate(() => { _down = false; var wid = session.wid; saveSessState(); var s = resumeFor('d1'); session.wid = 0; startSession('d1', s); return [wid, session.wid]; }); ok(r[0] === r[1], 'Resume after a reload goes on with the same workout');
    r = await page.evaluate(() => { var wid = session.wid; endSession(); closeSession(); var s = resumeFor('d1'); startSession('d1', s); return [wid, session.wid, undoFor(1, 'd1').from]; }); ok(r[0] !== r[1] && r[1] === r[2], 'after Finish it is a new one, so Discard cannot take the finished part');
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t76(b) {
    console.log('t76 Discard workout');
    const { page, ctx, errs } = await fresh(b); await page.setViewportSize({ width: 390, height: 800 }); await setsStub(page);
    const snap = () => page.evaluate(async () => { await new Promise((r) => setTimeout(r, 60)); var l = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (!/^(sessionUndo|sessionResume|discardTodo|creditTodo)$/.test(k)) l[k] = localStorage.getItem(k); } var c = Object.assign({}, _cloud); delete c.widgetSession; delete c.widgetRest;
      var o = (x) => JSON.stringify(Object.keys(x).sort().map((k) => [k, x[k]])); return { l: o(l), c: o(c), s: o(_sets) }; });
    // a real earlier set on this day, a real one last week, and hips partly done
    await page.evaluate(() => { var id = exercisesForWeek(1).d1[0].id; saveSet(1, 'd1', id, 0, '70', true, '8', '7'); saveSet(1, 'd3', 'pullups', 0, '', true, '6', ''); setWorkoutLength(1, 'd1', 'medium'); routineWrite('hips', hipDateStr(), (st) => { st.d[0] = true; }); });
    await page.waitForTimeout(20); const before = await snap();
    const mess = () => page.evaluate(async () => { startSession('d1'); var ex = session.exercises, w = session.week; await new Promise((r) => setTimeout(r, 15));
      saveSet(w, 'd1', ex[0].id, 0, '999', true, '1', ''); saveSet(w, 'd1', ex[1].id, 0, '888', true, '1', ''); setWorkoutLength(w, 'd1', 'full'); renderSessionNav(1); skipLastSet();
      var alt = null, slot = null; planRows(planForWeek(w), (d, r) => { if (!alt && d.id === 'd1' && r.alts) { var a = swapAltsFor(r, w, 'd1')[0]; if (a) { alt = a.ex; slot = r.ex; } } }); setSlotSwap(w, 'd1', slot, alt);
      markDone = routineWrite('hips', hipDateStr(), (st) => { st.w = 1; }); creditHipsFromWorkout();
      _sets['1:d1:' + ex[2].id + ':0'] = { week: 1, day: 'd1', exercise_id: ex[2].id, set_index: 0, weight: '1', reps: '1', done: true, rpe: '', ts: Date.now() }; }); // logged in the widget, never seen here
    await mess(); ok((await snap()).l !== before.l, 'the test workout changed things');
    await page.click('#sessionModal .session-end-btn'); ok(await page.isVisible('#finishDiscard'), 'Discard on the finish sheet');
    await page.click('#finishDiscard'); ok(/2 sets you logged will be removed/.test(await page.textContent('#askText')), 'says what goes: ' + await page.textContent('#askText'));
    await page.click('#askCancel'); ok(await page.evaluate(() => session.live && document.getElementById('sessionModal').classList.contains('open')), 'Keep it: still in the workout');
    await page.click('#sessionModal .session-end-btn'); await page.click('#finishDiscard'); await page.click('#askOk'); let a = await snap();
    ok(a.l === before.l, 'this phone is back as before ' + (a.l === before.l ? '' : a.l + '\n' + before.l)); ok(a.s === before.s, 'cloud sets too, with the widget\'s ' + (a.s === before.s ? '' : a.s + '\n' + before.s)); ok(a.c === before.c, 'cloud settings too ' + (a.c === before.c ? '' : a.c + '\n' + before.c));
    let r = await page.evaluate(() => ({ open: document.getElementById('sessionModal').classList.contains('open'), live: JSON.parse(_cloud.widgetSession).live, left: ['sessionUndo', 'sessionResume', 'discardTodo'].filter((k) => localStorage.getItem(k)) })); ok(!r.open && r.live === 0 && !r.left.length, 'closed, widget told, nothing left over ' + JSON.stringify(r));
    // from the summary, with no signal: the cloud half waits and does not touch what is logged later
    await mess(); await page.evaluate(() => { _down = true; endSession(); }); await page.click('#summaryDiscard'); await page.click('#askOk'); a = await snap(); ok(a.l === before.l && a.s !== before.s, 'from the summary, offline: the phone is right at once');
    await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 10)); _down = false; session.wid = null; _wpWant = false; saveSet(1, 'd1', 'later', 0, '5', true, '5', ''); await new Promise((r) => pullFromSupabase(r)); }); a = await snap();
    ok(await page.evaluate(() => !localStorage.getItem('discardTodo') && loadSet(1, 'd1', 'later', 0).done && !!_sets['1:d1:later:0']), 'a set logged after the discard stays');
    ok(await page.evaluate(() => JSON.parse(_cloud.widgetSession).live === 0), 'and the widget hears that it is closed');
    ok(!/999|888/.test(a.s + a.l) && JSON.parse(a.s).length === JSON.parse(before.s).length + 1, 'back online: the next start finishes the job before it reads the cloud');
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t77(b) {
    console.log('t77 FORGE reloaded at the warm-up while sets were logged in the widget');
    const { page, ctx, errs } = await fresh(b); await setsStub(page); await page.setViewportSize({ width: 390, height: 800 });
    const start = () => page.evaluate(() => { document.querySelector('#d1 .start-session-btn').click(); });
    const st = () => page.evaluate(() => ({ ask: document.getElementById('askSheet').classList.contains('open'), wid: session.wid, idx: session.currentExIdx }));
    await start(); const wid = (await st()).wid; await page.waitForTimeout(10);
    ok(await page.evaluate(() => { saveSessState(); return resumeFor('d1') === null; }), 'nothing logged: no question');
    await page.evaluate(async () => { var id = session.exercises[0].id, t = Date.now(); _sets['1:d1:' + id + ':0'] = { week: 1, day: 'd1', exercise_id: id, set_index: 0, weight: '80', reps: '9', done: true, rpe: '', ts: t };
      _cloud.widgetRest = JSON.stringify({ id: session.wid, card: 0, restEnd: t + 70000, restTotal: 90, ts: t, last: { ex: id, s: 0 } });
      saveSessState(); session.live = false; document.getElementById('sessionModal').classList.remove('open'); session.wid = 0; await new Promise((r) => pullFromSupabase(r)); }); // as after a reload
    await start(); ok((await st()).ask, 'a set logged in the widget: Start asks to resume'); await page.click('#askCancel'); await page.waitForTimeout(60);
    let r = await st(); ok(r.wid === wid && r.idx === 1, 'Resume: the same workout, at the exercise you are on ' + JSON.stringify(r));
    await page.evaluate(() => { requestFinish(); }); await page.click('#finishDiscard'); await page.click('#askOk'); await page.waitForTimeout(60);
    ok(await page.evaluate(() => !Object.keys(_sets).length && !Object.keys(localStorage).some((k) => k.indexOf('wlog:') === 0 && JSON.parse(localStorage.getItem(k)).done)), 'and Discard removes the widget\'s sets');
    await page.evaluate(() => { startSession('d1'); saveSet(1, 'd1', session.exercises[0].id, 0, '5', true, '5', ''); endSession(); });
    ok(await page.evaluate(() => resumeFor('d1') === null), 'finished from the warm-up: no question');
    await page.waitForTimeout(600); // the workout slides in
    ok(await page.evaluate(() => { var a = document.getElementById('summaryDiscard').getBoundingClientRect(); return a.bottom < innerHeight && a.top > document.querySelector('.summary-stats').getBoundingClientRect().bottom; }), 'Discard on the summary shows without scrolling');
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t78(b) {
    console.log('t78 an old copy says there is a new version');
    const http = require('http'), fs = require('fs'), root = path.resolve(__dirname, '..'), now = fs.readFileSync(root + '/index.html', 'utf8'); let html = now;
    const srv = http.createServer((q, s) => { const f = q.url.split('?')[0]; if (f === '/') { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(html); } else if (f === '/sw.js') { s.setHeader('content-type', 'text/javascript'); s.end(fs.readFileSync(root + f)); } else { s.statusCode = 404; s.end(); } });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 } }), page = await ctx.newPage(); await ctx.route(/jsdelivr|cdnjs|googleapis/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
    try {
      await page.goto('http://127.0.0.1:' + srv.address().port + '/'); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(400); const shown = () => page.locator('#newVersion').count();
      ok(await shown() === 0, 'up to date: no note');
      const check = async () => { await page.evaluate(() => checkVersion(true)); await page.waitForTimeout(500); };
      html = 'sign in to the gym Wi-Fi'; await check(); ok(await shown() === 0, 'another page in its place (gym Wi-Fi sign-in): no note');
      html = now.replace('var SUPA_URL=', 'var _newer=1;var SUPA_URL='); await check(); ok(await shown() === 1, 'a new version: the note'); await check(); ok(await shown() === 1, 'only once');
      ok(await page.evaluate(() => { hideLoginScreen(); var r = document.getElementById('newVersion').getBoundingClientRect(); return r.left >= 0 && r.right <= 390 && r.bottom <= 800 && r.height >= 44 && document.elementFromPoint(195, r.top + 5).id === 'newVersion'; }), 'on screen and big enough to tap');
      await Promise.all([page.waitForNavigation(), page.click('#newVersion')]); await page.waitForTimeout(500); ok(await page.evaluate(() => window._newer === 1) && await shown() === 0, 'a tap loads it, and the note is gone');
    } finally { await ctx.close(); srv.close(); }
  },
  async t79(b) {
    console.log('t79 the body map: front and back, a tap on a muscle lists its stretches, timers, nothing logged');
    const { page, ctx, errs } = await fresh(b); await page.setViewportSize({ width: 390, height: 844 });
    const r = await page.evaluate(() => {
      var keys = function () { return Object.keys(localStorage).sort().join(); }, before = keys(), o = { bad: [] };
      showSection('more', document.querySelectorAll('.nav-btn')[3]); showSubSection('bodymap');
      o.open = document.getElementById('bodymap').classList.contains('active');
      BM_MUSCLES.forEach(function (m) { m[2].split('').forEach(function (v) { if (!BM_PATHS[v][m[0]]) o.bad.push('no shape ' + v + ' ' + m[0]); }); m[3].forEach(function (id) { if (!BM_STRETCHES[id]) o.bad.push('no stretch ' + id); }); });
      ['f', 'b'].forEach(function (v) { Object.keys(BM_PATHS[v]).forEach(function (id) { if (!bmMuscle(id) || bmMuscle(id)[2].indexOf(v) < 0) o.bad.push('stray ' + v + ' ' + id); }); });
      var fig = document.querySelector('#bmFigure svg').getBoundingClientRect(); o.fits = fig.height <= 844 && fig.right <= 390;
      document.querySelector('#bmFigure .bm-m[data-m="quads"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      o.quads = [].map.call(document.querySelectorAll('#bmResult .wu-name'), function (e) { return e.textContent; }).join();
      o.lit = document.querySelectorAll('#bmFigure .bm-m.on').length;
      setBodyView('b'); o.cleared = document.getElementById('bmResult').innerHTML === '' && !document.querySelector('#bmFigure [data-m="quads"]');
      document.querySelector('#bmChips [data-m="glutes"]').click();
      o.glutes = document.querySelectorAll('#bmResult .wu-row').length;
      startBodyTimer('figure-4'); o.phases = phaseTimer.phases.filter(function (p) { return !p.sw; }).length; o.btn = document.querySelector('[data-timer-key="bm-figure-4"] .pt-btn').textContent; stopPhaseTimer();
      o.one = bmPhases(bmStretch('childs-pose')).length;
      o.same = before === keys();
      return o;
    });
    ok(r.open && r.bad.length === 0, 'opens; every muscle has a shape and stretches ' + r.bad.join());
    ok(r.fits, 'the whole figure fits a phone screen');
    ok(r.quads === 'Couch Stretch,Side-Lying Quad Stretch' && r.lit === 2, 'a tap on the quads lights both legs and lists the stretches ' + r.quads);
    ok(r.cleared && r.glutes === 3, 'the back view drops the front pick and the buttons work too');
    ok(r.phases === 2 && r.btn === 'Stop' && r.one === 1, 'a timer runs both sides, or one hold');
    const v = await page.evaluate(() => {
      var bad = [], seen = {};
      BM_MUSCLES.forEach(function (m) { bmView = m[2].charAt(0); bmPick = m[0]; renderBodyMap();
        [].forEach.call(document.querySelectorAll('#bmResult .hip-info'), function (x, i) { var a = bmStretch(m[3][i]), want = a.name, t;
          document.getElementById('exInfoOverlay').classList.remove('open'); x.click(); seen[want] = 1;
          t = document.getElementById('exInfoBody');
          if (!document.getElementById('exInfoOverlay').classList.contains('open') || document.getElementById('exInfoTitle').textContent !== want) bad.push(want);
          if (t.querySelectorAll('li').length < 4 || t.textContent.indexOf('Coaching Notes') < 0 || t.textContent.indexOf('Easier:') < 0 || t.textContent.indexOf('Extra ') >= 0 || !t.querySelector('#exVideoBlock')) bad.push('explanation: ' + want); }); });
      document.getElementById('exInfoOverlay').classList.remove('open'); return { bad: bad, n: Object.keys(seen).length, all: Object.keys(BM_STRETCHES).length };
    });
    ok(v.bad.length === 0 && v.n === v.all, 'every stretch opens its explanation, with the video slot, names with an apostrophe too ' + v.bad.join());
    const w = await page.evaluate(() => {
      var on = function () { return !!phaseTimer; }, o = {};
      setBodyView('b'); pickMuscle('glutes'); startBodyTimer('figure-4'); renderBodyMap(); o.kept = on(); pickMuscle('calves'); o.other = on();
      startBodyTimer('calf-bent'); setBodyView('f'); o.view = on();
      pickMuscle('quads'); startBodyTimer('side-quad'); showSubSection(null); o.left = on(); return o;
    });
    await page.evaluate(() => { showSubSection('bodymap'); setBodyView('f'); });
    const near = await page.evaluate(() => { var q = document.querySelector('#bmFigure .bm-m[data-m="neck"]').getBoundingClientRect(); return { x: q.left - 5, y: q.top + q.height / 2 }; });
    await page.mouse.click(near.x, near.y); await page.waitForTimeout(900);
    const s = await page.evaluate(() => { var c = document.getElementById('bmChips').getBoundingClientRect(), t = document.querySelector('#bmResult .wu-row').getBoundingClientRect(), k = document.querySelector('#bodymap .section-back-btn').getBoundingClientRect();
      return { pick: bmPick, chips: c.top >= k.bottom - 1, row: t.bottom <= innerHeight }; });
    ok(s.pick === 'neck' && s.chips && s.row, 'a tap just beside the neck counts, and the muscle names stay in view above its stretches ' + JSON.stringify(s));
    ok(w.kept && !w.other && !w.view && !w.left, 'a timer stops when its stretch leaves the screen ' + JSON.stringify(w));
    ok(r.same && errs.length === 0, 'nothing stored, no errors ' + errs.join('|'));
    await ctx.close();
  },
  async t80(b) {
    console.log('t80 design review: tap sizes in the day view, Log and Plans; readable themes; chart colors');
    const { page, ctx, errs } = await fresh(b, [['recoveryMode', '']]); await page.setViewportSize({ width: 390, height: 844 });
    const small = () => page.evaluate(() => [].filter.call(document.querySelectorAll('.section.active button,.section.active input:not([type=checkbox]),.section.active select,.section.active .log-expand-btn'), function (e) { var r = e.getBoundingClientRect(); return e.getClientRects().length && r.width && (r.width < 43.5 || r.height < 43.5); }).map(function (e) { var r = e.getBoundingClientRect(); return e.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); }).filter(function (x, i, a) { return a.indexOf(x) === i; }));
    await page.evaluate(() => { saveSet(1, 'd1', 'incline-press', 0, '40', true, '10', ''); document.querySelectorAll('.day-panel.active .block-body').forEach(function (x) { x.style.display = 'block'; }); });
    let s = await small(); ok(s.length === 0, 'an open day: every control at least 44 px ' + s.join());
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'and nothing scrolls sideways');
    await page.evaluate(() => { showSection('progress', document.querySelectorAll('.nav-btn')[2]); showProgTab('rawlog', document.querySelector('#progress [onclick*="rawlog"]')); renderLogHistory(); });
    s = await small(); ok(s.length === 0, 'the Log ' + s.join());
    for (const id of ['plans', 'themes']) { await page.evaluate((i) => showSubSection(i), id); s = await small(); ok(s.length === 0, id + ' ' + s.join()); }
    const t = await page.evaluate(() => {
      var lum = function (c) { var a = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }, rat = function (a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }, bad = [];
      var val = function (n) { return hexToRgb(cssVar(n)); };
      Object.keys(THEMES).forEach(function (id) { applyTheme(id);
        if (rat(val('--text2'), val('--card')) < 4.5 || rat(val('--text2'), val('--bg3')) < 4.5) bad.push(id + ' grey');
        if (rat(cssVar('--on-accent') === '#fff' ? [255, 255, 255] : val('--on-accent'), val('--accent')) < 3.5) bad.push(id + ' button'); });
      applyCustomColor('accent', '#ffee00'); var custom = cssVar('--on-accent'); applyTheme('default'); return { bad: bad, custom: custom, def: cssVar('--on-accent') };
    });
    ok(t.bad.length === 0, 'every theme: grey text 4.5:1, button text 3.5:1 ' + t.bad.join());
    ok(t.custom === '#0a0a0b' && t.def === '#fff', 'a light accent of your own gets dark button text; Default stays white');
    ok(await page.evaluate(() => { window.Chart = function (c, o) { window._o = o; this.destroy = function () { }; }; renderVolume(); return _o.options.scales.y.ticks.color === cssVar('--text2') && /^#/.test(cssVar('--text2')); }), 'chart numbers get a real color');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t81(b) {
    console.log('t81 design review: Recovery Mode asks before ending, and stage 1 offers the protocol instead of Start');
    const { page, ctx, errs } = await fresh(b);
    const st = () => page.evaluate(() => { var p = document.getElementById('d1'); return { start: !!p.querySelector('.start-session-btn'), rec: !!p.querySelector('.recovery-start-btn'), on: !!localStorage.getItem('recoveryMode') }; });
    let r = await st(); ok(r.start && !r.rec, 'normally: Start');
    await page.evaluate(() => { activateRecoveryMode(); showSection('workouts', document.querySelectorAll('.nav-btn')[0]); showDay('d1', document.querySelector('.week-tab[data-day="d1"]')); });
    r = await st(); ok(!r.start && r.rec, 'stage 1: the protocol, not Start');
    await page.click('#d1 .train-anyway-btn'); ok(await page.evaluate(() => document.getElementById('sessionModal').classList.contains('open')), 'Train anyway still starts the workout'); await page.evaluate(() => closeSession());
    await page.evaluate(() => saveCheckin('better'));
    await page.click('.recovery-mode-deactivate-btn'); ok((await st()).on && await page.evaluate(() => document.getElementById('askSheet').classList.contains('open')), 'End asks first');
    await page.click('#askCancel'); ok((await st()).on && await page.evaluate(() => rmLoad().checkins.length === 1), 'Keep it: check-ins kept');
    await page.evaluate(() => setRmStage(1)); r = await st(); ok(r.start && !r.rec, 'stage 2: Start is back');
    await page.evaluate(() => setRmStage(0)); await page.click('.recovery-mode-deactivate-btn'); await page.click('#askOk'); r = await st(); ok(!r.on && r.start, 'End it: off, and Start is back');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t82(b) {
    console.log('t82 design review: rest days, early finish, weekly volume, exercise names, reference pages');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    const r = await page.evaluate(() => {
      var o = {}, tab = function (d) { return document.querySelector('.week-tab[data-day="' + d + '"]').classList.contains('done'); };
      updateDayPillStates(); o.rest0 = tab('d2'); toggleRestDayComplete('d2'); o.rest1 = tab('d2');
      ['d1', 'd3', 'd5'].forEach(function (d) { localStorage.setItem(setupKey(1, d), 'gym'); localStorage.setItem(setupKey(2, d), 'gym'); }); _exCache = {};
      var fill = function (w, d, lb) { exercisesForWeek(w)[d].forEach(function (e) { for (var s = 0; s < setsFor(e, w); s++) saveSet(w, d, e.id, s, String(lb), true, '10', ''); }); };
      fill(1, 'd1', 50); fill(1, 'd3', 50); fill(1, 'd5', 50); var sel = document.getElementById('activeWeekSelect'); sel.value = '2'; onWeekChange();
      renderVolume(); o.none = document.getElementById('vol-delta').textContent;
      fill(2, 'd1', 55); renderVolume(); o.up = document.getElementById('vol-delta').textContent;
      o.rdl = decodeLabel(exLabelFor('rdl')); o.pr = decodeLabel(getAllPRs()['rdl'].label);
      localStorage.setItem(setupKey(2, 'd3'), 'home'); _exCache = {}; fill(2, 'd3', 40); o.home = decodeLabel(exLabelFor('rdl'));
      startSession('d5'); var e0 = session.exercises[0].id; saveSet(2, 'd5', e0, 0, '20', true, '10', ''); endSession();
      o.sum = document.querySelector('.summary-title').textContent; o.ex = document.querySelectorAll('.summary-stat-val')[2].textContent; closeSession();
      var seen = function (id) { return [].filter.call(document.querySelectorAll('#' + id + ' li,#' + id + ' .check-item'), function (x) { return x.style.display !== 'none'; }).map(function (x) { return x.textContent; }).join('|'); };
      o.text = seen('safety') + seen('summary') + seen('checklist'); return o;
    });
    ok(!r.rest0 && r.rest1, 'a rest day turns green only once it is marked done');
    ok(/Finish a workout/.test(r.none), 'a new week: no drop shown ' + r.none);
    ok(/^↑ \+[\d,]+ lbs vs the same workout last week$/.test(r.up), 'after one workout: compared with that same one ' + r.up);
    ok(r.rdl === 'Romanian Deadlift' && r.pr === 'Romanian Deadlift' && r.home === 'Light DB RDL', 'history and PRs use the name you trained under ' + [r.rdl, r.pr, r.home]);
    ok(/^Workout saved1 of \d+ sets done$/.test(r.sum) && r.ex === '1', 'finishing early says so ' + r.sum + ' / ' + r.ex);
    ok(!/Upper A|Lower A|treadmill finisher|20–30 lbs\)|upper day/i.test(r.text) && /normal progression from week 4/.test(r.text), 'the reference pages match the Full Body plan');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t83(b) {
    console.log('t83 design review: Start is in view on Workouts, with the daily cards under it on whichever day is open');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { renderHipsCard(); renderPostureCard(); });
    const look = () => page.evaluate(() => {
      var p = document.querySelector('.day-panel.active'), y = function (n) { return n ? Math.round(n.getBoundingClientRect().top + scrollY) : -1; }, tabs = [].slice.call(document.querySelectorAll('.week-tab'));
      return { id: p.id, start: y(p.querySelector('.start-session-btn, .rdc-btn')), strip: y(document.getElementById('todayStrip')), posture: y(document.getElementById('postureCard')), list: y(p.querySelector('.day-h-list')), inside: p.contains(document.getElementById('dailyCards')), n: document.querySelectorAll('#dailyCards').length,
        head: p.querySelector('.day-h').textContent, rows: tabs.map(function (t) { return t.offsetTop; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).length, tabs: tabs.map(function (t) { return t.querySelector('.week-tab-name').firstChild.textContent; }).join(), over: document.documentElement.scrollWidth - innerWidth }; });
    let r = await look();
    ok(r.start > 0 && r.start < 700, 'Start is visible without scrolling ' + r.start);
    ok(r.start < r.strip && r.strip < r.posture && r.posture < r.list, 'Start, Today, daily cards, then what the day holds ' + JSON.stringify(r));
    ok(r.rows === 1 && r.tabs === 'A,Walk,B,Walk,C,Extra,Rest' && r.head === 'Full Body A' && r.over <= 0, 'seven days in one row ' + r.tabs);
    await page.click('.week-tab[data-day="d2"]'); r = await look();
    ok(r.id === 'd2' && r.inside && r.n === 1 && r.start < r.strip && r.head === 'Recovery', 'a walk day: same order, cards moved with it');
    await page.click('.week-tab[data-day="d3"]');
    const s = await page.evaluate(() => { var o = [], d = function () { var x = document.querySelectorAll('#d3 .seg-desc'); return x[0].textContent + '|' + x[1].textContent; }; o.push(d()); document.querySelectorAll('#d3 .setup-opt')[0].click(); document.querySelector('#d3 [data-length="full"]').click(); o.push(d()); return o; });
    r = await look(); ok(s[0] !== s[1] && /Dumbbells.*\|Every set/.test(s[1]) && r.inside && r.n === 1, 'picking redraws the day, its one description line, and keeps the cards ' + s[1]);
    await page.evaluate(() => { localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'forge-ul', start: 1 }])); setActiveWeek(1); renderDay(); }); await page.click('.week-tab[data-day="d1"]'); r = await look();
    ok(r.tabs === 'Up A,Low A,Rest,Up B,Low B,Extra,Rest' && r.inside && r.n === 1 && r.head === 'Upper A', 'the old plan too ' + r.tabs);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t84(b) {
    console.log('t84 design review: the rest bar stays at the bottom of the workout screen');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { startSession('d1'); renderSessionNav(2); }); await page.waitForTimeout(400);
    await page.click('#sdone-incline-press-0'); await page.click('#sdone-chest-row-0');
    const st = () => page.evaluate(() => { var z = document.getElementById('sessionRestStrip'); if (!z) return null; var c = z.getBoundingClientRect(), k = z.querySelector('.session-rest-skip'), n = document.querySelector('.session-set-row.next-row'), body = document.getElementById('sessionBody').getBoundingClientRect(); return { bottom: c.bottom, skipH: k.getBoundingClientRect().height, skip: k.textContent, clear: body.bottom <= c.top + 1, next: !n || n.getBoundingClientRect().bottom <= c.top, text: z.querySelector('.session-rest-text').textContent }; });
    let r = await st();
    ok(r && r.bottom === 844 && r.skipH >= 44 && r.clear, 'at the bottom edge, covering nothing ' + JSON.stringify(r));
    ok(r.next && /Round 2/.test(r.text), 'the next set is in view above it');
    await page.evaluate(() => { document.getElementById('sessionBody').scrollTop = 0; }); r = await st(); ok(r.bottom === 844, 'stays put when scrolled');
    await page.evaluate(() => renderSessionNav(0)); r = await st(); ok(r && r.bottom === 844, 'still there on another card');
    await page.evaluate(() => { session.restEnd = Date.now() - 1; _tickRest(); }); r = await st(); ok(r.skip === 'Close' && /Rest is over/.test(r.text), 'at zero it says so, and the button closes it');
    await page.click('.session-rest-skip'); ok(await st() === null, 'closed');
    await page.evaluate(() => { startSessionRest(60); endSession(); }); ok(await st() === null, 'gone on the summary');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t85(b) {
    console.log('t85 design review: exercise instructions use the full width, left-aligned');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    const rows = (sel, cue) => page.evaluate(a => [].slice.call(document.querySelectorAll(a[0])).filter(function (x) { return x.getClientRects().length; }).map(function (x) { var q = x.querySelector(a[1]).getBoundingClientRect(), r = x.getBoundingClientRect(), n = x.querySelector('.wu-name, .summary-cooldown-name').getBoundingClientRect(), t = x.querySelector('.wu-timer-btn'); return Math.abs(q.right - r.right) < 2 && Math.abs(q.left - n.left) < 2 && getComputedStyle(x.querySelector(a[1])).textAlign !== 'right' && (!t || t.getBoundingClientRect().bottom <= q.top + 1); }), [sel, cue]);
    await page.evaluate(() => startSession('d1')); let r = await rows('#sessionBody .wu-row', '.wu-cue'); ok(r.length > 3 && r.every(Boolean), 'warm-up ' + r);
    await page.evaluate(() => { endSession(); }); r = await rows('.summary-cooldown-row', '.summary-cooldown-cue'); ok(r.length >= 2 && r.every(Boolean), 'cool-down ' + r);
    await page.evaluate(() => { closeSession(); showSection('workouts', document.querySelectorAll('.nav-btn')[0]); openHips(); }); r = await rows('#hipsList .wu-row', '.wu-cue'); ok(r.length === 9 && r.every(Boolean), 'Daily Hips ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t86(b) {
    console.log('t86 taste changes: tabs at the bottom, empty circles, two cards wide, a short PR list');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    let r = await page.evaluate(() => { var n = document.querySelector('.nav-bar').getBoundingClientRect(), t = [].map.call(document.querySelectorAll('.nav-btn'), function (x) { var q = x.getBoundingClientRect(); return [q.width, q.height]; }); window.scrollTo({ top: 1e6, behavior: 'instant' }); var p = document.querySelector('.day-panel.active').getBoundingClientRect(); return { bottom: n.bottom, wide: n.width, t: t, clear: p.bottom <= n.top }; });
    ok(r.bottom === 844 && r.wide === 390 && r.t.every(x => x[0] > 90 && x[1] >= 48), 'four full-width tabs at the bottom ' + JSON.stringify(r));
    ok(r.clear, 'the end of the page scrolls clear of the tabs');
    const tick = sel => page.evaluate(q => getComputedStyle(document.querySelector(q)).color, sel);
    await page.evaluate(() => { startSession('d1'); renderSessionNav(1); }); await page.waitForTimeout(500);
    ok(await tick('.session-done-btn') === 'rgba(0, 0, 0, 0)', 'an undone set is an empty circle');
    await page.click('#sdone-goblet-squat-0'); await page.waitForTimeout(300); ok(await tick('#sdone-goblet-squat-0') !== 'rgba(0, 0, 0, 0)', 'a done one shows the tick');
    await page.click('#sdone-goblet-squat-0'); await page.waitForTimeout(300); ok(await tick('#sdone-goblet-squat-0') === 'rgba(0, 0, 0, 0)', 'and unticking empties it again');
    await page.evaluate(() => renderSessionNav(0)); ok(await tick('.wu-check') === 'rgba(0, 0, 0, 0)' && await page.evaluate(() => [].every.call(document.querySelectorAll('#sessionBody .wu-check'), function (x) { return x.getAttribute('aria-label'); })), 'warm-up too, each with a spoken name');
    r = await page.evaluate(() => { closeSession(); showSection('more', document.querySelectorAll('.nav-btn')[3]); var c = document.querySelectorAll('.more-card'); return { row: c[0].offsetTop === c[1].offsetTop && c[2].offsetTop > c[0].offsetTop, h: document.querySelector('.more-grid').offsetHeight, over: document.documentElement.scrollWidth }; });
    ok(r.row && r.h < 900 && r.over <= 390, 'More is two cards wide ' + JSON.stringify(r));
    r = await page.evaluate(() => { [1, 2].forEach(function (w) { ['d1', 'd3', 'd5'].forEach(function (d) { if (w === 2 && d !== 'd3') return; exercisesForWeek(w)[d].forEach(function (e, i) { saveSet(w, d, e.id, 0, String(20 + w * 5 + i), true, '10', ''); }); }); }); setActiveWeek(2);
      showSection('progress', document.querySelectorAll('.nav-btn')[2]); showProgTab('prs', document.querySelector('#progress [onclick*="prs"]')); renderPRs(); var rows = document.querySelectorAll('.pr-row'); return { n: rows.length, first: rows[0].textContent, all: Object.keys(getAllPRs()).length, more: document.querySelector('.pr-more').textContent }; });
    ok(r.n === 8 && /Week 2.*New/.test(r.first) && r.all > 8 && r.more === 'Show all ' + r.all, 'the newest 8 first ' + JSON.stringify(r));
    await page.click('.pr-more');
    r = await page.evaluate(() => ({ n: document.querySelectorAll('.pr-row').length, all: Object.keys(getAllPRs()).length, heads: [].map.call(document.querySelectorAll('h3.pr-h'), function (x) { return x.textContent; }), sum: [].reduce.call(document.querySelectorAll('h3.pr-h span'), function (a, x) { return a + Number(x.textContent); }, 0) }));
    ok(r.n === r.all && r.sum === r.all && r.heads.length > 4 && /^Chest/.test(r.heads[0]), 'Show all lists every lift by muscle ' + r.heads);
    await page.click('.pr-more'); ok(await page.evaluate(() => document.querySelectorAll('.pr-row').length === 8), 'and back');
    await page.click('.pr-row'); ok(await page.evaluate(() => document.getElementById('exHistSheet').classList.contains('open')), 'a row opens the history');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t87(b) {
    console.log('t87 sets saved without signal reach the cloud later, on their own');
    const { page, ctx, errs } = await fresh(b);
    await page.clock.install(); await setsStub(page);
    const wait = ms => page.waitForTimeout(ms);
    const st = () => page.evaluate(() => { var n = document.getElementById('unsentNote'), r = n.getBoundingClientRect(); return { cloud: Object.keys(_sets).length, left: Object.keys(JSON.parse(localStorage.getItem('setsToSend') || '{}')).length, note: r.height ? n.textContent : '' }; });
    await page.evaluate(() => { startSession('d1'); saveSet(1, 'd1', 'goblet-squat', 0, '40', true, '12', ''); }); await wait(100);
    let r = await st(); ok(r.cloud === 1 && r.left === 0 && !r.note, 'with signal: sent at once, nothing shown ' + JSON.stringify(r));
    await page.evaluate(() => { _down = true; saveSet(1, 'd1', 'goblet-squat', 1, '40', true, '11', ''); }); await wait(100);
    r = await st(); ok(r.cloud === 1 && r.left === 1 && /^1 set waiting for signal/.test(r.note), 'no signal: kept and shown ' + JSON.stringify(r));
    await page.evaluate(() => { saveSet(1, 'd1', 'goblet-squat', 1, '45', true, '10', ''); saveSet(1, 'd1', 'rdl', 0, '50', true, '12', ''); }); await wait(100);
    r = await st(); ok(r.left === 2 && /^2 sets waiting/.test(r.note), 'a changed set counts once ' + JSON.stringify(r));
    await page.evaluate(() => { _down = false; window.dispatchEvent(new Event('online')); }); await wait(200);
    r = await st(); const s = await page.evaluate(() => _sets['1:d1:goblet-squat:1']);
    ok(r.cloud === 3 && r.left === 0 && !r.note && s.weight === '45' && s.reps === '10', 'signal back: both sent with the last values, note gone ' + JSON.stringify(r));
    // Each other way back: the next set, the app reopened, a retry on its own.
    await page.evaluate(() => { _down = true; saveSet(1, 'd1', 'rdl', 1, '50', true, '12', ''); }); await wait(100);
    await page.evaluate(() => { _down = false; saveSet(1, 'd1', 'rdl', 2, '50', true, '12', ''); }); await wait(200);
    r = await st(); ok(r.cloud === 5 && r.left === 0, 'the next set that gets through takes the waiting ones along ' + JSON.stringify(r));
    await page.evaluate(() => { _down = true; saveSet(1, 'd1', 'rdl', 1, '55', true, '12', ''); }); await wait(100);
    await page.evaluate(() => { _down = false; return new Promise(function (ok) { pullFromSupabase(ok); }); }); await wait(100);
    r = await page.evaluate(() => ({ c: _sets['1:d1:rdl:1'].weight, l: loadSet(1, 'd1', 'rdl', 1).weight })); ok(r.c === '55' && r.l === '55', 'opening the app sends them ' + JSON.stringify(r));
    // The widget logged the same set later: its copy stays.
    await page.evaluate(() => { _down = true; saveSet(1, 'd1', 'rdl', 1, '60', true, '12', ''); }); await wait(100);
    await page.evaluate(() => { _down = false; _sets['1:d1:rdl:1'] = { week: 1, day: 'd1', exercise_id: 'rdl', set_index: 1, weight: '65', reps: '9', done: true, ts: Date.now() + 5 }; window.dispatchEvent(new Event('online')); }); await wait(200);
    r = await page.evaluate(() => _sets['1:d1:rdl:1'].weight); ok(r === '65' && (await st()).left === 0, 'a newer cloud copy is not overwritten ' + r);
    // Discarded before it was sent: nothing to send.
    await page.evaluate(() => { _down = true; saveSet(1, 'd1', 'hip-thrust', 0, '80', true, '12', ''); }); await wait(100);
    await page.evaluate(() => { discardWorkout(); }); await wait(100);
    await page.evaluate(() => { _down = false; window.dispatchEvent(new Event('online')); }); await wait(300);
    r = await st(); ok(r.left === 0 && r.cloud === 0, 'discarded offline: nothing is sent ' + JSON.stringify(r));
    // A request that never answers (one bar of signal) does not block the rest.
    await page.evaluate(() => { window._from = supaClient.from; supaClient.from = function () { var b = {}; ['select', 'eq', 'in', 'upsert', 'delete', 'gte', 'lte', 'order', 'range'].forEach(function (k) { b[k] = function () { return b; }; }); b.then = function () { return new Promise(function () {}); }; return b; }; saveSet(1, 'd1', 'rdl', 0, '70', true, '12', ''); });
    await page.clock.runFor(16000); r = await st(); ok(r.left === 1, 'no answer yet: still waiting ' + JSON.stringify(r));
    await page.evaluate(() => { supaClient.from = _from; }); await page.clock.runFor(120000); r = await st();
    ok(r.left === 0 && r.cloud === 1, 'retried without a tap ' + JSON.stringify(r));
    await page.evaluate(() => { currentUser = null; saveSet(1, 'd1', 'rdl', 1, '70', true, '12', ''); currentUser = { id: 'u1' }; sendWaitingSets(); }); await page.clock.runFor(500); r = await st();
    ok(r.left === 0 && r.cloud === 2, 'a set logged before sign-in finished loading is sent too ' + JSON.stringify(r));
    await page.evaluate(() => { _down = true; saveSet(1, 'd1', 'rdl', 2, '70', true, '12', ''); }); await page.clock.runFor(200);
    r = await page.evaluate(() => { showSubSection('syncdata'); return document.getElementById('syncStatusTitle').textContent; }); ok(r === '1 set waiting to upload', 'the Sync page says so ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t88(b) {
    console.log('t88 weeks 7-8: reps from the new target, 2 minutes rest on main lifts');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym']]);
    await page.evaluate(() => { window.toWeek = function (w) { document.getElementById('activeWeekSelect').value = String(w); onWeekChange(); }; });
    const go = (week, id, reps, wt, keep) => page.evaluate(([week, id, reps, wt, keep]) => {
      if (!keep) allLogKeys().forEach(function (k) { localStorage.removeItem(k); });
      toWeek(week - 1); [0, 1, 2].forEach(function (s) { saveSet(week - 1, 'd1', id, s, wt, true, String(reps), '8'); });
      toWeek(week); startSession('d1'); var i = session.exercises.findIndex(function (e) { return e.id === id; }); renderSessionNav(i + 1);
      var p = null; workoutPayload().cards.forEach(function (c) { c.ex.forEach(function (e) { if (e.id === id) p = { rest: c.rest, r: e.sets[0].r }; }); });
      window.ex7 = EXERCISES.d1[0]; return { reps: document.getElementById('sreps-' + id + '-0').value, widget: p, text: document.getElementById('sessionBody').textContent, trans: session.exercises[i] && (transitionTo(id) || {}).secs };
    }, [week, id, reps, wt, keep]);
    const id = await page.evaluate(() => { toWeek(7); return EXERCISES.d1.filter(e => e.kind === 'main' && !e.pair)[0].id; });
    let r = await go(7, id, 12, '80');
    ok(r.reps === '8' && r.widget.r === '8', '12 reps in week 6, 5-8 now: fills 8, on the widget too ' + r.reps + ' ' + r.widget.r);
    ok(r.widget.rest === 120 && /Rest 120s/.test(r.text) && r.trans === 90, 'rest 2 min between main sets, 90 s to the next exercise ' + r.widget.rest + ' ' + r.trans);
    await page.evaluate(id => document.getElementById('sdone-' + id + '-0').click(), id);
    ok(await page.evaluate(() => session.restTotal) === 120, 'the timer runs 2 minutes');
    r = await page.evaluate(id => { saveSet(7, 'd1', id, 0, '85', true, '7', ''); renderSessionExercise(session.currentExIdx - 1); return document.getElementById('sreps-' + id + '-1').value; }, id);
    ok(r === '7', 'after a set of 7 today, the next one starts at 7 ' + r);
    r = await go(7, id, 6, '80'); ok(r.reps === '6', 'reps already in the new range are kept ' + r.reps);
    r = await go(8, id, 10, '80'); ok(r.reps === '10', 'same phase: last time\'s reps, as before ' + r.reps);
    r = await go(6, id, 14, '80'); ok(r.reps === '14' && r.widget.rest === 90, 'week 6: unchanged, 90 s ' + r.reps + ' ' + r.widget.rest);
    r = await go(4, id, 15, '80'); ok(r.reps === '12', 'week 4 (12-15 to 8-12) too ' + r.reps);
    // At the top dumbbell the advice is to add reps, so last time's reps stay.
    r = await page.evaluate(() => { var ex = EXERCISES.d1.filter(function (e) { return e.kind === 'main'; })[0]; return { keep: phaseReps('12', ex, 7, 'd1', { weight: 55, addReps: true }), cut: phaseReps('12', ex, 7, 'd1', { weight: 55 }), none: phaseReps('', ex, 7, 'd1', null) }; });
    ok(r.keep === '12' && r.cut === '8' && r.none === '', 'at 55 lb: keeps last time\'s reps ' + JSON.stringify(r));
    r = await page.evaluate(() => { var o = null; ['d1', 'd2', 'd3', 'd4', 'd5'].forEach(function (d) { (exercisesForWeek(7)[d] || []).forEach(function (e) { if (e.targets && /10\/side/.test(e.targets[2]) && /8\/side/.test(e.targets[1])) o = [phaseReps('8', e, 7, d, null), e.rest]; }); }); return o; });
    ok(r && (r[0] === '10' && r[1] <= 60), 'a target that goes up fills the new number; other moves keep their rest ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t89(b) {
    console.log('t89 Recovery Mode: button colors, and a restored backup swaps Start for the protocol');
    const { page, ctx, errs } = await fresh(b);
    const bg = sel => page.evaluate(s => getComputedStyle(document.querySelector(s)).backgroundColor, sel);
    const days = () => page.evaluate(() => ({ rec: document.querySelectorAll('.recovery-start-btn').length, start: document.querySelectorAll('.day-panel .start-session-btn').length }));
    const orange = 'rgb(249, 115, 22)', green = 'rgb(52, 211, 153)';
    ok(await bg('.rm-activate-btn') === orange, 'Activate Recovery Mode is orange'); ok(await bg('.rm-cleared-btn') === green, 'Exit Recovery Mode is green');
    const saved = await page.evaluate(() => { activateRecoveryMode(); var v = localStorage.getItem('recoveryMode'); return v; });
    ok(await bg('.recovery-start-btn') === orange, 'Open recovery protocol is orange');
    await page.evaluate(() => deactivateRecoveryMode()); let r = await days(); ok(r.rec === 0, 'off: no protocol buttons ' + JSON.stringify(r));
    await page.evaluate(v => applyBackup({ keys: { recoveryMode: v } }, ['recoveryMode']), saved); r = await days(); ok(r.rec === 3, 'restored with Recovery Mode on: all three training days show the protocol ' + JSON.stringify(r));
    await page.evaluate(() => { localStorage.removeItem('recoveryMode'); initUI(); }); r = await days(); ok(r.rec === 0, 'and back to Start when it is off after a sync ' + JSON.stringify(r));
    const wk5 = await page.evaluate(() => {
      activeWeek = 5; document.getElementById('activeWeekSelect').value = '5'; applyPlanForWeek(5); updatePhaseTargets();
      var t = function () { return [].map.call(document.querySelectorAll('#d1 .ex-sets'), function (x) { return x.textContent; }).join('|'); }, was = t();
      activateRecoveryMode(); deactivateRecoveryMode(); return { was: was, now: t() };
    });
    ok(wk5.was && wk5.now === wk5.was, 'week 5: the redraw keeps this week\'s sets and reps' + (wk5.now === wk5.was ? '' : ' ' + JSON.stringify(wk5)));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t90(b) {
    console.log('t90 Recovery Mode: reading another stage does not move you there; Advance and Go back do');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { activateRecoveryMode(); showSubSection('recoverymode'); });
    const st = () => page.evaluate(() => { var vis = function (x) { return x.getClientRects().length > 0; }, n = document.getElementById('rmStageNote'); return { stage: rmLoad().stage || 0, blocked: document.querySelectorAll('.recovery-start-btn').length === 3, shown: document.querySelector('.rm-stage-panel.active').id.slice(-1), note: vis(n) ? document.getElementById('rmStageNoteText').textContent : '', back: vis(document.getElementById('rmStageBack')), adv: [].filter.call(document.querySelectorAll('.rm-advance-btn'), vis).length }; });
    const tab = n => page.click('.rm-stage-tab-btn[data-stage="' + n + '"]');
    let r = await st(); ok(r.stage === 0 && r.blocked && !r.note && r.adv === 1, 'stage 1: no note, one Advance ' + JSON.stringify(r));
    for (const n of [1, 2]) { await tab(n); r = await st(); ok(r.stage === 0 && r.blocked && r.shown === String(n) && /in Stage 1.*read ahead/.test(r.note) && !r.back && r.adv === 0, 'reading stage ' + (n + 1) + ': still in 1, the days keep the protocol, no Advance to skip one ' + JSON.stringify(r)); }
    await page.evaluate(() => renderRecoveryMode()); r = await st(); ok(r.shown === '0' && r.stage === 0, 'opening the page again shows your own stage');
    await page.dblclick('#rm-stage-0 .rm-advance-btn'); r = await st(); ok(await page.evaluate(() => scrollY) === 0 && r.stage === 1 && !r.blocked && r.shown === '1' && !r.note && r.adv === 1, 'Advance (even a double tap) moves you one stage, to its top, and Start is back ' + JSON.stringify(r));
    await tab(0); r = await st(); ok(r.stage === 1 && !r.blocked && /in Stage 2/.test(r.note) && r.back, 'looking back changes nothing, and offers the way back ' + JSON.stringify(r));
    await page.click('#rmStageBack'); r = await st(); ok(r.stage === 0 && r.blocked && !r.note, 'Go back to Stage 1 does it ' + JSON.stringify(r));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t91(b) {
    console.log('t91 installed on an iPhone, the tabs and the rest bar stay above the home bar');
    for (const [name, standalone, tall, gap] of [['installed', true, 852, 34], ['installed, with a Home button', true, 667, 8], ['in Safari', false, 852, 8]]) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 793 }, screen: { width: 393, height: tall } }), page = await ctx.newPage();
      await page.addInitScript(v => { Object.defineProperty(navigator, 'standalone', { value: v }); }, standalone);
      await page.route(/^https?:/, r => r.abort()); await page.goto(URL); await page.evaluate(() => { hideLoginScreen(); initApp(); buildTrackers(); renderDay(); });
      const r = await page.evaluate(() => { var n = document.querySelector('.nav-bar').getBoundingClientRect(), t = document.querySelector('.nav-btn').getBoundingClientRect(); startSession('d1'); startSessionRest(60); var s = document.querySelector('.session-rest-skip'), z = document.getElementById('sessionRestStrip').getBoundingClientRect(); return { tabs: Math.round(n.bottom - t.bottom), edge: Math.round(innerHeight - n.bottom), rest: Math.round(z.bottom - s.getBoundingClientRect().bottom), navH: getComputedStyle(document.documentElement).getPropertyValue('--nav-h'), h: n.height }; });
      ok(r.tabs === gap && r.edge === 0 && r.rest >= gap && r.navH === r.h + 'px', name + ': ' + gap + ' px under the tabs ' + JSON.stringify(r));
      await ctx.close();
    }
  },
  async t92(b) {
    console.log('t92 a workout finished without signal still marks both routines done in the cloud');
    const { page, ctx, errs } = await fresh(b); await setsStub(page); const wait = ms => page.waitForTimeout(ms);
    const st = () => page.evaluate(() => { var d = hipDateStr(), g = v => { try { return JSON.parse(v); } catch (e) { return null; } }, c = k => g(_cloud[k + ':' + d]), l = k => g(localStorage.getItem(k + ':' + d)); return { cloud: [c('hips'), c('posture')], done: [l('hips'), l('posture')].map(x => !!(x && x.c)), wait: localStorage.getItem('creditTodo') }; });
    const workout = () => page.evaluate(() => { startSession('d1'); saveSet(1, 'd1', 'goblet-squat', 0, '40', true, '12', ''); endSession(); });
    // hips partly ticked in the cloud this morning, posture not at all; signal gone during the workout
    await page.evaluate(() => routineWrite('hips', hipDateStr(), s => { s.d[0] = true; })); await wait(50);
    await page.evaluate(() => { _down = true; }); await workout(); await wait(50);
    let r = await st(); ok(r.done[0] && r.done[1] && !r.cloud[0].c && !r.cloud[1] && r.wait, 'no signal: done here, not in the cloud yet ' + JSON.stringify(r));
    await page.evaluate(() => { _down = false; closeSession(); return new Promise(f => pullFromSupabase(f)); }); await wait(150);
    r = await st(); ok(r.done[0] && r.done[1] && r.cloud[0].c === 1 && r.cloud[0].d[0] === true && r.cloud[1].c === 1, 'FORGE reopened with signal: done in both, the ticked move kept ' + JSON.stringify(r));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(150);
    r = await st(); ok(!r.wait && r.done[0] && r.done[1], 'seen in the cloud: no longer waiting ' + JSON.stringify(r));
    // discarded before the signal is back: not sent
    await page.evaluate(() => { var d = hipDateStr(); ['hips:', 'posture:'].forEach(k => { delete _cloud[k + d]; localStorage.removeItem(k + d); }); _down = true; }); await workout(); await page.evaluate(() => discardWorkout()); await wait(50);
    await page.evaluate(() => { _down = false; window.dispatchEvent(new Event('online')); }); await wait(150);
    r = await st(); ok(!r.wait && !r.done[0] && !r.done[1] && !r.cloud[0] && !r.cloud[1], 'discarded offline: nothing is marked ' + JSON.stringify(r));
    // finished with signal, discarded without: the cloud follows later, and a move ticked in the widget stays
    await page.evaluate(() => localStorage.clear()); await workout(); await wait(100);
    await page.evaluate(() => routineWrite('hips', hipDateStr(), s => { s.d[3] = true; })); await wait(50);
    r = await st(); ok(r.cloud[0].c === 1 && r.cloud[1].c === 1, 'finished with signal: in the cloud');
    await page.evaluate(() => { _down = true; discardWorkout(); }); await wait(50);
    await page.evaluate(() => { _down = false; document.dispatchEvent(new Event('visibilitychange')); }); await wait(200);
    r = await st(); ok(!r.done[0] && !r.done[1] && !r.cloud[0].c && !r.cloud[0].k && r.cloud[0].d[3] === true && !r.cloud[1].c, 'signal back: both taken back, the ticked move kept ' + JSON.stringify(r));
    // a move done again by hand after an offline Discard is not taken back; a cool-down tick that completed posture is
    r = await page.evaluate(async () => { var pause = ms => new Promise(f => setTimeout(f, ms)), d = hipDateStr(); localStorage.clear(); Object.keys(_cloud).forEach(k => delete _cloud[k]);
      routineWrite('posture', d, s => { s.d = [true, true, true, true, true, true]; }); await pause(30); startSession('d1'); endSession(); postureTickFromCooldown('doorway-pec-stretch'); await pause(30); var o = { full: JSON.parse(_cloud['posture:' + d]).c };
      _down = true; discardWorkout(); await pause(30); o.after = postureDoneOn(d); _down = false; togglePostureItem(6); await pause(30); document.dispatchEvent(new Event('visibilitychange')); await pause(150);
      o.again = [postureDoneOn(d), JSON.parse(_cloud['posture:' + d]).d[6], localStorage.getItem('creditTodo')]; return o; });
    ok(r.full === 1 && !r.after, 'posture completed by the cool-down, then discarded: not done ' + JSON.stringify(r)); ok(r.again[0] && r.again[1] === true, 'done again by hand: stays');
    // two workouts without signal: both days arrive
    r = await page.evaluate(async () => { _down = true; var pause = ms => new Promise(f => setTimeout(f, ms)); _cloud['hips:2026-01-05'] = '{"d":[true],"p":1}'; creditDay('2026-01-05'); creditDay('2026-01-07'); await pause(50); _down = false; await new Promise(f => pullFromSupabase(f)); await pause(150);
      return ['hips:2026-01-05', 'posture:2026-01-05', 'hips:2026-01-07', 'posture:2026-01-07'].map(k => JSON.parse(_cloud[k] || '{}').c === 1 && JSON.parse(localStorage.getItem(k) || '{}').c === 1); });
    ok(r.every(Boolean), 'two workouts finished offline: both days are marked ' + r);
    // sets logged in the widget that this phone hasn't read when Finish is tapped
    r = await page.evaluate(async () => { localStorage.clear(); Object.keys(_cloud).forEach(k => delete _cloud[k]); Object.keys(_sets).forEach(k => delete _sets[k]); startSession('d1'); _sets['1:d1:goblet-squat:0'] = { week: 1, day: 'd1', exercise_id: 'goblet-squat', set_index: 0, weight: '40', reps: '12', done: true, rpe: '', ts: Date.now() }; endSession(); var a = hipsDoneOn(hipDateStr()); await new Promise(f => setTimeout(f, 80)); return [a, hipsDoneOn(hipDateStr()), postureDoneOn(hipDateStr())]; });
    ok(!r[0] && r[1] && r[2], 'widget sets not read yet still count ' + r);
    // left before midnight, resumed after: the day it started
    r = await page.evaluate(() => { closeSession(); localStorage.clear(); startSession('d1'); saveSet(1, 'd1', 'goblet-squat', 0, '40', true, '12', ''); renderSessionNav(2); saveSessState();
      var d = hipDateStr(new Date(Date.now() - 86400000)), u = JSON.parse(localStorage.getItem('sessionUndo')); u.ds = d; localStorage.setItem('sessionUndo', JSON.stringify(u)); startSession('d1', resumeFor('d1')); endSession(); return [hipsDoneOn(d), postureDoneOn(d), hipsDoneOn(hipDateStr())]; });
    ok(r[0] && r[1] && !r[2], 'resumed after midnight: the day it started ' + r);
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t93(b) {
    console.log('t93 superset rounds in boxes: Now and Done; a picked RPE closes its row; skipping keeps the changeover');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { startSession('d1'); renderSessionNav(2); });
    const st = () => page.evaluate(() => [].map.call(document.querySelectorAll('.ss-box'), x => x.querySelector('.ss-round').textContent + ':' + x.querySelector('.ss-state').textContent + ':' + x.querySelectorAll('.session-set-row').length).join('|'));
    let r = await st(); ok(r === 'Round 1:Now:2|Round 2::2', 'round 1 is now ' + r);
    await page.click('#sdone-incline-press-0'); r = await st(); ok(r === 'Round 1:Now:2|Round 2::2', 'half a round is still now ' + r);
    ok(await page.evaluate(() => document.querySelector('.rpe-row').parentNode === document.querySelector('.ss-box')), 'the RPE row is inside its round');
    // 10 sits above the next set's tick: a double tap must not tick that set
    await page.dblclick('.rpe-chip >> nth=4'); await page.waitForFunction(() => !document.querySelector('.rpe-row'));
    ok(await page.evaluate(() => loadSet(1, 'd1', 'incline-press', 0).rpe === '10' && !loadSet(1, 'd1', 'chest-row', 0).done), 'double tap saves RPE 10 once and ticks nothing');
    await page.click('#sdone-incline-press-0'); ok(await page.evaluate(() => !session.restActive && !document.querySelector('.session-rest-strip')), 'unticking stops the changeover');
    await page.click('#sdone-incline-press-0');
    ok(await page.evaluate(() => { skipLastSet(); var n = document.querySelector('.session-rest-note').textContent, on = session.restActive; undoSkip(); return on && /^Chest/.test(n); }), 'skipping the last round keeps the changeover and its name');
    await page.click('#sdone-chest-row-0'); r = await st(); ok(r === 'Round 1:✓ Done:2|Round 2:Now:2', 'round done, the next is now ' + r);
    await page.click('#sdone-incline-press-0'); r = await st(); ok(r === 'Round 1:Now:2|Round 2::2', 'unticking goes back ' + r);
    await page.click('#sdone-incline-press-0'); await page.click('#sdone-incline-press-1'); await page.click('#sdone-chest-row-1'); r = await st(); ok(r === 'Round 1:✓ Done:2|Round 2:✓ Done:2', 'all done ' + r);
    await page.evaluate(() => { renderSessionNav(1); renderSessionNav(2); }); ok(await st() === r, 'the same after coming back to the card');
    for (const w of [390, 320]) { await page.setViewportSize({ width: w, height: 844 }); ok(await page.evaluate(() => { var c = document.querySelector('.ss-card').getBoundingClientRect(), s = document.getElementById('sessionBody'); return s.scrollWidth <= s.clientWidth && [].every.call(document.querySelectorAll('.ss-box'), x => { var q = x.getBoundingClientRect(); return q.left > c.left && q.right < c.right && [].every.call(x.querySelectorAll('.session-done-btn'), y => y.getBoundingClientRect().right < q.right); }); }), 'boxes fit the card at ' + w + ' px'); }
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t94(b) {
    console.log('t94 swap search finds any exercise at the Y; your own show in every swap sheet, and their sets count');
    // Evan's case (2026-12-26): Day 3 Walking Lunges at the Y, looking for a leg curl.
    const mine = { ex: 'y-leg-curl-machine', name: 'Leg curl machine', machine: 'Leg curl machine', group: 'Hamstrings', move: 'hamstring-curl', cue: 'Precor leg curl machine' };
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym'], ['yCustom', JSON.stringify([mine])]]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { activeWeek = 5; applyPlanForWeek(5); openSwapSheet('d3', 'walking-lunge', 'plan'); });
    const list = () => page.evaluate(() => ({ ids: [].map.call(document.querySelectorAll('#swapList .swap-opt'), e => e.getAttribute('data-ex')), heads: [].map.call(document.querySelectorAll('#swapList .search-other'), e => e.textContent) }));
    let r = await list();
    ok(r.ids.indexOf(mine.ex) >= 0 && r.ids.indexOf('precor-seated-leg-curl') < 0, 'your own exercise is under More at the Y though its movement is another; the Y\'s other movements are not');
    await page.fill('#swapSearch', 'curl'); r = await list();
    ok(r.ids[0] === mine.ex && r.ids.indexOf('precor-seated-leg-curl') > 0 && r.heads[0] === 'Other kinds of exercise', '"curl" finds yours first, then the Y\'s ' + r.ids.slice(0, 4) + ' / ' + r.heads);
    ok(r.ids.length === new Set(r.ids).size, 'nothing is listed twice');
    await page.fill('#swapSearch', 'lunge'); r = await list();
    const fits = await page.evaluate(() => { const c = catalogEntry(document.querySelector('#swapList .swap-opt[data-ex]:not([data-ex=""])').getAttribute('data-ex')); return !c || c.move === 'lunge'; });
    ok(fits, 'exercises that fit the slot come first ' + r.ids.slice(0, 3));
    await page.evaluate(() => setYHidden('egym-leg-curl', true));
    await page.evaluate(() => openSwapSheet('d3', 'walking-lunge', 'plan')); await page.fill('#swapSearch', 'leg curl');
    ok((await list()).ids.indexOf('egym-leg-curl') < 0, 'one hidden from swaps stays out of the search');
    await page.click('#swapList .swap-opt[data-ex="precor-seated-leg-curl"]');
    r = await page.evaluate(() => {
      const e = exercisesForWeek(5).d3.filter(x => x.slot === 'walking-lunge')[0];
      saveSet(5, 'd3', e.id, 0, '90', true, '12', '');
      const pr = getAllPRs()[e.id], h = exerciseHistory(e.id), last = lastSessionOf(e.id, 6, 'd3');
      return { id: e.id, targets: e.targets, vol: getWeekVolume(5), ham: getMuscleVolume('all').Hamstrings, pr: pr && pr.val, label: pr && pr.label, hist: h.weeks.length, last: last && last.sets.length };
    });
    ok(r.id === 'precor-seated-leg-curl', 'a leg curl can take the lunge slot ' + r.id);
    ok(r.vol === 1080 && r.ham === 1 && r.pr === 90 && r.label === 'Seated Leg Curl' && r.hist === 1 && r.last === 1, 'its set counts in volume, muscles, PRs, history and the next suggestion ' + JSON.stringify(r));
    // In a slot that is timed or per side, another kind of exercise gets plain reps.
    r = await page.evaluate(() => { setSlotSwap(5, 'd3', 'side-plank', 'y-leg-curl-machine'); return exercisesForWeek(5).d3.filter(x => x.slot === 'side-plank')[0]; });
    ok(r.id === mine.ex && !/sec|side/.test(r.targets.join()), 'a rep move in the Side Plank slot shows reps, not seconds ' + r.targets[1]);
    // Never another slot's own version, even one that only starts in week 4 or is swapped away: the two would share a log.
    r = await page.evaluate(() => { const has = (w, d, s, id) => yOtherFor(findSlot(w, d, s), w, d).some(c => c.ex === id); setSlotSwap(5, 'd5', 'slider-curl', 'nordic'); return [has(2, 'd1', 'lat-raise', 'machine-hip-thrust'), has(5, 'd5', 'bss', 'leg-curl'), has(5, 'd1', 'lat-raise', 'leg-curl')]; });
    ok(!r[0] && !r[1] && r[2], 'another slot\'s own version is not offered ' + r);
    // The suggestion reads the dose it was done at, not that of the slot it usually fits.
    r = await page.evaluate(() => { setSlotSwap(7, 'd3', 'walking-lunge', 'barbell-rdl'); [0, 1, 2].forEach(s => saveSet(7, 'd3', 'barbell-rdl', s, '100', true, '10', '7')); return [lastSessionOf('barbell-rdl', 8, 'd3').ex.targets[2], exerciseById(7, 'barbell-rdl', 'd3').targets[2]]; });
    ok(r[0] === '3 × 10–12' && r[1] === '3 × 10–12', 'last week\'s dose is the one it was done at ' + r);
    // Adding one of another movement from the sheet brings you back to it.
    await page.evaluate(() => openSwapSheet('d3', 'shoulder-press', 'plan')); await page.fill('#swapSearch', 'zercher machine'); await page.click('#swapList .swap-add-link');
    await page.selectOption('#yAddGroup', 'Quads'); await page.selectOption('#yAddMove', 'squat'); await page.fill('#yAddCue', 'Stand tall'); await page.click('#yAddSave');
    await page.waitForTimeout(500); // the sheet slides in
    r = await page.evaluate(() => { const o = document.querySelector('#swapList .swap-opt[data-ex="y-zercher-machine"]'), q = o && o.getBoundingClientRect(); return { on: !!o && o.offsetHeight > 0 && q.top >= 0 && q.bottom <= innerHeight, focus: document.activeElement === o }; });
    ok(r.on && r.focus, 'after adding, the new exercise is on screen and focused ' + JSON.stringify(r));
    await page.click('#swapList .swap-opt[data-ex="y-zercher-machine"]');
    ok(await page.evaluate(() => exercisesForWeek(5).d3.some(e => e.id === 'y-zercher-machine' && e.slot === 'shoulder-press')), 'and can be picked');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t95(b) {
    console.log('t95 Pre-Session Checklist: tapping ticks and unticks, Reset clears all');
    const { page, ctx, errs } = await fresh(b);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => showSubSection('checklist'));
    const st = i => page.evaluate(n => { var e = document.querySelectorAll('#checklist .check-item')[n]; return [e.classList.contains('checked'), e.getAttribute('aria-checked'), document.querySelectorAll('#checklist .check-item.checked').length].join(); }, i);
    const mark = () => page.evaluate(() => { var x = document.querySelector('#checklist .check-box'); x.style.transition = 'none'; return getComputedStyle(x).color; });
    ok(await mark() === 'rgba(0, 0, 0, 0)', 'an empty box shows no tick');
    await page.click('#checklist .check-item >> nth=0'); ok(await st(0) === 'true,true,1', 'a tap ticks it ' + await st(0)); ok(await mark() !== 'rgba(0, 0, 0, 0)', 'and the tick shows');
    await page.click('#checklist .check-item >> nth=0'); ok(await st(0) === 'false,false,0', 'a second tap unticks it');
    await page.click('#checklist .check-item >> nth=0'); await page.click('#checklist .check-item >> nth=2'); await page.click('#checklist .reset-btn');
    ok(await st(0) === 'false,false,0' && await st(2) === 'false,false,0', 'Reset clears them all');
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t96(b) {
    console.log('t96 a warm-up stretch timer that ends during a lift ticks its stretch and leaves the lift on screen');
    const { page, ctx, errs } = await fresh(b);
    await page.clock.install({ time: new Date('2026-12-28T17:00:00') });
    await page.setViewportSize({ width: 390, height: 844 });
    const idx = await page.evaluate(() => { startSession('d1'); return WARMUP_DATA.d1.findIndex(a => a.phases); });
    const start = () => page.click('[data-timer-key="wu-' + idx + '"] .pt-btn');
    const lift = await page.evaluate(() => { renderSessionNav(1); var h = document.getElementById('sessionBody').querySelectorAll('.session-set-row').length; renderSessionNav(0); return h; });
    const rows = () => page.evaluate(() => document.querySelectorAll('#sessionBody .session-set-row').length);
    await start(); await page.evaluate(() => renderSessionNav(1)); await page.clock.runFor(400000);
    let r = await page.evaluate(i => [session.currentExIdx, !!session.warmupStates[i], document.querySelectorAll('#sessionBody [data-timer-key^="wu-"]').length], idx);
    ok(r[0] === 1 && r[1] && !r[2] && await rows() === lift && lift > 0, 'the lift stays, the stretch is ticked ' + r);
    // it was the last thing in the warm-up, and you are two lifts on: nothing jumps back
    await page.evaluate(i => { WARMUP_DATA.d1.forEach((a, n) => { session.warmupStates[n] = n !== i; }); renderSessionNav(0); }, idx);
    await start(); await page.evaluate(() => renderSessionNav(2)); await page.clock.runFor(400000);
    ok(await page.evaluate(() => session.currentExIdx === 2 && isWarmupComplete()), 'warm-up done meanwhile: still on the second lift');
    // still at the warm-up: it goes on to the first lift by itself, as before
    await page.evaluate(i => { session.warmupStates[i] = false; renderSessionNav(0); }, idx);
    await start(); await page.clock.runFor(400000);
    ok(await page.evaluate(() => session.currentExIdx) === 1, 'watched to the end: on to the first lift');
    // the last tick by hand, then a quick tap ahead
    await page.evaluate(i => { session.warmupStates[i] = false; renderSessionNav(0); toggleWarmupItem(i); renderSessionNav(2); }, idx); await page.clock.runFor(1000);
    ok(await page.evaluate(() => session.currentExIdx) === 2, 'ticked and moved on at once: not pulled back');
    // unticked again before it moves on
    await page.evaluate(i => { session.warmupStates[i] = false; renderSessionNav(0); toggleWarmupItem(i); toggleWarmupItem(i); }, idx); await page.clock.runFor(1000);
    ok(await page.evaluate(() => session.currentExIdx) === 0, 'ticked by mistake and unticked: stays on the warm-up');
    // finished with the timer running: the summary stays
    await page.evaluate(i => { session.warmupStates[i] = false; renderSessionNav(0); }, idx); await start(); await page.evaluate(() => endSession()); await page.clock.runFor(400000);
    ok(await page.evaluate(() => !document.querySelector('#sessionBody .wu-row') || !!document.querySelector('.summary-done-btn')), 'the summary stays');
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t97(b) {
    console.log('t97 deleting a workout from the log removes all it saved, here and in the cloud, and nothing of the others');
    const { page, ctx, errs } = await fresh(b); await setsStub(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      ['d1', 'd3'].forEach(d => { startSession(d); saveSet(1, d, exercisesForWeek(1)[d][0].id, 0, '40', true, '12', ''); renderSessionNav(2); closeSession();
        ['wdur', 'wnote', 'wsetup', 'wlen', 'wskip', 'rec'].forEach(p => lsSet(p + ':w1:' + d, p === 'wsetup' ? 'home' : p === 'wlen' ? 'short' : p === 'wskip' ? '{}' : '7')); lsSet('wswap:w1:' + d + ':lat-raise', 'x'); });
      saveSet(11, 'd1', 'goblet-squat', 0, '50', true, '10', ''); lsSet('wnote:w11:d1', 'keep'); startSession('d1'); renderSessionNav(2); closeSession();
    });
    await page.waitForTimeout(50);
    const left = () => page.evaluate(() => { var f = d => k => new RegExp('^(wlog|wdur|wnote|wsetup|wlen|wskip|rec|wswap):w1:' + d + '(:|$)').test(k), ls = Object.keys(localStorage), cl = Object.keys(_cloud);
      return { d1: ls.filter(f('d1')), c1: cl.filter(f('d1')), s1: Object.keys(_sets).filter(k => /^1:d1:/.test(k)), d3: ls.filter(f('d3')).length, c3: cl.filter(f('d3')).length, s3: Object.keys(_sets).filter(k => /^1:d3:/.test(k)).length, w11: [localStorage.getItem('wnote:w11:d1'), _cloud['wnote:w11:d1'], !!_sets['11:d1:goblet-squat:0'], loadSet(11, 'd1', 'goblet-squat', 0).done].join(), resume: !!resumeFor('d1') }; });
    await page.evaluate(() => { _cloud.widgetSession = '{"live":1}'; });
    ok(/when you finish it/.test(await page.evaluate(() => { routineRedraw(); return document.getElementById('hipsCard').textContent; })), 'left partway: Daily Hips waits for its end');
    const before = await left(); ok(before.d1.length >= 8 && before.c1.length >= 7 && before.resume, 'a workout with everything saved ' + JSON.stringify([before.d1, before.c1, before.resume]));
    await page.evaluate(() => { showSection('progress', document.querySelectorAll('.nav-btn')[2]); showProgTab('rawlog', document.querySelector('#progress [onclick*="rawlog"]')); });
    await page.click('#logControlsNormal .log-select-btn'); await page.click('#logcard-1-d1'); await page.click('#logDeleteBtn'); await page.waitForTimeout(50);
    const r = await left();
    ok(!r.d1.length && !r.c1.length && !r.s1.length, 'nothing of it is left ' + JSON.stringify([r.d1, r.c1, r.s1]));
    ok(!r.resume, 'starting it again does not offer to resume');
    ok(await page.evaluate(() => !workoutToday() && !/when you finish it/.test(document.getElementById('hipsCard').textContent)), 'Daily Hips no longer waits for it');
    ok(await page.evaluate(() => JSON.parse(_cloud.widgetSession).live) === 0, 'the workout widget no longer shows it as open');
    ok(r.d3 === before.d3 && r.c3 === before.c3 && r.s3 === 1 && r.w11 === before.w11 && r.w11 === 'keep,keep,true,true', 'the other workouts are untouched ' + JSON.stringify(r));
    await page.evaluate(() => new Promise(f => pullFromSupabase(f))); ok(!(await left()).d1.length, 'a pull brings nothing back');
    // the resume place of another workout stays
    ok(await page.evaluate(() => { startSession('d1'); renderSessionNav(2); closeSession(); logSelectedKeys = { '1|d3': true }; deleteSelectedLogs(); return !!resumeFor('d1'); }), 'deleting another workout keeps this one\'s place');
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t98(b) {
    console.log('t98 theme: opening FORGE takes the cloud\'s theme and never overwrites it; one picked without signal is sent later');
    const { page, ctx, errs } = await fresh(b); await setsStub(page);
    const accent = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--accent'));
    const open = () => page.evaluate(() => { initApp(); return new Promise(f => pullFromSupabase(f)); });
    ok(await page.evaluate(() => localStorage.getItem('appTheme')) === null, 'no theme picked: none is saved');
    // new sign-in on a device with no theme
    await page.evaluate(() => { _cloud.appTheme = 'arctic'; localStorage.removeItem('supa_migrated'); onAuthSuccess(); }); await page.waitForTimeout(100);
    ok(await page.evaluate(() => _cloud.appTheme) === 'arctic' && await accent() === '#7dd3fc', 'signing in: the cloud\'s theme is kept and shown ' + await accent());
    // changed on another device
    await page.evaluate(() => { _cloud.appTheme = 'violet'; }); await open();
    ok(await page.evaluate(() => _cloud.appTheme) === 'violet' && await accent() === '#c084fc', 'the other device\'s theme is kept and shown ' + await accent());
    // picked here: saved and sent
    await page.evaluate(() => applyTheme('matrix')); await page.waitForTimeout(30);
    ok(await page.evaluate(() => _cloud.appTheme === 'matrix' && !localStorage.getItem('themeToSend')), 'picked here: in the cloud');
    // own colors from another device, over a preset
    await page.evaluate(() => { _cloud.appTheme = 'custom'; _cloud.appThemeCustom = '{"accent":"#ffee00","isCustom":true}'; }); await open();
    ok(await page.evaluate(() => { var s = document.documentElement.style; return s.getPropertyValue('--accent') === '#ffee00' && s.getPropertyValue('--text') === THEMES['default'].text && s.getPropertyValue('--bg') === THEMES['default'].bg; }), 'own colors on the default, nothing of the last theme left');
    // picked without signal, then FORGE is reopened with signal
    await page.evaluate(() => { _down = true; applyTheme('blood-orange'); }); await page.waitForTimeout(30); await open();
    ok(await accent() === '#ff4500' && await page.evaluate(() => _cloud.appTheme) === 'custom', 'no signal: stays here');
    await page.evaluate(() => { _down = false; }); await open(); await page.waitForTimeout(30);
    ok(await accent() === '#ff4500' && await page.evaluate(() => _cloud.appTheme === 'blood-orange' && localStorage.getItem('themeToSend') === null), 'signal back: sent, not replaced');
    await page.evaluate(() => { _down = true; applyCustomColor('accent', '#00aaff'); _down = false; }); await open(); await page.waitForTimeout(30);
    ok(await page.evaluate(() => _cloud.appTheme === 'custom' && JSON.parse(_cloud.appThemeCustom).accent === '#00aaff'), 'own color picked: sent');
    // a preset leaves the cloud's own colors alone: another device may have newer ones
    await page.evaluate(() => { _cloud.appThemeCustom = '{"accent":"#123456"}'; applyTheme('matrix'); }); await page.waitForTimeout(30);
    ok(await page.evaluate(() => _cloud.appTheme === 'matrix' && _cloud.appThemeCustom === '{"accent":"#123456"}'), 'a preset sends only itself');
    // uploads that answer late, oldest last: the last shade of a drag is what stays
    let r = await page.evaluate(async () => { var real = supaClient.from, delay = 60, max = 0, on = 0, pause = ms => new Promise(f => setTimeout(f, ms));
      supaClient.from = t => { var q = real(t), up = q.upsert; q.upsert = d => { var ms = delay; delay = 5; on++; max = Math.max(max, on); return { then: (a, b) => pause(ms).then(() => up(d)).then(x => { on--; return x; }).then(a, b) }; }; return q; };
      ['#0000ff', '#800080', '#ff0000'].forEach(c => applyCustomColor('accent', c)); await pause(150); supaClient.from = real; return [JSON.parse(_cloud.appThemeCustom).accent, max, localStorage.getItem('themeToSend')]; });
    ok(r[0] === '#ff0000' && r[1] === 1 && r[2] === null, 'dragging a color: one upload at a time, the last shade stays ' + r);
    // picked while a pull is under way, and uploaded before the pull's older answer is used
    r = await page.evaluate(async () => { var real = fetchAllRows, pause = ms => new Promise(f => setTimeout(f, ms)); fetchAllRows = (t, o, cb) => real(t, o, rows => setTimeout(() => cb(rows), 40)); _cloud.appTheme = 'arctic';
      var p = new Promise(f => pullFromSupabase(f)); await pause(10); applyTheme('violet'); await p; fetchAllRows = real; return [localStorage.getItem('appTheme'), _cloud.appTheme, document.documentElement.style.getPropertyValue('--accent')]; });
    ok(r.join() === 'violet,violet,#c084fc', 'picked during a pull: stays ' + r);
    // no signal, then the signal returns, then another device changes it
    await page.evaluate(() => { _down = true; applyTheme('matrix'); }); await page.waitForTimeout(30); await page.evaluate(() => { _down = false; window.dispatchEvent(new Event('online')); }); await page.waitForTimeout(30);
    ok(await page.evaluate(() => _cloud.appTheme === 'matrix' && !localStorage.getItem('themeToSend')), 'signal back: sent without reopening');
    await page.evaluate(() => { localStorage.setItem('themeToSend', 'appTheme'); forceSyncNow(); }); await page.waitForTimeout(100); await page.evaluate(() => { _cloud.appTheme = 'violet'; }); await open();
    ok(await accent() === '#c084fc', 'after Sync Now the other device\'s newer theme is taken ' + await accent());
    // Sync Now while an older shade is still on its way: the newest one stays
    r = await page.evaluate(async () => { var real = supaClient.from, slow = true, pause = ms => new Promise(f => setTimeout(f, ms));
      supaClient.from = t => { var q = real(t), up = q.upsert; q.upsert = d => { if (!slow) return up(d); slow = false; return { then: (a, b) => pause(80).then(() => up(d)).then(a, b) }; }; return q; };
      applyCustomColor('accent', '#0000ff'); applyCustomColor('accent', '#ff0000'); forceSyncNow(); await pause(200); supaClient.from = real; return [JSON.parse(_cloud.appThemeCustom).accent, localStorage.getItem('themeToSend')]; });
    ok(r[0] === '#ff0000' && r[1] === null, 'Sync Now during a slow upload: the newest stays ' + r);
    // restored from a backup without signal
    await page.evaluate(() => { _down = true; applyBackup({ keys: { appTheme: 'matrix' } }, ['appTheme']); }); await page.waitForTimeout(900); await page.evaluate(() => { _down = false; }); await open(); await page.waitForTimeout(30);
    ok(await accent() === '#00ff41' && await page.evaluate(() => _cloud.appTheme) === 'matrix', 'restored from a backup without signal: stays, and is sent');
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t99(b) {
    console.log('t99 the backup file covers every setting Sync Now sends; Progress shows its numbers without Chart.js');
    const { page, ctx, errs } = await fresh(b);
    const r = await page.evaluate(() => { var src = migrateLocalToSupabase.toString(), keys = eval(src.match(/prefKeys=(\[[^\]]*\])/)[1]), pre = src.match(/indexOf\('(\w+:)'\)==0/g).map(x => x.match(/'(.*)'/)[1]); return { n: keys.length + pre.length, miss: keys.concat(pre.map(p => p + 'x')).filter(k => !isBackupKey(k)), hips: isBackupKey('hipsPhase') }; });
    ok(r.hips && !r.miss.length && r.n > 20, 'nothing is left out ' + JSON.stringify(r));
    await page.route(/Chart\.js/, x => x.abort());
    await page.evaluate(() => { saveSet(1, 'd1', 'goblet-squat', 0, '40', true, '12', ''); localStorage.setItem('bw:2026-12-20', '200'); showSection('progress', document.querySelectorAll('.nav-btn')[2]); });
    await page.waitForTimeout(200);
    const t = await page.evaluate(() => { var o = { vol: document.getElementById('vol-total').textContent, prs: document.getElementById('prsContainer').textContent, chart: typeof Chart }; showProgTab('body', document.querySelector('#progress [onclick*="\'body\'"]')); o.bw = document.getElementById('bwCurrent').textContent; return o; });
    ok(t.chart === 'undefined' && /480/.test(t.vol) && !/No sets logged/.test(t.prs) && t.bw === '200 lbs', 'volume, PRs and body weight show ' + JSON.stringify(t));
    // the chart file arrives late: drawn then, and a weight being typed is left alone
    await page.waitForTimeout(200); let go; const gate = new Promise(f => { go = f; });
    await page.unroute(/Chart\.js/); await page.route(/Chart\.js/, async x => { await gate; x.fulfill({ contentType: 'text/javascript', body: 'window._charts=[];window.Chart=function(c,o){_charts.push(o.type);this.destroy=function(){};};' }); });
    await page.evaluate(() => showProgTab('body', null)); await page.fill('#bwInput', '198.5'); go(); await page.waitForFunction(() => window._charts && _charts.length);
    ok(await page.evaluate(() => document.getElementById('bwInput').value === '198.5' && _charts.join() === 'line'), 'the late chart is drawn, the typed weight stays');
    ok(errs.length === 0, 'no page errors ' + errs.join('|')); await ctx.close();
  },
  async t100(b) {
    console.log('t100 the split squat says dumbbells, and keeps its sets and video from before the rename');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'gym'], ['forge_exercise_videos', JSON.stringify({ 'Split Squat': { url: 'https://youtu.be/aaaaaaaaaaa' } })]]);
    const r = await page.evaluate(() => {
      saveSet(4, 'd5', 'split-squat', 0, '20', true, '12', '8');
      activeWeek = 5; applyPlanForWeek(5);
      const e = exercisesForWeek(5).d5.filter(x => x.slot === 'bss')[0], v = getVideo(e.label), last = lastSessionOf(e.id, 5, 'd5');
      const cue = rowVersion(findSlot(5, 'd5', 'bss'), 5, 'd5').cue;
      showExInfo(e.id, e.label);
      return { id: e.id, label: e.label, cue: cue, last: last && last.sets.length, video: v && v.url, sheet: document.body.innerText };
    });
    ok(r.id === 'split-squat' && r.label === 'DB Split Squat' && /dumbbell in each hand/.test(r.cue), 'the Day C Gym version names dumbbells ' + r.label + ': ' + r.cue);
    ok(/A dumbbell in each hand/.test(r.sheet), 'and so do the form cues on its info sheet');
    ok(r.last === 1 && r.video === 'https://youtu.be/aaaaaaaaaaa', 'sets and a video saved under the old name still show ' + r.last + ' ' + r.video);
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t101(b) {
    console.log('t101 carries in feet; sets logged in meters before the switch read as feet and are not rewritten');
    const { ctx, page, errs } = await fresh(b, [['lastSetup', 'gym']]);
    // Week 1's carry is stored as it was in meters; week 2's was logged in feet.
    await page.evaluate(() => {
      const put = (w, s, reps, ts) => localStorage.setItem('wlog:w' + w + ':d5:suitcase-carry:s' + s, JSON.stringify({ weight: '30', done: true, reps, rpe: '8', ts }));
      put(1, 0, '30', FEET_SINCE - 1); put(1, 1, '30', FEET_SINCE - 1);
      localStorage.setItem('wlog:w1:d5:one-arm-row:s0', JSON.stringify({ weight: '40', done: true, reps: '12', rpe: '7', ts: FEET_SINCE - 1 }));
      _exCache = {};
    });
    let r = await page.evaluate(() => ({ all: catalogAll(true).filter(c => c.targets && /\d m\b/.test(c.targets.join(' '))).length, ids: Array.from(DISTANCE_EXERCISES).sort().join(),
      old: loadSet(1, 'd5', 'suitcase-carry', 0).reps, row: loadSet(1, 'd5', 'one-arm-row', 0).reps, raw: JSON.parse(localStorage.getItem('wlog:w1:d5:suitcase-carry:s0')).reps,
      vol: setVolume(loadSet(1, 'd5', 'suitcase-carry', 0), 'suitcase-carry'), hist: exerciseHistory('suitcase-carry').weeks[0], sugg: getSuggestedWeight('d5', 'suitcase-carry', 2, 2).label,
      log: buildLogGroups('', '')[1].d5['suitcase-carry'][0].reps }));
    ok(r.all === 0, 'no dose in meters is left');
    ok(r.ids === 'cable-suitcase-carry,db-front-rack-carry,farmer-carry,kb-front-rack-carry,kb-suitcase-carry,overhead-carry,suitcase-carry', 'every carry is measured in feet ' + r.ids);
    ok(r.old === '100' && r.log === '100' && r.row === '12', '30 m reads as 100 ft, in the log too; a lift keeps its reps ' + JSON.stringify(r));
    ok(r.raw === '30', 'the stored set is left as it was');
    ok(r.vol === 900, 'its volume is what it was in meters ' + r.vol);
    ok(r.hist.reps === 100 && r.hist.e1rm === 0, 'history in feet, no 1RM from a walk ' + JSON.stringify(r.hist));
    ok(/every set hit 100 ft/.test(r.sugg), 'the suggestion speaks in feet: ' + r.sugg);
    // The card in week 2: Feet over the box, last time's distance filled in, and what is typed stays as typed.
    await page.evaluate(() => { document.getElementById('activeWeekSelect').value = '2'; onWeekChange(); startSession('d5'); renderSessionNav(session.exercises.findIndex(e => e.id === 'suitcase-carry') + 1); });
    const card = () => page.evaluate(() => { const c = document.querySelector('.session-ex-card'); return { text: c.innerText, box: document.getElementById('sreps-suitcase-carry-0').value }; });
    r = await card();
    ok(/2 × 100 ft\/side/.test(r.text) && /feet/i.test(r.text) && !/reps/i.test(r.text) && r.box === '100', 'the card asks for feet ' + JSON.stringify(r));
    await page.fill('#sreps-suitcase-carry-0', '45'); await page.click('#sdone-suitcase-carry-0');
    r = await page.evaluate(() => { const d = loadSet(2, 'd5', 'suitcase-carry', 0); renderSessionExercise(session.currentExIdx - 1); return [d.reps, document.getElementById('sreps-suitcase-carry-0').value]; });
    ok(r[0] === '45' && r[1] === '45', 'a set logged now is feet and is never converted ' + r);
    // Editing an old set saves it in feet once; it isn't converted again.
    r = await page.evaluate(() => { const d = loadSet(1, 'd5', 'suitcase-carry', 1); saveSet(1, 'd5', 'suitcase-carry', 1, d.weight, true, d.reps, '9'); return loadSet(1, 'd5', 'suitcase-carry', 1).reps; });
    ok(r === '100', 'an old set edited later stays 100 ft ' + r);
    // A carry of your own is in feet in any slot; next to a lift in a superset the heading names both.
    r = await page.evaluate(() => {
      lsSet('yCustom', JSON.stringify([{ ex: 'y-sandbag-carry', name: 'Sandbag carry', machine: '', group: 'Core', move: 'carry', cue: 'Walk tall' }])); yCatalogRefresh();
      document.getElementById('activeWeekSelect').value = '3'; onWeekChange(); setSlotSwap(3, 'd5', 'one-arm-row', 'y-sandbag-carry'); startSession('d5');
      renderSessionNav(session.exercises.findIndex(e => e.id === 'y-sandbag-carry') + 1);
      const c = document.querySelector('.session-ex-card.ss-card'), h = c && c.querySelectorAll('.session-col-label')[2]; return { dist: DISTANCE_EXERCISES.has('y-sandbag-carry'), text: c && c.innerText, head: h && h.textContent, wraps: h && h.offsetHeight > 24 };
    });
    ok(r.dist && /2 × 100 ft/.test(r.text) && r.head === 'Reps / ft' && !r.wraps, 'your own carry is in feet, in a superset too ' + JSON.stringify(r));
    // Another exercise's card still says Reps.
    await page.evaluate(() => renderSessionNav(session.exercises.findIndex(e => e.id === 'back-extension-45' || e.id === 'side-hip-abduction') + 1));
    ok(await page.evaluate(() => /reps/i.test(document.querySelector('.session-ex-card').innerText)), 'other exercises still say Reps');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t102(b) {
    console.log('t102 heart rate and calories from the Watch: matched by time, on the summary and in the log, read only');
    const { page, ctx, errs } = await fresh(b);
    await setsStub(page);
    let r = await page.evaluate(() => {
      const H = 3600000, now = Date.now(), put = (w, i, ts) => localStorage.setItem('wlog:w' + w + ':d1:goblet-squat:s' + i, JSON.stringify({ weight: '40', done: true, reps: '10', rpe: '8', ts }));
      [0, 1, 2].forEach(i => { put(1, i, now - 50 * H + i * 60000); put(2, i, now - 2 * H + i * 60000); });
      const hk = (s, e, avg) => localStorage.setItem('hk:' + s, JSON.stringify({ s, e, avg, max: 150, cal: 300, n: 9 }));
      hk(now - 51 * H, now - 49 * H, 111); hk(now - 2 * H - 60000, now - H, 122); hk(now - 5 * H, now - 4 * H, 99); // 99: a walk
      const out = { one: watchFor(1, 'd1').avg, two: watchFor(2, 'd1').avg, none: watchFor(3, 'd1') };
      put(1, 0, now - 1.5 * H); out.edited = watchFor(1, 'd1').avg; // one old set edited during the newer workout
      out.backup = isBackupKey('hk:1') && !isBackupKey('healthWindow');
      renderLogHistory(); out.log = document.getElementById('logwatch-2-d1').textContent;
      Object.keys(localStorage).filter(k => /^hk:/.test(k)).forEach(k => localStorage.removeItem(k));
      renderLogHistory(); out.empty = getComputedStyle(document.getElementById('logwatch-2-d1')).display;
      return out;
    });
    ok(r.one === 111 && r.two === 122 && r.none === null, 'each workout gets the Watch workout its sets were ticked in, a walk is left out ' + JSON.stringify(r));
    ok(r.edited === 111, 'a set edited later does not move the match');
    ok(r.backup, 'the numbers are in backups');
    ok(/122 *Avg bpm150Max bpm300Calories/.test(r.log) && r.empty === 'none', 'a row in the log, and no row without numbers ' + r.log);
    // The summary: nothing before the shortcut has ever been heard from, then waiting, then the numbers.
    const card = () => page.evaluate(() => document.getElementById('summaryWatch').textContent.trim());
    const look = () => page.evaluate(() => new Promise(res => refreshWatch(res)));
    await page.evaluate(() => { Object.keys(localStorage).filter(k => /^wlog:/.test(k)).forEach(k => localStorage.removeItem(k)); startSession('d1'); const e = session.exercises[0]; saveSet(session.week, 'd1', e.id, 0, '40', true, '10', '8'); endSession(); });
    await look(); ok(await card() === '', 'no card before the shortcut is set up');
    await page.evaluate(() => { _cloud.healthWindow = JSON.stringify([{ s: 5, e: 6 }, { s: Date.now() - 60000 }]); }); await look();
    ok(/once you end the workout on your Watch/.test(await card()), 'waits while the Watch workout runs ' + await card());
    await page.evaluate(() => { _cloud.healthWindow = JSON.stringify([{ s: Date.now() - 60000, e: Date.now() }]); }); await look();
    ok(/on the way/.test(await card()), 'the Watch workout has ended ' + await card());
    await page.evaluate(() => { _down = true; }); await look(); ok(/on the way/.test(await card()), 'no signal: unchanged');
    r = await page.evaluate(() => { _down = false; const s = Date.now() - 60000, v = JSON.stringify({ s, e: Date.now(), avg: 118.4, max: 152, cal: null, n: 5 }); _cloud['hk:' + s] = v; let puts = 0; const from = supaClient.from; supaClient.from = t => { const q = from(t), u = q.upsert; q.upsert = d => { puts++; return u(d); }; return q; };
      return new Promise(res => refreshWatch(() => { supaClient.from = from; res(puts); })); });
    ok(r === 0, 'reading the numbers never writes them back');
    ok(await card() === 'From your Watch118Avg bpm152Max bpm', 'the numbers, without calories when there are none ' + await card());
    // Sync Now: the cloud's row wins, a row only this phone has (a restored backup) goes up, and a request that hangs doesn't block it.
    r = await page.evaluate(async () => {
      const k = Object.keys(_cloud).find(x => /^hk:/.test(x)), fuller = _cloud[k], wait = ms => new Promise(f => setTimeout(f, ms));
      localStorage.setItem(k, '{"s":1,"e":2,"avg":1,"max":1,"n":1}'); localStorage.setItem('hk:1700000000000', '{"s":1,"e":2,"avg":1,"max":1,"n":1}');
      forceSyncNow(); await wait(300);
      return { kept: _cloud[k] === fuller && localStorage.getItem(k) === fuller, added: !!_cloud['hk:1700000000000'] };
    });
    ok(r.kept && r.added, 'Sync Now keeps the cloud\'s numbers and adds missing ones ' + JSON.stringify(r));
    r = await page.evaluate(() => { const real = window.setTimeout, from = supaClient.from; window.setTimeout = (f, ms) => real(f, ms === 10000 ? 50 : ms);
      supaClient.from = () => { const q = { then: () => {} }; ['select', 'eq', 'in', 'gte', 'lte'].forEach(m => { q[m] = () => q; }); return q; };
      return new Promise(res => refreshWatch(have => { window.setTimeout = real; supaClient.from = from; res(have); })); });
    ok(r === null, 'a request that never answers is given up');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t103(b) {
    console.log('t103 a paused workout the phone closed: FORGE opens on it, says Resume, keeps the time, and the log counts planned sets');
    const { page, ctx, errs } = await fresh(b, [['lastSetup', 'kb'], ['lastLength', 'short'], ['planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])]]);
    // A second page in the same context stands in for FORGE closed by the phone and opened again (see Known gaps on reload).
    const reopen = async () => { const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) errs.push(String(e)); });
      await p.route(/jsdelivr/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
      await p.addInitScript(() => sessionStorage.setItem('init', '1')); await p.goto(URL); await p.waitForFunction(() => localStorage.getItem('planTimeline') && localStorage.getItem('sessionResume')); await p.waitForTimeout(200);
      await p.evaluate(() => { hideLoginScreen(); initApp(); buildTrackers(); renderDay(); }); return p; };
    const st = (p) => p.evaluate(() => ({ day: document.querySelector('.day-panel.active').id, btn: document.querySelector('#d3 .start-session-btn').textContent.trim(), other: document.querySelector('#d5 .start-session-btn').textContent.trim(),
      tick: document.querySelector('.week-tab[data-day="d3"]').classList.contains('done'), dur: logDuration(getActiveWeek(), 'd3'), place: JSON.parse(localStorage.getItem('sessionResume') || 'null') }));
    const card = (p) => p.evaluate(() => { renderLogHistory(); return [].map.call(document.querySelectorAll('[id$="-d3"].log-session-card .log-stat'), (x) => x.textContent.trim()).slice(0, 4).join('|'); });
    // Week 5, Day 1 done, then half of a Short Day 3.
    const plan = await page.evaluate(() => { for (var w = 1; w <= 5; w++) Object.keys(exercisesForWeek(w)).forEach((d) => { if (w === 5 && d !== 'd1') return; exercisesForWeek(w)[d].forEach((e) => { for (var s = 0; s < 4; s++) saveSet(w, d, e.id, s, '10', true, '10', '8'); }); });
      autoSelectNextDay(); return { w: getActiveWeek(), n: exercisesForWeek(5).d3.map((e) => setsFor(e, 5)) }; });
    ok(plan.w === 5 && plan.n.length === 8 && plan.n.every((n) => n === 2), 'a Short Day 3 is 8 exercises of 2 sets ' + JSON.stringify(plan));
    let r = await st(page); ok(r.day === 'd3' && /^Start Day 3/.test(r.btn), 'before: the button says Start ' + JSON.stringify(r));
    await page.click('#d3 .start-session-btn');
    await page.evaluate(() => { session.startTime -= 30 * 60000; session.wid -= 30 * 60000; var u = JSON.parse(localStorage.getItem('sessionUndo')); u.from = session.wid; localStorage.setItem('sessionUndo', JSON.stringify(u)); });
    await page.click('#sessionPauseBtn'); ok((await st(page)).dur === null, 'no set yet: no time is saved'); await page.click('#sessionPauseBtn');
    await page.evaluate(() => { session.exercises.slice(0, 4).forEach((e) => { for (var s = 0; s < 2; s++) saveSet(5, 'd3', e.id, s, '35', true, '10', '8'); }); renderSessionNav(5); });
    await page.click('#sessionPauseBtn'); r = await st(page);
    ok(r.dur === 30 && r.place.stop === true, 'Pause saves the place and the time so far ' + JSON.stringify(r));
    let p2 = await reopen(); r = await st(p2);
    ok(r.day === 'd3' && !r.tick, 'opened again: still on Day 3, which is not ticked as done ' + JSON.stringify(r));
    ok(/^Resume Day 3/.test(r.btn) && /^Start Day 5/.test(r.other), 'the big button says Resume, only on that day ' + r.btn + ' / ' + r.other);
    let c = await card(p2); ok(c === '8Sets Done|16Planned|50%Completion|30 minDuration ✎', 'the log: 8 of 16 planned, 50%, with the time ' + c);
    await p2.click('#d3 .start-session-btn'); await p2.click('#askCancel');
    r = await p2.evaluate(() => ({ el: sessSecs(), idx: session.currentExIdx, paused: session.paused })); ok(r.el >= 1800 && r.el < 1815 && r.idx === 5 && !r.paused, 'Resume: same place and clock ' + JSON.stringify(r));
    // Time spent paused is not workout time, also when Finish is tapped while paused.
    await p2.click('#sessionPauseBtn'); await p2.evaluate(() => { session.startTime -= 20 * 60000; session.pausedAt -= 20 * 60000; });
    await p2.click('.session-end-btn'); await p2.click('#finishSheet.open .destructive'); r = await st(p2); ok(r.dur === 30, 'Finish while paused leaves the pause out ' + r.dur);
    await p2.click('.summary-done-btn'); r = await st(p2); ok(r.tick && r.day !== 'd3' && /^Resume/.test(r.btn), 'finished early: counts as done and moves on, and can still be resumed ' + JSON.stringify(r));
    // Resumed after Finish: the saved time is only replaced by the next Finish.
    await p2.click('.week-tab[data-day="d3"]'); await p2.click('#d3 .start-session-btn'); await p2.click('#askOk');
    await p2.evaluate(() => { saveSet(5, 'd3', session.exercises[4].id, 0, '35', true, '10', '8'); }); await p2.click('#sessionPauseBtn'); ok((await st(p2)).dur === 30, 'Start over: a finished workout keeps its time until Finish');
    // Too old to resume: back to normal.
    await p2.evaluate(() => { session.live = false; var s = JSON.parse(localStorage.getItem('sessionResume')); s.ts -= 13 * 3600000; localStorage.setItem('sessionResume', JSON.stringify(s)); }); await p2.close();
    p2 = await reopen(); r = await st(p2); ok(/^Start Day 3/.test(r.btn) && r.tick && r.day !== 'd3', '12 hours later: Start again, and on to the next day ' + JSON.stringify(r));
    // Sets of a lift swapped away partway, and sets beyond the plan, count without hiding what is left.
    c = await p2.evaluate(() => { saveSet(5, 'd3', 'gone-lift', 0, '20', true, '10', '8'); saveSet(5, 'd3', exercisesForWeek(5).d3[0].id, 2, '35', true, '10', '8'); return logPlanned(5, 'd3', 11, Date.now()); });
    ok(c === 18, 'planned = done plus planned sets not ticked ' + c);
    // As if logged on 2026-12-20, before lengths; then one set is corrected in the log.
    c = await p2.evaluate(() => { localStorage.removeItem('wlen:w5:d3'); for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf('wlog:w5:d3:')) continue; var d = JSON.parse(localStorage.getItem(k)); d.ts = 1797800000000; localStorage.setItem(k, JSON.stringify(d)); }
      renderLogHistory(); var id = exercisesForWeek(5).d3[0].id; openChipEdit('5', 'd3', id, 0); saveChipEdit('5', 'd3', id, 0); return [loadSet(5, 'd3', id, 0).ts > 1797800000000, lsGet('wlen:w5:d3')]; }); r = await card(p2);
    ok(c[0] && c[1] === 'full' && /^11Sets Done\|11Logged\|100%/.test(r), 'a workout from before lengths were saved keeps its old card: the plan has changed since, also after correcting a set ' + c + r);
    await p2.close();
    // The time of a workout without its Finish: from the saved place, stored once the next workout starts.
    const t = await page.evaluate(() => {
      var o = {}, w = 5, log = () => logDuration(w, 'd5');
      var sit = (day, i, mins) => { activeWeek = w; startSession(day); if (i >= 0) { session.wid = Date.now() - 1000; saveSet(w, day, session.exercises[i].id, 0, '35', true, '10', '8'); renderSessionNav(i + 1); } session.startTime = Date.now() - mins * 60000; togglePauseSession(); closeSession(); };
      sit('d5', -1, 9); o.noSet = log(); sit('d5', 0, 5); o.first = [log(), loadDuration(w, 'd5')]; sit('d5', 1, 40); o.over = log();
      renderLogHistory(); editLogDuration('5', 'd5'); saveLogDuration('5', 'd5'); o.tapped = loadDuration(w, 'd5');
      sit('d3', 5, 3); o.stored = loadDuration(w, 'd5');
      saveDuration(w, 'd3', 33); sit('d3', 6, 55); o.typed = logDuration(w, 'd3'); sit('d5', 2, 7); o.kept = [loadDuration(w, 'd3'), log()];
      // 20 min in when the phone closed it, last set 25 min later in the widget; then the same day again, 13 hours on.
      localStorage.removeItem('wdur:w5:d5'); var s = JSON.parse(localStorage.getItem('sessionResume')), put = (x) => localStorage.setItem('sessionResume', JSON.stringify(Object.assign(s, x))), k = 'wlog:w5:d5:' + exercisesForWeek(5).d5[2].id + ':s0', d = JSON.parse(localStorage.getItem(k));
      put({ secs: 1200, ts: d.ts - 25 * 60000, wid: d.ts - 45 * 60000, stop: false }); o.widget = log(); put({ stop: true }); o.paused = log();
      put({ ts: Date.now() - 13 * 3600000 }); activeWeek = w; startSession('d5'); o.again = loadDuration(w, 'd5'); closeSession();
      return o; });
    ok(t.noSet === null && t.first[0] === 5 && t.first[1] === null && t.over === 40 && t.tapped === null, 'the log shows the time so far of the latest sitting, once a set is logged ' + JSON.stringify(t));
    ok(t.stored === 40 && t.typed === 33 && t.kept[0] === 33 && t.kept[1] === 40, 'the next workout stores it; a time typed in or stored stays ' + JSON.stringify(t));
    ok(t.widget === 45 && t.paused === 20 && t.again === 20, 'sets ticked in the widget afterwards count, unless paused; the same day started 13 hours later keeps the earlier time ' + JSON.stringify(t));
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
};
(async () => {
  const b = await chromium.launch();
  for (const t of which) { try { await tests[t](b); } catch (e) { fails++; console.log('  FAIL ' + t + ' threw: ' + e.message.split('\n')[0]); } }
  await b.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
