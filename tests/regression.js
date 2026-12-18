// Regression suite: broad checks on the core flows of FORGE (plan data, logging, workout mode,
// hips, notes, backup, navigation, offline files and the ground rules).
// Usage: node tests/regression.js          runs all 35 checks
//        node tests/regression.js r5 r12   runs only the named groups' checks (any r1..r35)
// Needs Playwright (Chromium). Uses the same stubs as tests/swaps-timers.js, so it works offline.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const URL = 'file://' + path.join(ROOT, 'index.html');
const only = process.argv.slice(2);
let fails = 0, passes = 0;
const dialogs = [];
const results = [];
function check(id, name, cond, detail) {
  if (only.length && only.indexOf(id) === -1) return;
  if (cond) { passes++; console.log('  ok   ' + id + ' ' + name); }
  else { fails++; console.log('  FAIL ' + id + ' ' + name + (detail ? ' :: ' + detail : '')); }
}
const want = id => !only.length || only.indexOf(id) !== -1;

async function fresh(browser, prep) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => { if (!/reading 'auth'/.test(String(e))) errs.push(String(e)); });
  page.on('dialog', d => { dialogs.push(d.type()); d.accept(); });
  await page.route(/jsdelivr/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:null}});}}};}};' }));
  await page.route(/cdnjs/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.Chart=function(){this.destroy=function(){};this.update=function(){};};' }));
  await page.addInitScript(p => { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('planTimeline', JSON.stringify([{ plan: 'full-body', start: 1 }])); localStorage.setItem('lastSetup', 'home'); (p || []).forEach(([k, v]) => localStorage.setItem(k, v)); sessionStorage.setItem('init', '1'); } }, prep);
  await page.goto(URL);
  await page.waitForTimeout(200);
  await page.evaluate(() => { hideLoginScreen(); initApp(); buildTrackers(); renderDay(); });
  return { page, ctx, errs };
}

