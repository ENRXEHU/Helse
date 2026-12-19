import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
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

export function Btn({ label, onPress, kind = 'primary', disabled }: { label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean }) {
  const bg = kind === 'primary' ? c.accent : 'transparent';
  const fg = kind === 'primary' ? '#0E1116' : kind === 'danger' ? c.danger : c.text;
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[bt.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }, kind !== 'primary' && { borderWidth: 1, borderColor: c.border }]}>
      <Text style={{ color: fg, fontWeight: '700', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, value, onChangeText, keyboardType, placeholder, flex }: { label: string; value: string; onChangeText: (v: string) => void; keyboardType?: 'numeric' | 'default'; placeholder?: string; flex?: boolean }) {
  return (
    <View style={[{ marginBottom: 10 }, flex && { flex: 1 }]}>
      <Text style={bt.label}>{label}</Text>
      <TextInput style={bt.input} value={value} onChangeText={onChangeText} keyboardType={keyboardType} placeholder={placeholder} placeholderTextColor={c.muted} />
    </View>
  );
}

export function Chips<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (k: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
      {items.map((i) => (
        <Pressable key={i.key} onPress={() => onChange(i.key)} style={[bt.chip, value === i.key && bt.chipOn]}>
          <Text style={{ color: value === i.key ? '#0E1116' : c.text, fontWeight: '600', fontSize: 13 }}>{i.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const bt = StyleSheet.create({
  btn: { borderRadius: 12, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', marginTop: 6 },
  label: { color: c.muted, fontSize: 12, marginBottom: 4 },
  input: { backgroundColor: c.bg, color: c.text, borderRadius: 10, borderWidth: 1, borderColor: c.border, padding: 12, fontSize: 16 },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border },
  chipOn: { backgroundColor: c.accent, borderColor: c.accent },
});
