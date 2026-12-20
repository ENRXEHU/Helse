import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Muted } from './ui';
import { fmtDur, fmtHours, fmtNum } from '../lib/format';
import type { Daily } from '../lib/types';
import { c } from '../theme';

const Q: Record<string, { t: string; col: string }> = {
  EXCELLENT: { t: 'Utmerket', col: c.accent }, GOOD: { t: 'God', col: c.accent }, FAIR: { t: 'Middels', col: c.battery }, POOR: { t: 'Dårlig', col: c.danger },
};
const clock = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }) : '–');
const day = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' });

function Line({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={st.line}>
      <Text style={st.ll}>{label}</Text>
      <Text style={[st.lv, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

function Stage({ label, secs, total, pct, ideal, qual, color }: { label: string; secs: number | null; total: number; pct?: number; ideal?: [number, number]; qual?: string; color: string }) {
  const q = qual ? Q[qual] : null;
  const share = total && secs ? Math.round((secs / total) * 100) : 0;
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={st.line}>
        <Text style={st.ll}>{label}</Text>
        <Text style={st.lv}>{fmtDur(secs)} · {pct ?? share} %</Text>
      </View>
      <View style={st.track}><View style={[st.fill, { width: `${Math.min(100, pct ?? share)}%`, backgroundColor: color }]} /></View>
      {ideal || q ? <Text style={st.hint}>{ideal ? `Ideelt ${ideal[0]}–${ideal[1]} %` : ''}{ideal && q ? ' · ' : ''}{q ? <Text style={{ color: q.col }}>{q.t}</Text> : null}</Text> : null}
    </View>
  );
}

export default function SleepDetail({ nights, startDate, onClose }: { nights: Daily[]; startDate: string; onClose: () => void }) {
  const list = nights.filter((d) => d.sleep_seconds != null);
  const [i, setI] = useState(Math.max(0, list.findIndex((d) => d.date === startDate)));
  const d = list[i];
  const s = d?.raw?.sleep ?? {};
  const sc = s.sleepScores ?? {};
  const asleep = d?.sleep_seconds ?? 0;
  const start = d?.sleep_start ?? null, end = d?.sleep_end ?? null;
  const inBed = start && end ? (new Date(end).getTime() - new Date(start).getTime()) / 1000 : null;
  const overall = sc.overall?.qualifierKey ? Q[sc.overall.qualifierKey] : null;
  const need = s.nextSleepNeed?.actual ?? s.sleepNeed?.actual;
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View style={st.page}>
        <View style={st.top}>
          <Text style={st.h1}>Søvn</Text>
          <Text onPress={onClose} style={st.close}>Lukk</Text>
        </View>
        {!d ? <Muted>Ingen søvndata.</Muted> : (
          <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
            <View style={st.nav}>
              <Pressable disabled={i <= 0} onPress={() => setI(i - 1)} hitSlop={14}><Text style={[st.arrow, i <= 0 && { opacity: 0.25 }]}>‹</Text></Pressable>
              <Text style={st.date}>{day(d.date)}</Text>
              <Pressable disabled={i >= list.length - 1} onPress={() => setI(i + 1)} hitSlop={14}><Text style={[st.arrow, i >= list.length - 1 && { opacity: 0.25 }]}>›</Text></Pressable>
            </View>
            <Card title="Tider">
              <Line label="La deg" value={clock(start)} />
              <Line label="Våknet" value={clock(end)} />
              <Line label="Tid i sengen" value={fmtHours(inBed)} />
              <Line label="Faktisk søvn" value={fmtHours(asleep)} color={c.sleep} />
              <Line label="Våken i løpet av natten" value={`${fmtDur(d.sleep_awake_seconds)}${s.awakeCount != null ? ` (${s.awakeCount} ganger)` : ''}`} />
            </Card>
            <Card title="Søvnscore">
              <Text style={[st.big, overall ? { color: overall.col } : null]}>{fmtNum(d.sleep_score)}{overall ? <Text style={st.bigSub}>  {overall.t}</Text> : null}</Text>
              {need != null ? <Muted>Søvnbehov neste natt: {fmtDur(need * 60)}</Muted> : null}
            </Card>
            <Card title="Søvnfaser">
              <Stage label="Dyp søvn" secs={d.sleep_deep_seconds} total={asleep} pct={sc.deepPercentage?.value} ideal={sc.deepPercentage ? [sc.deepPercentage.optimalStart, sc.deepPercentage.optimalEnd] : undefined} qual={sc.deepPercentage?.qualifierKey} color="#4F46E5" />
              <Stage label="REM" secs={d.sleep_rem_seconds} total={asleep} pct={sc.remPercentage?.value} ideal={sc.remPercentage ? [sc.remPercentage.optimalStart, sc.remPercentage.optimalEnd] : undefined} qual={sc.remPercentage?.qualifierKey} color={c.sleep} />
              <Stage label="Lett søvn" secs={d.sleep_light_seconds} total={asleep} pct={sc.lightPercentage?.value} ideal={sc.lightPercentage ? [sc.lightPercentage.optimalStart, sc.lightPercentage.optimalEnd] : undefined} qual={sc.lightPercentage?.qualifierKey} color="#A5B4FC" />
            </Card>
            <Card title="Kroppen i løpet av natten">
              <Line label="Puls (snitt)" value={fmtNum(s.avgHeartRate, ' bpm')} color={c.heart} />
              <Line label="Hvilepuls" value={fmtNum(d.resting_hr, ' bpm')} />
              <Line label="HRV" value={`${fmtNum(d.hrv_last_night, ' ms')}${d.hrv_status ? ` · ${d.hrv_status}` : ''}`} color={c.hrv} />
              <Line label="Stress i søvn" value={fmtNum(s.avgSleepStress)} />
              <Line label="Body Battery lastet" value={fmtNum(d.body_battery_charged)} color={c.battery} />
            </Card>
            {sc.restlessness || sc.awakeCount || sc.stress ? (
              <Card title="Hva påvirket scoren">
                {sc.totalDuration ? <Line label="Varighet" value={Q[sc.totalDuration.qualifierKey]?.t ?? '–'} color={Q[sc.totalDuration.qualifierKey]?.col} /> : null}
                {sc.stress ? <Line label="Stress" value={Q[sc.stress.qualifierKey]?.t ?? '–'} color={Q[sc.stress.qualifierKey]?.col} /> : null}
                {sc.restlessness ? <Line label="Uro" value={Q[sc.restlessness.qualifierKey]?.t ?? '–'} color={Q[sc.restlessness.qualifierKey]?.col} /> : null}
                {sc.awakeCount ? <Line label="Antall oppvåkninger" value={Q[sc.awakeCount.qualifierKey]?.t ?? '–'} color={Q[sc.awakeCount.qualifierKey]?.col} /> : null}
              </Card>
            ) : null}
            <Muted>Tidspunkt i faser (søvnkurve) er ikke tilgjengelig i Garmins personlige API, bare totaler per fase.</Muted>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg, padding: 16, paddingTop: 56 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 },
  h1: { color: c.text, fontSize: 28, fontWeight: '800' },
  close: { color: c.accent, fontSize: 16 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  arrow: { color: c.text, fontSize: 34, paddingHorizontal: 12 },
  date: { color: c.text, fontSize: 16, fontWeight: '600' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  ll: { color: c.muted, fontSize: 15 },
  lv: { color: c.text, fontSize: 15, fontWeight: '600' },
  big: { color: c.sleep, fontSize: 40, fontWeight: '800' },
  bigSub: { fontSize: 16, fontWeight: '600' },
  track: { height: 8, backgroundColor: c.border, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  hint: { color: c.muted, fontSize: 12, marginTop: 4 },
});
