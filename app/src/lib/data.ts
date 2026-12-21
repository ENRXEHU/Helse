import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { Activity, Daily, SyncLog } from './types';

const iso = (d: Date) => d.toISOString().slice(0, 10);

export function useDaily(days: number) {
  const [data, setData] = useState<Daily[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    const from = new Date();
    from.setDate(from.getDate() - days);
    const { data, error } = await supabase.from('garmin_daily').select('*').gte('date', iso(from)).order('date', { ascending: true });
    if (error) setError(error.message);
    else { setError(null); setData((data ?? []) as Daily[]); }
    setLoading(false);
  }, [days]);
  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
}

export function useActivities() {
  const [data, setData] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('garmin_activities').select('activity_id,start_time,name,type_key,distance_m,duration_s,avg_hr,max_hr,calories,aerobic_te,anaerobic_te,te_label:raw->>trainingEffectLabel').order('start_time', { ascending: false }).limit(100);
    if (error) setError(error.message);
    else { setError(null); setData((data ?? []) as Activity[]); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
}

export function useSyncLog() {
  const [last, setLast] = useState<SyncLog | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from('sync_log').select('ran_at,ok,message').order('ran_at', { ascending: false }).limit(1);
    setLast(((data ?? [])[0] as SyncLog) ?? null);
  }, []);
  useEffect(() => { load(); }, [load]);
  return { last, reload: load };
}

export async function runSync(): Promise<{ ok: boolean; message: string }> {
  const { data, error } = await supabase.functions.invoke('garmin-sync', { body: {} });
  if (error) return { ok: false, message: error.message?.includes('401') || error.message?.includes('non-2xx') ? 'Synk feilet. Prøv igjen om litt.' : error.message };
  return { ok: !!data?.ok, message: String(data?.message ?? '') };
}
