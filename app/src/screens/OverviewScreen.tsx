import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Muted } from '../components/ui';
import { useOverview, type Insight } from '../lib/insights';
import { c } from '../theme';

const LV = { klar: { t: 'Klar for belastning', col: c.accent }, moderat: { t: 'Moderat restituert', col: c.battery }, rolig: { t: 'Trenger ro', col: c.danger } } as const;

function List({ title, items, color, icon }: { title: string; items: Insight[]; color: string; icon: string }) {
  if (!items.length) return null;
  return (
    <Card title={title}>
      {items.map((i, k) => (
        <View key={k} style={[st.item, k > 0 && st.sep]}>
          <Text style={[st.icon, { color }]}>{icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.it}>{i.title}</Text>
            <Text style={st.tx}>{i.text}</Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

export default function OverviewScreen() {
  const { ov, loading, reload } = useOverview();
  const rd = ov?.readiness;
  return (
    <ScrollView style={st.page} contentContainerStyle={st.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.muted} />}>
      <View style={st.head}>
        <Text style={st.h1}>Oversikt</Text>
        <Text onPress={reload} style={{ color: c.accent }}>{loading ? 'Henter…' : '↻ Oppdater'}</Text>
      </View>
      <Muted>Oppsummering av de siste 7 dagene{ov?.asOf ? ` (til ${ov.asOf})` : ''}</Muted>
      {!ov ? <Card><Muted>Laster…</Muted></Card> : (
        <>
          {rd ? (
            <Card>
              <Text style={[st.big, { color: LV[rd.level].col }]}>{LV[rd.level].t}</Text>
              <Text style={st.tx}>{rd.factors.map((f) => `${f.label}: ${f.detail}`).join(' · ')}</Text>
            </Card>
          ) : null}
          <View style={st.grid}>
            {ov.stats.map((s) => (
              <View key={s.label} style={st.tile}>
                <Text style={st.tl}>{s.label}</Text>
                <Text style={st.tv}>{s.value}</Text>
                {s.sub ? <Text style={st.ts}>{s.sub}</Text> : null}
              </View>
            ))}
          </View>
          <List title="Bør tenkes på" items={ov.watch} color={c.battery} icon="!" />
          <List title="Anbefalinger" items={ov.tips} color={c.hrv} icon="→" />
          <List title="Det går bra" items={ov.good} color={c.accent} icon="✓" />
          <Muted>Dette er automatiske vurderinger ut fra Garmin-data og matloggen din, ikke medisinsk rådgivning. Ved vedvarende symptomer, kontakt lege.</Muted>
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: 16, paddingTop: 64, paddingBottom: 40 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 },
  h1: { color: c.text, fontSize: 32, fontWeight: '800' },
  big: { fontSize: 22, fontWeight: '800', marginBottom: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 10 },
  tile: { flexGrow: 1, flexBasis: '45%', backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 14, padding: 12 },
  tl: { color: c.muted, fontSize: 12 },
  tv: { color: c.text, fontSize: 22, fontWeight: '700', marginTop: 2 },
  ts: { color: c.muted, fontSize: 12, marginTop: 2 },
  item: { flexDirection: 'row', gap: 10, paddingVertical: 8 },
  sep: { borderTopWidth: 1, borderTopColor: c.border },
  icon: { fontSize: 18, fontWeight: '800', width: 18 },
  it: { color: c.text, fontWeight: '700', fontSize: 15 },
  tx: { color: c.muted, fontSize: 14, marginTop: 2, lineHeight: 20 },
});
