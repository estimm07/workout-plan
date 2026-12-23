// FORGE Workout: the open workout as a gym wall timer. What to do now, the rest countdown, and Done, which logs the set
// in FORGE through the forge-workout function (GET reads, POST logs or undoes one set). Starting and finishing stay in FORGE.
const API = "https://zvcpzvxngfijqzluwyxc.supabase.co/functions/v1/forge-workout";
const AMBER = "#F0A33A", GREEN = "#7BD88F", PANEL = "#1D1F25";
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const INK = "#F4F4F5", GRAY = "#F4F4F5B3", MUTED = "#F4F4F58C";
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const second = (s, font = 15, o = {}) => t(s, font, "regular", { color: GRAY, ...o });
const root = { containerBackground: { linear: ["#111216", "#111216"] }, tint: AMBER, color: INK, lineGap: 3, padding: 4, spacing: 0, align: "leading", ...FULL };

// ----- What the workout says -----
const live = ctx => (ctx.state.data && ctx.state.data.live ? ctx.state.data : null);
const stepKey = (d, c) => d.id + ":" + c.ex + ":" + c.s;
const repsOf = (ctx, d, c) => (ctx.state.edit && ctx.state.edit.k === stepKey(d, c) ? ctx.state.edit.r : c.r);
const amount = (c, r) => (c.hold ? r + (/side/.test(c.dose) ? " sec total" : " sec") : /side/.test(c.dose) ? r + "/side" : c.w ? r : r + " reps") + (c.w ? " @ " + c.w + " lb" : "");
// "Pull-Ups (band-assisted if needed)" is "Pull-Ups" where there is little room.
const short = s => s.replace(/\s*\([^()]*\)\s*$/, "") || s;
// One view for all sizes: which state, its words, and when the rest ends (0: not resting).
function view(ctx) {
  const d = live(ctx), c = d && d.cur;
  if (!d) return { kind: "idle", name: "No workout open", line: ctx.family === "small" || ctx.family === "rectangular" ? "Start one in FORGE" : "Start one in FORGE, then tap Refresh", big: "–:––", n: 3, done: 0, end: 0 };
  if (!c) return { kind: "over", d, name: "All sets done", line: ctx.family === "medium" ? "Open FORGE for the cool-down and to finish" : "Finish in FORGE", big: "Done", n: 1, done: 1, end: 0 };
  const end = d.restEnd > ctx.now ? d.restEnd : 0;
  return { kind: "set", d, c, name: /^(large|extraWide)$/.test(ctx.family) ? c.label : short(c.label), r: repsOf(ctx, d, c), line: amount(c, repsOf(ctx, d, c)), set: "Set " + (c.s + 1) + " of " + c.n, big: "Go", n: c.n, done: c.s, end };
}
const nextLine = v => (v.kind === "set" ? (v.d.next ? "Next: " + (v.d.next.ex === v.c.ex ? "set " + (v.d.next.s + 1) : short(v.d.next.label)) : "Last set") : "");

// ----- Parts -----
const clock = (v, ctx, font, o = {}) => (v.end
  ? Text({ timerInterval: [ctx.now, v.end], countsDown: true, font, weight: "bold", monospacedDigit: true, color: AMBER, lineLimit: 1, accentable: true, textAlign: "center", ...o })
  : t(v.big, font, "bold", { color: v.kind === "idle" ? MUTED : GREEN, accentable: true, textAlign: "center", ...o }));
// The wall timer: the countdown over one mark for each set of this exercise, solid once done.
const panel = (v, ctx, font, o) => VStack({ spacing: 4, background: PANEL, cornerRadius: 16, ...o },
  clock(v, ctx, font, { height: Math.ceil(font * 1.2), maxWidth: "infinity" }),
  HStack({ spacing: 5, label: v.done + " of " + v.n + " sets done" }, Array.from({ length: Math.min(v.n, 6) }, (_, i) => Capsule({ fill: i < v.done ? AMBER : "#F4F4F540", width: 16, height: 6 }))));
const main = (v, o = {}) => {
  const go = v.kind === "set";
  return Button({ action: go ? "done" : "refresh", args: go ? { id: v.d.id, ex: v.c.ex, s: v.c.s } : {} },
    HStack({ spacing: 6, height: 40, background: INK, clip: "capsule", maxWidth: "infinity", ...o }, Icon(go ? "check" : "arrow-clockwise", { font: 17, weight: "bold", color: "#111216" }), t(go ? "Done" : "Refresh", 15, "semibold", { color: "#111216", padding: { trailing: 4 } })));
};
const round = (icon, label, action, o = {}) => Button({ action, hidden: o.hidden }, Icon(icon, { label, font: 17, color: INK, width: 32, height: 32, ...o, hidden: undefined }));
const ring = { border: { color: { color: INK, opacity: 0.2 }, width: 1 }, clip: "circle" };
const stepper = v => HStack({ spacing: 0, width: 104 }, round("minus", v.c.hold ? "5 seconds less" : "One rep less", "less", ring),
  t(v.r || "0", 17, "semibold", { width: 40, textAlign: "center", monospacedDigit: true, contentTransition: "numericText" }), round("plus", v.c.hold ? "5 seconds more" : "One rep more", "more", ring));