(async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scripts = html.match(/<script>[\s\S]*?<\/script>/g) || [];
  const inline = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');
  const b = await chromium.launch();
  let page, ctx, errs;

  // ── Group 1: plan data ───────────────────────────────────────────
  ({ page, ctx, errs } = await fresh(b));
  const plan = await page.evaluate(() => {
    var p = PLANS['full-body'], ex = {}, missingInfo = [], missingMuscle = [], badSets = [];
    var rows = [];
    p.days.forEach(function (d) { (d.blocks || []).forEach(function (bl) { (bl.items || []).forEach(function (it) { if (it.table) it.table.rows.forEach(function (r) { if (r && r.ex) rows.push({ day: d.id, r: r }); }); }); }); });
    rows.forEach(function (o) {
      var ids = [o.r.ex].concat((o.r.alts || []).map(function (a) { return a.ex; })).concat(o.r.kb && o.r.kb.ex ? [o.r.kb.ex] : []).concat(o.r.gym && o.r.gym.ex ? [o.r.gym.ex] : []);
      ids.forEach(function (id) { ex[id] = 1; if (!EX_INFO[id] && missingInfo.indexOf(id) < 0) missingInfo.push(id); if (!MUSCLE_MAP[id] && missingMuscle.indexOf(id) < 0) missingMuscle.push(id); });
    });
    return {
      weeks: p.weeks, days: p.days.map(function (d) { return d.id + ':' + (d.start ? 1 : 0); }).join(),
      rest: p.restDays.join(), phases: p.phases.map(function (x) { return x.weeks.join('-'); }).join('|'),
      rowCount: rows.length, ids: Object.keys(ex).length, missingInfo: missingInfo, missingMuscle: missingMuscle,
      sets: [1, 4, 7].map(function (w) { return setsFor(exercisesForWeek(w)['d1'][0], w); }).join(),
      week1: ['d1', 'd3', 'd5'].map(function (d) { return exercisesForWeek(1)[d].length; }).join()
    };
  });
  check('r1', 'the app boots with no page errors', errs.length === 0, errs.join('|'));
  check('r2', 'Full Body plan is 8 weeks with three training days and four rest days', plan.weeks === 8 && plan.days === 'd1:1,d2:0,d3:1,d4:0,d5:1,d6:0,d7:0' && plan.rest === 'd2,d4,d6,d7', plan.days + ' ' + plan.rest);
  check('r3', 'phases cover weeks 1-8 as Foundation, Build, Strength', plan.phases === '1-2-3|4-5-6|7-8', plan.phases);
  check('r4', 'every plan exercise and swap has cues (EX_INFO)', plan.missingInfo.length === 0, plan.missingInfo.join());
  check('r5', 'every plan exercise and swap has a muscle group (MUSCLE_MAP)', plan.missingMuscle.length === 0, plan.missingMuscle.join());
  check('r6', 'working sets go 2 / 3 / 3 across the phases for the main lifts', plan.sets === '2,3,3', plan.sets);
  check('r7', 'each training day lists its exercises (8 / 8 / 9 in week 1)', plan.week1 === '8,8,9', plan.week1);
  await ctx.close();

  // ── Group 2: set logging, history, PRs, suggestions ──────────────
  ({ page, ctx, errs } = await fresh(b));
  const log = await page.evaluate(() => {
    var o = {};
    saveSet(1, 'd1', 'incline-press', 0, '40', true, '12', '7');
    saveSet(1, 'd1', 'incline-press', 1, '40', true, '12', '8');
    saveSet(1, 'd1', 'incline-press', 2, '', false, '', '');
    o.key = sKey(1, 'd1', 'incline-press', 0);
    o.stored = JSON.parse(localStorage.getItem(o.key));
    o.loaded = loadSet(1, 'd1', 'incline-press', 1);
    o.empty = loadSet(5, 'd3', 'rdl', 0);
    o.keys = allLogKeys().length;
    o.e1 = Math.round(epley1RM(40, 12));
    o.e1zero = epley1RM(0, 12);
    o.pr = getAllPRs()['incline-press'];
    o.sugg = getSuggestedWeight('d1', 'incline-press', 3, 2, exercisesForWeek(2)['d1'].filter(function (e) { return e.slot === 'incline-press'; })[0]);
    o.hist = exerciseHistory('incline-press');
    saveBW('2026-01-05', 188.4); o.bw = loadBW('2026-01-05'); o.bwNone = loadBW('2026-01-06'); o.bwKeys = allBWKeys().length;
    return o;
  });
  check('r8', 'saved sets use the wlog:w{week}:{day}:{ex}:s{n} key and round-trip', log.key === 'wlog:w1:d1:incline-press:s0' && log.stored.weight === '40' && log.stored.done === true && log.loaded.reps === '12' && log.loaded.rpe === '8', JSON.stringify(log.stored));
  check('r9', 'an unlogged set loads as empty', log.empty.done === false && log.empty.weight === '', JSON.stringify(log.empty));
  check('r10', 'allLogKeys counts every saved set', log.keys === 3, String(log.keys));
  check('r11', 'estimated 1RM uses Epley and is 0 without weight or reps', log.e1 === 56 && log.e1zero === 0, log.e1 + ' ' + log.e1zero);
  check('r12', 'a done set creates a PR entry with weight and 1RM', !!log.pr && log.pr.val === 40 && log.pr.e1rm === 56, JSON.stringify(log.pr));
  check('r13', 'next week suggests a weight from last week (repeat or add)', !!log.sugg && log.sugg.weight >= 40, JSON.stringify(log.sugg));
  check('r14', 'exercise history reports the lift', !!log.hist && JSON.stringify(log.hist).indexOf('40') >= 0, JSON.stringify(log.hist).slice(0, 120));
  check('r15', 'body weight saves under bw:date and reads back', log.bw === 188.4 && log.bwNone === null && log.bwKeys === 1, log.bw + ' ' + log.bwNone);
  check('r16', 'logging a set never throws', errs.length === 0, errs.join('|'));
  await ctx.close();

  // ── Group 3: workout mode ────────────────────────────────────────
  ({ page, ctx, errs } = await fresh(b));
  await page.evaluate(() => { startSession('d1'); renderSessionNav(1); });
  const s0 = await page.evaluate(() => ({ n: session.exercises.length, day: session.day, week: session.week, name: document.querySelector('.session-ex-name') && document.querySelector('.session-ex-name').textContent, sets: document.querySelectorAll('.session-set-row, [id^="srow-"]').length }));
  check('r17', 'Start workout opens workout mode on the first exercise', s0.day === 'd1' && s0.n === 8 && /Goblet/.test(s0.name || '') && s0.sets >= 2, JSON.stringify(s0));
  await page.evaluate(() => { document.querySelector('[id^="sinp-"]').value = '25'; document.querySelector('[id^="sreps-"]').value = '12'; document.querySelector('[id^="sdone-"]').click(); });
  const s1 = await page.evaluate(() => ({ saved: loadSet(session.week, 'd1', 'goblet-squat', 0), rest: session.restActive || session.restRemaining > 0 || session.restTotal > 0 }));
  check('r18', 'tapping done logs the set and starts a rest', s1.saved.done === true && s1.saved.weight === '25' && s1.saved.reps === '12' && s1.rest, JSON.stringify(s1));
  await page.evaluate(() => { requestFinish(); });
  check('r19', 'Finish asks for confirmation first', await page.evaluate(() => document.getElementById('finishSheet').classList.contains('open')));
  await page.evaluate(() => { confirmFinish(); });
  const s2 = await page.evaluate(() => ({ summary: !!document.querySelector('.summary-cooldown-row, #summaryNote, .summary-stat'), note: !!document.getElementById('summaryNote') }));
  check('r20', 'finishing shows the summary with the note box', s2.summary && s2.note, JSON.stringify(s2));
  await page.evaluate(() => { document.getElementById('summaryNote').value = 'felt strong'; saveNote(1, 'd1', 'felt strong'); });
  check('r21', 'a workout note saves per week and day (wnote:w1:d1)', await page.evaluate(() => localStorage.getItem('wnote:w1:d1') === 'felt strong' && loadNote(1, 'd1') === 'felt strong' && loadNote(1, 'd3') === ''));
  await page.evaluate(() => { startSession('d3'); });
  const pair = await page.evaluate(() => session.exercises.filter(function (e) { return e.pair; }).map(function (e) { return e.slot + '>' + e.pair; }).join());
  check('r22', 'Day B starts with its shoulder press + pull-ups superset', /shoulder-press>pullups/.test(pair), pair);
  check('r23', 'workout mode runs with no page errors', errs.length === 0, errs.join('|'));
  await ctx.close();

  // ── Group 4: hips ────────────────────────────────────────────────
  ({ page, ctx, errs } = await fresh(b));
  const hips = await page.evaluate(() => {
    var o = {};
    o.moves = HIP_DAILY.length;
    o.before = hipStreak();
    markHipsDoneToday();
    o.after = hipStreak();
    o.state = loadHipDay(hipDateStr());
    saveHipChecks([{ date: '2026-01-02', morning: 4 }]);
    o.checks = loadHipChecks().length;
    setHasHipHook(true); o.hook = hasHipHook(); setHasHipHook(false); o.hookOff = hasHipHook();
    return o;
  });
  check('r24', 'Daily Hips has 9 moves and the streak starts at 0', hips.moves === 9 && hips.before === 0, hips.moves + ' ' + hips.before);
  check('r25', 'completing hips sets c=1 under hips:date and the streak becomes 1', hips.state.c === 1 && hips.after === 1, JSON.stringify(hips.state) + ' ' + hips.after);
  check('r26', 'hip self-checks and the Hip Hook setting persist', hips.checks === 1 && hips.hook === true && hips.hookOff === false);
  await ctx.close();

  // ── Group 5: backup and sync keys ────────────────────────────────
  ({ page, ctx, errs } = await fresh(b));
  const bk = await page.evaluate(() => {
    var o = {};
    saveSet(2, 'd1', 'incline-press', 0, '45', true, '10', '');
    saveNote(2, 'd1', 'backup me', false);
    saveBW('2026-02-01', 190);
    o.keys = ['wlog:w2:d1:incline-press:s0', 'wnote:w2:d1', 'bw:2026-02-01', 'hips:2026-02-01', 'wdur:w1:d1', 'planTimeline', 'lastSetup', 'hasHipHook', 'hipHookSecs'].filter(isBackupKey).length;
    o.junk = isBackupKey('sb-token') || isBackupKey('random');
    var payload = { app: 'FORGE', version: 1, exportedAt: new Date().toISOString(), keys: {} };
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (isBackupKey(k)) payload.keys[k] = localStorage.getItem(k); }
    localStorage.clear();
    restoreBackupText(JSON.stringify(payload));
    o.sheet = document.getElementById('askSheet').classList.contains('open');
    o.beforeOk = loadSet(2, 'd1', 'incline-press', 0).weight;
    document.getElementById('askOk').click();
    o.restoredSet = loadSet(2, 'd1', 'incline-press', 0).weight;
    o.restoredNote = loadNote(2, 'd1');
    o.restoredBW = loadBW('2026-02-01');
    // a newer set on the device is kept
    saveSet(2, 'd1', 'incline-press', 0, '50', true, '10', '');
    var old = JSON.parse(JSON.stringify(payload)); var d = JSON.parse(old.keys['wlog:w2:d1:incline-press:s0']); d.weight = '45'; d.ts = 1; old.keys['wlog:w2:d1:incline-press:s0'] = JSON.stringify(d);
    restoreBackupText(JSON.stringify(old)); document.getElementById('askOk').click();
    o.kept = loadSet(2, 'd1', 'incline-press', 0).weight;
    var before = localStorage.length; restoreBackupText('not json'); restoreBackupText(JSON.stringify({ app: 'other', keys: {} }));
    o.badSafe = localStorage.length === before && !document.getElementById('askSheet').classList.contains('open');
    return o;
  });
  check('r27', 'backup covers logs, notes, weights, hips, durations and settings (and not junk)', bk.keys === 9 && !bk.junk, bk.keys + ' ' + bk.junk);
  check('r28', 'restore asks in an in-app sheet first, then brings back sets, notes and body weight after a wipe', bk.sheet === true && bk.beforeOk === '' && bk.restoredSet === '45' && bk.restoredNote === 'backup me' && bk.restoredBW === 190, JSON.stringify([bk.restoredSet, bk.restoredNote, bk.restoredBW]));
  check('r29', 'restore keeps a newer set already on the device', bk.kept === '50', bk.kept);
  check('r30', 'bad backup files change nothing', bk.badSafe);
  await ctx.close();

  // ── Group 6: navigation and rendering ────────────────────────────
  ({ page, ctx, errs } = await fresh(b));
  const nav = await page.evaluate(() => {
    var o = { shown: [] };
    ['nutrition', 'progress', 'more', 'workouts'].forEach(function (id, i) {
      showSection(id, document.querySelectorAll('.nav-btn')[[1, 2, 3, 0][i]]);
      o.shown.push(id + ':' + document.getElementById(id).classList.contains('active') + ':' + document.querySelectorAll('.section.active').length);
    });
    o.tabs = document.querySelectorAll('.week-tab').length;
    o.emoji = /\p{Extended_Pictographic}/u.test(document.body.innerText);
    o.sw = document.querySelectorAll('svg.ic').length;
    return o;
  });
  check('r31', 'the four tabs each show their own section', nav.shown.join() === 'nutrition:true:1,progress:true:1,more:true:1,workouts:true:1', nav.shown.join());
  check('r32', 'the Workouts tab draws the week tabs and icons, with no emoji', nav.tabs >= 7 && nav.sw > 10 && !nav.emoji, JSON.stringify([nav.tabs, nav.sw, nav.emoji]));
  check('r33', 'navigating and rendering throws no errors', errs.length === 0, errs.join('|'));
  await ctx.close();

  // ── Group 7: files and ground rules ──────────────────────────────
  const rules = {
    syntax: (() => { try { new Function(inline.replace(/^<script>|<\/script>$/g, '')); return true; } catch (e) { return e.message; } })(),
    es6: (() => {
      // strip strings, comments and regex-ish noise, then look for let/const/arrow/template syntax
      let s = inline.replace(/^<script>|<\/script>$/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1').replace(/'(?:\\.|[^'\\\n])*'/g, "''").replace(/"(?:\\.|[^"\\\n])*"/g, '""');
      const hits = [];
      if (/\b(?:let|const)\s+[A-Za-z_$][\w$]*\s*[=;,]/.test(s)) hits.push('let/const');
      if (/\)\s*=>|[A-Za-z_$][\w$]*\s*=>/.test(s)) hits.push('arrow');
      if (/`/.test(s)) hits.push('template literal');
      return hits.join();
    })(),
    dialogs: (inline.match(/(?:^|[^.\w])(?:alert|prompt|confirm)\(|window\.(?:alert|prompt|confirm)\(/g) || []).length,
    external: Array.from(new Set((html.match(/https?:\/\/[a-z0-9.-]+/gi) || []).map(u => u.replace(/^https?:\/\//, '').toLowerCase()))).filter(h => !/(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|www\.w3\.org|youtube\.com|www\.youtube\.com|youtu\.be|supabase\.co|ko-fi\.com|tabler\.io)$/.test(h) && !/\.supabase\.co$/.test(h)),
    files: ['sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'README.md', 'docs/FORGE_HANDOFF.md', 'tests/swaps-timers.js'].filter(f => !fs.existsSync(path.join(ROOT, f)))
  };
  check('r34', 'the inline script parses and is ES5 (no let/const, arrows or template literals), with no alert, confirm or prompt, and no browser dialog opened during the run', rules.syntax === true && rules.es6 === '' && rules.dialogs === 0 && dialogs.length === 0, JSON.stringify([rules.syntax, rules.es6, rules.dialogs, dialogs]));
  check('r35', 'offline files exist and the page links only to the allowed hosts', rules.files.length === 0 && rules.external.length === 0, 'missing ' + rules.files.join() + ' / hosts ' + rules.external.join());

  await b.close();
  console.log(fails ? 'FAILED ' + fails + ' of ' + (fails + passes) : 'ALL PASS (' + passes + ')');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL regression threw: ' + e.message); process.exit(1); });
