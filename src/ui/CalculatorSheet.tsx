// Tile / marble calculator: measured areas (L × W ft), deductions (doors, columns), wastage, optional tile size → sq ft, pieces, boxes.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../ctx/ThemeContext';
import { useApp } from '../ctx/AppContext';
import { tileCalc } from '../lib/analytics';
import { Fmt } from '../lib/format';
import { Button, Card, Field, IconButton, T } from './kit';
import { Sheet } from './Sheet';
import { space } from '../lib/theme';

interface RowState { label: string; l: string; w: string }
const num = (s: string) => Number(String(s).replace(/[^\d.]/g, '')) || 0;

function Rows({ title, rows, onChange, tone }: { title: string; rows: RowState[]; onChange: (r: RowState[]) => void; tone: string }) {
  const { c } = useTheme();
  const set = (i: number, k: keyof RowState, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <View style={{ marginBottom: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="overline" color={tone}>{title}</T>
        <Button size="sm" variant="ghost" icon="add" label="Add" onPress={() => onChange([...rows, { label: '', l: '', w: '' }])} />
      </View>
      {rows.length === 0 ? <T v="caption" color={c.textFaint}>None</T> : null}
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
          <Field style={{ flex: 1.3, marginBottom: space.sm }} value={r.label} onChangeText={(v) => set(i, 'label', v)} placeholder={`Area ${i + 1}`} />
          <Field style={{ flex: 0.8, marginBottom: space.sm }} value={r.l} onChangeText={(v) => set(i, 'l', v)} placeholder="L ft" keyboardType="decimal-pad" />
          <Field style={{ flex: 0.8, marginBottom: space.sm }} value={r.w} onChangeText={(v) => set(i, 'w', v)} placeholder="W ft" keyboardType="decimal-pad" />
          <IconButton icon="close" label="Remove row" onPress={() => onChange(rows.filter((_, j) => j !== i))} />
        </View>
      ))}
    </View>
  );
}

export function CalculatorSheet({ visible, onClose, onApply, applyLabel = 'Use this area' }: { visible: boolean; onClose: () => void; onApply?: (sqft: number, note: string) => void; applyLabel?: string }) {
  const { c } = useTheme();
  const { settings } = useApp();
  const [areas, setAreas] = useState<RowState[]>([{ label: '', l: '', w: '' }]);
  const [cuts, setCuts] = useState<RowState[]>([]);
  const [waste, setWaste] = useState(String(settings.wastagePct));
  const [tl, setTl] = useState(''); const [tw, setTw] = useState(''); const [box, setBox] = useState('');
  const r = useMemo(() => tileCalc({ areas: areas.map((x) => num(x.l) * num(x.w)), deductions: cuts.map((x) => num(x.l) * num(x.w)), wastagePct: num(waste), tileLenIn: num(tl), tileWidIn: num(tw), perBox: num(box) }), [areas, cuts, waste, tl, tw, box]);
  const note = `${Fmt.qty(r.net)} sq ft + ${Fmt.qty(num(waste))}% wastage`;
  return (
    <Sheet visible={visible} onClose={onClose} title="Tile & marble calculator" tall footer={onApply ? <Button block icon="checkmark" label={`${applyLabel} (${Fmt.qty(r.total)} sq ft)`} disabled={r.total <= 0} onPress={() => { onApply(r.total, note); onClose(); }} /> : undefined}>
      <Rows title="Areas to cover (length × width, ft)" rows={areas} onChange={setAreas} tone={c.primary} />
      <Rows title="Deductions (door, column, cut-out)" rows={cuts} onChange={setCuts} tone={c.danger} />
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Field style={{ flex: 1 }} label="Wastage %" value={waste} onChangeText={setWaste} keyboardType="decimal-pad" />
        <Field style={{ flex: 1 }} label="Pieces per box" value={box} onChangeText={setBox} keyboardType="number-pad" placeholder="optional" />
      </View>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Field style={{ flex: 1 }} label="Tile length (in)" value={tl} onChangeText={setTl} keyboardType="decimal-pad" placeholder="e.g. 24" />
        <Field style={{ flex: 1 }} label="Tile width (in)" value={tw} onChangeText={setTw} keyboardType="decimal-pad" placeholder="e.g. 24" />
      </View>
      <Card style={{ gap: 6, backgroundColor: c.primarySoft }}>
        <Line k="Net area" v={`${Fmt.qty(r.net)} sq ft`} /><Line k={`Wastage (${Fmt.qty(num(waste))}%)`} v={`+ ${Fmt.qty(r.wastage)} sq ft`} />
        <View style={{ height: 1, backgroundColor: c.borderStrong, marginVertical: 4 }} />
        <Line k="Order quantity" v={`${Fmt.qty(r.total)} sq ft`} strong />
        {r.pieces > 0 ? <Line k="Tiles needed" v={`${r.pieces} pcs`} /> : null}
        {r.boxes > 0 ? <Line k="Boxes needed" v={`${r.boxes} boxes`} /> : null}
      </Card>
    </Sheet>
  );
}
function Line({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v={strong ? 'bodyStrong' : 'body'} color={c.onPrimarySoft}>{k}</T><T v={strong ? 'heading' : 'bodyStrong'} color={c.onPrimarySoft}>{v}</T></View>;
}
