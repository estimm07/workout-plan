// FORGE daily routines: Daily Hips and Daily Posture as two rings, and today's moves as a checklist that ticks
// straight into FORGE through the forge-status function (GET reads, POST ticks one move).
const STATUS = "https://zvcpzvxngfijqzluwyxc.supabase.co/functions/v1/forge-status";
const HIPS = "#F0A33A", POSTURE = "#6B96FF", TRACK = "#F4F4F52E";

// from start.js, as they are
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const { t, second, round, root, muted } = system({ ground: "#111216", well: "#1D1F25", ink: "#F4F4F5", gray: "#F4F4F5B3", muted: "#F4F4F58C", accent: HIPS });
const keyOf = day => { const p = partsOf(day); return p.year + "-" + String(p.month).padStart(2, "0") + "-" + String(p.n).padStart(2, "0"); };
const HIP_NAMES = ["Windshield Wipers", "Couch Stretch", "Figure-4 Stretch", "90/90 Hold — Right", "90/90 Hold — Right Leg Back", "Lying Band Hamstring Stretch", "Glute Bridges", "Seated Hip Flexor Lift-Off", "90/90 Lift-Offs"];
const POSTURE_NAMES = ["Foam Roller Thoracic Extension", "Open Books", "Chin Tucks", "Wall Slides", "Prone Y-T Raises", "Band Face Pulls", "Doorway Chest Stretch"];

// One routine for today, from the status: ticks, done, scheduled, streak (scheduled days only), days to its check, each move.
function routine(ctx, which) {
  const data = ctx.state.data, r = data ? data[which] : null, today = dayOf(ctx.now, ctx.timeZone), hips = which === "hips";
  const freq = !hips && r && r.freq === "maint" ? "maint" : "daily", maint = (r && r.maintDays) || [2, 4, 6];
  const sched = day => hips || freq === "daily" || maint.includes(partsOf(day).weekday);
  const cell = day => { const e = r && r.days ? r.days[keyOf(day)] : null; return Array.isArray(e) ? e : [0, 0]; };
  const doneOn = day => cell(day)[1] === 1;
  let streak = 0;
  for (let day = doneOn(today) ? today : today - 1, i = 0; i < 400; day--, i++) { if (!sched(day)) continue; if (!doneOn(day)) break; streak++; }
  const last = r && r.lastCheck ? dayOf(r.lastCheck) : NaN, checkIn = isNaN(last) ? null : last + ((r && r.recheckDays) || 14) - today;
  const moves = (r && r.moves) || (hips ? 9 : 7), ticks = Math.min(cell(today)[0], moves), done = doneOn(today);
  const names = (r && Array.isArray(r.names) && r.names.length === moves ? r.names : hips ? HIP_NAMES : POSTURE_NAMES).slice(0, moves);
  const list = r && r.ticked && r.ticked[keyOf(today)];
  const marks = Array.from({ length: moves }, (_, i) => (Array.isArray(list) ? list[i] === 1 : i < ticks));
  return { which, name: hips ? "Hips" : "Posture", check: hips ? "Hip recheck" : "Posture Check", color: hips ? HIPS : POSTURE, known: !!r, today, moves, ticks, done, sched: sched(today), streak, checkIn, doneOn, schedOn: sched, freq, names, marks };
}
const state = r => (!r.known ? "–" : r.done ? "done" : !r.sched ? "rest day" : r.moves - r.ticks + " left");
const checkWord = r => (!r.known ? "–" : r.checkIn === null ? "not taken yet" : r.checkIn <= 0 ? "due now" : r.checkIn === 1 ? "due tomorrow" : "in " + r.checkIn + " days");
const label = r => r.name + ", " + (r.known ? state(r) : "no data yet");
const toGo = (h, p) => [h, p].reduce((n, r) => n + (r.sched && !r.done ? r.moves - r.ticks : 0), 0);
// The motif: two activity rings, hips outside, posture inside. A done ring is full; a rest day is a faint ring.
function rings(h, p, d) {
  const w = Math.round(d * 0.14), gap = Math.round(w * 0.3), inner = d - 2 * (w + gap);
  const arc = (r, size) => ZStack({ width: size, height: size },
    Circle({ stroke: TRACK, lineWidth: w, width: size - w, height: size - w }),
    Circle({ trim: [0, r.done ? 1 : r.ticks / r.moves], stroke: r.color, lineWidth: w, lineCap: "round", rotation: -90, width: size - w, height: size - w, accentable: true, opacity: !r.sched && !r.done ? 0.35 : 1, hidden: !(r.done || r.ticks > 0) }));
  const mid = h.done && p.done ? Icon("check", { font: d > 100 ? 28 : 20, weight: "bold", color: "#F4F4F5", label: "Both done" }) : null;
  return ZStack({ width: d, height: d, label: label(h) + "; " + label(p) }, arc(h, d), arc(p, inner), mid);
}
// A routine: its name and streak small, how much is left big.
const pair = r => VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
  t(r.name + (r.known ? " · " + count(r.streak, "day") : ""), 15, "semibold", { color: r.color }),
  t(r.known ? state(r) : "–", 20, "bold", { contentTransition: "numericText", minScale: 0.7 }));

