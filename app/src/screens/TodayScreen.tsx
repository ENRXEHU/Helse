import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import SleepDetail from '../components/SleepDetail';
import { Btn, Card, Muted, Row, Stat } from '../components/ui';
import { runSync, useDaily, useSyncLog } from '../lib/data';
import { fmtDur, fmtHours, fmtNum } from '../lib/format';
import { supabase } from '../lib/supabase';
import { c } from '../theme';

export default function TodayScreen() {
  const { data, loading, error, reload } = useDaily(14);
  const sync = useSyncLog();
  const [sleepOpen, setSleepOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const doSync = async () => {
    setSyncing(true); setSyncMsg(null);
    const r = await runSync();
    setSyncMsg({ ok: r.ok, text: r.message });
    await Promise.all([reload(), sync.reload()]);
    setSyncing(false);
  };
  const latest = data.length ? data[data.length - 1] : null;
  const night = [...data].reverse().find((d) => d.sleep_seconds != null || d.hrv_last_night != null) ?? latest;
  // Ny dag uten søvndata ennå (f.eks. natt): vis siste natt med data og dagens aktivitet fra ny dag.
  const today = latest && night && latest.date !== night.date ? { ...latest, sleep_start: night.sleep_start, sleep_end: night.sleep_end, sleep_seconds: night.sleep_seconds, sleep_deep_seconds: night.sleep_deep_seconds, sleep_light_seconds: night.sleep_light_seconds, sleep_rem_seconds: night.sleep_rem_seconds, sleep_awake_seconds: night.sleep_awake_seconds, sleep_score: night.sleep_score, hrv_last_night: night.hrv_last_night, hrv_weekly_avg: night.hrv_weekly_avg, hrv_status: night.hrv_status, resting_hr: night.resting_hr ?? latest.resting_hr, body_battery_max: night.body_battery_max, body_battery_min: night.body_battery_min, body_battery_end: latest.body_battery_end ?? night.body_battery_end } : latest;
  const showingPrev = !!(latest && night && latest.date !== night.date);
  const total = today?.sleep_seconds ?? 0;
  const part = (v: number | null) => (total && v ? Math.round((v / total) * 100) : 0);

  return (
    <ScrollView style={st.page} contentContainerStyle={st.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { reload(); sync.reload(); }} tintColor={c.muted} />}>
      <View style={st.head}>
        <Text style={st.h1}>I dag</Text>
        <View style={{ flexDirection: 'row', gap: 20 }}>
          <Text onPress={() => { reload(); sync.reload(); }} style={[st.out, { color: c.accent }]}>{loading ? 'Henter…' : '↻ Oppdater'}</Text>
          <Text onPress={() => supabase.auth.signOut()} style={st.out}>Logg ut</Text>
        </View>
      </View>
      {sync.last && !sync.last.ok ? (
        <Card style={{ borderColor: c.danger }}>
          <Text style={{ color: c.danger, fontWeight: '700' }}>Synk feilet</Text>
          <Muted>{sync.last.message}</Muted>
        </Card>
      ) : null}
      {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
      {!today && !loading ? <Card><Muted>Ingen data ennå. Kjør synk-funksjonen første gang (se README).</Muted></Card> : null}
      {today ? (
        <>
          <Muted>{new Date((showingPrev && night ? night.date : today.date) + 'T12:00:00').toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' })}{showingPrev ? ' (siste natt med data)' : ''}</Muted>
          <View style={{ height: 10 }} />
          <Pressable onPress={() => setSleepOpen(true)}>
          <Card title="Søvn ›">
            <Row>
              <Stat label="Søvnscore" value={fmtNum(today.sleep_score)} color={c.sleep} />
              <Stat label="Varighet" value={fmtHours(today.sleep_seconds)} />
            </Row>
            {total ? (
              <View style={st.stack}>
                <View style={{ flex: part(today.sleep_deep_seconds), backgroundColor: '#4F46E5' }} />
                <View style={{ flex: part(today.sleep_rem_seconds), backgroundColor: c.sleep }} />
                <View style={{ flex: part(today.sleep_light_seconds), backgroundColor: '#A5B4FC' }} />
                <View style={{ flex: part(today.sleep_awake_seconds), backgroundColor: c.border }} />
              </View>
            ) : null}
            <Muted>Dyp {fmtDur(today.sleep_deep_seconds)} · REM {fmtDur(today.sleep_rem_seconds)} · Lett {fmtDur(today.sleep_light_seconds)}</Muted>
            <Muted>{today.sleep_start && today.sleep_end ? `${new Date(today.sleep_start).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })}–${new Date(today.sleep_end).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })} · ` : ''}Trykk for detaljer</Muted>
          </Card>
          </Pressable>
          <Card title="Restitusjon">
            <Row>
              <Stat label="Body Battery" value={fmtNum(today.body_battery_end ?? today.body_battery_max)} sub={`maks ${fmtNum(today.body_battery_max)} · min ${fmtNum(today.body_battery_min)}`} color={c.battery} />
              <Stat label="HRV (natt)" value={fmtNum(today.hrv_last_night, ' ms')} sub={`ukesnitt ${fmtNum(today.hrv_weekly_avg)} · ${today.hrv_status ?? '–'}`} color={c.hrv} />
            </Row>
            <View style={{ height: 14 }} />
            <Row>
              <Stat label="Hvilepuls" value={fmtNum(today.resting_hr, ' bpm')} color={c.heart} />
              <Stat label="Stress (snitt)" value={fmtNum(today.stress_avg)} />
            </Row>
          </Card>
          <Card title="Aktivitet">
            <Row>
              <Stat label="Skritt" value={fmtNum(today.steps)} sub={today.step_goal ? `mål ${fmtNum(today.step_goal)}` : undefined} color={c.accent} />
              <Stat label="Kalorier" value={fmtNum(today.calories_total)} sub={`aktive ${fmtNum(today.calories_active)}`} />
            </Row>
            <View style={{ height: 14 }} />
            <Row>
              <Stat label="Intensitetsmin." value={fmtNum((today.intensity_moderate ?? 0) + (today.intensity_vigorous ?? 0) * 2)} sub="moderat + 2× hard" />
              <Stat label="SpO2 / Pust" value={`${fmtNum(today.spo2_avg, '%')}`} sub={`${fmtNum(today.respiration_avg)} pust/min`} />
            </Row>
          </Card>
        </>
      ) : null}
      {sleepOpen ? <SleepDetail nights={data} startDate={(night ?? today!).date} onClose={() => setSleepOpen(false)} /> : null}
      <Btn label={syncing ? 'Synker fra Garmin…' : 'Synk fra Garmin nå'} onPress={doSync} disabled={syncing} />
      {syncMsg ? <Text style={{ color: syncMsg.ok ? c.accent : c.danger, marginTop: 8 }}>{syncMsg.ok ? 'Ferdig: ' : ''}{syncMsg.text}</Text> : null}
      <View style={{ height: 8 }} />
      {sync.last ? <Muted>Sist synket {new Date(sync.last.ran_at).toLocaleString('nb-NO')}</Muted> : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: 16, paddingTop: 64, paddingBottom: 40 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 },
  h1: { color: c.text, fontSize: 32, fontWeight: '800' },
  out: { color: c.muted },
  stack: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginVertical: 12 },
});
