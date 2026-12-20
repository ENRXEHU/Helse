import React, { useState } from 'react';
import { Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import AddFood from '../components/AddFood';
import { Btn, Card, Chips, Field, Muted, Row, Stat } from '../components/ui';
import { FoodLog, MEALS, Meal, deleteEntry, localDate, saveSettings, shiftDate, sumLog, updateEntry, useBurned, useFoodLog, useSettings } from '../lib/food';
import { c } from '../theme';

const num = (s: string) => { const n = parseFloat(s.replace(',', '.')); return isFinite(n) ? n : 0; };
const nullable = (s: string) => (s.trim() === '' ? null : num(s));

export default function FoodScreen() {
  const [date, setDate] = useState(localDate());
  const { rows, loading, error, reload } = useFoodLog(date);
  const { settings, reload: reloadSettings } = useSettings();
  const burned = useBurned(date);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<FoodLog | null>(null);
  const [goals, setGoals] = useState(false);
  const tot = sumLog(rows);
  const isToday = date === localDate();
  const goal = settings.kcal_goal;
  const pct = goal ? Math.min(1, tot.kcal / goal) : 0;
  const label = isToday ? 'I dag' : new Date(date + 'T12:00:00').toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={st.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.muted} />}>
        <Text style={st.h1}>Mat</Text>
        <View style={st.nav}>
          <Pressable onPress={() => setDate(shiftDate(date, -1))}><Text style={st.arrow}>‹</Text></Pressable>
          <Text style={st.date}>{label}</Text>
          <Pressable onPress={() => setDate(shiftDate(date, 1))} disabled={isToday}><Text style={[st.arrow, isToday && { opacity: 0.25 }]}>›</Text></Pressable>
        </View>
        {error ? <Text style={{ color: c.danger, marginBottom: 8 }}>{error}</Text> : null}

        <Card>
          <Row>
            <Stat label="Spist" value={`${Math.round(tot.kcal)}`} sub={goal ? `av ${goal} kcal` : 'kcal'} color={c.accent} />
            <Stat label="Forbrent (Garmin)" value={burned?.total != null ? `${burned.total}` : '–'} sub={burned?.active != null ? `aktive ${burned.active}` : 'kcal'} />
          </Row>
          {goal ? <View style={st.bar}><View style={[st.barFill, { width: `${pct * 100}%`, backgroundColor: tot.kcal > goal ? c.danger : c.accent }]} /></View> : null}
          <View style={{ height: 12 }} />
          <Row>
            <Stat label="Protein" value={`${Math.round(tot.protein)} g`} sub={settings.protein_goal ? `mål ${settings.protein_goal}` : undefined} />
            <Stat label="Karbo" value={`${Math.round(tot.carbs)} g`} sub={settings.carbs_goal ? `mål ${settings.carbs_goal}` : undefined} />
            <Stat label="Fett" value={`${Math.round(tot.fat)} g`} sub={settings.fat_goal ? `mål ${settings.fat_goal}` : undefined} />
          </Row>
          {burned?.total != null ? (
            <View style={{ marginTop: 12 }}>
              <Muted>{tot.kcal <= burned.total ? `Underskudd ${Math.round(burned.total - tot.kcal)} kcal mot forbrenning` : `Overskudd ${Math.round(tot.kcal - burned.total)} kcal mot forbrenning`}{isToday ? ' (dagen er ikke ferdig)' : ''}</Muted>
            </View>
          ) : null}
          <Pressable onPress={() => setGoals(true)}><Text style={st.link}>{goal ? 'Endre mål' : 'Sett daglige mål'}</Text></Pressable>
        </Card>

        <Pressable style={st.plan} onPress={() => Linking.openURL('https://claude.ai/artifact/9uYUxDJQ2FL8exvCZaRdpx')}>
          <Text style={st.planTitle}>Matplan og kjøleskap ›</Text>
          <Muted>Bilde av kjøleskapet, ukeplan, handleliste og billigere alternativer</Muted>
        </Pressable>

        {MEALS.map((m) => {
          const items = rows.filter((r) => r.meal === m.key);
          const sum = items.reduce((s, r) => s + r.kcal, 0);
          return (
            <Card key={m.key} title={`${m.label}${items.length ? ` · ${Math.round(sum)} kcal` : ''}`}>
              {items.length === 0 ? <Muted>Ingenting loggført</Muted> : null}
              {items.map((r) => (
                <Pressable key={r.id} style={st.item} onPress={() => setEditing(r)}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.name}>{r.name}</Text>
                    <Muted>{r.grams ? `${Math.round(r.grams)} g · ` : ''}P {r.protein_g ?? '–'} · K {r.carbs_g ?? '–'} · F {r.fat_g ?? '–'}{r.source === 'photo' ? ' · bilde' : ''}</Muted>
                  </View>
                  <Text style={st.kcal}>{Math.round(r.kcal)}</Text>
                </Pressable>
              ))}
            </Card>
          );
        })}
        <View style={{ height: 80 }} />
      </ScrollView>
      <Pressable style={st.fab} onPress={() => setAdding(true)}><Text style={st.fabText}>+ Legg til mat</Text></Pressable>

      {adding ? <AddFood date={date} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); reload(); }} /> : null}
      {editing ? <EditEntry entry={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); reload(); }} /> : null}
      {goals ? <GoalsModal initial={settings} onClose={() => setGoals(false)} onDone={() => { setGoals(false); reloadSettings(); }} /> : null}
    </View>
  );
}