// One move: a tick button in its routine's color, and its name.
function moveRow(r, i, h, font) {
  const on = r.marks[i];
  return HStack({ spacing: 6, height: h, maxWidth: "infinity" },
    Button({ action: "tick", args: { r: r.which, i } }, Icon(on ? "check-circle" : "circle", { font: 20, style: on ? "fill" : undefined, color: r.color, width: 32, height: 32, label: (on ? "Done, " : "Not done, ") + r.name + ", " + r.names[i], effect: { value: on } })),
    Text(r.names[i], { font, weight: on ? "regular" : "medium", color: on ? muted : undefined, lineLimit: font < 15 ? 3 : 2, lineGap: 0, maxWidth: "infinity", frameAlign: "leading" }));
}
function moves(ctx, h, p, rowH, title, o = {}) {
  const rows = [h, p].flatMap(r => r.names.map((_, i) => moveRow(r, i, rowH, o.font || 15)));
  const head = Header({ height: o.head || 32, padding: { trailing: o.refresh === false ? 0 : 32 } }, t(title, 15, "semibold", { maxWidth: "infinity", frameAlign: "leading", minScale: 0.8 }));
  if (o.refresh === false) return List({ id: "moves", spacing: 0 }, head, rows);
  return ZStack({ align: "topTrailing", ...FULL }, List({ id: "moves", spacing: 0 }, head, rows),
    round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "trailing" }));
}

// The week: 1 row of marks for each routine, a rest day is blank.
function week(ctx, h, p, width) {
  const days = daysFrom(h.today - 6, 7), labelW = 64, w = width - labelW - 8, g = 0.3, c = w / (7 + 6 * g);
  const marks = r => Dots({ data: days.map(day => (r.known && !r.schedOn(day) ? null : day <= r.today && r.doneOn(day) ? 1 : 0)), columns: 7, gap: g, color: r.color, today: days.indexOf(r.today), width: w, height: c, label: r.name + ", last 7 days" });
  const line = r => HStack({ spacing: 8 }, second(r.name, 13, { width: labelW, frameAlign: "leading" }), marks(r));
  return VStack({ spacing: 6, align: "leading" },
    HStack({ spacing: 8 }, second("7 days", 13, { width: labelW, frameAlign: "leading" }), HStack({ spacing: c * g, width: w }, days.map(day => sayDay(day, ctx.locale, { weekday: "narrow" })).map(s => Text(s, { font: 13, color: muted, width: c, textAlign: "center", lineLimit: 1 })))),
    line(h), line(p));
}
const checks = (h, p) => HStack({ spacing: 16, maxWidth: "infinity" }, [h, p].map(r => VStack({ align: "leading", spacing: 4, maxWidth: "infinity", frameAlign: "leading" }, t(r.check, 13, "semibold"), second(checkWord(r), 13, { color: r.known && r.checkIn !== null && r.checkIn <= 0 ? r.color : undefined }))));

// Ticks one move: shown at once, then saved in FORGE; the reply is the new status.
async function setMove(ctx, which, i, value) {
  const data = ctx.state.data, r = data && data[which];
  if (!r) return;
  const key = keyOf(dayOf(ctx.now, ctx.timeZone)), n = r.moves || (which === "hips" ? 9 : 7);
  r.ticked = r.ticked || {};
  const cell = (r.days && r.days[key]) || [0, 0], list = r.ticked[key] || Array.from({ length: n }, (_, j) => (j < cell[0] ? 1 : 0));
  list[i] = value ? 1 : 0;
  r.ticked[key] = list;
  const all = list.every(x => x === 1);
  r.days = r.days || {};
  r.days[key] = [list.filter(x => x === 1).length, which === "hips" ? (all || cell[1] === 1 ? 1 : 0) : all ? 1 : 0];
  const res = await fetch(STATUS, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ routine: which, day: key, index: i, value }) });
  if (!res.ok) throw new Error("HTTP " + res.status + " saving the tick: " + (await res.text()).slice(0, 200));
  const j = await res.json();
  if (j && j.v === 1 && j.hips && j.posture) ctx.state.data = j;
}

