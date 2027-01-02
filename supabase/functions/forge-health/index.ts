// Heart rate and calories of a Watch workout, sent by the iPhone shortcut "Workout Health Summary".
//
// The shortcut can't limit Apple Health to one workout, so it sends the last day's samples and this function keeps the
// ones inside each workout. Only the results are stored (user_preferences, "hk:<start in ms>"), never the samples.
// "healthWindow" lists the workouts of the last day and a half, oldest first.
//
// POST {"event":"start"}   a workout started on the Watch
// POST {"event":"end"}     it ended. Sent on its own first, so the end is known even if Apple Health can't be read
// POST {"event":"samples","hrDates","hr","calDates","cal"}   text, one sample per line; dates in ISO 8601 with time
// Without signal a start or end can go missing. The samples then show it: during a workout the Watch writes a heart rate
// every few seconds, otherwise only every few minutes.
// Every answer carries "message", which the shortcut shows as its notification. Running the shortcut again later is safe:
// the times stay, and a row only changes when more has arrived.
//
// Deploy with Verify JWT off. Secrets: FORGE_USER_ID (shared with the widget functions) and FORGE_HEALTH_KEY, which the
// shortcut sends as the header x-forge-key. Tests: node tests/forge-health.mjs

const MIN = 60000, HOUR = 3600000;
const MAX_WORKOUT = 6 * HOUR; // a start older than this belongs to a workout whose end never arrived
const MAX_BODY = 1000000;

export type Win = { s: number; e?: number; d?: number }; // d: read from the samples, not reported by the shortcut
export type Result = { s: number; e: number; avg: number; max: number; cal: number | null; n: number };
type Sample = { t: number; v: number };

export function parse(v: string | null | undefined): any {
  try { return v ? JSON.parse(v) : null; } catch { return null; }
}

export function windows(stored: any, now: number): Win[] {
  return (Array.isArray(stored) ? stored : []).filter((w) => w && typeof w.s === "number" && now - (w.e || w.s) < 36 * HOUR);
}
const isOpen = (w: Win | undefined, now: number) => !!w && !w.e && now - w.s < MAX_WORKOUT;

export function noteStart(list: Win[], now: number): Win[] {
  return list.concat([{ s: now }]);
}
// With no open workout nothing changes: it is a later run of the shortcut, or the start went missing (see fromSamples).
export function noteEnd(list: Win[], now: number): Win[] {
  const last = list[list.length - 1];
  return isOpen(last, now) ? list.slice(0, -1).concat([{ ...last, e: now }]) : list;
}

// Stretches with a heart rate at least every 2 minutes for 3 minutes or more. Pauses of up to 10 minutes (a loose Watch)
// don't split one.
export function runsOf(hr: Sample[]): { s: number; e: number }[] {
  const t = hr.map((x) => x.t).sort((a, b) => a - b), runs: { s: number; e: number }[] = [];
  for (const x of t) {
    const r = runs[runs.length - 1];
    if (r && x - r.e <= 2 * MIN) r.e = x; else runs.push({ s: x, e: x });
  }
  const out: { s: number; e: number }[] = [];
  for (const r of runs.filter((r) => r.e - r.s >= 3 * MIN)) {
    const p = out[out.length - 1];
    if (p && r.s - p.e <= 10 * MIN) p.e = r.e; else out.push({ ...r });
  }
  return out;
}

