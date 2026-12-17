// Usage: node tests/p1-logging.js t1 t2 t3   (Playwright checks for set logging, rest timer, RPE chips, double progression)
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
const which = process.argv.slice(2).length ? process.argv.slice(2) : ['t1', 't2', 't3'];
let fails = 0;
function ok(cond, msg) { if (cond) console.log('  ok  ' + msg); else { fails++; console.log('  FAIL ' + msg); } }
async function fresh(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) errs.push(String(e)); });
  await page.route(/jsdelivr/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastSetup', 'home'); sessionStorage.setItem('init', '1'); }
    // Fake screen wake lock that records calls.
    window.__wl = { req: 0, rel: 0, live: null };
    try {
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: function () {
        window.__wl.req++; var ls = []; var l = { released: false, addEventListener: function (n, f) { ls.push(f); }, release: function () { if (l.released) return Promise.resolve(); l.released = true; window.__wl.rel++; ls.forEach(function (f) { f(); }); return Promise.resolve(); } };
        window.__wl.live = l; return Promise.resolve(l);
      } } });
    } catch (e) {}
  });
  if (opts.clock) await page.clock.install();
  await page.goto(URL);
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    hideLoginScreen(); initApp(); buildTrackers(); renderDay();
    window.__beeps = 0; var hb = hipBeep; hipBeep = function (f, ms) { window.__beeps++; return hb(f, ms); };
    window.clearLogs = function () { allLogKeys().forEach(function (k) { localStorage.removeItem(k); }); };
    // Logs a finished workout: sets = [[weight, reps, rpe], ...]
    window.logW = function (w, day, ex, sets) { sets.forEach(function (x, i) { saveSet(w, day, ex, i, String(x[0]), true, String(x[1]), x[2] ? String(x[2]) : ''); }); };
  });
  return { page, ctx, errs };
}
const tests = {
  async t1(b) {
    console.log('t1 double-progression suggestions');
    const { page, ctx, errs } = await fresh(b);
    const r = await page.evaluate(() => {
      const out = {}, S = (w) => getSuggestedWeight('d1', 'goblet-squat', 3, w);
      // 1. any week: last logged week 4, suggesting for week 6 (week 5 skipped); every set at the top of 8–12
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[30, 12], [30, 12], [30, 12]]); out.anyWeek = S(6);
      out.noHistory = getSuggestedWeight('d1', 'goblet-squat', 3, 4);
      // working weight is the most-used one, not the average
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[30, 12], [30, 12], [40, 12]]); out.mode = S(5);
      // 2. inside the range -> repeat, aim for more reps
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[30, 10], [30, 9], [30, 9]]); out.inside = S(5);
      // 3. below the range -> repeat or drop
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[30, 12], [30, 7], [30, 8]]); out.below = S(5);
      // 4. RPE as the brake: 9.5+ holds, 9 repeats, 8 lets it go up
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[30, 12, 10], [30, 12, 9], [30, 12, 10]]); out.rpeHigh = S(5);
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[30, 12, 9], [30, 12, 9], [30, 12, 9]]); out.rpe9 = S(5);
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[30, 12, 8], [30, 12, 8], [30, 12]]); out.rpe8 = S(5);
      // 5. phase drop at week 7 (8–12 -> 5–8)
      clearLogs(); logW(6, 'd1', 'goblet-squat', [[30, 10], [30, 10], [30, 9]]); out.phase = S(7);
      // 6. 55 lb ceiling at home: more reps first, then the next progression step; gym has no cap
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[55, 12], [55, 12], [55, 12]]); out.ceil = S(5);
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[55, 17], [55, 17], [55, 17]]); out.ceilMax = S(5);
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[50, 12], [50, 12], [50, 12]]); out.to55 = S(5);
      localStorage.setItem(setupKey(5, 'd1'), 'gym'); _exCache = {};
      clearLogs(); logW(4, 'd1', 'goblet-squat', [[55, 12], [55, 12], [55, 12]]); out.gym = S(5);
      localStorage.removeItem(setupKey(5, 'd1')); _exCache = {};
      out.bw = getSuggestedWeight('d3', 'pullups', 3, 5);
      out.range = [repRange('3 × 8–12'), repRange('3 × 12'), repRange('3 × 10/side')];
      return out;
    });
    ok(r.anyWeek && r.anyWeek.kind === 'up' && r.anyWeek.weight === 35, 'any week: +5 after a skipped week ' + JSON.stringify(r.anyWeek));
    ok(r.noHistory === null, 'no history -> no suggestion');
    ok(r.mode && r.mode.weight === 35, 'working weight is the most-used weight ' + JSON.stringify(r.mode));
    ok(r.inside && r.inside.kind === 'repeat' && r.inside.weight === 30 && r.inside.reps === 10 && /aim for 10 reps/.test(r.inside.label), 'inside range: repeat, aim for X ' + JSON.stringify(r.inside));
    ok(r.below && r.below.kind === 'hold' && r.below.weight === 30 && /drop to 25/.test(r.below.label), 'below range: repeat or drop ' + JSON.stringify(r.below));
    ok(r.rpeHigh && r.rpeHigh.kind === 'hold', 'RPE 9.5+: repeat or drop ' + JSON.stringify(r.rpeHigh));
    ok(r.rpe9 && r.rpe9.kind === 'repeat' && r.rpe9.weight === 30, 'RPE 9 at the top: repeat ' + JSON.stringify(r.rpe9));
    ok(r.rpe8 && r.rpe8.kind === 'up' && r.rpe8.weight === 35, 'RPE 8 at the top: +5');
    ok(r.phase && r.phase.kind === 'phase' && r.phase.weight === 35 && /35–40/.test(r.phase.label) && /5–8/.test(r.phase.label), 'phase drop: +5 to +10 ' + JSON.stringify(r.phase));
    ok(r.ceil && r.ceil.kind === 'ceiling' && r.ceil.weight === 55 && r.ceil.reps === 13, '55 lb: add reps ' + JSON.stringify(r.ceil));
    ok(r.ceilMax && r.ceilMax.kind === 'ceiling' && /4-second lowering/.test(r.ceilMax.label), '55 lb maxed: next step ' + JSON.stringify(r.ceilMax));
    ok(r.to55 && r.to55.weight === 55 && r.to55.kind === 'up', '50 -> 55 still allowed');
    ok(r.gym && r.gym.weight === 60, 'gym has no 55 cap ' + JSON.stringify(r.gym));
    ok(r.bw === null, 'bodyweight lifts get no suggestion');
    ok(JSON.stringify(r.range) === JSON.stringify([{ lo: 8, hi: 12 }, { lo: 12, hi: 12 }, { lo: 10, hi: 10 }]), 'rep range parsing');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t2(b) {
    console.log('t2 one-tap logging, number pad, RPE chips');
    const { page, ctx, errs } = await fresh(b);
    await page.evaluate(() => {
      logW(4, 'd1', 'goblet-squat', [[30, 12], [30, 12], [30, 11]]);
      logW(4, 'd1', 'incline-press', [[25, 12], [25, 12], [25, 12]]);
      localStorage.setItem(setupKey(5, 'd1'), 'home');
    });
    await page.evaluate(() => { getActiveWeek = function () { return 5; }; startSession('d1'); renderSessionNav(1 + session.exercises.findIndex(e => e.id === 'goblet-squat')); });
    const g = await page.evaluate(() => {
      const w = document.getElementById('sinp-goblet-squat-0'), r = document.getElementById('sreps-goblet-squat-0');
      return { w: w.value, wPre: w.classList.contains('prefilled'), wMode: w.getAttribute('inputmode'), r: r.value, rPre: r.classList.contains('prefilled'), rMode: r.getAttribute('inputmode'),
        sugg: document.querySelector('.session-suggestion').textContent, fs: getComputedStyle(document.querySelector('.session-suggestion')).fontSize,
        r2: document.getElementById('sreps-goblet-squat-2').value, w2: document.getElementById('sinp-goblet-squat-2').value };
    });
    ok(g.w === '30' && g.wPre, 'weight prefilled from suggestion (repeat 30) ' + JSON.stringify(g));
    ok(g.r === '12' && g.rPre, 'reps prefilled');
    ok(g.wMode === 'decimal' && g.rMode === 'numeric', 'number keypad inputmodes');
    ok(parseFloat(g.fs) >= 14, 'suggestion at 14px+ (' + g.fs + ')');
    ok(/Repeat 30/.test(g.sugg), 'suggestion text ' + g.sugg);
    // one tap on ✓
    await page.click('#sdone-goblet-squat-0');
    const a = await page.evaluate(() => ({ set: loadSet(5, 'd1', 'goblet-squat', 0), rest: session.restActive && session.restRemaining > 0, popup: !!document.getElementById('rpePopup'), chips: document.querySelectorAll('#rpe-goblet-squat-0 .rpe-chip').length, pre: document.getElementById('sinp-goblet-squat-0').classList.contains('prefilled') }));
    ok(a.set.done && a.set.weight === '30' && a.set.reps === '12', 'tap ✓ saves shown values ' + JSON.stringify(a.set));
    ok(a.rest, 'rest starts immediately');
    ok(!a.popup, 'no RPE popup');
    ok(a.chips === 5, 'RPE chips under the set');
    ok(!a.pre, 'saved values lose the prefilled style');
    await page.click('#rpe-goblet-squat-0 .rpe-chip[data-rpe="8"]');
    ok(await page.evaluate(() => loadSet(5, 'd1', 'goblet-squat', 0).rpe === '8' && document.querySelector('#rpe-goblet-squat-0 .rpe-chip.on').textContent === '8'), 'chip saves RPE');
    // editing set 2 carries over to set 3 while it is still prefilled
    await page.fill('#sreps-goblet-squat-1', '10');
    ok(await page.evaluate(() => document.getElementById('sreps-goblet-squat-2').value === '10'), 'edit cascades to later prefilled sets');
    await page.click('#sdone-goblet-squat-1');
    const c = await page.evaluate(() => ({ s1: loadSet(5, 'd1', 'goblet-squat', 1), oldChips: !!document.getElementById('rpe-goblet-squat-0'), newChips: !!document.getElementById('rpe-goblet-squat-1') }));
    ok(c.s1.done && c.s1.reps === '10' && c.s1.weight === '30', 'set 2 saved ' + JSON.stringify(c.s1));
    ok(!c.oldChips && c.newChips, 'chips move to the latest set');
    // still editable afterward, and re-render keeps saved values
    await page.fill('#sinp-goblet-squat-1', '32.5');
    await page.evaluate(() => renderSessionNav(session.currentExIdx));
    ok(await page.evaluate(() => loadSet(5, 'd1', 'goblet-squat', 1).weight === '32.5' && document.getElementById('sinp-goblet-squat-1').value === '32.5'), 'editable after logging');
    // log chip editing has number pads too
    await page.evaluate(() => { endSession(); closeSession(); renderLogHistory(); toggleLogCard('5', 'd1'); openChipEdit('5', 'd1', 'goblet-squat', 0); });
    ok(await page.evaluate(() => { const ins = document.querySelectorAll('.log-chip-edit input'); return ins[0].getAttribute('inputmode') === 'decimal' && ins[1].getAttribute('inputmode') === 'numeric'; }), 'log chip inputs use number pads');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  },
  async t3(b) {
    console.log('t3 rest timer + wake lock');
    const { page, ctx, errs } = await fresh(b, { clock: true });
    await page.evaluate(() => { startSession('d1'); renderSessionNav(1); });
    await page.clock.runFor(100);
    ok(await page.evaluate(() => window.__wl.req === 1 && !!_wakeLock), 'wake lock requested on start');
    await page.evaluate(() => { window.__beeps = 0; startSessionRest(90); });
    await page.clock.runFor(30000);
    ok(await page.evaluate(() => session.restRemaining === 60), 'counts down (60 left after 30 s)');
    // phone locked: timers frozen but the clock moves 40 s; the page becomes visible again
    await page.evaluate(() => { window.__wl.live.release(); });
    await page.clock.setSystemTime(await page.evaluate(() => Date.now() + 40000));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const v = await page.evaluate(() => ({ r: session.restRemaining, txt: document.getElementById('sessionRestCount').textContent, req: window.__wl.req }));
    ok(v.r === 20 && v.txt === '20', 'correct after lock: ' + JSON.stringify(v));
    ok(v.req === 2, 'wake lock re-requested on return');
    await page.clock.runFor(21000);
    await page.clock.runFor(1000);
    const z = await page.evaluate(() => ({ r: session.restRemaining, beeps: window.__beeps, txt: document.getElementById('sessionRestCount').textContent }));
    ok(z.r === 0 && z.txt === 'GO!', 'reaches zero');
    ok(z.beeps === 3, 'beeps at zero (' + z.beeps + ')');
    await page.clock.runFor(5000);
    ok(await page.evaluate(() => window.__beeps === 3), 'beeps only once');
    await page.evaluate(() => { startSessionRest(60); skipRest(); });
    await page.clock.runFor(61000);
    ok(await page.evaluate(() => window.__beeps === 3), 'skipped rest stays silent');
    await page.evaluate(() => endSession());
    ok(await page.evaluate(() => window.__wl.rel >= 2 && !_wakeLock), 'wake lock released at end');
    ok(errs.length === 0, 'no page errors ' + errs.join('|'));
    await ctx.close();
  }
};
(async () => {
  const b = await chromium.launch();
  for (const t of which) { try { await tests[t](b); } catch (e) { fails++; console.log('  FAIL ' + t + ' threw: ' + e.message.split('\n')[0]); } }
  await b.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
