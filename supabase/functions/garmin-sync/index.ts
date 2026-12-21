// Supabase Edge Function (Deno): henter data fra Garmin Personal API og lagrer i databasen.
// Kall: POST /functions/v1/garmin-sync?days=3   (header: x-sync-secret: <SYNC_SECRET>)
// Backfill: ?days=90
import { createClient } from "npm:@supabase/supabase-js@2";

const GARMIN = "https://personal.connectapi.garmin.com";
const TOKEN_URL = `${GARMIN}/personalapitoken-service/personal-api/personal-api-key/token`;

const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`Mangler hemmelig variabel: ${k}`);
  return v;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
// deno-lint-ignore no-explicit-any
type J = any;
const num = (v: J): number | null => (typeof v === "number" && isFinite(v) ? Math.round(v) : null);
const flt = (v: J): number | null => (typeof v === "number" && isFinite(v) ? v : null);
const tsMs = (v: J): string | null => (typeof v === "number" ? new Date(v).toISOString() : null);

async function getToken(apiKey: string): Promise<string> {
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { Authorization: `ApiKey ${apiKey}` } });
  if (!r.ok) throw new Error(`Token-henting feilet (${r.status}). Er Garmin-nøkkelen utløpt eller slettet?`);
  const text = (await r.text()).trim();
  try {
    const j = JSON.parse(text);
    return typeof j === "string" ? j : (j.access_token ?? j.token ?? text);
  } catch {
    return text.replace(/^"|"$/g, "");
  }
}

