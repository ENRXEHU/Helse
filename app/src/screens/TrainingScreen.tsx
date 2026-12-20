import React, { useMemo, useState } from 'react';
import { Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Btn, Card, Muted, Row, Stat } from '../components/ui';
import { localDate } from '../lib/food';
import {
  Exercise, LoggedExercise, Plan, Readiness, Session, WorkoutLog, deleteWorkout, lastSets, nextInRotation, parsePlanCode, savePlan, saveWorkout,
  scheduledToday, suggestKg, usePlan, useReadiness, useWeekStats, useWorkouts, volume, weekdayIndex,
} from '../lib/training';
import { c } from '../theme';

const PLANNER_URL = 'https://claude.ai/artifact/Y65tUT4pAiXfzrww1eYmcq';
const LEVEL_COLOR = { klar: c.accent, moderat: c.battery, rolig: c.danger } as const;
const LEVEL_TEXT = {
  klar: 'Klar for økta. Kjør som planlagt.',
  moderat: 'Moderat restitusjon. Kjør økta, men ett sett mindre per øvelse og stopp 2–3 repetisjoner før utmattelse.',
  rolig: 'Kroppen trenger ro. Velg en lett økt (30 min gange, mobilitet eller sone 2), eller hvil. Vil du likevel kjøre styrke, ta ca. halvparten av settene og lett vekt.',
} as const;
const num = (s: string) => { const n = parseFloat(s.replace(',', '.')); return isFinite(n) ? n : null; };

export default function TrainingScreen() {
  const { plan, loading, reload: reloadPlan } = usePlan();
  const { logs, reload: reloadLogs } = useWorkouts();
  const { readiness } = useReadiness();
  const week = useWeekStats();
  const [session, setSession] = useState<Session | null>(null);
  const [logging, setLogging] = useState<Session | null>(null);
  const [importing, setImporting] = useState(false);

  const planned = plan ? scheduledToday(plan) : null;
  const suggested = plan ? planned ?? nextInRotation(plan, logs) : null;
  const shown = session ?? suggested;
  const todayLogged = logs.find((l) => l.log_date === localDate());
  const weekStart = useMemo(() => { const d = new Date(); d.setDate(d.getDate() - weekdayIndex()); return localDate(d); }, []);
  const doneThisWeek = logs.filter((l) => l.log_date >= weekStart).length;
  const plannedPerWeek = plan ? plan.schedule.filter((k) => k && k.toLowerCase() !== 'hvile').length : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={st.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { reloadPlan(); reloadLogs(); }} tintColor={c.muted} />}>
        <Text style={st.h1}>Trening</Text>

        {!plan || importing ? <ImportCard onDone={() => { setImporting(false); reloadPlan(); }} onCancel={plan ? () => setImporting(false) : undefined} /> : null}

        {plan ? (
          <>
            <Text style={st.sub}>{plan.name}</Text>
            <ReadinessCard r={readiness} />

            <Card title={planned ? 'Dagens økt' : 'Ingen økt i dag'}>
              {!planned ? <Muted>I dag er en hviledag i planen. Du kan velge en økt likevel.</Muted> : null}
              {todayLogged ? <Text style={st.done}>✓ Du har logget «{todayLogged.session_name}» i dag</Text> : null}
              {shown ? (
                <>
                  <Text style={st.sessName}>{shown.key} · {shown.name}</Text>
                  <Muted>{shown.focus} · ca. {shown.duration_min} min</Muted>
                  {readiness && readiness.level !== 'klar' && shown.exercises.length ? <Text style={[st.adj, { color: LEVEL_COLOR[readiness.level] }]}>Anbefalt i dag: {readiness.level === 'moderat' ? 'ett sett mindre per øvelse' : 'ca. halvparten av settene, lett vekt'}</Text> : null}
                  {shown.exercises.map((e) => <ExRow key={e.name} e={e} last={lastSets(logs, e.name)} />)}
                  {shown.description ? <Muted>{shown.description}</Muted> : null}
                  {shown.warmup ? <Muted>Oppvarming: {shown.warmup}</Muted> : null}
                  <Btn label={shown.exercises.length ? 'Start økt' : 'Logg økt som gjennomført'} onPress={() => setLogging(shown)} />
                </>
              ) : null}
              <Text style={st.pickLbl}>Velg annen økt</Text>
              <View style={st.chips}>
                {plan.sessions.map((x) => (
                  <Pressable key={x.key} onPress={() => setSession(x)} style={[st.chip, shown?.key === x.key && st.chipOn]}>
                    <Text style={{ color: shown?.key === x.key ? '#0E1116' : c.text, fontWeight: '600' }}>{x.key} · {x.name}</Text>
                  </Pressable>
                ))}
              </View>
            </Card>

            <Card title="Denne uka">
              <Row>
                <Stat label="Økter logget" value={`${doneThisWeek}/${plannedPerWeek}`} color={c.accent} />
                <Stat label="Garmin siste 7 dager" value={`${week.activities}`} sub={`aktiviteter · ${week.minutes} min`} />
                <Stat label="Intensitet" value={`${week.intensity}`} sub="minutter (hard = 2×)" />
              </Row>
            </Card>

            <Card title="Ukeplan">
              <View style={st.sched}>
                {['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'].map((d, i) => {
                  const k = plan.schedule[i] ?? 'hvile'; const on = k.toLowerCase() !== 'hvile';
                  return <View key={d} style={[st.day, i === weekdayIndex() && { borderColor: c.accent }]}><Text style={st.dayLbl}>{d}</Text><Text style={[st.dayKey, !on && { color: c.muted }]}>{on ? k : '–'}</Text></View>;
                })}
              </View>
              {plan.progression ? <Muted>Progresjon: {plan.progression}</Muted> : null}
            </Card>

            <Card title="Historikk">
              {logs.length === 0 ? <Muted>Ingen loggførte økter ennå.</Muted> : null}
              {logs.slice(0, 10).map((l) => <HistoryRow key={l.id} l={l} onDelete={async () => { await deleteWorkout(l.id); reloadLogs(); }} />)}
            </Card>

            <Pressable onPress={() => setImporting(true)}><Text style={st.link}>Bytt treningsopplegg</Text></Pressable>
          </>
        ) : null}
        <View style={{ height: 40 }} />
      </ScrollView>
      {logging && plan ? <WorkoutModal session={logging} readiness={readiness} logs={logs} onClose={() => setLogging(null)} onSaved={() => { setLogging(null); setSession(null); reloadLogs(); }} /> : null}
    </View>
  );
}

