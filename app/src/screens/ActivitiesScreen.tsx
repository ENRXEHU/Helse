import React from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Muted } from '../components/ui';
import { useActivities } from '../lib/data';
import { fmtDate, fmtDur, fmtKm, fmtNum, typeLabel } from '../lib/format';
import { c } from '../theme';

export default function ActivitiesScreen() {
  const { data, loading, error, reload } = useActivities();
  return (
    <FlatList
      style={st.page}
      contentContainerStyle={st.content}
      data={data}
      keyExtractor={(a) => String(a.activity_id)}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.muted} />}
      ListHeaderComponent={<Text style={st.h1}>Aktiviteter</Text>}
      ListEmptyComponent={<Muted>{loading ? "" : error ?? "Ingen aktiviteter funnet ennå."}</Muted>}
      renderItem={({ item: a }) => (
        <View style={st.card}>
          <View style={st.top}>
            <Text style={st.type}>{typeLabel(a.type_key)}</Text>
            <Text style={st.date}>{fmtDate(a.start_time)}</Text>
          </View>
          <Text style={st.name}>{a.name ?? ''}</Text>
          <View style={st.meta}>
            <Meta k="Distanse" v={fmtKm(a.distance_m)} />
            <Meta k="Tid" v={fmtDur(a.duration_s)} />
            <Meta k="Snittpuls" v={fmtNum(a.avg_hr)} />
            <Meta k="Kcal" v={fmtNum(a.calories)} />
          </View>
          {a.aerobic_te != null ? <Muted>Treningseffekt: aerob {a.aerobic_te.toFixed(1)}{a.anaerobic_te != null ? ` · anaerob ${a.anaerobic_te.toFixed(1)}` : ''}</Muted> : null}
        </View>
      )}
    />
  );
}

const Meta = ({ k, v }: { k: string; v: string }) => (
  <View style={{ flex: 1 }}>
    <Text style={st.k}>{k}</Text>
    <Text style={st.v}>{v}</Text>
  </View>
);

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: 16, paddingTop: 64, paddingBottom: 40 },
  h1: { color: c.text, fontSize: 32, fontWeight: '800', marginBottom: 12 },
  card: { backgroundColor: c.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: c.border, marginBottom: 10 },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  type: { color: c.accent, fontWeight: '700', textTransform: 'uppercase', fontSize: 12, letterSpacing: 0.6 },
  date: { color: c.muted, fontSize: 12 },
  name: { color: c.text, fontSize: 17, fontWeight: '600', marginVertical: 6 },
  meta: { flexDirection: 'row', marginBottom: 6 },
  k: { color: c.muted, fontSize: 11 },
  v: { color: c.text, fontSize: 15, fontWeight: '600' },
});
