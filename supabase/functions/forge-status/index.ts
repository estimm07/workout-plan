// FORGE status for the Claude iPhone widget: a public summary of Daily Hips and Daily Posture (GET), and
// ticking one move of today's routine from the widget (POST).
//
// POST body: {"routine": "hips" | "posture", "day": "YYYY-MM-DD" (the phone's local date), "index": n, "value": true | false}.
// It only ever changes one hips:<day> or posture:<day> row, for a day within 1 day of the server's date, and
// merges into the stored day exactly as FORGE does (toggleHipItem / togglePostureItem): d[index] = value; hips
// sets c=1 when all moves are ticked and keeps it; posture sets c=1 when all are ticked and drops it otherwise.
// It answers with the same summary as GET, so the widget redraws from one request.
//
// Deployed 2026-12-20 to project zvcpzvxngfijqzluwyxc (Verify JWT off, FORGE_USER_ID set in Edge Functions > Secrets).
// Deploy (Supabase dashboard): Edge Functions > Deploy a new function > name it "forge-status", paste this
// file, and turn OFF "Verify JWT" so the widget can call it with no key. Then Project Settings > Edge Functions
// > Secrets: add FORGE_USER_ID = your user id (Authentication > Users). SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are provided by Supabase; the service key never leaves the function.
// CLI instead: `supabase secrets set FORGE_USER_ID=...` then `supabase functions deploy forge-status --no-verify-jwt`.
//
// It only reads user_preferences rows that FORGE already syncs (hips:YYYY-MM-DD, posture:YYYY-MM-DD and a few
// settings) and returns counts and dates, never the raw rows. Anyone with the address can read the result.
// Dates are the phone's local dates, exactly as FORGE stores them; the widget works out "today" itself.

const DAYS_BACK = 400; // enough for a year-long streak; about 20 KB at most
const HIP_MOVES = 9; // HIP_DAILY in index.html
const POSTURE_MOVES = 7; // POSTURE_DAILY in index.html
const HIP_BASELINE = "2026-11-29"; // HIP_BASELINE in index.html: the recheck clock starts here
const SETTING_KEYS = ["hipsPhase", "hipChecks", "postureFreq", "postureChecks"];
// Move names in HIP_DAILY / POSTURE_DAILY order (HIP_MOVES, HIP_PHASE2 and POSTURE_MOVES in index.html). Append only.
const HIP_NAMES = ["Windshield Wipers", "Couch Stretch", "Figure-4 Stretch", "90/90 Hold — Right", "90/90 Hold — Right Leg Back", "Lying Band Hamstring Stretch", "Glute Bridges", "Seated Hip Flexor Lift-Off", "90/90 Lift-Offs"];
const HIP_NAMES_P2: Record<number, string> = { 6: "Single-Leg Glute Bridge" };
const POSTURE_NAMES = ["Foam Roller Thoracic Extension", "Open Books", "Chin Tucks", "Wall Slides", "Prone Y-T Raises", "Band Face Pulls", "Doorway Chest Stretch"];

type Row = { key: string; value: string };
type Day = [number, number]; // [moves ticked, 1 when the day is done]

function parse(v: string | undefined): any {
  if (v === undefined || v === null) return null;
  try { return JSON.parse(v); } catch { return v; }
}

function day(v: any, moves: number): Day | null {
  if (!v || typeof v !== "object") return null;
  const d = Array.isArray(v.d) ? v.d.slice(0, moves) : [];
  return [d.filter(Boolean).length, v.c ? 1 : 0];
}

function lastByDate(a: any): any {
  if (!Array.isArray(a)) return null;
  return a.filter((c) => c && typeof c.date === "string").sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)).pop() || null;
}

export function buildStatus(rows: Row[], now: Date) {
  const cut = new Date(now.getTime() - DAYS_BACK * 86400000).toISOString().slice(0, 10);
  const set: Record<string, any> = {};
  const hips: Record<string, Day> = {};
  const posture: Record<string, Day> = {};
  for (const r of rows) {
    const m = /^(hips|posture):(\d{4}-\d{2}-\d{2})$/.exec(r.key);
    if (m) {
      if (m[2] < cut) continue;
      const d = day(parse(r.value), m[1] === "hips" ? HIP_MOVES : POSTURE_MOVES);
      if (d) (m[1] === "hips" ? hips : posture)[m[2]] = d;
    } else if (SETTING_KEYS.includes(r.key)) set[r.key] = parse(r.value);
  }
  const hc = lastByDate(set.hipChecks), pc = lastByDate(set.postureChecks);
  const freq = set.postureFreq === "daily" || set.postureFreq === "maint" ? set.postureFreq : null;
  const phase = String(set.hipsPhase) === "2" ? 2 : 1;
  return {
    v: 1,
    updated: now.toISOString(),
    hips: { moves: HIP_MOVES, phase, minutes: phase === 2 ? 12 : 13, names: HIP_NAMES.map((n, i) => (phase === 2 && HIP_NAMES_P2[i]) || n), ticked: ticked(rows, "hips", HIP_MOVES, now), days: hips, lastCheck: hc ? hc.date : HIP_BASELINE, recheckDays: 14 },
    posture: { moves: POSTURE_MOVES, minutes: 6, names: POSTURE_NAMES, ticked: ticked(rows, "posture", POSTURE_MOVES, now), freq, maintDays: [2, 4, 6], days: posture, lastCheck: pc ? pc.date : null, lastFlags: pc && typeof pc.flags === "number" ? pc.flags : null, recheckDays: 14 },
  };
}

