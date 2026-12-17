// Tile / marble calculator: zones (own tile size, wastage, box, rate), area + deduction rows (rect / triangle / circle × count),
// mixed units, live summary, auto-filled new rows, next-field typing. Engine lives in lib/tileCalc.ts.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../ctx/ThemeContext';
import { useApp } from '../ctx/AppContext';
import { UNIT_LABEL } from '../db/types';
import { Fmt } from '../lib/format';
import { haptic } from '../lib/haptics';
import { fontFamily, radius, space } from '../lib/theme';
import {
  BoxUnit, CalcRow, CalcState, CalcZone, calcNote, computeCalc, createState, LEN_UNIT_LABEL, LenUnit, newRow, newZone, normalizeState, qtyForUnit,
  ROOM_PRESETS, rowAreaSqft, rowInvalid, SHAPE_LABEL, Shape, SQFT_PER_SQM, TILE_PRESETS, TileUnit,
} from '../lib/tileCalc';
import { Button, Card, Chip, IconButton, IconName, Pressy, T } from './kit';
import { Sheet } from './Sheet';
import { CalcCardSheet } from './CalcCardSheet';

export interface CalcApply { qty: number; sqft: number; sqm: number; pieces: number; boxes: number; note: string; state: CalcState }

type Sec = 'areas' | 'cuts';
type Focusable = { focus: () => void };
const SHAPES: Shape[] = ['rect', 'tri', 'circle'];
const SHAPE_ICON: Record<Shape, IconName> = { rect: 'square-outline', tri: 'triangle-outline', circle: 'ellipse-outline' };
const LEN_UNITS: LenUnit[] = ['ft', 'ftin', 'in', 'm', 'cm', 'mm'];

/** Standalone calculator (no bill attached) keeps its last state while the app is open. */
let standaloneDraft: CalcState | null = null;

function Cell({ value, onChangeText, placeholder, invalid, flex = 1, inputRef, onSubmit, last, keyboard = 'decimal-pad', label }: {
  value: string; onChangeText: (v: string) => void; placeholder?: string; invalid?: boolean; flex?: number; inputRef?: (r: Focusable | null) => void;
  onSubmit?: () => void; last?: boolean; keyboard?: 'decimal-pad' | 'default' | 'number-pad'; label?: string;
}) {
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <TextInput ref={inputRef} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.textFaint} selectionColor={c.primary}
      keyboardType={keyboard} returnKeyType={last ? 'done' : 'next'} submitBehavior="submit" selectTextOnFocus onSubmitEditing={onSubmit}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} accessibilityLabel={label ?? placeholder}
      style={{ flex, minHeight: 46, minWidth: flex === 0 ? 90 : 0, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: focus ? 2 : 1, borderColor: invalid ? c.danger : focus ? c.primary : c.border, paddingHorizontal: 10, fontFamily: fontFamily.regular, fontSize: 16, color: c.text }} />
  );
}

function Caption({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  return <T v="label" color={c.textMuted} style={{ marginBottom: 6, marginTop: space.sm }}>{children}</T>;
}
const wrapRow = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: space.sm };
const r2 = (n: number) => Math.round(n * 100) / 100;

