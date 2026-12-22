import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Muted } from './ui';
import { fmtDur, fmtKm, fmtNum, typeLabel } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { Activity } from '../lib/types';
import { c } from '../theme';

// deno-lint-ignore no-explicit-any
type J = any;
const clock = (s: string | null | undefined) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }) : '–');
const ZONES = [
  { n: 'Sone 1', d: 'Veldig lett', col: '#64748B' },
  { n: 'Sone 2', d: 'Lett', col: '#38BDF8' },
  { n: 'Sone 3', d: 'Moderat', col: '#4ADE80' },
  { n: 'Sone 4', d: 'Hard', col: '#FBBF24' },
  { n: 'Sone 5', d: 'Maksimal', col: '#F87171' },
];
const TE: Record<string, string> = {
  VO2MAX: 'VO₂max', AEROBIC_BASE: 'Aerob base', ANAEROBIC_CAPACITY: 'Anaerob kapasitet', TEMPO: 'Tempo', THRESHOLD: 'Terskel', RECOVERY: 'Restitusjon', SPRINT: 'Sprint', BASE: 'Base', NO_BENEFIT: 'Ingen effekt', LACTATE_THRESHOLD: 'Melkesyreterskel', ANAEROBIC_POWER: 'Anaerob effekt',
};
const MSG: [string, string][] = [
  ['HIGHLY_IMPROVING', 'Svært forbedrende'], ['IMPROVING', 'Forbedrende'], ['MAINTAINING', 'Vedlikeholder formen'], ['RECOVERY', 'Restitusjonsøkt'],
  ['OVERREACHING', 'Overbelastning, gi kroppen hvile'], ['NO_BENEFIT', 'Ingen treningseffekt'], ['MINOR', 'Liten effekt'], ['PRODUCTIVE', 'Produktiv'],
];
const msg = (m: string | null | undefined) => {
  if (!m) return null;
  const hit = MSG.find(([k]) => m.startsWith(k));
  return hit ? hit[1] : m.replace(/_\d+$/, '').replace(/_/g, ' ').toLowerCase();
};

function Line({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={st.line}>
      <Text style={st.ll}>{label}</Text>
      <Text style={[st.lv, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

export default function ActivityDetail({ activity: a, onClose }: { activity: Activity; onClose: () => void }) {
  const [raw, setRaw] = useState<J | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    supabase.from('garmin_activities').select('raw').eq('activity_id', a.activity_id).maybeSingle().then(({ data, error }) => {
      if (error) setErr(error.message); else setRaw((data as J)?.raw ?? {});
    });
  }, [a.activity_id]);
  const r = raw ?? {};
  const type = a.type_key ?? '';
  const moves = ['running', 'trail_running', 'treadmill_running', 'walking', 'hiking', 'cycling', 'road_biking', 'mountain_biking', 'indoor_cycling'].includes(type);
  const isRun = /run|walk|hik/.test(type);
  const dist = a.distance_m, dur = a.duration_s;
  const pace = isRun && dist && dur && dist > 200 ? dur / (dist / 1000) : null;
  const speed = !isRun && moves && dist && dur ? (dist / dur) * 3.6 : null;
  const zones = ZONES.map((z, i) => ({ ...z, s: Number(r[`hrTimeInZone_${i + 1}`] ?? 0) }));
  const zTot = zones.reduce((x, z) => x + z.s, 0);
  const active = r.calories != null && r.bmrCalories != null ? Math.round(r.calories - r.bmrCalories) : null;
  const te = a.te_label ? TE[a.te_label] ?? a.te_label.replace(/_/g, ' ').toLowerCase() : null;
  const aero = msg(r.aerobicTrainingEffectMessage), anaero = msg(r.anaerobicTrainingEffectMessage);
  const dateStr = a.start_time ? new Date(a.start_time).toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View style={st.page}>
        <View style={st.top}>
          <Text style={st.h1} numberOfLines={1}>{a.name || typeLabel(a.type_key)}</Text>
          <Text onPress={onClose} style={st.close}>Lukk</Text>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
          <Muted>{typeLabel(a.type_key)} · {dateStr}</Muted>
          <View style={{ height: 10 }} />
          {err ? <Text style={{ color: c.danger }}>{err}</Text> : null}
          <Card title="Oversikt">
            <Line label="Start" value={clock(r.startTimeGMT)} />
            <Line label="Slutt" value={clock(r.endTimeGMT)} />
            <Line label="Varighet" value={fmtDur(dur)} color={c.accent} />
            {r.movingDuration && Math.abs(r.movingDuration - (dur ?? 0)) > 60 ? <Line label="I bevegelse" value={fmtDur(r.movingDuration)} /> : null}
            {dist && dist > 100 ? <Line label="Distanse" value={fmtKm(dist)} /> : null}
            {pace ? <Line label="Snittempo" value={`${Math.floor(pace / 60)}:${String(Math.round(pace % 60)).padStart(2, '0')} min/km`} /> : null}
            {speed ? <Line label="Snittfart" value={`${speed.toFixed(1).replace('.', ',')} km/t`} /> : null}
            {r.elevationGain ? <Line label="Høydemeter opp" value={`${Math.round(r.elevationGain)} m`} /> : null}
            {r.steps ? <Line label="Skritt" value={fmtNum(r.steps)} /> : null}
          </Card>
          <Card title="Puls og energi">
            <Line label="Snittpuls" value={fmtNum(a.avg_hr, ' bpm')} color={c.heart} />
            <Line label="Makspuls" value={fmtNum(a.max_hr, ' bpm')} />
            <Line label="Kalorier totalt" value={fmtNum(a.calories, ' kcal')} />
            {active != null ? <Line label="Hvorav aktive" value={fmtNum(active, ' kcal')} /> : null}
            {r.differenceBodyBattery != null ? <Line label="Body Battery" value={`${r.differenceBodyBattery > 0 ? '+' : ''}${r.differenceBodyBattery}`} color={c.battery} /> : null}
          </Card>
          {zTot > 0 ? (
            <Card title="Tid i pulssoner">
              {zones.map((z) => (
                <View key={z.n} style={{ marginBottom: 12 }}>
                  <View style={st.line}>
                    <Text style={st.ll}>{z.n} · {z.d}</Text>
                    <Text style={st.lv}>{fmtDur(Math.round(z.s))} · {Math.round((z.s / zTot) * 100)} %</Text>
                  </View>
                  <View style={st.track}><View style={[st.fill, { width: `${(z.s / zTot) * 100}%`, backgroundColor: z.col }]} /></View>
                </View>
              ))}
            </Card>
          ) : null}
          {te || aero || anaero ? (
            <Card title="Treningseffekt">
              {te ? <Line label="Hovedeffekt" value={te} color={c.hrv} /> : null}
              {aero ? <Line label="Aerob" value={aero} /> : null}
              {anaero ? <Line label="Anaerob" value={anaero} /> : null}
            </Card>
          ) : null}
          {!raw && !err ? <Muted>Henter detaljer…</Muted> : null}
          <Muted>Garmins personlige API gir sammendrag per økt. Puls- og kartkurver finnes ikke her.</Muted>
        </ScrollView>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg, padding: 16, paddingTop: 56 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4, gap: 12 },
  h1: { color: c.text, fontSize: 26, fontWeight: '800', flex: 1 },
  close: { color: c.accent, fontSize: 16 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, gap: 12 },
  ll: { color: c.muted, fontSize: 15 },
  lv: { color: c.text, fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  track: { height: 8, backgroundColor: c.border, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
