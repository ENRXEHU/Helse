import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Btn, Chips, Field, Muted } from './ui';
import {
  AnalyzedItem, FoodLog, FoodResult, MEALS, Meal, NewEntry, addEntries, analyzeImage, loadRecents, mealForNow, scaleFood, searchFood,
} from '../lib/food';
import { imagesSupported, pickImage, Picked } from '../lib/image';
import { c } from '../theme';

type Tab = 'search' | 'photo' | 'manual' | 'recent';
const num = (s: string) => { const n = parseFloat(s.replace(',', '.')); return isFinite(n) ? n : 0; };

export default function AddFood({ date, onClose, onAdded }: { date: string; onClose: () => void; onAdded: () => void }) {
  const [tab, setTab] = useState<Tab>('search');
  const [meal, setMeal] = useState<Meal>(mealForNow());
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (entries: Omit<NewEntry, 'log_date' | 'meal'>[]) => {
    setBusy(true); setErr(null);
    try {
      await addEntries(entries.map((e) => ({ ...e, log_date: date, meal })));
      onAdded();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View style={st.page}>
        <View style={st.head}>
          <Text style={st.h1}>Legg til mat</Text>
          <Pressable onPress={onClose}><Text style={st.close}>Lukk</Text></Pressable>
        </View>
        <Chips items={MEALS} value={meal} onChange={setMeal} />
        <Chips<Tab> items={[{ key: 'search', label: 'Søk' }, { key: 'photo', label: 'Bilde' }, { key: 'manual', label: 'Manuelt' }, { key: 'recent', label: 'Nylige' }]} value={tab} onChange={(t) => { setTab(t); setErr(null); }} />
        {err ? <Text style={st.err}>{err}</Text> : null}
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 60 }}>
          {tab === 'search' && <SearchTab busy={busy} onSave={save} />}
          {tab === 'photo' && <PhotoTab busy={busy} onSave={save} setErr={setErr} />}
          {tab === 'manual' && <ManualTab busy={busy} onSave={save} />}
          {tab === 'recent' && <RecentTab busy={busy} onSave={save} />}
        </ScrollView>
      </View>
    </Modal>
  );
}

type Saver = { busy: boolean; onSave: (e: Omit<NewEntry, 'log_date' | 'meal'>[]) => void };

function SearchTab({ busy, onSave }: Saver) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<FoodResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sel, setSel] = useState<FoodResult | null>(null);
  const [grams, setGrams] = useState('100');
  const seq = useRef(0);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); setMsg(null); return; }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const isCode = /^\d{8,14}$/.test(term);
        const r = await searchFood(isCode ? { barcode: term } : { q: term });
        if (id === seq.current) { setResults(r.results); setMsg(r.results.length ? null : r.message ?? 'Ingen treff'); }
      } catch (e) { if (id === seq.current) setMsg(e instanceof Error ? e.message : String(e)); }
      if (id === seq.current) setLoading(false);
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  if (sel) {
    const g = num(grams);
    const v = scaleFood(sel.per100, g);
    return (
      <View>
        <Text style={st.itemName}>{sel.name}{sel.brand ? ` · ${sel.brand}` : ''}</Text>
        <Muted>Per 100 g: {sel.per100.kcal} kcal · P {sel.per100.protein ?? '–'} · K {sel.per100.carbs ?? '–'} · F {sel.per100.fat ?? '–'}</Muted>
        <View style={{ height: 12 }} />
        <Field label="Mengde (gram)" value={grams} onChangeText={setGrams} keyboardType="numeric" />
        <View style={st.chips}>
          {[50, 100, 200].map((n) => <Pressable key={n} style={st.chip} onPress={() => setGrams(String(n))}><Text style={st.chipText}>{n} g</Text></Pressable>)}
          {sel.portions.map((p) => (
            <Pressable key={p.name} style={st.chip} onPress={() => setGrams(String(p.grams))}><Text style={st.chipText}>1 {p.name} ({Math.round(p.grams)} g)</Text></Pressable>
          ))}
        </View>
        <Text style={st.total}>{v.kcal} kcal</Text>
        <Muted>Protein {v.protein_g ?? '–'} g · Karbo {v.carbs_g ?? '–'} g · Fett {v.fat_g ?? '–'} g</Muted>
        <Btn label="Legg til" disabled={busy || g <= 0} onPress={() => onSave([{ name: sel.name, grams: g, source: sel.source, ...v }])} />
        <Btn label="Tilbake" kind="ghost" onPress={() => setSel(null)} />
      </View>
    );
  }

  return (
    <View>
      <TextInput style={st.search} value={q} onChangeText={setQ} placeholder="Søk matvare, eller skriv inn strekkode" placeholderTextColor={c.muted} autoCapitalize="none" autoFocus />
      {loading ? <ActivityIndicator color={c.accent} style={{ margin: 12 }} /> : null}
      {msg ? <Muted>{msg}</Muted> : null}
      {results.map((r) => (
        <Pressable key={r.source + r.id} style={st.row} onPress={() => { setSel(r); setGrams(String(Math.round(r.serving_g ?? 100))); }}>
          <View style={{ flex: 1 }}>
            <Text style={st.itemName}>{r.name}</Text>
            <Muted>{r.source === 'matvaretabellen' ? 'Matvaretabellen' : `Open Food Facts${r.brand ? ' · ' + r.brand : ''}`}</Muted>
          </View>
          <Text style={st.kcal}>{r.per100.kcal}<Text style={st.unit}> kcal/100 g</Text></Text>
        </Pressable>
      ))}
    </View>
  );
}

