// The open FORGE workout for the Claude iPhone widget "FORGE Workout": what to do now (GET), and logging or undoing
// one set of it (POST).
//
// FORGE publishes the open workout as the user_preferences row "widgetSession" (publishWorkout in index.html): cards in
// order (a superset is one card), rest times, pre-filled weight and reps. This function joins it with the logged sets in
// workout_sets, so the plan's rules stay in the app. The widget's own rest and place go in the row "widgetRest", which
// only this function writes; only FORGE writes "widgetSession".
//
// POST body: {"id": the workout's id, "ex": exercise id, "s": set index, "reps": "8", "value": true | false, "at": phone time in ms}.
// It can only change sets of the workout that is open now. Anything stale (another or finished workout, a set already in
// that state) changes nothing and gets the current state back, so an out-of-date widget just catches up.
//
// Deploy as forge-status: Verify JWT off, and the FORGE_USER_ID secret (shared by both functions).
// Tests: node tests/forge-workout.mjs

const MAX_IDLE = 6 * 3600000; // a workout left open with no activity for this long counts as closed

type Prefill = { w: string; r: string };
type Ex = { id: string; label: string; tag?: string; hold?: number; dose?: string; sets: Prefill[] };
type Card = { rest: number; swap?: number; trans: number; ex: Ex[] };
export type Pub = { v: number; id: number; week: number; day: string; title: string; live: number; ts: number; at: number; atTs: number; restEnd: number; restTotal: number; restTs: number; cards: Card[] };
export type Rest = { id: number; card: number; restEnd: number; restTotal: number; ts: number; last?: { ex: string; s: number } | null };
export type SetRow = { exercise_id: string; set_index: number; weight: string | null; reps: string | null; done: boolean | null; rpe: string | null };
type Step = { card: number; round: number; ex: Ex; s: number };

export function parse(v: string | null | undefined): any {
  try { return v ? JSON.parse(v) : null; } catch { return null; }
}
const valid = (p: any): p is Pub => !!p && p.v === 1 && typeof p.id === "number" && Array.isArray(p.cards);
const key = (ex: string, s: number) => ex + ":" + s;

// Every set in the order FORGE asks for it: card by card, and round by round on a superset.
function stepsOf(pub: Pub): Step[] {
  const out: Step[] = [];
  pub.cards.forEach((c, card) => {
    const rounds = Math.max(0, ...c.ex.map((e) => e.sets.length));
    for (let s = 0; s < rounds; s++) for (const ex of c.ex) if (s < ex.sets.length) out.push({ card, round: s, ex, s });
  });
  return out;
}
const own = (pub: Pub, rest: Rest | null) => (rest && rest.id === pub.id ? rest : null);
export function isLive(pub: any, rest: Rest | null, now: number): boolean {
  return valid(pub) && !!pub.live && now - Math.max(pub.ts, own(pub, rest)?.ts || 0) < MAX_IDLE;
}

export function buildWorkout(pub: any, restRow: Rest | null, rows: SetRow[], now: number): any {
  if (!isLive(pub, restRow, now)) return { v: 1, live: false };
  const rest = own(pub, restRow), steps = stepsOf(pub), logged = new Map(rows.map((r) => [key(r.exercise_id, r.set_index), r]));
  const done = (t: Step) => !!logged.get(key(t.ex.id, t.s))?.done;
  // The card you are on: the later of FORGE's and the widget's.
  const at = rest && rest.ts > pub.atTs ? rest.card : pub.at;
  const order = steps.filter((t) => t.card >= at).concat(steps.filter((t) => t.card < at)), left = order.filter((t) => !done(t));
  const say = (t: Step | undefined) => {
    if (!t) return null;
    const r = logged.get(key(t.ex.id, t.s)), pre = t.ex.sets[t.s];
    return { ex: t.ex.id, s: t.s, n: t.ex.sets.length, label: t.ex.label, tag: t.ex.tag || "", hold: !!t.ex.hold, dose: t.ex.dose || "", w: String(r?.weight || pre.w || ""), r: String(r?.reps || pre.r || "") };
  };
  const clock = rest && rest.ts > pub.restTs ? rest : pub, last = rest?.last, lastStep = last ? steps.find((t) => t.ex.id === last.ex && t.s === last.s) : undefined;
  return {
    v: 1, live: true, id: pub.id, title: pub.title, total: steps.length, done: steps.length - left.length,
    cur: say(left[0]), next: say(left[1]),
    restEnd: left.length && clock.restEnd > now ? clock.restEnd : 0, restTotal: clock.restTotal || 0,
    last: lastStep && done(lastStep) ? say(lastStep) : null,
    list: pub.cards.flatMap((c) => c.ex.map((e) => ({ label: e.label, tag: e.tag || "", n: e.sets.length, done: e.sets.filter((_, s) => logged.get(key(e.id, s))?.done).length, on: e.id === left[0]?.ex.id }))),
  };
}

