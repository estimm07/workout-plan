// FORGE status for the Claude iPhone widget: a public, read-only summary of Daily Hips and Daily Posture.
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
  return {
    v: 1,
    updated: now.toISOString(),
    hips: { moves: HIP_MOVES, phase: String(set.hipsPhase) === "2" ? 2 : 1, minutes: String(set.hipsPhase) === "2" ? 12 : 13, days: hips, lastCheck: hc ? hc.date : HIP_BASELINE, recheckDays: 14 },
    posture: { moves: POSTURE_MOVES, minutes: 6, freq, maintDays: [2, 4, 6], days: posture, lastCheck: pc ? pc.date : null, lastFlags: pc && typeof pc.flags === "number" ? pc.flags : null, recheckDays: 14 },
  };
}

async function handler(req: Request): Promise<Response> {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "public, max-age=120", "access-control-allow-origin": "*" } });
  if (req.method !== "GET") return json({ error: "GET only" }, 405);
  const env = (globalThis as any).Deno.env;
  const url = env.get("SUPABASE_URL"), key = env.get("SUPABASE_SERVICE_ROLE_KEY"), user = env.get("FORGE_USER_ID");
  if (!url || !key || !user) return json({ error: "FORGE_USER_ID is not set" }, 500);
  const q = new URLSearchParams({ select: "key,value", user_id: "eq." + user, or: "(key.like.hips:*,key.like.posture:*,key.in.(" + SETTING_KEYS.join(",") + "))" });
  const r = await fetch(url + "/rest/v1/user_preferences?" + q.toString(), { headers: { apikey: key, authorization: "Bearer " + key } });
  if (!r.ok) return json({ error: "read failed (" + r.status + ")" }, 502);
  return json(buildStatus(await r.json(), new Date()));
}

if (typeof (globalThis as any).Deno !== "undefined") (globalThis as any).Deno.serve(handler);
