// Heart rate and calories of a Watch workout, sent by the iPhone shortcut "Workout Health Summary".
//
// The shortcut can't limit Apple Health to one workout, so it sends the last day's samples and this function keeps the
// ones between the workout's start and end. Only the results are stored (user_preferences, "hk:<start in ms>"), never the
// samples. "healthWindow" holds the start and end of the newest Watch workout.
//
// POST {"event":"start"}   a workout started on the Watch
// POST {"event":"end"}     it ended. Sent on its own first, so the end is known even if Apple Health can't be read
// POST {"event":"samples","hrDates","hr","calDates","cal"}   text, one sample per line; dates in ISO 8601 with time
// Every answer carries "message", which the shortcut shows as its notification. Running the shortcut again later is safe:
// it keeps the workout's own start and end and overwrites the same row.
//
// Deploy with Verify JWT off. Secrets: FORGE_USER_ID (shared with the widget functions) and FORGE_HEALTH_KEY, which the
// shortcut sends as the header x-forge-key. Tests: node tests/forge-health.mjs

const MIN = 60000, HOUR = 3600000;
const MAX_WORKOUT = 6 * HOUR; // a start older than this belongs to a workout whose end never arrived
const MAX_BODY = 1000000;

export type Win = { s: number; e?: number };
export type Result = { s: number; e: number; avg: number; max: number; cal: number | null; n: number };
type Sample = { t: number; v: number };

export function parse(v: string | null | undefined): any {
  try { return v ? JSON.parse(v) : null; } catch { return null; }
}

// The newest run of sets ticked in FORGE, with no gap over 45 minutes: the fallback when the start never arrived.
function lastTicks(ticks: number[], now: number): Win | null {
  const t = ticks.filter((x) => x > 0 && x <= now + MIN).sort((a, b) => b - a);
  if (!t.length || now - t[0] > 24 * HOUR) return null;
  let i = 0;
  while (i + 1 < t.length && t[i] - t[i + 1] <= 45 * MIN) i++;
  return { s: t[i], e: t[0] };
}

// Start and end after an "end" or "samples" call. Null: no workout is known.
export function closeWindow(win: Win | null, ticks: number[], now: number): Win | null {
  if (win && !win.e && now - win.s < MAX_WORKOUT) return { s: win.s, e: now };
  const run = lastTicks(ticks, now);
  // Run again for a workout that already has its end: nothing moves, unless FORGE has a newer workout.
  if (win?.e && now - win.e < 24 * HOUR && !(run && run.s > win.e)) return win;
  if (!run) return null;
  return { s: run.s, e: now - run.e! > 30 * MIN ? run.e! + 10 * MIN : now };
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
  // The Watch hands its samples over with a delay. Half a workout would give wrong numbers, so wait for the rest; after
  // an hour nothing more is coming.
  const last = Math.max(...beats.map((x) => x.t));
  if (e - last > 5 * MIN && now - e < HOUR) return "Your Watch hasn't sent the whole workout to the phone yet." + again;
  return {
    s, e, n: beats.length,
    avg: Math.round(beats.reduce((a, x) => a + x.v, 0) / beats.length),
    max: Math.round(Math.max(...beats.map((x) => x.v))),
    cal: burned.length ? Math.round(burned.reduce((a, x) => a + x.v, 0)) : null,
  };
}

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
    if (event === "start") { await save("healthWindow", { s: now }); return say("FORGE noted the start."); }
    const old = await pref("healthWindow") as Win | null;
    const rows = await read("workout_sets", { select: "ts", done: "eq.true", ts: "gte." + (now - 24 * HOUR), limit: "1000" });
    const win = closeWindow(old, rows.map((r: any) => Number(r.ts)), now);
    if (!win) return say("FORGE doesn't know when this workout started, so it saved nothing.");
    if (win !== old) await save("healthWindow", win);
    if (event === "end") return say("FORGE noted the end.");

    const hr = readSamples(body.hrDates, body.hr), cal = readSamples(body.calDates, body.cal);
    if (typeof hr === "string") return say(hr, 400);
    if (typeof cal === "string") return say(cal, 400);
    const res = summarize(win, hr, cal, now);
    if (typeof res === "string") return say(res);
    // A later run that sees less than an earlier one (samples older than its last day) doesn't replace it.
    const had = await pref("hk:" + res.s) as Result | null;
    const best = had && had.n > res.n ? had : res;
    if (best === res) await save("hk:" + res.s, res);
    return say("Sent to FORGE: average " + best.avg + ", max " + best.max + (best.cal === null ? "" : ", " + best.cal + " calories") + ".");
  } catch (e) {
    return say("FORGE couldn't save it (" + (e as Error).message + ").", 502);
  }
}

if (typeof (globalThis as any).Deno !== "undefined") (globalThis as any).Deno.serve((req: Request) => handler(req, (globalThis as any).Deno.env));