function EditEntry({ entry, onClose, onDone }: { entry: FoodLog; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: entry.name, kcal: String(Math.round(entry.kcal)), p: entry.protein_g?.toString() ?? '', k: entry.carbs_g?.toString() ?? '', fat: entry.fat_g?.toString() ?? '' });
  const [meal, setMeal] = useState<Meal>(entry.meal);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const run = async (fn: () => Promise<void>) => { try { await fn(); onDone(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.overlay}>
        <View style={st.sheet}>
          <Text style={st.h2}>Rediger</Text>
          <Chips items={MEALS} value={meal} onChange={setMeal} />
          <Field label="Navn" value={f.name} onChangeText={set('name')} />
          <Field label="Kalorier (kcal)" value={f.kcal} onChangeText={set('kcal')} keyboardType="numeric" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field flex label="Protein" value={f.p} onChangeText={set('p')} keyboardType="numeric" />
            <Field flex label="Karbo" value={f.k} onChangeText={set('k')} keyboardType="numeric" />
            <Field flex label="Fett" value={f.fat} onChangeText={set('fat')} keyboardType="numeric" />
          </View>
          {err ? <Text style={{ color: c.danger }}>{err}</Text> : null}
          <Btn label="Lagre" onPress={() => run(() => updateEntry(entry.id, { name: f.name.trim() || entry.name, kcal: Math.round(num(f.kcal)), protein_g: nullable(f.p), carbs_g: nullable(f.k), fat_g: nullable(f.fat), meal }))} />
          <Btn label="Slett" kind="danger" onPress={() => run(() => deleteEntry(entry.id))} />
          <Btn label="Avbryt" kind="ghost" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function GoalsModal({ initial, onClose, onDone }: { initial: { kcal_goal: number | null; protein_goal: number | null; carbs_goal: number | null; fat_goal: number | null }; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ kcal: initial.kcal_goal?.toString() ?? '', p: initial.protein_goal?.toString() ?? '', k: initial.carbs_goal?.toString() ?? '', fat: initial.fat_goal?.toString() ?? '' });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const int = (s: string) => { const n = nullable(s); return n == null ? null : Math.round(n); };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.overlay}>
        <View style={st.sheet}>
          <Text style={st.h2}>Daglige mål</Text>
          <Field label="Kalorier (kcal)" value={f.kcal} onChangeText={set('kcal')} keyboardType="numeric" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field flex label="Protein (g)" value={f.p} onChangeText={set('p')} keyboardType="numeric" />
            <Field flex label="Karbo (g)" value={f.k} onChangeText={set('k')} keyboardType="numeric" />
            <Field flex label="Fett (g)" value={f.fat} onChangeText={set('fat')} keyboardType="numeric" />
          </View>
          <Muted>Tips: Garmin-forbrenningen din vises ved siden av, så du kan sette målet litt under den hvis du vil gå ned i vekt.</Muted>
          {err ? <Text style={{ color: c.danger }}>{err}</Text> : null}
          <Btn label="Lagre" onPress={async () => { try { await saveSettings({ kcal_goal: int(f.kcal), protein_goal: int(f.p), carbs_goal: int(f.k), fat_goal: int(f.fat) }); onDone(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } }} />
          <Btn label="Avbryt" kind="ghost" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  content: { padding: 16, paddingTop: 64, paddingBottom: 40 },
  h1: { color: c.text, fontSize: 32, fontWeight: '800' },
  h2: { color: c.text, fontSize: 22, fontWeight: '800', marginBottom: 10 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 10 },
  arrow: { color: c.text, fontSize: 32, paddingHorizontal: 14 },
  date: { color: c.text, fontSize: 16, fontWeight: '600' },
  bar: { height: 8, borderRadius: 4, backgroundColor: c.border, marginTop: 12, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  plan: { backgroundColor: c.card, borderRadius: 14, borderWidth: 1, borderColor: c.accent, padding: 14, marginBottom: 12 },
  planTitle: { color: c.accent, fontSize: 16, fontWeight: '700', marginBottom: 2 },
  link: { color: c.accent, marginTop: 12, fontWeight: '600' },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border },
  name: { color: c.text, fontSize: 15, fontWeight: '600' },
  kcal: { color: c.text, fontSize: 18, fontWeight: '700', marginLeft: 10 },
  fab: { position: 'absolute', left: 16, right: 16, bottom: 16, backgroundColor: c.accent, borderRadius: 14, padding: 16, alignItems: 'center' },
  fabText: { color: '#0E1116', fontWeight: '800', fontSize: 16 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: c.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: c.border },
});