async function gget(token: string, path: string): Promise<J> {
  const r = await fetch(`${GARMIN}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 429) throw new Error("Garmin rate limit (429). Prøver igjen ved neste kjøring.");
  if (r.status === 204) return null;
  if (!r.ok) throw new Error(`Garmin ${path.split("?")[0]} svarte ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

function windows(days: number, size = 14): [string, string][] {
  const out: [string, string][] = [];
  const end = new Date();
  let cursorEnd = new Date(end);
  let left = days;
  while (left > 0) {
    const n = Math.min(size, left);
    const start = new Date(cursorEnd);
    start.setUTCDate(start.getUTCDate() - (n - 1));
    out.push([iso(start), iso(cursorEnd)]);
    cursorEnd = new Date(start);
    cursorEnd.setUTCDate(cursorEnd.getUTCDate() - 1);
    left -= n;
  }
  return out;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  // To måter å autentisere på: delt hemmelighet (cron) eller innlogget eier (knappen i appen).
  const given = new TextEncoder().encode(req.headers.get("x-sync-secret") ?? "");
  const want = new TextEncoder().encode(env("SYNC_SECRET"));
  let diff = given.length ^ want.length;
  for (let i = 0; i < want.length; i++) diff |= (given[i] ?? 0) ^ want[i];
  let manual = false;
  if (diff !== 0) {
    const auth = req.headers.get("Authorization") ?? "";
    const uc = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } } });
    const { data: u } = await uc.auth.getUser();
    if (!u?.user || u.user.id !== env("OWNER_USER_ID")) return new Response("Ikke tillatt", { status: 401, headers: CORS });
    manual = true;
  }
  const userId = env("OWNER_USER_ID");
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const days = Math.min(Math.max(Number(new URL(req.url).searchParams.get("days") ?? 3), 1), manual ? 7 : 365);

  if (manual) {
    const { data: last } = await db.from("sync_log").select("ran_at").order("ran_at", { ascending: false }).limit(1);
    if (last?.[0] && Date.now() - new Date(last[0].ran_at).getTime() < 15000) return reply({ ok: true, message: "Nettopp synket, vent noen sekunder" });
  }
  const log = async (ok: boolean, message: string) =>
    await db.from("sync_log").insert({ user_id: userId, ok, message });

  try {
    const apiKey = Deno.env.get("GARMIN_API_KEY") ?? Deno.env.get("Garmin api key");
    if (!apiKey) throw new Error("Mangler Garmin-nøkkel (GARMIN_API_KEY) i Supabase-hemmelighetene");
    const token = await getToken(apiKey);
    const daily = new Map<string, Record<string, J>>();
    let skipped = 0;
    const dbg: string[] = [];
    const row = (date: unknown, src?: unknown, tag = ""): Record<string, J> => {
      // Garmin sender av og til oppføringer uten gyldig dato (f.eks. ufullstendig ny dag): hopp over dem.
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { skipped++; if (src && typeof src === "object") dbg.push(tag + ":" + Object.entries(src as Record<string, unknown>).filter(([, v]) => typeof v !== "object").slice(0, 8).map(([k, v]) => k + "=" + String(v)).join(",")); return {}; }
      if (!daily.has(date)) daily.set(date, { user_id: userId, date });
      return daily.get(date)!;
    };

    for (const [from, to] of windows(days)) {
      // Dagssammendrag
      const ds = await gget(token, `/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`);
      for (const d of ds?.data ?? []) {
        const r = row(d.calendarDate, d, "dag");
        Object.assign(r, {
          steps: num(d.movement?.steps?.value),
          step_goal: num(d.movement?.steps?.goal),
          resting_hr: num(d.heartRate?.restingValue),
          min_hr: num(d.heartRate?.minValue),
          max_hr: num(d.heartRate?.maxValue),
          calories_total: num(d.calories?.burnedTotal),
          calories_active: num(d.calories?.burnedActive),
          calories_resting: num(d.calories?.burnedResting),
          stress_avg: num(d.stress?.avgLevel),
          body_battery_max: num(d.bodyBattery?.maxValue),
          body_battery_min: num(d.bodyBattery?.minValue),
          body_battery_charged: num(d.bodyBattery?.chargedValue),
          body_battery_drained: num(d.bodyBattery?.drainedValue),
          body_battery_end: num(d.bodyBattery?.endOfDayValue ?? d.bodyBattery?.latestValue),
          intensity_moderate: num(d.intensityMinutes?.moderate),
          intensity_vigorous: num(d.intensityMinutes?.vigorous),
          respiration_avg: num(d.respiration?.avgValue),
          spo2_avg: num(d.pulseOx?.avgValue),
          hydration_ml: num(d.hydration?.consumedInFractionalMl),
          raw: { ...(r.raw ?? {}), summary: d },
        });
      }
      // Søvn
      const sl = await gget(token, `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${from}&endDate=${to}`);
      for (const s of Array.isArray(sl) ? sl : []) {
        const r = row(s.calendarDate, s, "søvn");
        Object.assign(r, {
          sleep_seconds: num(s.sleepTimeSeconds),
          sleep_deep_seconds: num(s.deepSleepSeconds),
          sleep_light_seconds: num(s.lightSleepSeconds),
          sleep_rem_seconds: num(s.remSleepSeconds),
          sleep_awake_seconds: num(s.awakeSleepSeconds),
          sleep_score: num(s.sleepScores?.overall?.value),
          sleep_start: tsMs(s.sleepStartTimestampGMT),
          sleep_end: tsMs(s.sleepEndTimestampGMT),
          raw: { ...(r.raw ?? {}), sleep: s },
        });
      }
      // HRV
      const hrv = await gget(token, `/hrv-service/hrv/daily/${from}/${to}`);
      for (const h of hrv?.hrvSummaries ?? []) {
        const r = row(h.calendarDate, h, "hrv");
        Object.assign(r, {
          hrv_last_night: num(h.lastNightAvg),
          hrv_weekly_avg: num(h.weeklyAvg),
          hrv_status: h.status ?? null,
          raw: { ...(r.raw ?? {}), hrv: h },
        });
      }
    }

    const dailyRows = [...daily.values()].map((r) => ({ ...r, updated_at: new Date().toISOString() }));
    if (dailyRows.length) {
      const { error } = await db.from("garmin_daily").upsert(dailyRows, { onConflict: "user_id,date" });
      if (error) throw new Error(`Lagring av dagsdata feilet: ${error.message}`);
    }

    // Aktiviteter (nyeste først, paginert)
    let acts = 0;
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - days);
    for (let start = 0; start < 500; start += 50) {
      const page = await gget(
        token,
        `/activitylist-service/activities/search/activities?start=${start}&limit=50&startDate=${iso(since)}`,
      );
      if (!Array.isArray(page) || page.length === 0) break;
      const rows = page.map((a: J) => ({
        user_id: userId,
        activity_id: a.activityId,
        start_time: a.startTimeGMT ? new Date(a.startTimeGMT.replace(" ", "T") + "Z").toISOString() : null,
        name: a.activityName ?? null,
        type_key: a.activityType?.typeKey ?? null,
        distance_m: flt(a.distance),
        duration_s: flt(a.duration),
        avg_hr: flt(a.averageHR),
        max_hr: flt(a.maxHR),
        calories: flt(a.calories),
        aerobic_te: flt(a.aerobicTrainingEffect),
        anaerobic_te: flt(a.anaerobicTrainingEffect),
        raw: a,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await db.from("garmin_activities").upsert(rows, { onConflict: "user_id,activity_id" });
      if (error) throw new Error(`Lagring av aktiviteter feilet: ${error.message}`);
      acts += rows.length;
      if (page.length < 50) break;
    }

    const msg = `OK: ${dailyRows.length} dager, ${acts} aktiviteter (siste ${days} dager)${skipped ? `, ${skipped} oppføringer uten dato hoppet over [${dbg.join(" | ").slice(0, 400)}]` : ""}`;
    await log(true, msg);
    return reply({ ok: true, message: msg });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await log(false, msg);
    return reply({ ok: false, message: msg }, 500);
  }
});