function ReadinessCard({ r }: { r: Readiness | null }) {
  if (!r) return <Card title="Restitusjon"><Muted>Venter på Garmin-data (HRV, søvn og Body Battery) for å vurdere hvor klar du er.</Muted></Card>;
  const col = LEVEL_COLOR[r.level];
  return (
    <Card title="Restitusjon i dag">
      <Text style={[st.level, { color: col }]}>{r.level === 'klar' ? 'Klar' : r.level === 'moderat' ? 'Moderat' : 'Ta det rolig'}</Text>
      <Text style={st.levelText}>{LEVEL_TEXT[r.level]}</Text>
      {r.factors.map((f) => (
        <View key={f.label} style={st.factor}>
          <View style={[st.dot, { backgroundColor: f.points === 2 ? c.accent : f.points === 1 ? c.battery : c.danger }]} />
          <Text style={st.factorText}>{f.label}</Text>
          <Text style={st.factorDetail}>{f.detail}</Text>
        </View>
      ))}
      <Muted>Enkel vurdering av HRV, søvn, Body Battery og hvilepuls mot ditt eget snitt. Ikke medisinsk råd. Lytt til kroppen.</Muted>
    </Card>
  );
}

function ExRow({ e, last }: { e: Exercise; last: { kg: number | null; reps: number | null }[] | null }) {
  const sug = suggestKg(last, e);
  return (
    <View style={st.ex}>
      <View style={{ flex: 1 }}>
        <Text style={st.exName}>{e.name}</Text>
        {e.note ? <Muted>{e.note}</Muted> : null}
        {last ? <Muted>Sist: {last.map((x) => `${x.kg ?? '–'}×${x.reps ?? '–'}`).join(', ')}{sug != null ? ` → prøv ${sug} kg` : ''}</Muted> : null}
      </View>
      <Text style={st.exSets}>{e.sets} × {e.reps}</Text>
    </View>
  );
}

