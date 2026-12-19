import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export type Meal = 'frukost' | 'lunsj' | 'middag' | 'snacks';
export const MEALS: { key: Meal; label: string }[] = [
  { key: 'frukost', label: 'Frukost' },
  { key: 'lunsj', label: 'Lunsj' },
  { key: 'middag', label: 'Middag' },
  { key: 'snacks', label: 'Snacks' },
];

export type FoodLog = {
  id: string;
  log_date: string;
  eaten_at: string;
  meal: Meal;
  name: string;
  grams: number | null;
  kcal: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fiber_g: number | null;
  source: string;
};
export type NewEntry = Omit<FoodLog, 'id' | 'eaten_at'>;

export type Per100 = { kcal: number; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null };
export type FoodResult = {
  id: string;
  source: 'matvaretabellen' | 'openfoodfacts';
  name: string;
  brand?: string;
  per100: Per100;
  portions: { name: string; grams: number }[];
  serving_g?: number | null;
};
export type Settings = { kcal_goal: number | null; protein_goal: number | null; carbs_goal: number | null; fat_goal: number | null };

export const localDate = (d = new Date()) => d.toLocaleDateString('sv-SE'); // YYYY-MM-DD i lokal tid
export const shiftDate = (date: string, days: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return localDate(d);
};
export const mealForNow = (): Meal => {
  const h = new Date().getHours();
  return h < 10 ? 'frukost' : h < 14 ? 'lunsj' : h < 18 ? 'snacks' : 'middag';
};

const r1 = (n: number) => Math.round(n * 10) / 10;
const part = (v: number | null, grams: number) => (v == null ? null : r1((v * grams) / 100));
export function scaleFood(p: Per100, grams: number) {
  return {
    kcal: Math.round((p.kcal * grams) / 100),
    protein_g: part(p.protein, grams),
    carbs_g: part(p.carbs, grams),
    fat_g: part(p.fat, grams),
    fiber_g: part(p.fiber, grams),
  };
}
export const sumLog = (rows: FoodLog[]) =>
  rows.reduce(
    (a, r) => ({ kcal: a.kcal + (r.kcal || 0), protein: a.protein + (r.protein_g || 0), carbs: a.carbs + (r.carbs_g || 0), fat: a.fat + (r.fat_g || 0) }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );

export async function addEntries(entries: NewEntry[]) {
  const { error } = await supabase.from('food_log').insert(entries);
  if (error) throw new Error(error.message);
}
export async function updateEntry(id: string, patch: Partial<NewEntry>) {
  const { error } = await supabase.from('food_log').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}
export async function deleteEntry(id: string) {
  const { error } = await supabase.from('food_log').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
export async function saveSettings(s: Settings) {
  const { error } = await supabase.from('user_settings').upsert({ ...s, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export function useFoodLog(date: string) {
  const [rows, setRows] = useState<FoodLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('food_log').select('*').eq('log_date', date).order('eaten_at', { ascending: true });
    if (error) setError(error.message);
    else { setError(null); setRows((data ?? []) as FoodLog[]); }
    setLoading(false);
  }, [date]);
  useEffect(() => { load(); }, [load]);
  return { rows, loading, error, reload: load };
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>({ kcal_goal: null, protein_goal: null, carbs_goal: null, fat_goal: null });
  const load = useCallback(async () => {
    const { data } = await supabase.from('user_settings').select('kcal_goal,protein_goal,carbs_goal,fat_goal').maybeSingle();
    if (data) setSettings(data as Settings);
  }, []);
  useEffect(() => { load(); }, [load]);
  return { settings, reload: load };
}

export function useBurned(date: string) {
  const [burned, setBurned] = useState<{ total: number | null; active: number | null } | null>(null);
  useEffect(() => {
    supabase.from('garmin_daily').select('calories_total,calories_active').eq('date', date).maybeSingle().then(({ data }) =>
      setBurned(data ? { total: data.calories_total as number | null, active: data.calories_active as number | null } : null),
    );
  }, [date]);
  return burned;
}

export async function loadRecents(): Promise<FoodLog[]> {
  const { data } = await supabase.from('food_log').select('*').order('eaten_at', { ascending: false }).limit(150);
  const seen = new Set<string>();
  const out: FoodLog[] = [];
  for (const r of (data ?? []) as FoodLog[]) {
    const k = r.name.toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push(r); }
    if (out.length >= 25) break;
  }
  return out;
}

export async function searchFood(body: { q?: string; barcode?: string }): Promise<{ results: FoodResult[]; message?: string }> {
  const { data, error } = await supabase.functions.invoke('food-search', { body });
  if (error) throw new Error(error.message);
  return data as { results: FoodResult[]; message?: string };
}

export type AnalyzedItem = {
  name: string; estimated_grams: number; kcal: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g?: number; confidence: 'høy' | 'middels' | 'lav';
};
export type Analysis = { is_food: boolean; meal_description: string; items: AnalyzedItem[]; notes: string };

export async function analyzeImage(image_base64: string, media_type: string, hint: string): Promise<Analysis> {
  const { data, error } = await supabase.functions.invoke('analyze-food', { body: { image_base64, media_type, hint } });
  if (error) {
    // Funksjonen svarer med JSON { message } også ved feil – prøv å lese den.
    try {
      // deno-lint-ignore no-explicit-any
      const ctx = (error as any).context;
      const j = ctx && typeof ctx.json === 'function' ? await ctx.json() : null;
      if (j?.message) throw new Error(j.message);
    } catch (e) { if (e instanceof Error && e.message) throw e; }
    throw new Error(error.message);
  }
  return (data as { result: Analysis }).result;
}