// One tap. Returns the row to log and the new rest, or {} when there is nothing to change.
export function applySet(pub: any, restRow: Rest | null, rows: SetRow[], body: any, now: number): { error?: string; set?: any; rest?: Rest } {
  if (!body || typeof body !== "object" || typeof body.value !== "boolean" || typeof body.ex !== "string" || !Number.isInteger(body.s)) return { error: "bad request" };
  if (body.reps !== undefined && !/^\d{0,4}$/.test(String(body.reps))) return { error: "reps must be a number" };
  if (!isLive(pub, restRow, now) || body.id !== pub.id) return {};
  const steps = stepsOf(pub), step = steps.find((t) => t.ex.id === body.ex && t.s === body.s);
  if (!step) return {};
  const find = (t: Step) => rows.find((r) => r.exercise_id === t.ex.id && r.set_index === t.s), cur = find(step);
  if (!!cur?.done === body.value) return {};
  // The phone's time of the tap, so the rest starts then and not when the request arrives.
  const at = typeof body.at === "number" && Math.abs(body.at - now) < 120000 ? Math.round(body.at) : now, pre = step.ex.sets[step.s];
  const reps = body.reps !== undefined && String(body.reps) !== "" ? String(body.reps) : String(cur?.reps || pre.r || "");
  const set = { week: pub.week, day: pub.day, exercise_id: step.ex.id, set_index: step.s, weight: String(cur?.weight || pre.w || ""), reps, done: body.value, rpe: cur?.rpe || "", ts: at };
  // Rest as FORGE gives it: the short changeover (swap) inside a superset round, then the card's rest, then the one before the next exercise.
  const card = pub.cards[step.card], open = steps.filter((t) => t !== step && !find(t)?.done), here = open.filter((t) => t.card === step.card);
  let secs = 0;
  if (body.value) secs = here.some((t) => t.round === step.round) ? card.swap || 0 : here.length ? card.rest : open.length ? card.trans : 0;
  return { set, rest: { id: pub.id, card: step.card, restEnd: secs ? at + secs * 1000 : 0, restTotal: secs, ts: at, last: body.value ? { ex: step.ex.id, s: step.s } : null } };
}

async function handler(req: Request): Promise<Response> {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "GET or POST only" }, 405);
  const env = (globalThis as any).Deno.env;
  const url = env.get("SUPABASE_URL"), service = env.get("SUPABASE_SERVICE_ROLE_KEY"), user = env.get("FORGE_USER_ID");
  if (!url || !service || !user) return json({ error: "FORGE_USER_ID is not set" }, 500);
  const auth = { apikey: service, authorization: "Bearer " + service };
  const read = async (table: string, q: Record<string, string>) => {
    const r = await fetch(url + "/rest/v1/" + table + "?" + new URLSearchParams({ user_id: "eq." + user, ...q }), { headers: auth });
    if (!r.ok) throw new Error("read failed");
    return await r.json();
  };
  const write = async (table: string, conflict: string, row: any) => {
    const r = await fetch(url + "/rest/v1/" + table + "?on_conflict=" + conflict, { method: "POST", headers: { ...auth, "content-type": "application/json", prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: user, ...row }) });
    if (!r.ok) throw new Error("write failed");
  };
  try {
    let body: any = null;
    if (req.method === "POST") { body = parse((await req.text()).slice(0, 500)); if (!body) return json({ error: "bad JSON" }, 400); }
    const prefs = await read("user_preferences", { select: "key,value", key: "in.(widgetSession,widgetRest)" });
    const pref = (k: string) => parse(prefs.find((r: any) => r.key === k)?.value);
    const pub = pref("widgetSession");
    let rest = pref("widgetRest") as Rest | null;
    let rows: SetRow[] = isLive(pub, rest, Date.now()) ? await read("workout_sets", { select: "exercise_id,set_index,weight,reps,done,rpe", week: "eq." + pub.week, day: "eq." + pub.day }) : [];
    if (body) {
      const res = applySet(pub, rest, rows, body, Date.now());
      if (res.error) return json({ error: res.error }, 400);
      if (res.set && res.rest) {
        await write("workout_sets", "user_id,week,day,exercise_id,set_index", res.set);
        await write("user_preferences", "user_id,key", { key: "widgetRest", value: JSON.stringify(res.rest) });
        rows = rows.filter((r) => !(r.exercise_id === res.set.exercise_id && r.set_index === res.set.set_index)).concat([res.set]);
        rest = res.rest;
      }
    }
    return json(buildWorkout(pub, rest, rows, Date.now()));
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
}

if (typeof (globalThis as any).Deno !== "undefined") (globalThis as any).Deno.serve(handler);
