import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import ActivityDetail from '../components/ActivityDetail';
import type { Activity } from '../lib/types';
import { Muted } from '../components/ui';
import { useActivities } from '../lib/data';
import { fmtDate, fmtDur, fmtKm, fmtNum, typeLabel } from '../lib/format';
import { c } from '../theme';

export default function ActivitiesScreen() {
  const { data, loading, error, reload } = useActivities();
  const [open, setOpen] = useState<Activity | null>(null);
  return (
    <>
    <FlatList
      style={st.page}
      contentContainerStyle={st.content}
      data={data}
      keyExtractor={(a) => String(a.activity_id)}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.muted} />}
      ListHeaderComponent={<Text style={st.h1}>Aktiviteter</Text>}
      ListEmptyComponent={<Muted>{loading ? "" : error ?? "Ingen aktiviteter funnet ennå."}</Muted>}
      renderItem={({ item: a }) => (
        <Pressable style={st.card} onPress={() => setOpen(a)}>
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
          {a.te_label ? <Muted>Treningseffekt: {a.te_label.replace(/_/g, ' ').toLowerCase()}</Muted> : null}
          <Text style={st.more}>Detaljer ›</Text>
        </Pressable>
      )}
    />
    {open ? <ActivityDetail activity={open} onClose={() => setOpen(null)} /> : null}
    </>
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
  more: { color: c.accent, fontSize: 13, marginTop: 6 },
  k: { color: c.muted, fontSize: 11 },
  v: { color: c.text, fontSize: 15, fontWeight: '600' },
});