function HistoryRow({ l, onDelete }: { l: WorkoutLog; onDelete: () => void }) {
  const sets = l.exercises.reduce((a, e) => a + e.sets.length, 0);
  const vol = volume(l);
  return (
    <View style={st.hist}>
      <View style={{ flex: 1 }}>
        <Text style={st.exName}>{l.session_name}</Text>
        <Muted>{new Date(l.log_date + 'T12:00:00').toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' })} · {sets} sett{vol ? ` · ${vol.toLocaleString('nb-NO')} kg totalt` : ''}{l.readiness ? ` · ${l.readiness}` : ''}</Muted>
      </View>
      <Pressable onPress={onDelete}><Text style={st.del}>Slett</Text></Pressable>
    </View>
  );
}

function ImportCard({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setErr(null); setBusy(true);
    try { const p: Plan = parsePlanCode(code); await savePlan(p); onDone(); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return (
    <Card title={onCancel ? 'Bytt opplegg' : 'Lag treningsopplegg'}>
      <Muted>Gratis med Claude-abonnementet ditt. Svar på noen spørsmål, kopier koden og lim den inn her.</Muted>
      <Btn label="1. Åpne opplegg-siden i Claude" onPress={() => Linking.openURL(PLANNER_URL)} />
      <Text style={st.pickLbl}>2. Lim inn koden</Text>
      <TextInput style={st.codeBox} value={code} onChangeText={setCode} multiline placeholder="HELSE2:…" placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false} />
      {err ? <Text style={{ color: c.danger, marginTop: 8 }}>{err}</Text> : null}
      <Btn label={busy ? 'Lagrer…' : 'Bruk opplegget'} disabled={busy || code.trim().length < 12} onPress={submit} />
      {onCancel ? <Btn label="Avbryt" kind="ghost" onPress={onCancel} /> : null}
    </Card>
  );
}

type SetRow = { kg: string; reps: string };
function WorkoutModal({ session, readiness, logs, onClose, onSaved }: { session: Session; readiness: Readiness | null; logs: WorkoutLog[]; onClose: () => void; onSaved: () => void }) {
  const cut = readiness?.level === 'moderat' ? 1 : readiness?.level === 'rolig' ? null : 0;
  const initial = useMemo(() => session.exercises.map((e) => {
    const last = lastSets(logs, e.name);
    const kg = suggestKg(last, e);
    const nSets = cut === null ? Math.max(1, Math.round(e.sets / 2)) : Math.max(1, e.sets - (e.sets > 2 ? cut : 0));
    return { e, rows: Array.from({ length: nSets }, (): SetRow => ({ kg: kg != null ? String(kg) : '', reps: '' })) };
  }), [session, logs, cut]);
  const [data, setData] = useState(initial);
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [started] = useState(Date.now());

  const upd = (i: number, j: number, k: keyof SetRow, v: string) => setData(data.map((d, x) => (x !== i ? d : { ...d, rows: d.rows.map((r, y) => (y !== j ? r : { ...r, [k]: v })) })));
  const finish = async () => {
    setBusy(true); setErr(null);
    try {
      const exercises: LoggedExercise[] = data
        .map((d) => ({ name: d.e.name, sets: d.rows.map((r) => ({ kg: num(r.kg), reps: num(r.reps) })).filter((x) => x.reps != null || x.kg != null) }))
        .filter((e) => e.sets.length);
      await saveWorkout({ log_date: localDate(), session_key: session.key, session_name: session.name, readiness: readiness?.level ?? null, exercises, notes: notes.trim() || null, duration_min: Math.max(1, Math.round((Date.now() - started) / 60000)) });
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View style={st.mpage}>
        <View style={st.mhead}>
          <Text style={st.h1s}>{session.name}</Text>
          <Pressable onPress={onClose}><Text style={st.close}>Lukk</Text></Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 80 }}>
          {cut !== 0 && session.exercises.length ? <Text style={{ color: LEVEL_COLOR[readiness!.level], marginBottom: 8 }}>Justert etter restitusjon: {cut === 1 ? 'ett sett mindre per øvelse' : 'ca. halvparten av settene'}.</Text> : null}
          {data.map((d, i) => (
            <Card key={d.e.name} title={d.e.name}>
              <Muted>{d.e.sets} × {d.e.reps} · pause {d.e.rest_s} s{d.e.note ? ` · ${d.e.note}` : ''}</Muted>
              <View style={st.setHead}><Text style={st.setN}> </Text><Text style={st.setCol}>kg</Text><Text style={st.setCol}>reps</Text></View>
              {d.rows.map((r, j) => (
                <View key={j} style={st.setRow}>
                  <Text style={st.setN}>{j + 1}</Text>
                  <TextInput style={st.setIn} value={r.kg} onChangeText={(v) => upd(i, j, 'kg', v)} keyboardType="numeric" placeholder="kg" placeholderTextColor={c.muted} />
                  <TextInput style={st.setIn} value={r.reps} onChangeText={(v) => upd(i, j, 'reps', v)} keyboardType="numeric" placeholder="reps" placeholderTextColor={c.muted} />
                </View>
              ))}
              <Pressable onPress={() => setData(data.map((x, k) => (k === i ? { ...x, rows: [...x.rows, { kg: x.rows[x.rows.length - 1]?.kg ?? '', reps: '' }] } : x)))}><Text style={st.link}>+ Legg til sett</Text></Pressable>
            </Card>
          ))}
          {!session.exercises.length ? <Muted>{session.description || 'Kondisjons- eller mobilitetsøkt. Legg gjerne til et notat.'}</Muted> : null}
          <Text style={st.pickLbl}>Notat (valgfritt)</Text>
          <TextInput style={[st.codeBox, { minHeight: 56 }]} value={notes} onChangeText={setNotes} multiline placeholder="Hvordan føltes det?" placeholderTextColor={c.muted} />
          {err ? <Text style={{ color: c.danger, marginTop: 8 }}>{err}</Text> : null}
          <Btn label={busy ? 'Lagrer…' : 'Fullfør økt'} disabled={busy} onPress={finish} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  content: { padding: 16, paddingTop: 64, paddingBottom: 40 },
  h1: { color: c.text, fontSize: 32, fontWeight: '800' },
  h1s: { color: c.text, fontSize: 26, fontWeight: '800', flex: 1 },
  sub: { color: c.muted, marginBottom: 12, marginTop: 2 },
  level: { fontSize: 28, fontWeight: '800' },
  levelText: { color: c.text, marginVertical: 8, lineHeight: 20 },
  factor: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  factorText: { color: c.text, fontWeight: '600', width: 96 },
  factorDetail: { color: c.muted, flex: 1, fontSize: 13 },
  sessName: { color: c.text, fontSize: 22, fontWeight: '800', marginBottom: 2 },
  adj: { fontWeight: '600', marginTop: 8 },
  done: { color: c.accent, fontWeight: '600', marginBottom: 8 },
  ex: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border },
  exName: { color: c.text, fontSize: 15, fontWeight: '600' },
  exSets: { color: c.text, fontSize: 15, fontWeight: '700' },
  pickLbl: { color: c.muted, fontSize: 12, marginTop: 14, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border },
  chipOn: { backgroundColor: c.accent, borderColor: c.accent },
  sched: { flexDirection: 'row', gap: 4, marginBottom: 10 },
  day: { flex: 1, borderWidth: 1, borderColor: c.border, borderRadius: 8, paddingVertical: 6, alignItems: 'center', backgroundColor: c.bg },
  dayLbl: { color: c.muted, fontSize: 11 },
  dayKey: { color: c.text, fontWeight: '800', fontSize: 15 },
  hist: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border },
  del: { color: c.muted, fontSize: 13, paddingLeft: 10 },
  link: { color: c.accent, fontWeight: '600', marginTop: 10 },
  codeBox: { backgroundColor: c.bg, color: c.text, borderRadius: 12, borderWidth: 1, borderColor: c.border, padding: 12, minHeight: 80, fontSize: 12 },
  mpage: { flex: 1, backgroundColor: c.bg, padding: 16, paddingTop: 56 },
  mhead: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 10 },
  close: { color: c.accent, fontSize: 16, fontWeight: '600' },
  setHead: { flexDirection: 'row', gap: 10, marginTop: 10 },
  setRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 6 },
  setN: { color: c.muted, width: 22, textAlign: 'center' },
  setCol: { color: c.muted, fontSize: 12, flex: 1, minWidth: 0, textAlign: 'center' },
  setIn: { flex: 1, minWidth: 0, width: '100%', backgroundColor: c.bg, color: c.text, borderRadius: 10, borderWidth: 1, borderColor: c.border, padding: 10, fontSize: 16, textAlign: 'center' },
});
