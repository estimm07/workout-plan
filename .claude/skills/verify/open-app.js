// Opens FORGE in Chromium the way Evan has it: iPhone size, signed in, through the app's own start-up.
// Nothing real is reached: the Supabase client is a stand-in that keeps its tables in this browser tab
// (window.stubCloud()), and every other outside address is blocked. Set window.stubDown = true for
// no signal; it lasts through a reload, until set to false.
//
//   const { openApp } = require('/path/to/repo/.claude/skills/verify/open-app.js');
//   const app = await openApp({ prefs: { lastSetup: 'gym' } });
//   await app.page.click('.week-tab[data-day="d3"]');
//   await app.shot('day-b');          // prints the PNG path
//   await app.reload();               // real reload, saved data kept
//   await app.close();                // prints page errors and dialogs, exit code 1 if there were any
//
// Options: prefs (saved settings by localStorage key, strings or JSON-able values), signedOut (show the login
// screen), chart (path to a chart.umd.js, for work on charts; otherwise charts are not drawn).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.resolve(__dirname, '../../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/json', '.png': 'image/png' };

function stubSupabase(signedOut) {
  const user = { id: 'u1', email: 'test@example.com' };
  const keys = { workout_sets: ['week', 'day', 'exercise_id', 'set_index'], body_weight: ['date'], user_preferences: ['key'], exercise_videos: ['exercise_name'] };
  const load = () => JSON.parse(sessionStorage.getItem('stubCloud') || '{}');
  const save = c => sessionStorage.setItem('stubCloud', JSON.stringify(c));
  window.stubCloud = load;
  // Kept for the tab, so "no signal, then close and reopen" is still without signal.
  Object.defineProperty(window, 'stubDown', { get: () => sessionStorage.getItem('stubDown') === '1', set: v => sessionStorage.setItem('stubDown', v ? '1' : '') });
  const from = table => {
    let op = 'read', put = [], range = null;
    const conds = [];
    const cond = f => (c, v) => { conds.push(r => f(r[c], v)); return q; };
    const q = {
      select: () => q, order: () => q, range: (a, b) => { range = [a, b]; return q; },
      eq: cond((a, v) => a === v), in: cond((a, v) => v.includes(a)), gte: cond((a, v) => a >= v), lte: cond((a, v) => a <= v),
      delete: () => { op = 'delete'; return q; }, upsert: d => { op = 'put'; put = [].concat(d); return q; },
      then: (ok, bad) => Promise.resolve().then(() => {
        if (window.stubDown) return { data: null, error: { message: 'offline' } };
        const cloud = load(), id = r => keys[table].map(k => r[k]).join('|');
        let rows = cloud[table] || [];
        const hit = r => conds.every(f => f(r));
        if (op === 'read') { const d = rows.filter(hit); return { data: range ? d.slice(range[0], range[1] + 1) : d, error: null }; }
        if (op === 'delete') rows = rows.filter(r => !hit(r));
        else put.forEach(n => { rows = rows.filter(r => id(r) !== id(n)).concat([n]); });
        cloud[table] = rows; save(cloud);
        return { data: null, error: null };
      }).then(ok, bad)
    };
    return q;
  };
  const done = data => Promise.resolve({ data, error: null });
  window.supabase = { createClient: () => ({ from, auth: { getSession: () => done({ session: signedOut ? null : { user } }), signInWithPassword: () => done({ user }), signUp: () => done({ user }) } }) };
}

async function openApp(opts = {}) {
  const server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const home = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const problems = [];
  page.on('pageerror', e => problems.push('page error: ' + e));
  page.on('dialog', d => { problems.push('browser dialog: ' + d.type() + ' ' + d.message()); d.accept(); });
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|ERR_BLOCKED/.test(m.text())) problems.push('console error: ' + m.text()); });
  const js = body => r => r.fulfill({ contentType: 'text/javascript', body });
  await ctx.route(u => u.origin !== home, r => r.abort());
  await ctx.route(/cdn\.jsdelivr\.net/, js('(' + stubSupabase + ')(' + !!opts.signedOut + ');'));
  await ctx.route(/cdnjs\.cloudflare\.com/, js(opts.chart ? fs.readFileSync(opts.chart, 'utf8') : 'window.Chart=function(){this.destroy=function(){};this.update=function(){};};'));
  const prefs = Object.assign({ planTimeline: [{ plan: 'full-body', start: 1 }], lastSetup: 'home', lastLength: 'full' }, opts.prefs);
  await page.addInitScript(p => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    Object.keys(p).forEach(k => localStorage.setItem(k, typeof p[k] === 'string' ? p[k] : JSON.stringify(p[k])));
  }, prefs);
  const ready = () => page.waitForSelector(opts.signedOut ? '#loginScreen' : '#workouts .week-tab');
  await page.goto(home + '/index.html'); await ready();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-'));
  return {
    page, ctx, problems,
    reload: async () => { await page.reload(); await ready(); },
    shot: async name => { await page.waitForTimeout(500); /* sheets slide in */ const f = path.join(dir, name + '.png'); await page.screenshot({ path: f }); console.log('screenshot: ' + f); return f; },
    close: async () => {
      await browser.close(); server.close();
      console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'no page errors, no dialogs');
      if (problems.length) process.exitCode = 1;
    }
  };
}
module.exports = { openApp };
