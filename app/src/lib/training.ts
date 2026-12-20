import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export type Exercise = { name: string; sets: number; reps: string; rest_s: number; note: string };
export type Session = { key: string; name: string; type: string; focus: string; duration_min: number; warmup: string; cooldown: string; description: string; exercises: Exercise[] };
export type Plan = { v: 2; name: string; notes: string; progression: string; schedule: string[]; sessions: Session[] };
export type SetEntry = { kg: number | null; reps: number | null };
export type LoggedExercise = { name: string; sets: SetEntry[] };
export type WorkoutLog = {
  id: string; log_date: string; session_key: string | null; session_name: string; readiness: string | null;
  exercises: LoggedExercise[]; notes: string | null; duration_min: number | null; created_at: string;
};

const s = (v: unknown, max: number) => String(v ?? '').slice(0, max);
const n = (v: unknown, lo: number, hi: number, d: number) => { const x = Math.round(Number(v)); return isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };

// Koden fra opplegg-siden: "HELSE2:" + base64(UTF-8 JSON)
export function parsePlanCode(text: string): Plan {
  const m = text.trim().match(/HELSE2:([A-Za-z0-9+/=]+)/);
  if (!m) throw new Error('Koden ser ikke riktig ut. Kopier hele koden fra opplegg-siden.');
  // deno-lint-ignore no-explicit-any
  let d: any;
  try { d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)))); }
  catch { throw new Error('Kunne ikke lese koden. Kopier den på nytt.'); }
  if (!d || !Array.isArray(d.sessions) || !d.sessions.length || !Array.isArray(d.schedule)) throw new Error('Koden inneholder ikke et gyldig opplegg.');
  return {
    v: 2, name: s(d.name || 'Treningsopplegg', 80), notes: s(d.notes, 400), progression: s(d.progression, 600),
    schedule: d.schedule.slice(0, 7).map((x: unknown) => s(x, 8)),
    // deno-lint-ignore no-explicit-any
    sessions: d.sessions.slice(0, 7).map((x: any) => ({
      key: s(x.key, 4), name: s(x.name || 'Økt', 60), type: s(x.type || 'styrke', 20), focus: s(x.focus, 100), duration_min: n(x.duration_min, 5, 240, 45),
      warmup: s(x.warmup, 200), cooldown: s(x.cooldown, 200), description: s(x.description, 300),
      // deno-lint-ignore no-explicit-any
      exercises: (Array.isArray(x.exercises) ? x.exercises : []).slice(0, 10).map((e: any) => ({ name: s(e.name || 'Øvelse', 60), sets: n(e.sets, 1, 10, 3), reps: s(e.reps || '8-12', 12), rest_s: n(e.rest_s, 0, 600, 90), note: s(e.note, 120) })),
    })),
  };
}

export async function savePlan(plan: Plan) {
  const { error } = await supabase.from('training_plan').upsert({ plan, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}
export async function saveWorkout(w: Omit<WorkoutLog, 'id' | 'created_at'>) {
  const { error } = await supabase.from('workout_logs').insert(w);
  if (error) throw new Error(error.message);
}
export async function deleteWorkout(id: string) {
  const { error } = await supabase.from('workout_logs').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export function usePlan() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const { data } = await supabase.from('training_plan').select('plan').maybeSingle();
    setPlan((data?.plan as Plan) ?? null);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  return { plan, loading, reload: load };
}

export function useWorkouts() {
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from('workout_logs').select('*').order('log_date', { ascending: false }).order('created_at', { ascending: false }).limit(60);
    setLogs((data ?? []) as WorkoutLog[]);
  }, []);
  useEffect(() => { load(); }, [load]);
  return { logs, reload: load };
}