export function CalculatorSheet({ visible, onClose, onApply, applyLabel = 'Use this area', unit = 'sqft', initial }: {
  visible: boolean; onClose: () => void; onApply?: (r: CalcApply) => void; applyLabel?: string;
  /** Unit of the bill line this calculation fills (sqft, sqm, box, pcs, slab…): the quantity is converted to it. */
  unit?: string;
  /** Saved calculation to continue editing; null / undefined starts fresh. */
  initial?: CalcState | null;
}) {
  const { c } = useTheme();
  const { settings } = useApp();
  const [st, setSt] = useState<CalcState>(() => createState(settings.wastagePct));
  const [zi, setZi] = useState(0);
  const [undo, setUndo] = useState<{ sec: Sec; i: number; row: CalcRow; zi: number } | null>(null);
  const refs = useRef<Record<string, Focusable | null>>({});
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [cardOpen, setCardOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setSt(initial ? normalizeState(initial, settings.wastagePct) : !onApply && standaloneDraft ? standaloneDraft : createState(settings.wastagePct));
    setZi(0); setUndo(null);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (visible && !onApply) standaloneDraft = st; }, [st, visible, onApply]);
  useEffect(() => {
    if (!focusKey) return;
    const k = focusKey; setFocusKey(null);
    setTimeout(() => refs.current[k]?.focus(), 60);
  }, [focusKey]);

  const zIdx = Math.min(zi, st.zones.length - 1);
  const z = st.zones[zIdx];
  const res = useMemo(() => computeCalc(st), [st]);
  const qty = qtyForUnit(res, unit);
  const unitLabel = UNIT_LABEL[unit] || unit;
  const outLabel = st.out === 'sqm' ? 'sq m' : 'sq ft';
  const outDiv = st.out === 'sqm' ? SQFT_PER_SQM : 1;

  const patchState = (p: Partial<CalcState>) => setSt((s) => ({ ...s, ...p }));
  const patchZone = (p: Partial<CalcZone>) => setSt((s) => ({ ...s, zones: s.zones.map((x, i) => (i === zIdx ? { ...x, ...p } : x)) }));
  const setRows = (sec: Sec, rows: CalcRow[]) => patchZone({ [sec]: rows } as Partial<CalcZone>);
  const patchRow = (sec: Sec, i: number, p: Partial<CalcRow>) => setRows(sec, z[sec].map((r, j) => (j === i ? { ...r, ...p } : r)));
  const key = (sec: Sec, i: number, f: 'a' | 'b' | 'n') => `${zIdx}:${sec}:${i}:${f}`;

  /** New rows start with the values of the row above (or of `from`), so only what differs has to be typed. */
  const addRow = (sec: Sec, from?: CalcRow, label?: string) => {
    const rows = z[sec]; const prev = from ?? rows[rows.length - 1];
    const row = { ...newRow(prev, rows.length + 1, sec === 'areas' ? 'Area' : 'Cut'), ...(label ? { label } : {}) };
    setRows(sec, [...rows, row]); setFocusKey(key(sec, rows.length, 'a')); haptic.tap();
  };
  const removeRow = (sec: Sec, i: number) => { setUndo({ sec, i, row: z[sec][i], zi: zIdx }); setRows(sec, z[sec].filter((_, j) => j !== i)); haptic.tap(); };
  const restore = () => {
    if (!undo) return;
    setSt((s) => ({ ...s, zones: s.zones.map((x, k) => { if (k !== undo.zi) return x; const rows = [...x[undo.sec]]; rows.splice(Math.min(undo.i, rows.length), 0, undo.row); return { ...x, [undo.sec]: rows }; }) }));
    setUndo(null);
  };
  const cycleShape = (sec: Sec, i: number) => { patchRow(sec, i, { shape: SHAPES[(SHAPES.indexOf(z[sec][i].shape) + 1) % SHAPES.length] }); haptic.tap(); };
  const addZone = () => { setSt((s) => ({ ...s, zones: [...s.zones, newZone(s.zones[s.zones.length - 1], s.zones.length + 1, settings.wastagePct)] })); setZi(st.zones.length); setUndo(null); haptic.tap(); };
  const removeZone = () => { if (st.zones.length < 2) return; setSt((s) => ({ ...s, zones: s.zones.filter((_, i) => i !== zIdx) })); setZi(Math.max(0, zIdx - 1)); setUndo(null); };
  const setTile = (l: string, w: string, u: TileUnit) => patchZone({ tileL: l, tileW: w, tileUnit: u });

  /** Typing flow: A → B → next row's A; the last row's last field adds a new row filled with the values above. */
  const next = (sec: Sec, i: number, f: 'a' | 'b') => {
    if (f === 'a' && z[sec][i].shape !== 'circle') { setFocusKey(key(sec, i, 'b')); return; }
    if (i + 1 < z[sec].length) setFocusKey(key(sec, i + 1, 'a')); else addRow(sec);
  };

  const renderRows = (sec: Sec) => z[sec].map((r, i) => {
    const bad = rowInvalid(r, st.unit); const area = r2(rowAreaSqft(r, st.unit) / outDiv); const lu = LEN_UNIT_LABEL[st.unit];
    return (
      <View key={`${sec}${i}`} style={{ marginBottom: space.md, gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Pressy onPress={() => cycleShape(sec, i)} accessibilityLabel={`Shape: ${SHAPE_LABEL[r.shape]}. Tap to change`} style={{ width: 46, height: 46, borderRadius: radius.md, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={SHAPE_ICON[r.shape]} size={22} color={c.onPrimarySoft} />
          </Pressy>
          <Cell keyboard="default" value={r.label} onChangeText={(v) => patchRow(sec, i, { label: v })} placeholder={sec === 'areas' ? `Area ${i + 1}` : `Cut ${i + 1}`} label="Name" onSubmit={() => setFocusKey(key(sec, i, 'a'))} />
          <IconButton icon="copy-outline" label="Duplicate row" size={20} onPress={() => addRow(sec, r, `${r.label || (sec === 'areas' ? 'Area' : 'Cut')} copy`)} />
          <IconButton icon="trash-outline" label="Remove row" size={20} onPress={() => removeRow(sec, i)} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Cell value={r.a} onChangeText={(v) => patchRow(sec, i, { a: v })} placeholder={r.shape === 'circle' ? `Diameter ${lu}` : `Length ${lu}`} invalid={bad && !!r.a} inputRef={(x) => { refs.current[key(sec, i, 'a')] = x; }} onSubmit={() => next(sec, i, 'a')} last={r.shape === 'circle'} />
          {r.shape !== 'circle' ? <Cell value={r.b} onChangeText={(v) => patchRow(sec, i, { b: v })} placeholder={r.shape === 'tri' ? `Height ${lu}` : `Width ${lu}`} invalid={bad && !!r.b} inputRef={(x) => { refs.current[key(sec, i, 'b')] = x; }} onSubmit={() => next(sec, i, 'b')} last /> : null}
          <Cell flex={0.6} keyboard="number-pad" value={r.count} onChangeText={(v) => patchRow(sec, i, { count: v.replace(/\D/g, '') })} placeholder="× 1" label="Count" inputRef={(x) => { refs.current[key(sec, i, 'n')] = x; }} onSubmit={() => next(sec, i, 'b')} last />
          <View style={{ minWidth: 70, alignItems: 'flex-end' }}>
            <T v="bodyStrong" color={sec === 'cuts' && area > 0 ? c.danger : c.text}>{sec === 'cuts' && area > 0 ? '− ' : ''}{Fmt.qty(area)}</T>
            <T v="caption" color={c.textFaint}>{outLabel}</T>
          </View>
        </View>
        {bad ? <T v="caption" color={c.danger}>{st.unit === 'ftin' ? 'Use feet.inches like 10.6 (inches 0–11)' : st.unit === 'ft' ? `Use a number like 10.5 or 10'6"` : 'Enter a number'}</T> : null}
      </View>
    );
  });

  const summary = [res.pieces > 0 ? `${res.pieces} pcs` : '', res.boxes > 0 ? `${res.boxes} boxes` : '', res.amount > 0 ? Fmt.money(res.amount) : ''].filter(Boolean).join(' · ');
  const footer = (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 4 }}>
        <T v="heading">{Fmt.qty(res.totalOut)} {outLabel}</T>
        <T v="caption" color={c.textMuted}>{summary || 'Set tile size for pieces & boxes'}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button variant={onApply ? 'soft' : 'primary'} icon="image" label="Share image" disabled={res.total <= 0} onPress={() => setCardOpen(true)} style={{ flex: onApply ? 1 : 1 }} />
        {onApply ? <Button icon="checkmark" label={`${applyLabel} (${Fmt.qty(qty)} ${unitLabel})`} disabled={qty <= 0} onPress={() => { onApply({ qty, sqft: res.total, sqm: res.totalSqm, pieces: res.pieces, boxes: res.boxes, note: calcNote(res, st), state: st }); onClose(); }} style={{ flex: 2 }} /> : null}
      </View>
      {onApply && qty <= 0 && res.total > 0 ? <T v="caption" color={c.warning}>This line is in {unitLabel}: set the tile size{unit === 'box' ? ' and box size' : ''} to get a quantity.</T> : null}
    </View>
  );

  return (
    <>
    <Sheet visible={visible} onClose={onClose} title="Tile & marble calculator" tall footer={footer}>
      <Caption>Measure in</Caption>
      <View style={wrapRow}>{LEN_UNITS.map((u) => <Chip key={u} label={LEN_UNIT_LABEL[u]} selected={st.unit === u} onPress={() => patchState({ unit: u })} />)}</View>
      <Caption>Show result in</Caption>
      <View style={wrapRow}><Chip label="sq ft" selected={st.out === 'sqft'} onPress={() => patchState({ out: 'sqft' })} /><Chip label="sq m" selected={st.out === 'sqm'} onPress={() => patchState({ out: 'sqm' })} /></View>

      <Caption>Zones (each has its own tile, wastage and rate)</Caption>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm, paddingBottom: space.sm }}>
        {st.zones.map((x, i) => <Chip key={i} label={x.name || `Zone ${i + 1}`} selected={i === zIdx} onPress={() => { setZi(i); setUndo(null); }} />)}
        <Chip label="Zone" icon="add" onPress={addZone} />
      </ScrollView>

      <Card style={{ gap: space.xs, marginTop: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Cell keyboard="default" value={z.name} onChangeText={(v) => patchZone({ name: v })} placeholder="Zone name" label="Zone name" last />
          {st.zones.length > 1 ? <IconButton icon="trash-outline" label="Remove zone" size={20} onPress={removeZone} /> : null}
        </View>

        <Caption>Tile size</Caption>
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
          <Cell value={z.tileL} onChangeText={(v) => patchZone({ tileL: v })} placeholder="Length" label="Tile length" />
          <T v="body" color={c.textMuted}>×</T>
          <Cell value={z.tileW} onChangeText={(v) => patchZone({ tileW: v })} placeholder="Width" label="Tile width" last />
        </View>
        <View style={[wrapRow, { marginTop: space.sm }]}>{(['in', 'cm', 'mm'] as TileUnit[]).map((u) => <Chip key={u} label={u} selected={z.tileUnit === u} onPress={() => patchZone({ tileUnit: u })} />)}</View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm, paddingVertical: space.sm }}>
          {TILE_PRESETS.map((p) => <Chip key={p.label} label={p.label} selected={z.tileL === p.l && z.tileW === p.w && z.tileUnit === p.unit} onPress={() => setTile(p.l, p.w, p.unit)} />)}
        </ScrollView>

        <Caption>Wastage %</Caption>
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', flexWrap: 'wrap' }}>
          <Cell flex={0} value={z.waste} onChangeText={(v) => patchZone({ waste: v })} placeholder="10" label="Wastage percent" last />
          {['5', '10', '15', '20'].map((w) => <Chip key={w} label={`${w}%`} selected={z.waste === w} onPress={() => patchZone({ waste: w })} />)}
        </View>

        <Caption>Box size & rate</Caption>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Cell value={z.perBox} onChangeText={(v) => patchZone({ perBox: v })} placeholder={z.boxUnit === 'pcs' ? 'Pieces / box' : 'Sq ft / box'} label="Box size" />
          <Cell value={z.rate} onChangeText={(v) => patchZone({ rate: v })} placeholder={`Rate / ${outLabel}`} label="Rate" last />
        </View>
        <View style={[wrapRow, { marginTop: space.sm }]}>{(['pcs', 'sqft'] as BoxUnit[]).map((b) => <Chip key={b} label={b === 'pcs' ? 'pcs per box' : 'sq ft per box'} selected={z.boxUnit === b} onPress={() => patchZone({ boxUnit: b })} />)}</View>
      </Card>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm }}>
        <T v="overline" color={c.primary}>Areas to cover</T>
        <Button size="sm" variant="ghost" icon="add" label="Add area" onPress={() => addRow('areas')} />
      </View>
      {renderRows('areas')}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm, paddingBottom: space.sm }}>
        {ROOM_PRESETS.map((p) => <Chip key={p} label={p} icon="add" onPress={() => addRow('areas', undefined, p)} />)}
      </ScrollView>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm }}>
        <T v="overline" color={c.danger}>Deductions (door, column, cut-out)</T>
        <Button size="sm" variant="ghost" icon="add" label="Add" onPress={() => addRow('cuts')} />
      </View>
      {z.cuts.length === 0 ? <T v="caption" color={c.textFaint} style={{ marginBottom: space.md }}>None</T> : null}
      {renderRows('cuts')}

      {undo ? <Button size="sm" variant="soft" icon="arrow-undo" label="Undo delete" onPress={restore} style={{ alignSelf: 'flex-start', marginBottom: space.md }} /> : null}

      <Card style={{ gap: 6, backgroundColor: c.primarySoft, marginTop: space.md }}>
        {res.zones.length > 1 ? res.zones.map((x, i) => <Line key={i} k={x.name || `Zone ${i + 1}`} v={`${Fmt.qty(r2(x.total / outDiv))} ${outLabel}`} />) : null}
        {res.zones.length > 1 ? <View style={{ height: 1, backgroundColor: c.borderStrong, marginVertical: 4 }} /> : null}
        <Line k="Net area" v={`${Fmt.qty(r2(res.net / outDiv))} ${outLabel}`} />
        <Line k="Wastage" v={`+ ${Fmt.qty(r2(res.wastage / outDiv))} ${outLabel}`} />
        <View style={{ height: 1, backgroundColor: c.borderStrong, marginVertical: 4 }} />
        <Line k="Order quantity" v={`${Fmt.qty(res.totalOut)} ${outLabel}`} strong />
        {res.pieces > 0 ? <Line k="Tiles needed" v={`${res.pieces} pcs`} /> : null}
        {res.boxes > 0 ? <Line k="Boxes needed" v={`${res.boxes} boxes`} /> : null}
        {res.amount > 0 ? <Line k="Estimated amount" v={Fmt.money(res.amount)} strong /> : null}
      </Card>
    </Sheet>
    <CalcCardSheet visible={cardOpen} onClose={() => setCardOpen(false)} state={st} meta={{ title: 'Tile & marble calculation' }} />
    </>
  );
}

function Line({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v={strong ? 'bodyStrong' : 'body'} color={c.onPrimarySoft}>{k}</T><T v={strong ? 'heading' : 'bodyStrong'} color={c.onPrimarySoft}>{v}</T></View>;
}
