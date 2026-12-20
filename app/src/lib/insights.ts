import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { computeReadiness, type Readiness } from './training';
import { localDate, shiftDate } from './food';
import type { Activity, Daily } from './types';

export type Insight = { kind: 'good' | 'watch' | 'tip'; title: string; text: string };
type FoodDay = { date: string; kcal: number; protein: number };
export type Overview = { readiness: Readiness | null; good: Insight[]; watch: Insight[]; tips: Insight[]; stats: { label: string; value: string; sub: string }[]; asOf: string | null };

const nums = (xs: (number | null | undefined)[]) => xs.filter((x): x is number => x != null);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sd = (xs: number[]) => { const m = avg(xs); return m == null || xs.length < 3 ? null : Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); };
const nb = (x: number, d = 0) => x.toFixed(d).replace('.', ',');

export function buildOverview(daily: Daily[], acts: Activity[], food: FoodDay[], kcalGoal: number | null, proteinGoal: number | null): Overview {
  const good: Insight[] = [], watch: Insight[] = [], tips: Insight[] = [];
  const stats: Overview['stats'] = [];
  const today = localDate();
  // Hele dager med data (ikke dagens, som kan være halvferdig)
  const full = daily.filter((d) => d.date < today);
  const last7 = full.slice(-7), base = full.slice(-28, -7);
  const readiness = computeReadiness(daily);

  // Søvn
  const sl7 = nums(last7.map((d) => (d.sleep_seconds != null ? d.sleep_seconds / 3600 : null)));
  const slAvg = avg(sl7);
  if (slAvg != null && sl7.length >= 3) {
    const score = avg(nums(last7.map((d) => d.sleep_score)));
    stats.push({ label: 'Søvn (7 d)', value: `${nb(slAvg, 1)} t`, sub: score != null ? `score ${Math.round(score)}` : '' });
    if (slAvg < 6.5) watch.push({ kind: 'watch', title: 'Du sover for lite', text: `Snittet siste uke er ${nb(slAvg, 1)} timer. Under 7 timer over tid går ut over restitusjon, humør og vekt. Prøv å legge deg 30–45 minutter tidligere.` });
    else if (slAvg < 7) watch.push({ kind: 'watch', title: 'Litt lite søvn', text: `Snitt ${nb(slAvg, 1)} timer siste uke. De fleste trenger 7–9 timer for å restituere godt.` });
    else good.push({ kind: 'good', title: 'God søvnmengde', text: `Du har sovet ${nb(slAvg, 1)} timer i snitt siste uke.` });
    const s = sd(sl7);
    if (s != null && s > 1) watch.push({ kind: 'watch', title: 'Ujevn søvnrytme', text: `Søvnlengden varierer mye (±${nb(s, 1)} t). Faste leggetider gjør ofte søvnen dypere.` });
  }

  // HRV
  const h7 = avg(nums(last7.map((d) => d.hrv_last_night))), hb = avg(nums(base.map((d) => d.hrv_last_night)));
  if (h7 != null) stats.push({ label: 'HRV (7 d)', value: `${Math.round(h7)} ms`, sub: hb != null ? `normalt ${Math.round(hb)}` : '' });
  if (h7 != null && hb != null) {
    const r = h7 / hb;
    if (r < 0.9) watch.push({ kind: 'watch', title: 'HRV er lavere enn vanlig', text: `${Math.round(h7)} ms siste uke mot ${Math.round(hb)} ms normalt (${Math.round((1 - r) * 100)} % lavere). Det kan tyde på stress, for lite søvn, alkohol, sykdom på vei eller hard trening.` });
    else if (r > 1.05) good.push({ kind: 'good', title: 'HRV stiger', text: `HRV er ${Math.round((r - 1) * 100)} % over det normale. Kroppen restituerer godt.` });
  }

  // Hvilepuls
  const r7 = avg(nums(last7.map((d) => d.resting_hr))), rb = avg(nums(base.map((d) => d.resting_hr)));
  if (r7 != null) stats.push({ label: 'Hvilepuls (7 d)', value: `${Math.round(r7)} bpm`, sub: rb != null ? `normalt ${Math.round(rb)}` : '' });
  if (r7 != null && rb != null) {
    if (r7 - rb >= 3) watch.push({ kind: 'watch', title: 'Hvilepulsen er høyere enn vanlig', text: `${Math.round(r7)} mot ${Math.round(rb)} bpm normalt. Høy hvilepuls i flere dager kan komme av sykdom, stress, dårlig søvn eller for lite hvile.` });
    else if (rb - r7 >= 2) good.push({ kind: 'good', title: 'Hvilepulsen går ned', text: `Den er ${Math.round(rb - r7)} slag lavere enn normalt. Et tegn på bedre form.` });
  }

  // Stress og Body Battery
  const st7 = avg(nums(last7.map((d) => d.stress_avg)));
  if (st7 != null) {
    stats.push({ label: 'Stress (7 d)', value: `${Math.round(st7)}`, sub: 'snitt' });
    if (st7 >= 45) watch.push({ kind: 'watch', title: 'Høyt stressnivå', text: `Snitt ${Math.round(st7)} siste uke. Planlegg pauser, frisk luft eller rolig pusting. Lett trening kan hjelpe mer enn hard.` });
    else if (st7 <= 30) good.push({ kind: 'good', title: 'Lavt stressnivå', text: `Snitt ${Math.round(st7)} siste uke.` });
  }
  const bb7 = avg(nums(last7.map((d) => d.body_battery_max)));
  if (bb7 != null && bb7 < 50) watch.push({ kind: 'watch', title: 'Body Battery lades dårlig', text: `Høyeste verdi er i snitt bare ${Math.round(bb7)}. Du fyller ikke opp nok over natten.` });

  // Aktivitet
  const stp = avg(nums(last7.map((d) => d.steps)));
  const goal = avg(nums(last7.map((d) => d.step_goal))) ?? 7500;
  if (stp != null) {
    const hit = last7.filter((d) => d.steps != null && d.steps >= (d.step_goal ?? goal)).length;
    stats.push({ label: 'Skritt (7 d)', value: Math.round(stp).toLocaleString('nb-NO'), sub: `mål nådd ${hit}/${last7.length} d` });
    if (stp < 5000) watch.push({ kind: 'watch', title: 'Lite daglig bevegelse', text: `${Math.round(stp).toLocaleString('nb-NO')} skritt i snitt. Korte turer etter måltider gir stor effekt på blodsukker og energi.` });
    else if (stp >= goal) good.push({ kind: 'good', title: 'Du når skrittmålet', text: `${Math.round(stp).toLocaleString('nb-NO')} skritt i snitt, og målet ble nådd ${hit} av ${last7.length} dager.` });
  }
  const mins = last7.reduce((a, d) => a + (d.intensity_moderate ?? 0) + 2 * (d.intensity_vigorous ?? 0), 0);
  if (last7.length >= 5) {
    stats.push({ label: 'Intensitetsmin.', value: `${mins}`, sub: 'mål 150 / uke' });
    if (mins >= 150) good.push({ kind: 'good', title: 'Anbefalt treningsmengde nådd', text: `${mins} intensitetsminutter siste uke. WHO anbefaler minst 150.` });
    else if (mins < 75) tips.push({ kind: 'tip', title: 'Øk intensiteten litt', text: `Du har ${mins} av 150 anbefalte intensitetsminutter. To–tre økter à 30 minutter med forhøyet puls nærmer deg målet.` });
  }
  const since = acts.length && acts[0].start_time ? Math.floor((Date.now() - new Date(acts[0].start_time).getTime()) / 864e5) : null;
  if (since != null && since >= 4) tips.push({ kind: 'tip', title: `${since} dager siden sist økt`, text: 'Planlegg en økt de neste dagene, også en rolig en holder for å holde rytmen.' });

  // Mat
  if (food.length) {
    const days = food.length;
    const k = avg(food.map((f) => f.kcal)) as number, p = avg(food.map((f) => f.protein)) as number;
    const burn = avg(nums(last7.map((d) => d.calories_total)));
    stats.push({ label: 'Inntak (snitt)', value: `${Math.round(k)} kcal`, sub: burn != null ? `forbrent ${Math.round(burn)}` : `${days} d logget` });
    if (days < 4) tips.push({ kind: 'tip', title: 'Logg maten oftere', text: `Du har logget ${days} av de siste 7 dagene. Jo flere dager, jo mer pålitelige tall.` });
    if (burn != null && days >= 3) {
      const diff = k - burn;
      if (diff < -900) watch.push({ kind: 'watch', title: 'Stort kaloriunderskudd', text: `Du spiser ca. ${Math.round(-diff)} kcal under forbruket per dag. Over tid gir det tap av muskler og dårlig restitusjon. Husk at små måltider kan bli glemt i loggen.` });
      else if (diff > 500) watch.push({ kind: 'watch', title: 'Over forbruket', text: `Inntaket ligger ca. ${Math.round(diff)} kcal over forbruket per dag. Hvis målet er vektnedgang, kan små grep på snacks og drikke hjelpe.` });
      else good.push({ kind: 'good', title: 'Kalorier i balanse', text: `Inntak og forbruk ligger nær hverandre (${diff >= 0 ? '+' : ''}${Math.round(diff)} kcal per dag).` });
    }
    if (kcalGoal && Math.abs(k - kcalGoal) > kcalGoal * 0.2) tips.push({ kind: 'tip', title: 'Avvik fra kalorimålet', text: `Snitt ${Math.round(k)} mot mål ${kcalGoal} kcal.` });
    const pg = proteinGoal ?? 100;
    if (p < pg * 0.8) tips.push({ kind: 'tip', title: 'Mer protein', text: `Snitt ${Math.round(p)} g mot ${pg} g${proteinGoal ? ' i målet ditt' : ' (anbefalt for aktive)'}. Egg, kvarg, fisk, kylling og belgfrukter er enkle kilder.` });
    else good.push({ kind: 'good', title: 'Proteininntaket ser bra ut', text: `${Math.round(p)} g per dag i snitt.` });
  } else {
    tips.push({ kind: 'tip', title: 'Ingen mat logget siste uke', text: 'Logg måltider i Mat-fanen for å få råd om kalorier og protein.' });
  }

  // Dagens anbefaling
  if (readiness) {
    if (readiness.level === 'klar') tips.unshift({ kind: 'tip', title: 'I dag: klar for hard økt', text: 'Kroppen er godt restituert. Styrke eller intervaller passer fint.' });
    else if (readiness.level === 'moderat') tips.unshift({ kind: 'tip', title: 'I dag: moderat økt', text: 'Kjør en vanlig økt, men hold igjen på de tyngste settene. Lytt til kroppen.' });
    else tips.unshift({ kind: 'tip', title: 'I dag: ta det rolig', text: 'Restitusjonen er lav. Velg hvile, en lett gåtur eller mobilitet, og prioriter tidlig leggetid.' });
  }
  const sp = avg(nums(last7.map((d) => d.spo2_avg)));
  if (sp != null && sp < 92) watch.push({ kind: 'watch', title: 'Lav oksygenmetning', text: `Snitt ${Math.round(sp)} % siste uke. Klokken kan ta feil, men ta det opp med lege hvis det vedvarer eller du kjenner symptomer.` });

  if (!good.length && !watch.length && !tips.length) tips.push({ kind: 'tip', title: 'For lite data ennå', text: 'Etter noen dager med synk og logging dukker analysene opp her.' });
  return { readiness, good, watch, tips, stats, asOf: full.length ? full[full.length - 1].date : null };
}

