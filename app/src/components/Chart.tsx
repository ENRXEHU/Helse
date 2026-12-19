import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Line, Path, Rect, Circle } from 'react-native-svg';
import { c } from '../theme';
import { shortDay } from '../lib/format';

type Point = { date: string; value: number | null };

const W = 320;
const H = 120;
const P = 6;

function scale(points: Point[], zeroBase: boolean) {
  const vals = points.map((p) => p.value).filter((v): v is number => v != null);
  const max = vals.length ? Math.max(...vals) : 1;
  const min = zeroBase ? 0 : vals.length ? Math.min(...vals) : 0;
  const span = max - min || 1;
  return { min, max, y: (v: number) => H - P - ((v - min) / span) * (H - 2 * P) };
}

export function LineChart({ title, data, color, unit = '' }: { title: string; data: Point[]; color: string; unit?: string }) {
  const { y, min, max } = scale(data, false);
  const step = data.length > 1 ? (W - 2 * P) / (data.length - 1) : 0;
  let d = '';
  let pen = false;
  data.forEach((p, i) => {
    if (p.value == null) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${P + i * step},${y(p.value)} `;
    pen = true;
  });
  const last = [...data].reverse().find((p) => p.value != null);
  return (
    <View style={st.wrap}>
      <View style={st.head}>
        <Text style={st.title}>{title}</Text>
        <Text style={[st.val, { color }]}>{last ? `${Math.round(last.value as number)}${unit}` : '–'}</Text>
      </View>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}>
        <Line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke={c.border} />
        {d ? <Path d={d} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
        {data.map((p, i) => (p.value == null ? null : <Circle key={p.date} cx={P + i * step} cy={y(p.value)} r={data.length > 40 ? 0 : 2.5} fill={color} />))}
      </Svg>
      <View style={st.foot}>
        <Text style={st.axis}>{data[0] ? shortDay(data[0].date) : ''}</Text>
        <Text style={st.axis}>min {Math.round(min)} · maks {Math.round(max)}</Text>
        <Text style={st.axis}>{data.length ? shortDay(data[data.length - 1].date) : ''}</Text>
      </View>
    </View>
  );
}

export function BarChart({ title, data, color, unit = '', divisor = 1 }: { title: string; data: Point[]; color: string; unit?: string; divisor?: number }) {
  const pts = data.map((p) => ({ ...p, value: p.value == null ? null : p.value / divisor }));
  const { y, max } = scale(pts, true);
  const gap = 2;
  const bw = Math.max(2, (W - 2 * P) / Math.max(pts.length, 1) - gap);
  const last = [...pts].reverse().find((p) => p.value != null);
  return (
    <View style={st.wrap}>
      <View style={st.head}>
        <Text style={st.title}>{title}</Text>
        <Text style={[st.val, { color }]}>{last ? `${(last.value as number).toFixed(divisor > 1 ? 1 : 0)}${unit}` : '–'}</Text>
      </View>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}>
        <Line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke={c.border} />
        {pts.map((p, i) =>
          p.value == null ? null : (
            <Rect key={p.date} x={P + i * (bw + gap)} y={y(p.value)} width={bw} height={H - P - y(p.value)} rx={2} fill={color} opacity={0.9} />
          ),
        )}
      </Svg>
      <View style={st.foot}>
        <Text style={st.axis}>{pts[0] ? shortDay(pts[0].date) : ''}</Text>
        <Text style={st.axis}>maks {max.toFixed(divisor > 1 ? 1 : 0)}</Text>
        <Text style={st.axis}>{pts.length ? shortDay(pts[pts.length - 1].date) : ''}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { backgroundColor: c.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: c.border, marginBottom: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  title: { color: c.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  val: { fontSize: 20, fontWeight: '700' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axis: { color: c.muted, fontSize: 11 },
});
