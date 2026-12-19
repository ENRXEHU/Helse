import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BarChart, LineChart } from '../components/Chart';
import { useDaily } from '../lib/data';
import { c } from '../theme';

const RANGES = [7, 30, 90];

export default function TrendsScreen() {
  const [days, setDays] = useState(30);
  const { data, loading, reload } = useDaily(days);
  const pts = (k: keyof (typeof data)[number]) => data.map((d) => ({ date: d.date, value: (d[k] as number | null) ?? null }));
  return (
    <ScrollView style={st.page} contentContainerStyle={st.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.muted} />}>
      <Text style={st.h1}>Trender</Text>
      <View style={st.tabs}>
        {RANGES.map((r) => (
          <Pressable key={r} onPress={() => setDays(r)} style={[st.tab, days === r && st.tabOn]}>
            <Text style={[st.tabText, days === r && { color: '#0E1116' }]}>{r} dager</Text>
          </Pressable>
        ))}
      </View>
      <BarChart title="Søvn (timer)" data={pts('sleep_seconds')} color={c.sleep} unit=" t" divisor={3600} />
      <LineChart title="Søvnscore" data={pts('sleep_score')} color={c.sleep} />
      <LineChart title="HRV (natt, ms)" data={pts('hrv_last_night')} color={c.hrv} unit=" ms" />
      <LineChart title="Hvilepuls" data={pts('resting_hr')} color={c.heart} unit=" bpm" />
      <LineChart title="Body Battery (maks)" data={pts('body_battery_max')} color={c.battery} />
      <LineChart title="Stress (snitt)" data={pts('stress_avg')} color="#F472B6" />
      <BarChart title="Skritt" data={pts('steps')} color={c.accent} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: 16, paddingTop: 64, paddingBottom: 40 },
  h1: { color: c.text, fontSize: 32, fontWeight: '800', marginBottom: 12 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tab: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.border },
  tabOn: { backgroundColor: c.accent, borderColor: c.accent },
  tabText: { color: c.text, fontWeight: '600' },
});
