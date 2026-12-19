import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { c, s } from '../theme';

export function Card({ title, children, style }: { title?: string; children: React.ReactNode; style?: ViewStyle }) {
  return (
    <View style={[st.card, style]}>
      {title ? <Text style={st.cardTitle}>{title}</Text> : null}
      {children}
    </View>
  );
}

export function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <View style={st.stat}>
      <Text style={st.statLabel}>{label}</Text>
      <Text style={[st.statValue, color ? { color } : null]}>{value}</Text>
      {sub ? <Text style={st.statSub}>{sub}</Text> : null}
    </View>
  );
}

export const Row = ({ children }: { children: React.ReactNode }) => <View style={st.row}>{children}</View>;
export const Muted = ({ children }: { children: React.ReactNode }) => <Text style={st.muted}>{children}</Text>;

const st = StyleSheet.create({
  card: { backgroundColor: c.card, borderRadius: s.radius, padding: s.pad, borderWidth: 1, borderColor: c.border, marginBottom: 12 },
  cardTitle: { color: c.muted, fontSize: 13, fontWeight: '600', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.6 },
  stat: { flex: 1 },
  statLabel: { color: c.muted, fontSize: 12, marginBottom: 2 },
  statValue: { color: c.text, fontSize: 26, fontWeight: '700' },
  statSub: { color: c.muted, fontSize: 12, marginTop: 2 },
  row: { flexDirection: 'row', gap: 12 },
  muted: { color: c.muted, fontSize: 13 },
});