// Fills in what the shortcut couldn't report: the end of a workout left open or closed hours late, and workouts never
// heard of. "wait": such a workout is there, but it may still be running or arriving.
export function fromSamples(list: Win[], hr: Sample[], now: number): { list: Win[]; wait: boolean } {
  const runs = runsOf(hr), out = list.map((w) => ({ ...w })), first = hr.reduce((a, x) => Math.min(a, x.t), now), last = hr.reduce((a, x) => Math.max(a, x.t), 0);
  // Over: resting heart rates came after it, or nothing has for an hour.
  const over = (t: number) => last > t + 2 * MIN || now - t > HOUR;
  let wait = false;
  out.forEach((w, i) => {
    const limit = Math.min(out[i + 1]?.s ?? Infinity, w.s + MAX_WORKOUT);
    let end = 0;
    for (const r of runs) if (r.e >= w.s && r.s < limit && (!end || r.s - end <= 30 * MIN)) end = Math.min(r.e, limit);
    if (!end) return;
    if (w.d) { if (end > w.e!) w.e = end; } // more of it has arrived
    else if (!w.e) { if (out[i + 1] || over(end)) w.e = end; }
    else if (w.e - end > 30 * MIN && last > end + 2 * MIN) w.e = end; // sent by a later run; less can be a loose Watch
  });
  for (const r of runs) {
    // What is left of the stretch outside the known workouts.
    let left = [r];
    for (const w of out) left = left.flatMap((p) => [{ s: p.s, e: Math.min(p.e, w.s) }, { s: Math.max(p.s, w.e ?? w.s + MAX_WORKOUT), e: p.e }].filter((q) => q.e > q.s));
    for (const p of left) {
      if (p.e - p.s < (p.s === r.s && p.e === r.e ? 5 : 10) * MIN) continue;
      if (p.s - first < 2 * MIN && now - p.s > 23 * HOUR) continue; // its beginning is older than the samples
      if (over(p.e)) out.push({ s: p.s, e: p.e, d: 1 }); else wait = true;
    }
  }
  return { list: out.sort((a, b) => a.s - b.s), wait };
}

export function readSamples(dates: unknown, values: unknown): Sample[] | string {
  if (typeof dates !== "string" || typeof values !== "string") return "The shortcut didn't send dates and values as text.";
  const lines = (x: string) => x.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const d = lines(dates), v = lines(values);
  if (d.length !== v.length) return "The shortcut sent " + d.length + " dates and " + v.length + " values. They should match.";
  const out: Sample[] = [];
  for (let i = 0; i < d.length; i++) {
    // Without its time zone, a date would silently be read as UTC.
    const t = /T.*(Z|[+-]\d\d:?\d\d)$/.test(d[i]) ? Date.parse(d[i]) : NaN, m = /^\d+(?:[.,]\d+)?(?=$|\s)/.exec(v[i]);
    if (isNaN(t)) return "The dates need the format ISO 8601, with the time included.";
    if (!m) return "One of the values isn't a number.";
    out.push({ t, v: parseFloat(m[0].replace(",", ".")) });
  }
  return out;
}

export function summarize(win: Win, hr: Sample[], cal: Sample[], now: number): Result | string {
  const s = win.s, e = win.e!, inside = (x: Sample) => x.t >= s && x.t <= e;
  const beats = hr.filter((x) => inside(x) && x.v >= 25 && x.v <= 250), burned = cal.filter(inside);
  const again = " Run the shortcut again in a few minutes.";
  if (!beats.length) return "No heart rate from this workout on the phone yet." + again;
  if (hr.reduce((a, x) => Math.min(a, x.t), now) > s + 5 * MIN) return "Part of this workout is more than a day old, so its numbers can't be worked out anymore.";
  // The Watch hands its samples over with a delay. Half a workout would give wrong numbers, so wait for the rest of both
  // kinds; after an hour nothing more is coming.
  const last = (l: Sample[]) => l.reduce((a, x) => Math.max(a, x.t), s);
  if (now - e < HOUR && e - Math.min(last(beats), last(burned)) > 5 * MIN) return "Your Watch hasn't sent the whole workout to the phone yet." + again;
  return {
    s, e, n: beats.length,
    avg: Math.round(beats.reduce((a, x) => a + x.v, 0) / beats.length),
    max: Math.round(beats.reduce((a, x) => Math.max(a, x.v), 0)),
    cal: burned.length ? Math.round(burned.reduce((a, x) => a + x.v, 0)) : null,
  };
}
// A later run may see less (samples older than its last day) or more. More heart rates win, and so do more calories.
export function better(had: Result | null, res: Result): Result {
  if (!had) return res;
  const cal = had.cal === null ? res.cal : Math.max(had.cal, res.cal ?? 0);
  return { ...(had.n > res.n ? had : res), cal };
}
const ago = (ms: number) => ms < 2 * MIN ? "just now" : ms < 90 * MIN ? Math.round(ms / MIN) + " minutes ago" : Math.round(ms / HOUR) + " hours ago";

