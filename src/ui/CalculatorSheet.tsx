// Tile / marble calculator, full screen. One list of rows (name · length · width · area) typed on a built-in number pad;
// a new row starts with the values above it. Tile size, wastage, unit, box, rate and zones live behind ONE settings strip.
// Engine: lib/tileCalc.ts. Props are unchanged from the old bottom sheet, so callers did not need to change.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, StatusBar, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../ctx/ThemeContext';
import { useApp } from '../ctx/AppContext';
import { Repo } from '../db/repo';
import { UNIT_LABEL } from '../db/types';
import { Fmt } from '../lib/format';
import { haptic } from '../lib/haptics';
import { fontFamily, radius, space } from '../lib/theme';
import {
  BoxUnit, CalcRow, CalcState, CalcZone, calcNote, computeCalc, createState, LEN_UNIT_LABEL, LenUnit, newRow, newZone, normalizeState, qtyForUnit,
  historyMeta, rowAreaSqft, rowInvalid, SQFT_PER_SQM, TILE_PRESETS, TileUnit,
} from '../lib/tileCalc';
import { Button, Chip, IconButton, Pressy, T } from './kit';
import { ActionMenu, Sheet } from './Sheet';
import { CalcCardSheet } from './CalcCardSheet';

export interface CalcApply { qty: number; sqft: number; sqm: number; pieces: number; boxes: number; note: string; state: CalcState }

type Sec = 'areas' | 'cuts';
type Field = 'a' | 'b';
interface Item { sec: Sec; i: number; r: CalcRow }
interface Active { sec: Sec; i: number; f: Field }
const LEN_UNITS: LenUnit[] = ['ft', 'ftin', 'in', 'm', 'cm', 'mm'];
const r2 = (n: number) => Math.round(n * 100) / 100;

function Seg<K extends string>({ value, options, onChange }: { value: K; options: { v: K; label: string }[]; onChange: (v: K) => void }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{options.map((o) => <Chip key={o.v} label={o.label} selected={value === o.v} onPress={() => onChange(o.v)} />)}</View>;
}
function Label({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  return <T v="label" color={c.textMuted} style={{ marginTop: space.lg, marginBottom: 6 }}>{children}</T>;
}
function Box({ value, onChangeText, placeholder, label, keyboard = 'decimal-pad', flex = 1 }: { value: string; onChangeText: (v: string) => void; placeholder?: string; label: string; keyboard?: 'decimal-pad' | 'default' | 'number-pad'; flex?: number }) {
  const { c } = useTheme();
  return (
    <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.textFaint} keyboardType={keyboard} selectTextOnFocus accessibilityLabel={label}
      style={{ flex, minWidth: flex === 0 ? 90 : 0, minHeight: 48, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, fontFamily: fontFamily.regular, fontSize: 16, color: c.text }} />
  );
}