const ARTIFACT_URL = 'https://claude.ai/artifact/GDnPH9mEJMhuwykwyQP3Bg';

type Row = AnalyzedItem & { on: boolean; grams: string };

// Koden fra analysesiden: "HELSE1:" + base64(UTF-8 JSON { v:1, items:[{n,g,k,p,c,f,fi}] })
function parseCode(text: string): Row[] {
  const m = text.trim().match(/HELSE1:([A-Za-z0-9+/=]+)/);
  if (!m) throw new Error('Koden ser ikke riktig ut. Kopier hele koden fra analysesiden.');
  let data: { v?: number; items?: { n: string; g: number; k: number; p: number; c: number; f: number; fi?: number }[] };
  try {
    const bin = atob(m[1]);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch { throw new Error('Kunne ikke lese koden. Kopier den på nytt.'); }
  if (data.v !== 1 || !Array.isArray(data.items) || !data.items.length) throw new Error('Koden inneholder ingen matvarer.');
  const n = (v: unknown) => { const x = Number(v); return isFinite(x) && x >= 0 && x < 100000 ? x : 0; };
  return data.items.slice(0, 20).map((i) => ({
    name: String(i.n ?? 'Matvare').slice(0, 80), estimated_grams: Math.max(1, n(i.g)), kcal: n(i.k), protein_g: n(i.p), carbs_g: n(i.c), fat_g: n(i.f), fiber_g: n(i.fi),
    confidence: 'middels' as const, on: true, grams: String(Math.round(n(i.g))),
  }));
}

function PhotoTab({ busy, onSave, setErr }: Saver & { setErr: (e: string | null) => void }) {
  const [code, setCode] = useState('');
  const [items, setItems] = useState<Row[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [adv, setAdv] = useState(false);
  const [img, setImg] = useState<Picked | null>(null);
  const [hint, setHint] = useState('');
  const [analysing, setAnalysing] = useState(false);

  const onCode = (t: string) => {
    setCode(t); setErr(null);
    if (!t.trim()) { setItems([]); return; }
    try { setItems(parseCode(t)); setNote('Estimat fra Claude. Juster gram hvis porsjonen ser annerledes ut.'); }
    catch (e) { setItems([]); if (t.trim().length > 12) setErr(e instanceof Error ? e.message : String(e)); }
  };
  const pick = async () => {
    const p = await pickImage();
    if (p) { setImg(p); setItems([]); setErr(null); }
  };
  const run = async () => {
    if (!img) return;
    setAnalysing(true); setErr(null);
    try {
      const a = await analyzeImage(img.base64, img.mediaType, hint);
      setItems(a.items.map((i) => ({ ...i, on: true, grams: String(Math.round(i.estimated_grams)) })));
      setNote(a.notes || null);
      if (!a.is_food) setErr('Jeg ser ikke mat på dette bildet.');
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setAnalysing(false);
  };
  // Skalerer kcal og makroer proporsjonalt når du endrer gram.
  const scaled = (i: Row) => {
    const f = i.estimated_grams > 0 ? num(i.grams) / i.estimated_grams : 1;
    const r = (n: number | undefined) => (n == null ? null : Math.round(n * f * 10) / 10);
    return { kcal: Math.round(i.kcal * f), protein_g: r(i.protein_g), carbs_g: r(i.carbs_g), fat_g: r(i.fat_g), fiber_g: r(i.fiber_g) };
  };
  const chosen = items.filter((i) => i.on);
  const total = chosen.reduce((s, i) => s + scaled(i).kcal, 0);

  return (
    <View>
      <Text style={st.itemName}>Gratis bildeanalyse med Claude</Text>
      <Muted>Bruker Claude-abonnementet ditt, ingen API-nøkkel. Åpne analysesiden, velg bilde og trykk «Kopier koden». Kom tilbake hit og lim den inn.</Muted>
      <Btn label="1. Åpne bildeanalyse i Claude" onPress={() => Linking.openURL(ARTIFACT_URL)} />
      <View style={{ height: 10 }} />
      <Text style={st.lbl}>2. Lim inn koden her</Text>
      <TextInput style={st.codeBox} value={code} onChangeText={onCode} multiline placeholder="HELSE1:…" placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false} />

      {items.length ? (
        <View style={{ marginTop: 12 }}>
          {items.map((i, idx) => {
            const v = scaled(i);
            return (
              <View key={idx} style={[st.row, { opacity: i.on ? 1 : 0.45 }]}>
                <Pressable onPress={() => setItems(items.map((x, k) => (k === idx ? { ...x, on: !x.on } : x)))} style={[st.check, i.on && st.checkOn]}><Text style={{ color: '#0E1116', fontWeight: '800' }}>{i.on ? '✓' : ''}</Text></Pressable>
                <View style={{ flex: 1 }}>
                  <Text style={st.itemName}>{i.name}</Text>
                  <Muted>P {v.protein_g} · K {v.carbs_g} · F {v.fat_g}</Muted>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={st.kcal}>{v.kcal}<Text style={st.unit}> kcal</Text></Text>
                  <TextInput style={st.gramInput} value={i.grams} keyboardType="numeric" onChangeText={(tx) => setItems(items.map((x, k) => (k === idx ? { ...x, grams: tx } : x)))} />
                </View>
              </View>
            );
          })}
          <Text style={st.total}>{total} kcal</Text>
          {note ? <Muted>{note}</Muted> : null}
          <Btn label="Legg til valgte" disabled={busy || !chosen.length} onPress={() => onSave(chosen.map((i) => ({ name: i.name, grams: num(i.grams), source: 'photo', ...scaled(i) })))} />
        </View>
      ) : null}

      {imagesSupported ? (
        <View style={{ marginTop: 24 }}>
          <Pressable onPress={() => setAdv(!adv)}><Text style={st.link}>{adv ? '▾' : '▸'} Avansert: automatisk analyse (krever API-nøkkel)</Text></Pressable>
          {adv ? (
            <View>
              <Btn label={img ? 'Velg et annet bilde' : 'Ta eller velg bilde'} kind="ghost" onPress={pick} />
              {img ? <Image source={{ uri: img.uri }} style={st.photo} resizeMode="cover" /> : null}
              {img ? <Field label="Beskrivelse (valgfritt)" value={hint} onChangeText={setHint} placeholder="f.eks. 2 egg og 2 brødskiver med smør" /> : null}
              {img ? <Btn label={analysing ? 'Analyserer…' : 'Analyser bildet'} disabled={analysing} onPress={run} /> : null}
              {analysing ? <ActivityIndicator color={c.accent} style={{ margin: 12 }} /> : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function ManualTab({ busy, onSave }: Saver) {
  const [f, setF] = useState({ name: '', kcal: '', p: '', k: '', fat: '' });
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return (
    <View>
      <Field label="Navn" value={f.name} onChangeText={set('name')} placeholder="f.eks. Kaffe med melk" />
      <Field label="Kalorier (kcal)" value={f.kcal} onChangeText={set('kcal')} keyboardType="numeric" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field flex label="Protein (g)" value={f.p} onChangeText={set('p')} keyboardType="numeric" />
        <Field flex label="Karbo (g)" value={f.k} onChangeText={set('k')} keyboardType="numeric" />
        <Field flex label="Fett (g)" value={f.fat} onChangeText={set('fat')} keyboardType="numeric" />
      </View>
      <Btn label="Legg til" disabled={busy || !f.name.trim() || num(f.kcal) <= 0} onPress={() =>
        onSave([{ name: f.name.trim(), grams: null, kcal: Math.round(num(f.kcal)), protein_g: f.p ? num(f.p) : null, carbs_g: f.k ? num(f.k) : null, fat_g: f.fat ? num(f.fat) : null, fiber_g: null, source: 'manual' }])} />
    </View>
  );
}

function RecentTab({ busy, onSave }: Saver) {
  const [rows, setRows] = useState<FoodLog[] | null>(null);
  useEffect(() => { loadRecents().then(setRows); }, []);
  if (!rows) return <ActivityIndicator color={c.accent} />;
  if (!rows.length) return <Muted>Ingen tidligere måltider ennå.</Muted>;
  return (
    <View>
      {rows.map((r) => (
        <Pressable key={r.id} style={st.row} disabled={busy} onPress={() => onSave([{ name: r.name, grams: r.grams, kcal: r.kcal, protein_g: r.protein_g, carbs_g: r.carbs_g, fat_g: r.fat_g, fiber_g: r.fiber_g, source: r.source }])}>
          <View style={{ flex: 1 }}>
            <Text style={st.itemName}>{r.name}</Text>
            <Muted>{r.grams ? `${Math.round(r.grams)} g` : ''}</Muted>
          </View>
          <Text style={st.kcal}>{Math.round(r.kcal)}<Text style={st.unit}> kcal</Text></Text>
        </Pressable>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg, padding: 16, paddingTop: 56 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  h1: { color: c.text, fontSize: 28, fontWeight: '800' },
  close: { color: c.accent, fontSize: 16, fontWeight: '600' },
  err: { color: c.danger, marginBottom: 10 },
  search: { backgroundColor: c.card, color: c.text, borderRadius: 12, borderWidth: 1, borderColor: c.border, padding: 14, fontSize: 16, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card, borderRadius: 12, borderWidth: 1, borderColor: c.border, padding: 12, marginBottom: 8 },
  itemName: { color: c.text, fontSize: 15, fontWeight: '600' },
  kcal: { color: c.text, fontSize: 18, fontWeight: '700' },
  unit: { color: c.muted, fontSize: 11, fontWeight: '400' },
  total: { color: c.accent, fontSize: 32, fontWeight: '800', marginTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.border },
  chipText: { color: c.text, fontSize: 13 },
  photo: { width: '100%', height: 220, borderRadius: 12, marginVertical: 10 },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: c.accent, borderColor: c.accent },
  lbl: { color: c.muted, fontSize: 12, marginBottom: 4 },
  link: { color: c.muted, fontSize: 13, marginBottom: 8 },
  codeBox: { backgroundColor: c.card, color: c.text, borderRadius: 12, borderWidth: 1, borderColor: c.border, padding: 12, minHeight: 80, fontSize: 12 },
  gramInput: { backgroundColor: c.bg, color: c.text, borderRadius: 8, borderWidth: 1, borderColor: c.border, paddingVertical: 4, paddingHorizontal: 8, width: 64, textAlign: 'right', marginTop: 4 },
});