export function useOverview() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const from = shiftDate(localDate(), -30), fromFood = shiftDate(localDate(), -6);
    const [d, a, f, s] = await Promise.all([
      supabase.from('garmin_daily').select('*').gte('date', from).order('date', { ascending: true }),
      supabase.from('garmin_activities').select('activity_id,start_time,name,type_key,distance_m,duration_s,avg_hr,max_hr,calories,aerobic_te,anaerobic_te').order('start_time', { ascending: false }).limit(20),
      supabase.from('food_log').select('log_date,kcal,protein_g').gte('log_date', fromFood),
      supabase.from('user_settings').select('kcal_goal,protein_goal').maybeSingle(),
    ]);
    const byDay: Record<string, FoodDay> = {};
    for (const r of (f.data ?? []) as { log_date: string; kcal: number; protein_g: number | null }[]) {
      const x = (byDay[r.log_date] ??= { date: r.log_date, kcal: 0, protein: 0 });
      x.kcal += r.kcal || 0; x.protein += r.protein_g || 0;
    }
    // Kun hele dager (ikke i dag) teller i snittet
    const food = Object.values(byDay).filter((x) => x.date < localDate() && x.kcal > 0);
    const set = (s.data ?? {}) as { kcal_goal?: number | null; protein_goal?: number | null };
    setOv(buildOverview((d.data ?? []) as Daily[], (a.data ?? []) as Activity[], food, set.kcal_goal ?? null, set.protein_goal ?? null));
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  return { ov, loading, reload: load };
}