widget = {
  layout: 2,
  initialState: { data: null },
  refreshMinutes: 30,
  async load(ctx) {
    const r = await fetch(STATUS);
    if (!r.ok) throw new Error("HTTP " + r.status + " for forge-status: " + (await r.text()).slice(0, 200));
    const j = await r.json();
    if (!j || j.v !== 1 || !j.hips || !j.posture) throw new Error("bad shape for forge-status");
    ctx.state.data = j;
  },
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    async tick(ctx, args) { const r = routine(ctx, args.r); if (!r.known) return; await setMove(ctx, args.r, args.i, !r.marks[args.i]); },  },
  render(ctx) {
    const f = ctx.family, h = routine(ctx, "hips"), p = routine(ctx, "posture"), W = ctx.width - 40, H = ctx.height - 40, card = { ...root, spacing: 0, align: "leading" };
    const left = toGo(h, p), title = !h.known ? "Today" : left ? left + " to go" : "All done";
    if (f === "small") return VStack(card, moves(ctx, h, p, Math.floor((H - 28) / 2), title, { font: 13, head: 28, refresh: false }));
    if (f === "medium") {
      return HStack({ ...card, spacing: 16, align: "center" },
        VStack({ width: 84, maxHeight: "infinity" }, rings(h, p, 84)),
        moves(ctx, h, p, Math.floor((H - 32) / 2), title));
    }
    const top = d => HStack({ spacing: 16, align: "center", height: 92 }, rings(h, p, d), VStack({ spacing: 8, align: "leading", maxWidth: "infinity" }, pair(h), pair(p)));
    const WEEK = 84;
    if (f === "extraWide") {
      const col = (W - 32) / 2;
      return HStack({ ...card, spacing: 32, align: "top" },
        VStack({ spacing: 16, width: col, maxHeight: "infinity", align: "leading" }, top(92), week(ctx, h, p, col), Spacer({ minLength: 0 })),
        VStack({ spacing: 16, width: col, maxHeight: "infinity" }, moves(ctx, h, p, (H - 56 - 32) / 7, title), VStack({ height: 40 }, checks(h, p))));
    }
    if (f === "large") return VStack({ ...card, spacing: 12 }, top(88), moves(ctx, h, p, Math.floor((H - 92 - 12 - 32) / 5), title));
    return VStack({ ...card, spacing: 10 }, top(92), moves(ctx, h, p, (H - 92 - 30 - WEEK - 40 - 32) / 7, title), VStack({ height: WEEK, frameAlign: "top" }, week(ctx, h, p, W)), VStack({ height: 40 }, checks(h, p)));
  },
  extraWide: ctx => widget.render(ctx),
  leftOut: { small: ["refresh"] },
  lockScreen: {
    circular: ctx => { const h = routine(ctx, "hips"), p = routine(ctx, "posture"), due = [h, p].filter(r => r.sched).length, done = [h, p].filter(r => r.sched && r.done).length;
      return Gauge({ value: done, min: 0, max: Math.max(1, due), valueLabel: h.known ? done + "/" + due : "–", label: "Daily", style: "circularCapacity" }); },
    rectangular: ctx => { const h = routine(ctx, "hips"), p = routine(ctx, "posture");
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text("Daily routines", { font: 15, weight: "semibold", lineLimit: 1 }),
        Text("Hips " + state(h), { font: 15, lineLimit: 1, minScale: 0.6 }), Text("Posture " + state(p), { font: 15, lineLimit: 1, minScale: 0.6 })); },
    inline: ctx => { const h = routine(ctx, "hips"), p = routine(ctx, "posture"), s = r => (!r.known ? "–" : r.done ? "done" : !r.sched ? "rest" : r.ticks + "/" + r.moves);
      return Text("Hips " + s(h) + " · Posture " + s(p), { lineLimit: 1, minScale: 0.6 }); },
  },
};
