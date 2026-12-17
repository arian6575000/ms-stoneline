// Read-only saved calculation under a bill / quotation line (collapsed by default).
import React, { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../ctx/ThemeContext';
import { Fmt } from '../lib/format';
import { space } from '../lib/theme';
import { calcView, parseCalc } from '../lib/tileCalc';
import { Button, Pressy, T } from './kit';
import { CalcCardSheet } from './CalcCardSheet';

export function CalcDetail({ json, name, sub }: { json: string; name: string; sub?: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false); const [card, setCard] = useState(false);
  const st = parseCalc(json); if (!st) return null;
  const v = calcView(st); if (!v.zones.some((z) => z.rows.length)) return null;
  return (
    <View style={{ marginTop: 4 }}>
      <Pressy onPress={() => setOpen((o) => !o)} haptics="tap" scale={0.99} accessibilityLabel={open ? 'Hide calculation' : 'Show calculation'} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 32 }}>
        <Ionicons name="calculator" size={14} color={c.primary} />
        <T v="caption" color={c.primary}>{open ? 'Hide calculation' : `Calculation · ${Fmt.qty(v.total)} ${v.unit}`}</T>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={c.primary} />
      </Pressy>
      {open ? (
        <View style={{ backgroundColor: c.surfaceAlt, borderRadius: 12, padding: space.md, gap: 4 }}>
          {v.zones.filter((z) => z.rows.length).map((z, zi) => (
            <View key={zi} style={{ gap: 2, marginBottom: space.xs }}>
              {v.zones.length > 1 || z.tile ? <T v="overline" color={c.textMuted}>{[v.zones.length > 1 ? z.name : '', z.tile ? `Tile ${z.tile}` : ''].filter(Boolean).join(' · ')}</T> : null}
              {z.rows.map((r, i) => (
                <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
                  <T v="caption" color={r.cut ? c.danger : c.text} style={{ flex: 1 }}>{r.label} · {r.dims}</T>
                  <T v="caption" color={r.cut ? c.danger : c.text}>{r.cut ? '− ' : ''}{Fmt.qty(r.area)}</T>
                </View>
              ))}
              <View style={{ height: 1, backgroundColor: c.border, marginVertical: 2 }} />
              <Row k="Net area" v={`${Fmt.qty(z.net)} ${v.unit}`} />
              <Row k={`Wastage (${Fmt.qty(z.wastePct)}%)`} v={`+ ${Fmt.qty(z.wastage)} ${v.unit}`} />
              <Row k="Order quantity" v={`${Fmt.qty(z.total)} ${v.unit}`} strong />
              {z.pieces ? <Row k="Tiles" v={`${z.pieces} pcs`} /> : null}
              {z.boxes ? <Row k="Boxes" v={`${z.boxes}`} /> : null}
            </View>
          ))}
          <Button size="sm" variant="soft" icon="image" label="Share image" onPress={() => setCard(true)} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : null}
      <CalcCardSheet visible={card} onClose={() => setCard(false)} state={st} meta={{ title: name, subtitle: sub }} />
    </View>
  );
}
function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="caption" color={c.textMuted}>{k}</T><T v="caption" color={c.text} style={strong ? { fontWeight: '700' } : undefined}>{v}</T></View>;
}