// Which moves are ticked, for the days around now (the phone's "today" is one of them): {"YYYY-MM-DD": [0 or 1, ...]}.
function ticked(rows: Row[], routine: string, moves: number, now: Date): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const ds of nearDays(now)) {
    const r = rows.find((x) => x.key === routine + ":" + ds), v = r ? parse(r.value) : null;
    if (v && typeof v === "object" && Array.isArray(v.d)) out[ds] = Array.from({ length: moves }, (_, i) => (v.d[i] ? 1 : 0));
  }
  return out;
}
const nearDays = (now: Date) => [-1, 0, 1].map((k) => new Date(now.getTime() + k * 86400000).toISOString().slice(0, 10));

// One tick, merged into the stored day as FORGE merges it. Returns the new stored value, or an error.
export function applyTick(stored: string | null, body: any, now: Date, hipsPhase: number): { value?: string; error?: string } {
  if (!body || (body.routine !== "hips" && body.routine !== "posture")) return { error: "routine must be hips or posture" };
  const moves = body.routine === "hips" ? HIP_MOVES : POSTURE_MOVES;
  if (!Number.isInteger(body.index) || body.index < 0 || body.index >= moves) return { error: "index out of range" };
  if (typeof body.value !== "boolean") return { error: "value must be true or false" };
  if (typeof body.day !== "string" || !nearDays(now).includes(body.day)) return { error: "day must be today" };
  let st = parse(stored ?? undefined);
  if (!st || typeof st !== "object" || Array.isArray(st)) st = body.routine === "hips" ? { d: [], p: hipsPhase } : { d: [] };
  if (!Array.isArray(st.d)) st.d = [];
  st.d[body.index] = body.value;
  const all = Array.from({ length: moves }, (_, i) => !!st.d[i]).every(Boolean);
  if (body.routine === "hips") { if (all) st.c = 1; if (!st.p) st.p = 1; }
  else if (all) st.c = 1; else if (!st.k) delete st.c; // k: a day the workout covered stays done
  return { value: JSON.stringify(st) };
}

async function handler(req: Request): Promise<Response> {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": req.method === "GET" ? "public, max-age=30" : "no-store", "access-control-allow-origin": "*" } });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "GET or POST only" }, 405);
  const env = (globalThis as any).Deno.env;
  const url = env.get("SUPABASE_URL"), key = env.get("SUPABASE_SERVICE_ROLE_KEY"), user = env.get("FORGE_USER_ID");
  if (!url || !key || !user) return json({ error: "FORGE_USER_ID is not set" }, 500);
  const auth = { apikey: key, authorization: "Bearer " + key };
  const readAll = async () => {
    const q = new URLSearchParams({ select: "key,value", user_id: "eq." + user, or: "(key.like.hips:*,key.like.posture:*,key.in.(" + SETTING_KEYS.join(",") + "))" });
    const r = await fetch(url + "/rest/v1/user_preferences?" + q.toString(), { headers: auth });
    return r.ok ? ((await r.json()) as Row[]) : null;
  };
  if (req.method === "POST") {
    let body: any = null;
    try { body = JSON.parse((await req.text()).slice(0, 500)); } catch { return json({ error: "bad JSON" }, 400); }
    const rows = await readAll();
    if (!rows) return json({ error: "read failed" }, 502);
    const now = new Date(), k = body && typeof body.routine === "string" && typeof body.day === "string" ? body.routine + ":" + body.day : "";
    const cur = rows.find((r) => r.key === k), phaseRow = rows.find((r) => r.key === "hipsPhase");
    const res = applyTick(cur ? cur.value : null, body, now, phaseRow && String(parse(phaseRow.value)) === "2" ? 2 : 1);
    if (res.error) return json({ error: res.error }, 400);
    const w = await fetch(url + "/rest/v1/user_preferences?on_conflict=user_id,key", { method: "POST", headers: { ...auth, "content-type": "application/json", prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: user, key: k, value: res.value }) });
    if (!w.ok) return json({ error: "write failed (" + w.status + ")" }, 502);
    const after = rows.filter((r) => r.key !== k).concat([{ key: k, value: res.value! }]);
    return json(buildStatus(after, now));
  }
  const rows = await readAll();
  if (!rows) return json({ error: "read failed" }, 502);
  return json(buildStatus(rows, new Date()));
}

if (typeof (globalThis as any).Deno !== "undefined") (globalThis as any).Deno.serve(handler);