// ---------- Restitusjon fra Garmin ----------
export type Factor = { label: string; points: 0 | 1 | 2; detail: string };
export type Readiness = { level: 'klar' | 'moderat' | 'rolig'; score: number; factors: Factor[]; date: string };
type Day = { date: string; hrv_last_night: number | null; sleep_score: number | null; sleep_seconds: number | null; body_battery_max: number | null; resting_hr: number | null };

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function computeReadiness(rows: Day[]): Readiness | null {
  // Siste dag med søvn/HRV-data. En ny dag som akkurat har startet (f.eks. kl. 02) har ingen natt ennå.
  let li = rows.length - 1;
  while (li >= 0 && rows[li].sleep_seconds == null && rows[li].hrv_last_night == null) li--;
  if (li < 0) return null;
  const latest = rows[li];
  const prev = rows.slice(0, li).slice(-14);
  const f: Factor[] = [];
  const hrvBase = prev.map((r) => r.hrv_last_night).filter((x): x is number => x != null);
  if (latest.hrv_last_night != null && hrvBase.length >= 5) {
    const r = latest.hrv_last_night / avg(hrvBase);
    f.push({ label: 'HRV', points: r >= 0.95 ? 2 : r >= 0.85 ? 1 : 0, detail: `${latest.hrv_last_night} ms mot ${Math.round(avg(hrvBase))} ms normalt` });
  }
  const hours = latest.sleep_seconds != null ? latest.sleep_seconds / 3600 : null;
  if (latest.sleep_score != null || hours != null) {
    const sc = latest.sleep_score;
    const pts: 0 | 1 | 2 = sc != null ? (sc >= 75 ? 2 : sc >= 60 ? 1 : 0) : (hours as number) >= 7.5 ? 2 : (hours as number) >= 6.5 ? 1 : 0;
    f.push({ label: 'Søvn', points: pts, detail: `${sc != null ? `score ${sc}` : ''}${sc != null && hours != null ? ', ' : ''}${hours != null ? `${hours.toFixed(1).replace('.', ',')} t` : ''}` });
  }
  if (latest.body_battery_max != null) {
    const b = latest.body_battery_max;
    f.push({ label: 'Body Battery', points: b >= 60 ? 2 : b >= 40 ? 1 : 0, detail: `maks ${b} i dag` });
  }
  const rhrBase = prev.map((r) => r.resting_hr).filter((x): x is number => x != null);
  if (latest.resting_hr != null && rhrBase.length >= 5) {
    const d = latest.resting_hr - avg(rhrBase);
    f.push({ label: 'Hvilepuls', points: d <= 2 ? 2 : d <= 5 ? 1 : 0, detail: `${latest.resting_hr} mot ${Math.round(avg(rhrBase))} normalt` });
  }
  if (!f.length) return null;
  const score = f.reduce((a, x) => a + x.points, 0) / (2 * f.length);
  return { level: score >= 0.7 ? 'klar' : score >= 0.4 ? 'moderat' : 'rolig', score, factors: f, date: latest.date };
}

export function useReadiness() {
  const [r, setR] = useState<Readiness | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const from = new Date(); from.setDate(from.getDate() - 17);
    supabase.from('garmin_daily').select('date,hrv_last_night,sleep_score,sleep_seconds,body_battery_max,resting_hr').gte('date', from.toLocaleDateString('sv-SE')).order('date', { ascending: true })
      .then(({ data }) => { setR(computeReadiness((data ?? []) as Day[])); setLoaded(true); });
  }, []);
  return { readiness: r, loaded };
}

export type WeekStats = { activities: number; minutes: number; intensity: number };
export function useWeekStats() {
  const [w, setW] = useState<WeekStats>({ activities: 0, minutes: 0, intensity: 0 });
  useEffect(() => {
    const from = new Date(); from.setDate(from.getDate() - 6); from.setHours(0, 0, 0, 0);
    Promise.all([
      supabase.from('garmin_activities').select('duration_s').gte('start_time', from.toISOString()),
      supabase.from('garmin_daily').select('intensity_moderate,intensity_vigorous').gte('date', from.toLocaleDateString('sv-SE')),
    ]).then(([a, d]) => {
      const acts = (a.data ?? []) as { duration_s: number | null }[];
      const days = (d.data ?? []) as { intensity_moderate: number | null; intensity_vigorous: number | null }[];
      setW({
        activities: acts.length,
        minutes: Math.round(acts.reduce((x, y) => x + (y.duration_s ?? 0), 0) / 60),
        intensity: days.reduce((x, y) => x + (y.intensity_moderate ?? 0) + 2 * (y.intensity_vigorous ?? 0), 0),
      });
    });
  }, []);
  return w;
}

// ---------- Planlegging ----------
export const weekdayIndex = (d = new Date()) => (d.getDay() + 6) % 7; // man = 0
export function scheduledToday(plan: Plan): Session | null {
  const key = plan.schedule[weekdayIndex()];
  return key && key.toLowerCase() !== 'hvile' ? plan.sessions.find((x) => x.key === key) ?? null : null;
}
export function nextInRotation(plan: Plan, logs: WorkoutLog[]): Session {
  const last = logs.find((l) => l.session_key);
  const i = last ? plan.sessions.findIndex((x) => x.key === last.session_key) : -1;
  return plan.sessions[(i + 1) % plan.sessions.length];
}
export function lastSets(logs: WorkoutLog[], exercise: string): SetEntry[] | null {
  const k = exercise.toLowerCase();
  for (const l of logs) { const e = l.exercises.find((x) => x.name.toLowerCase() === k); if (e && e.sets.length) return e.sets; }
  return null;
}
const upperReps = (reps: string) => { const m = reps.match(/(\d+)\D*$/); return m ? parseInt(m[1], 10) : 10; };
// Dobbel progresjon: nådde du øvre rep-grense på alle sett sist, øk vekten litt.
export function suggestKg(last: SetEntry[] | null, ex: Exercise): number | null {
  if (!last) return null;
  const kgs = last.map((x) => x.kg).filter((x): x is number => x != null && x > 0);
  if (!kgs.length) return null;
  const top = Math.max(...kgs);
  const hitAll = last.length >= Math.min(ex.sets, 3) && last.every((x) => (x.reps ?? 0) >= upperReps(ex.reps));
  return hitAll ? Math.round((top + 2.5) * 2) / 2 : top;
}
export const volume = (l: WorkoutLog) => Math.round(l.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + (x.kg ?? 0) * (x.reps ?? 0), 0), 0));