const undo = v => round("arrow-bend-up-left", "Undo the last set", "undo", { hidden: !(v.d && v.d.last) });
const controls = v => HStack({ spacing: 8, height: 40, margin: { horizontal: -4 } }, v.kind === "set" ? stepper(v) : null, main(v), v.kind === "idle" ? null : undo(v));
const refresh = o => round("arrow-clockwise", "Refresh", "refresh", { color: GRAY, ...o });
const words = (v, font, o = {}) => VStack({ align: "leading", spacing: 8, ...LEFT, ...o }, t(v.name, font, "semibold", { lineLimit: 2, ...LEFT }), second(v.set ? v.line + " · " + v.set : v.line, 15, LEFT));

// The exercises after this one, one a line.
const MORE = 7;
const later = list => { const l = (Array.isArray(list) ? list : []).filter(e => !e.on && e.done < e.n).map(e => short(e.label) + " · " + (e.n - e.done) + (e.n - e.done === 1 ? " set" : " sets")); return (l.length > MORE ? l.slice(0, MORE - 1).concat("and " + (l.length - MORE + 1) + " more") : l).join("\n"); };
const coming = v => VStack({ align: "leading", spacing: 12, ...FULL, frameAlign: "topLeading" }, t(v.d.after ? "Still to come" : "Nothing after this", 17, "semibold", LEFT), v.d.after ? second(v.d.after, 15, { lineLimit: MORE, lineGap: 8, ...LEFT }) : null);

// The large block: title line, wall timer, what to do, controls.
const block = (v, ctx, o = {}, wide) => VStack({ spacing: 0, align: "leading", ...FULL, ...o },
  HStack({ spacing: 8, height: 32 }, t(v.d ? v.d.title : "Workout", 17, "semibold", LEFT), wide || v.kind !== "set" ? null : refresh({ frameAlign: "trailing" })),
  Spacer({ minLength: 4 }), panel(v, ctx, 48, { height: 92, maxWidth: "infinity", margin: { horizontal: -4 } }), Spacer({ minLength: 8 }), words(v, 20), Spacer({ minLength: 8 }), controls(v));
const progress = v => VStack({ align: "leading", spacing: 8, height: 36, maxWidth: "infinity", frameAlign: "leading" }, HStack({ spacing: 8 }, second(nextLine(v) || " ", 13, LEFT), second(v.d ? v.d.done + " of " + v.d.total + " sets" : " ", 13, { fixedSize: true })),
  Progress({ value: v.d ? v.d.done : 0, total: v.d ? Math.max(1, v.d.total) : 1, tint: AMBER }));

async function read(ctx, r, what) {
  if (!r.ok) throw new Error("HTTP " + r.status + " for " + what + ": " + (await r.text()).slice(0, 200));
  const j = await r.json();
  if (what === "saving the set" && j && j.v === undefined) return; // nothing said: the next load shows it
  if (!j || j.v !== 1 || typeof j.live !== "boolean") throw new Error("bad shape for " + what);
  j.after = later(j.list);
  delete j.list;
  ctx.state.data = j;
}
const post = async (ctx, body) => read(ctx, await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, at: ctx.now }) }), "saving the set");
function change(ctx, by) {
  const v = view(ctx);
  if (v.kind !== "set") return;
  ctx.state.edit = { k: stepKey(v.d, v.c), r: String(Math.max(0, Math.min(999, (parseInt(v.r, 10) || 0) + by * (v.c.hold ? 5 : 1)))) };
}