export function CalculatorSheet({ visible, onClose, onApply, applyLabel = 'Use this area', unit = 'sqft', initial, historyId }: {
  visible: boolean; onClose: () => void; onApply?: (r: CalcApply) => void; applyLabel?: string;
  /** Unit of the bill line this calculation fills (sqft, sqm, box, pcs, slab…): the quantity is converted to it. */
  unit?: string;
  /** Saved calculation to continue editing; null / undefined starts fresh. */
  initial?: CalcState | null;
  /** Standalone calculator: the saved-calculation entry being edited (null = a new one). Every change is saved to the history automatically. */
  historyId?: number | null;
}) {
  const { c } = useTheme();
  const { settings, bump } = useApp();
  const insets = useSafeAreaInsets();
  const [st, setSt] = useState<CalcState>(() => createState(settings.wastagePct));
  const [zi, setZi] = useState(0);
  const [active, setActive] = useState<Active | null>(null);
  const hid = useRef<number | null>(null); const loaded = useRef('');
  const fresh = useRef(false); // next key replaces the field's value (like select-all)
  const [more, setMore] = useState(false);
  const [menu, setMenu] = useState<Item | null>(null);
  const [cardOpen, setCardOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const s = initial ? normalizeState(initial, settings.wastagePct) : createState(settings.wastagePct);
    setSt(s); setZi(0); setMenu(null); setMore(false); setActive(null);
    hid.current = historyId ?? null; loaded.current = JSON.stringify(s);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // History: the standalone calculator saves every change (after a short pause); a bill line saves when it is applied.
  const saveHistory = async (state: CalcState) => {
    const m = historyMeta(state); if (m.total <= 0) return;
    try { hid.current = await Repo.saveCalcHistory({ id: hid.current, title: m.title, summary: m.summary, total: m.total, stateJson: JSON.stringify(state) }); bump(); } catch { /* history is best effort */ }
  };
  useEffect(() => {
    if (!visible || onApply) return;
    if (JSON.stringify(st) === loaded.current) return; // unchanged since it was loaded: nothing to save
    const id = setTimeout(() => saveHistory(st), 700);
    return () => clearTimeout(id);
  }, [st]); // eslint-disable-line react-hooks/exhaustive-deps

  const zIdx = Math.min(zi, st.zones.length - 1);
  const z = st.zones[zIdx];
  const res = useMemo(() => computeCalc(st), [st]);
  const zr = res.zones[zIdx];
  const qty = qtyForUnit(res, unit);
  const unitLabel = UNIT_LABEL[unit] || unit;
  const outLabel = st.out === 'sqm' ? 'sq m' : 'sq ft';
  const outDiv = st.out === 'sqm' ? SQFT_PER_SQM : 1;
  const items: Item[] = [...z.areas.map((r, i) => ({ sec: 'areas' as Sec, i, r })), ...z.cuts.map((r, i) => ({ sec: 'cuts' as Sec, i, r }))];

  const patchZone = (p: Partial<CalcZone>) => setSt((s) => ({ ...s, zones: s.zones.map((x, i) => (i === zIdx ? { ...x, ...p } : x)) }));
  const patchRow = (sec: Sec, i: number, p: Partial<CalcRow>) => patchZone({ [sec]: z[sec].map((r, j) => (j === i ? { ...r, ...p } : r)) } as Partial<CalcZone>);
  const focus = (a: Active | null) => { fresh.current = true; setActive(a); };

  /** New row = copy of the last area row (values stay, only the name changes), so only what differs is typed. */
  const addRow = () => {
    const prev = z.areas[z.areas.length - 1];
    patchZone({ areas: [...z.areas, newRow(prev, z.areas.length + 1, 'Area')] });
    focus({ sec: 'areas', i: z.areas.length, f: 'a' }); haptic.tap();
  };
  const copyRow = (it: Item) => {
    const row = { ...it.r, label: `${it.r.label || (it.sec === 'areas' ? 'Area' : 'Cut')} copy` };
    patchZone({ [it.sec]: [...z[it.sec], row] } as Partial<CalcZone>); setMenu(null);
  };
  const removeRow = (it: Item) => {
    if (it.sec === 'areas' && z.areas.length < 2) patchZone({ areas: [newRow()] });
    else patchZone({ [it.sec]: z[it.sec].filter((_, j) => j !== it.i) } as Partial<CalcZone>);
    setActive(null); setMenu(null);
  };
  /** Add ⇄ subtract (door, column…): the row moves between the area list and the deduction list. */
  const flip = (it: Item) => {
    const to: Sec = it.sec === 'areas' ? 'cuts' : 'areas';
    if (it.sec === 'areas' && z.areas.length < 2) patchZone({ areas: [newRow()], cuts: [...z.cuts, it.r] });
    else patchZone({ [it.sec]: z[it.sec].filter((_, j) => j !== it.i), [to]: [...z[to], it.r] } as Partial<CalcZone>);
    setMenu(null); setActive(null); haptic.tap();
  };

  const type = (key: string) => {
    if (!active) return;
    const cur = z[active.sec][active.i]?.[active.f] ?? '';
    const base = fresh.current ? '' : cur; fresh.current = false;
    let nv = base;
    if (key === 'back') nv = base.slice(0, -1);
    else if (key === '.') nv = base.includes('.') ? base : `${base || '0'}.`;
    else nv = base.length < 8 ? base + key : base;
    patchRow(active.sec, active.i, { [active.f]: nv });
  };
  const next = () => {
    if (!active) return;
    const row = z[active.sec][active.i];
    if (active.f === 'a' && row.shape !== 'circle') { focus({ ...active, f: 'b' }); return; }
    const k = items.findIndex((x) => x.sec === active.sec && x.i === active.i);
    const n = items[k + 1];
    if (n) focus({ sec: n.sec, i: n.i, f: 'a' }); else addRow();
  };
  const flipActive = () => { const it = items.find((x) => active && x.sec === active.sec && x.i === active.i); if (it) flip(it); };

  const field = (it: Item, f: Field, prev?: Item) => {
    const on = active?.sec === it.sec && active.i === it.i && active.f === f;
    const v = it.r[f]; const same = !!v && !!prev && prev.r[f] === v && !on;
    const bad = rowInvalid(it.r, st.unit) && !!v;
    const off = f === 'b' && it.r.shape === 'circle';
    return (
      <Pressy disabled={off} onPress={() => focus({ sec: it.sec, i: it.i, f })} haptics="none" scale={1} accessibilityLabel={`${f === 'a' ? (it.r.shape === 'circle' ? 'Diameter' : 'Length') : 'Width'} ${v || 'empty'}`}
        style={{ width: 58, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: same ? c.primarySoft : c.surface, borderWidth: on ? 2 : 1, borderColor: bad ? c.danger : on ? c.primary : same ? c.primarySoft : c.borderStrong, opacity: off ? 0.4 : 1 }}>
        <T v="bodyStrong" color={same ? c.onPrimarySoft : c.text}>{off ? '–' : v || (on ? '' : '0')}</T>
      </Pressy>
    );
  };

  const keys = (ks: string[]) => (
    <View style={{ flexDirection: 'row', gap: 8 }}>{ks.map((k) => <Key key={k} k={k} onPress={() => type(k)} />)}</View>
  );

  const summary = [res.pieces > 0 ? `${res.pieces} tiles` : '', res.boxes > 0 ? `${res.boxes} boxes` : ''].filter(Boolean);
  const stripText = [LEN_UNIT_LABEL[st.unit], `${z.waste || 0}% wastage`, z.tileL && z.tileW ? `Tile ${z.tileL} × ${z.tileW} ${z.tileUnit}` : 'Set tile size'].join('  ·  ');
  const apply = () => { if (!onApply) return; saveHistory(st); onApply({ qty, sqft: res.total, sqm: res.totalSqm, pieces: res.pieces, boxes: res.boxes, note: calcNote(res, st), state: st }); onClose(); };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top || StatusBar.currentHeight || 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 4 }}>
          <IconButton icon="arrow-back" label="Back" onPress={onClose} />
          <View style={{ flex: 1 }}>
            <T v="heading">Calculator</T>
            <T v="caption" color={c.textMuted} numberOfLines={1}>Result in {outLabel}</T>
          </View>
          {active ? <Button size="sm" variant="ghost" label="Done" onPress={() => setActive(null)} /> : <IconButton icon="share-outline" label="Share image" onPress={() => setCardOpen(true)} />}
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.lg }}>
          {st.zones.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: space.sm }}>
              {st.zones.map((x, i) => <Chip key={i} label={x.name || `Zone ${i + 1}`} selected={i === zIdx} onPress={() => { setZi(i); setActive(null); }} />)}
            </ScrollView>
          ) : null}

          <Pressy onPress={() => { setActive(null); setMore(true); }} accessibilityLabel="Open settings: unit, wastage, tile size" style={{ minHeight: 44, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
            <T v="bodyStrong" color={c.textMuted} style={{ flex: 1 }} numberOfLines={1}>{stripText}</T>
            <Ionicons name="options-outline" size={20} color={c.primary} />
          </Pressy>

          <Pressy onPress={() => setActive(null)} haptics="none" scale={1} style={{ marginTop: space.md, backgroundColor: c.primary, borderRadius: radius.lg, padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <T v="label" color={c.onPrimary}>{st.zones.length > 1 ? 'ALL ZONES · ORDER' : 'ORDER QUANTITY'}</T>
              <T v="display" color={c.onPrimary}>{Fmt.qty(res.totalOut)} <T v="bodyStrong" color={c.onPrimary}>{outLabel}</T></T>
              <T v="caption" color={c.onPrimary}>Net {Fmt.qty(r2(zr.net / outDiv))} + {Fmt.qty(zr.wastePct)}% wastage{st.zones.length > 1 ? ` (${z.name || `Zone ${zIdx + 1}`})` : ''}</T>
            </View>
            <View style={{ gap: 6, alignItems: 'flex-end' }}>
              {summary.map((s) => <View key={s} style={{ backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}><T v="bodyStrong" color={c.onPrimary}>{s}</T></View>)}
            </View>
          </Pressy>

          <View style={{ marginTop: space.md, backgroundColor: c.surface, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
            {items.map((it, k) => {
              const cut = it.sec === 'cuts'; const area = r2(rowAreaSqft(it.r, st.unit) / outDiv); const prev = items[k - 1]?.sec === it.sec ? items[k - 1] : undefined;
              const extra = [it.r.shape === 'tri' ? 'triangle' : it.r.shape === 'circle' ? 'circle (diameter)' : '', it.r.count && it.r.count !== '1' ? `× ${it.r.count}` : ''].filter(Boolean).join(' ');
              return (
                <View key={`${it.sec}${it.i}`} style={{ minHeight: 56, paddingHorizontal: 10, paddingVertical: 6, borderTopWidth: k ? 1 : 0, borderTopColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Pressy onPress={() => flip(it)} accessibilityLabel={cut ? 'Subtracting. Tap to add instead' : 'Adding. Tap to subtract instead'} hitSlop={8} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: cut ? c.dangerSoft : c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={cut ? 'remove' : 'add'} size={18} color={cut ? c.onDangerSoft : c.onPrimarySoft} />
                  </Pressy>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <TextInput value={it.r.label} onChangeText={(v) => patchRow(it.sec, it.i, { label: v })} onFocus={() => setActive(null)} placeholder={cut ? `Cut ${it.i + 1}` : `Area ${it.i + 1}`} placeholderTextColor={c.textFaint} accessibilityLabel="Name"
                      style={{ fontFamily: fontFamily.semibold, fontSize: 15, color: c.text, padding: 0, minHeight: 24 }} />
                    {extra ? <T v="caption" color={c.textFaint}>{extra}</T> : null}
                  </View>
                  {field(it, 'a', prev)}
                  <T v="body" color={c.textMuted}>×</T>
                  {field(it, 'b', prev)}
                  <Pressy onPress={() => setMenu(it)} onLongPress={() => setMenu(it)} accessibilityLabel="Row options" style={{ minWidth: 54, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' }}>
                    <T v="bodyStrong" color={cut && area > 0 ? c.danger : c.text}>{cut && area > 0 ? '−' : ''}{Fmt.qty(area)}</T>
                  </Pressy>
                </View>
              );
            })}
            <Pressy onPress={addRow} accessibilityLabel="Add row" style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14 }}>
              <Ionicons name="add" size={20} color={c.primary} /><T v="bodyStrong" color={c.primary}>Add row</T>
            </Pressy>
          </View>
          <T v="caption" color={c.textMuted} style={{ marginTop: space.sm, paddingHorizontal: space.xs }}>A new row starts with the numbers above it (green). Type only what is different, then press Next. Tap the area number for copy or delete.</T>
        </ScrollView>

        {active ? (
          <View style={{ backgroundColor: c.surfaceAlt, borderTopWidth: 1, borderTopColor: c.borderStrong, padding: 10, paddingBottom: Math.max(insets.bottom, 10), flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 3, gap: 8 }}>{keys(['7', '8', '9'])}{keys(['4', '5', '6'])}{keys(['1', '2', '3'])}
              <View style={{ flexDirection: 'row', gap: 8 }}><Key k="0" wide onPress={() => type('0')} /><Key k="." onPress={() => type('.')} /></View>
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Key k="back" onPress={() => type('back')} />
              <Key k="±" label="+ / −" onPress={flipActive} />
              <Key k="next" onPress={next} />
            </View>
          </View>
        ) : (
          <View style={{ backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border, padding: space.md, paddingBottom: Math.max(insets.bottom, space.md), gap: space.sm }}>
            {onApply && qty <= 0 && res.total > 0 ? <T v="caption" color={c.warning}>This line is in {unitLabel}: set the tile size{unit === 'box' ? ' and box size' : ''} to get a quantity.</T> : null}
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <IconButton icon="share-outline" label="Share image" tone="soft" style={{ width: 52, height: 52, borderRadius: radius.md }} onPress={() => setCardOpen(true)} />
              {onApply ? <Button icon="checkmark" label={`${applyLabel} (${Fmt.qty(qty)} ${unitLabel})`} disabled={qty <= 0} onPress={apply} style={{ flex: 1 }} /> : <Button variant="soft" label="Share image" icon="image" disabled={res.total <= 0} onPress={() => setCardOpen(true)} style={{ flex: 1 }} />}
            </View>
          </View>
        )}

        <Sheet visible={more} onClose={() => setMore(false)} title="Settings" tall footer={<Button block label="Done" onPress={() => setMore(false)} />}>
          <Label>Measure in</Label>
          <Seg value={st.unit} options={LEN_UNITS.map((u) => ({ v: u, label: LEN_UNIT_LABEL[u] }))} onChange={(u) => setSt((s) => ({ ...s, unit: u }))} />
          <Label>Show result in</Label>
          <Seg value={st.out} options={[{ v: 'sqft', label: 'sq ft' }, { v: 'sqm', label: 'sq m' }]} onChange={(o) => setSt((s) => ({ ...s, out: o }))} />
          <Label>Wastage</Label>
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', flexWrap: 'wrap' }}>
            <Box flex={0} value={z.waste} onChangeText={(v) => patchZone({ waste: v })} placeholder="10" label="Wastage percent" />
            {['5', '10', '15'].map((w) => <Chip key={w} label={`${w}%`} selected={z.waste === w} onPress={() => patchZone({ waste: w })} />)}
          </View>
          <Label>Tile size</Label>
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
            <Box value={z.tileL} onChangeText={(v) => patchZone({ tileL: v })} placeholder="Length" label="Tile length" />
            <T v="body" color={c.textMuted}>×</T>
            <Box value={z.tileW} onChangeText={(v) => patchZone({ tileW: v })} placeholder="Width" label="Tile width" />
          </View>
          <View style={{ marginTop: space.sm }}><Seg<TileUnit> value={z.tileUnit} options={[{ v: 'in', label: 'in' }, { v: 'cm', label: 'cm' }, { v: 'mm', label: 'mm' }]} onChange={(u) => patchZone({ tileUnit: u })} /></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm, paddingVertical: space.sm }}>
            {TILE_PRESETS.map((p) => <Chip key={p.label} label={p.label} selected={z.tileL === p.l && z.tileW === p.w && z.tileUnit === p.unit} onPress={() => patchZone({ tileL: p.l, tileW: p.w, tileUnit: p.unit })} />)}
          </ScrollView>
          <Label>Box and rate</Label>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Box value={z.perBox} onChangeText={(v) => patchZone({ perBox: v })} placeholder={z.boxUnit === 'pcs' ? 'Tiles per box' : 'Sq ft per box'} label="Box size" />
            <Box value={z.rate} onChangeText={(v) => patchZone({ rate: v })} placeholder={`Rate / ${outLabel}`} label="Rate" />
          </View>
          <View style={{ marginTop: space.sm }}><Seg<BoxUnit> value={z.boxUnit} options={[{ v: 'pcs', label: 'tiles per box' }, { v: 'sqft', label: 'sq ft per box' }]} onChange={(b) => patchZone({ boxUnit: b })} /></View>
          <Label>{st.zones.length > 1 ? 'Zone (its own tile, wastage and box)' : 'Different tile in another place?'}</Label>
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
            {st.zones.length > 1 ? <Box keyboard="default" value={z.name} onChangeText={(v) => patchZone({ name: v })} placeholder="Zone name" label="Zone name" /> : null}
            {st.zones.length > 1 ? <IconButton icon="trash-outline" label="Remove this zone" onPress={() => { setSt((s) => ({ ...s, zones: s.zones.filter((_, i) => i !== zIdx) })); setZi(Math.max(0, zIdx - 1)); }} /> : null}
            <Button variant="soft" size="sm" icon="add" label="Add zone" onPress={() => { setSt((s) => ({ ...s, zones: [...s.zones, newZone(s.zones[s.zones.length - 1], s.zones.length + 1, settings.wastagePct)] })); setZi(st.zones.length); }} />
          </View>
        </Sheet>

        <ActionMenu visible={!!menu} onClose={() => setMenu(null)} title={menu ? menu.r.label || (menu.sec === 'areas' ? `Area ${menu.i + 1}` : `Cut ${menu.i + 1}`) : undefined}
          actions={menu ? [
            { label: 'Copy row', icon: 'copy-outline', onPress: () => copyRow(menu) },
            { label: menu.sec === 'areas' ? 'Subtract instead of add' : 'Add instead of subtract', icon: menu.sec === 'areas' ? 'remove-circle-outline' : 'add-circle-outline', onPress: () => flip(menu) },
            { label: 'Delete row', icon: 'trash-outline', danger: true, onPress: () => removeRow(menu) },
          ] : []} />
        <CalcCardSheet visible={cardOpen} onClose={() => setCardOpen(false)} state={st} meta={{ title: 'Tile & marble calculation' }} />
      </View>
    </Modal>
  );
}

function Key({ k, onPress, wide, label }: { k: string; onPress: () => void; wide?: boolean; label?: string }) {
  const { c } = useTheme();
  const fn = k === 'back' || k === '±'; const nx = k === 'next';
  return (
    <Pressy onPress={onPress} haptics="light" scale={0.94} accessibilityLabel={k === 'back' ? 'Delete last digit' : k === 'next' ? 'Next field' : k === '±' ? 'Switch between add and subtract' : k}
      style={{ flex: wide ? 2 : 1, height: 52, borderRadius: radius.sm, backgroundColor: nx ? c.primary : fn ? c.borderStrong : c.surface, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 }}>
      {k === 'back' ? <Ionicons name="backspace-outline" size={24} color={c.text} /> : nx ? <><T v="bodyStrong" color={c.onPrimary}>Next</T><Ionicons name="chevron-forward" size={18} color={c.onPrimary} /></> : <T v={fn ? 'bodyStrong' : 'title'} color={c.text}>{label ?? k}</T>}
    </Pressy>
  );
}