async function sameKey(a: string, b: string): Promise<boolean> {
  const h = async (x: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x)));
  const [x, y] = [await h(a), await h(b)];
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function handler(req: Request, env: { get(k: string): string | undefined }, now = Date.now()): Promise<Response> {
  const say = (message: string, status = 200) => new Response(JSON.stringify({ message }), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  if (req.method !== "POST") return say("POST only", 405);
  const url = env.get("SUPABASE_URL"), service = env.get("SUPABASE_SERVICE_ROLE_KEY"), user = env.get("FORGE_USER_ID"), key = env.get("FORGE_HEALTH_KEY");
  if (!url || !service || !user || !key) return say("FORGE isn't set up: a secret is missing.", 500);
  if (!(await sameKey(req.headers.get("x-forge-key") || "", key))) return say("The key in the shortcut is wrong.", 401);
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return say("Too much data.", 413);
  const text = await req.text();
  if (text.length > MAX_BODY) return say("Too much data.", 413);
  const body = parse(text), event = body?.event;
  if (event !== "start" && event !== "end" && event !== "samples") return say("event must be start, end or samples", 400);

  const auth = { apikey: service, authorization: "Bearer " + service };
  const read = async (table: string, q: Record<string, string>) => {
    const r = await fetch(url + "/rest/v1/" + table + "?" + new URLSearchParams({ user_id: "eq." + user, ...q }), { headers: auth });
    if (!r.ok) throw new Error("read failed");
    return await r.json();
  };
  const pref = async (k: string) => parse((await read("user_preferences", { select: "value", key: "eq." + k }))[0]?.value);
  const save = async (k: string, value: unknown) => {
    const r = await fetch(url + "/rest/v1/user_preferences?on_conflict=user_id,key", { method: "POST", headers: { ...auth, "content-type": "application/json", prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: user, key: k, value: JSON.stringify(value) }) });
    if (!r.ok) throw new Error("write failed");
  };
  try {
    // Lists are read before the stored times, so that little time passes between reading those and saving them: another
    // event can arrive in between.
    const hr = event === "samples" ? readSamples(body.hrDates, body.hr) : [], cal = event === "samples" ? readSamples(body.calDates, body.cal) : [];
    if (typeof hr === "string") return say(hr, 400);
    if (typeof cal === "string") return say(cal, 400);
    const old = await pref("healthWindow"), list = windows(old, now);
    if (event === "start") { await save("healthWindow", noteStart(list, now)); return say("FORGE noted the start."); }
    if (event === "end") { await save("healthWindow", noteEnd(list, now)); return say("FORGE noted the end."); }

    const { list: all, wait } = fromSamples(list, hr, now), ended = all.filter((w) => w.e && w.e > w.s);
    if (JSON.stringify(all) !== JSON.stringify(old)) await save("healthWindow", all);
    const later = "FORGE didn't hear when this workout started, so it waits until the workout is surely over. Run the shortcut again in about 10 minutes.";
    if (!ended.length) return say(wait ? later : all.length ? "FORGE hasn't heard that the workout ended. Run the shortcut again after it." : "No workout found in the last day, so FORGE saved nothing.");
    // Every workout of the last day, so one run makes up for an earlier one that failed. The newest is reported.
    let message = "";
    for (const w of ended) {
      const res = summarize(w, hr, cal, now), had = await pref("hk:" + w.s) as Result | null;
      if (typeof res === "string" && !had) { message = res; continue; }
      const best = typeof res === "string" ? had! : better(had, res);
      if (JSON.stringify(best) !== JSON.stringify(had)) await save("hk:" + w.s, best);
      message = "Sent to FORGE: average " + best.avg + ", max " + best.max + (best.cal === null ? "" : ", " + best.cal + " calories") + ". Workout of " + Math.max(1, Math.round((w.e! - w.s) / MIN)) + " min, ended " + ago(now - w.e!) + ".";
    }
    return say(wait ? later : message);
  } catch (e) {
    return say("FORGE couldn't save it (" + (e as Error).message + ").", 502);
  }
}

if (typeof (globalThis as any).Deno !== "undefined") (globalThis as any).Deno.serve((req: Request) => handler(req, (globalThis as any).Deno.env));