widget = {
  layout: 2,
  initialState: { data: null, edit: null },
  refreshMinutes: 15,
  async load(ctx) { await read(ctx, await fetch(API), "the workout"); },
  timeline(ctx) { const d = live(ctx); return d && d.restEnd > ctx.now ? [{ at: d.restEnd, state: {} }] : []; },
  relevantNow(ctx) { return !!live(ctx); },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    less(ctx) { change(ctx, -1); },
    more(ctx) { change(ctx, 1); },
    // The set the button was drawn for: a second tap, or one on an old picture, changes nothing and just catches up.
    async done(ctx, a) {
      const d = live(ctx);
      if (!d || !d.cur) return widget.load(ctx);
      const mine = d.id === a.id && d.cur.ex === a.ex && d.cur.s === a.s;
      await post(ctx, { id: a.id, ex: a.ex, s: a.s, value: true, ...(mine ? { reps: repsOf(ctx, d, d.cur) } : {}) });
      ctx.state.edit = null;
    },
    async undo(ctx) { const d = live(ctx); if (!d || !d.last) return; await post(ctx, { id: d.id, ex: d.last.ex, s: d.last.s, value: false }); ctx.state.edit = null; },
  },
  render(ctx) {
    const f = ctx.family, v = view(ctx), W = ctx.width - 40;
    if (f === "small") return VStack(root, t(v.name, 13, "semibold", { lineLimit: 2, lineGap: 0, height: 32, ...LEFT }), clock(v, ctx, 28, { height: 34, textAlign: "leading", ...LEFT }), second(v.c ? (v.c.s + 1) + "/" + v.c.n + " · " + v.line : v.line, 13, LEFT), Spacer({ minLength: 8 }), main(v, { height: 36, margin: { horizontal: -4, bottom: -4 } }));
    if (f === "medium") return VStack(root,
      HStack({ spacing: 12, height: 74, align: "top" }, VStack({ align: "leading", spacing: 8, ...FULL, frameAlign: "topLeading" }, t(v.name, 15, "semibold", { lineLimit: 2, ...LEFT }), second((v.c ? v.c.s + 1 + "/" + v.c.n + " · " : "") + v.line, 15, { lineLimit: v.c ? 1 : 2, ...LEFT })),
        panel(v, ctx, 34, { width: 116, height: 70, margin: { top: -4, trailing: -4 } })),
      Spacer({ minLength: 0 }), HStack({ spacing: 4, height: 40, margin: { horizontal: -4, bottom: -4 } }, v.kind === "set" ? stepper(v) : null, main(v), v.kind === "set" || v.kind === "over" ? undo(v) : null, v.kind === "set" ? refresh() : null));
    if (f === "extraWide") return HStack({ ...root, spacing: 32, align: "top" }, block(v, ctx, { width: (W - 32) / 2 }, true), ZStack({ align: "topTrailing", ...FULL }, VStack({ ...FULL, padding: { top: 6 } }, v.c ? coming(v) : steps(v)), v.kind === "set" ? refresh({ frameAlign: "trailing" }) : null));
    if (f === "large") return VStack(root, block(v, ctx), Spacer({ minLength: 12 }), progress(v));
    return VStack({ ...root, spacing: 16 }, block(v, ctx, { height: 254, maxHeight: undefined }), v.c ? coming(v) : steps(v));
  },
  extraWide: ctx => widget.render(ctx),
  leftOut: { small: ["less", "more", "undo"] },
  lockScreen: {
    circular: ctx => { const v = view(ctx);
      return v.kind === "set" && v.end ? VStack({ spacing: 0 }, clock(v, ctx, 17, { color: undefined, width: 50 }), Text((v.c.s + 1) + "/" + v.c.n, { font: 13, color: "secondary" }))
        : Gauge({ value: v.done, min: 0, max: v.n, valueLabel: v.kind === "set" ? (v.c.s + 1) + "/" + v.c.n : v.kind === "over" ? "Done" : "–", label: "Set", style: "circularCapacity" }); },
    rectangular: ctx => { const v = view(ctx), go = v.kind === "set";
      return VStack({ align: "leading", spacing: 0, ...LEFT }, Text(v.name, { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.7, ...LEFT }),
        HStack({ spacing: 4, height: 38, maxWidth: "infinity" }, VStack({ align: "leading", spacing: 0, ...LEFT }, Text(v.line, { font: 15, lineLimit: 1, minScale: 0.7 }),
          go ? HStack({ spacing: 4 }, Text((v.c.s + 1) + "/" + v.c.n, { font: 15, lineLimit: 1, color: "secondary", fixedSize: true }), v.end ? clock(v, ctx, 15, { color: undefined, textAlign: "leading", ...LEFT }) : Text("Go", { font: 15, weight: "bold", lineLimit: 1, ...LEFT })) : null),
          Button({ action: go ? "done" : "refresh", args: go ? { id: v.d.id, ex: v.c.ex, s: v.c.s } : {} }, Icon(go ? "check-circle" : "arrow-clockwise", { font: 28, style: go ? "fill" : undefined, label: go ? "Set done" : "Refresh", width: 40, height: 38 })))); },
    inline: ctx => { const v = view(ctx);
      return v.end ? HStack(Text("Rest"), Text({ date: v.end, style: "timer" })) : Text(v.kind === "set" ? "Set " + (v.c.s + 1) + "/" + v.c.n + " · " + v.line : v.name, { lineLimit: 1, minScale: 0.6 }); },
  },
};
// With nothing to lift: how a workout reaches this widget, or how it ends.
function steps(v) {
  const rows = v.kind === "over" ? [["device-mobile", "Open FORGE"], ["person-simple-walk", "Do the cool-down"], ["flag", "Tap Finish"]] : [["play", "Tap Start in FORGE"], ["arrow-clockwise", "Tap Refresh here"], ["check", "Tap Done after each set"], ["flag", "Finish in FORGE"]];
  return VStack({ align: "leading", spacing: 24, ...FULL, frameAlign: "topLeading" }, t(v.kind === "over" ? "To finish" : "How it works", 17, "semibold"), rows.map(([i, s]) => HStack({ spacing: 12, maxWidth: "infinity" }, Icon(i, { font: 17, color: AMBER, width: 20 }), second(s, 15, LEFT))));
}
