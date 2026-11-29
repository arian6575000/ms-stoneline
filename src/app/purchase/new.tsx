import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { Repo } from '../../db/repo';
import { PAY_METHODS, PayMethod, Product, UNIT_LABEL } from '../../db/types';
import { useData } from '../../lib/hooks';
import { Button, Card, Chip, Field, Header, IconButton, Screen, SectionHeader, T } from '../../ui/kit';
import { ProductSheet } from '../../ui/pickers';
import { METHOD_LABEL } from '../../ui/meta';
import { Fmt } from '../../lib/format';
import { space } from '../../lib/theme';

interface PLine { key: number; productId: number | null; name: string; unit: string; qty: number; cost: number }
let seq = 1;
const num = (s: string) => Number(String(s).replace(/[^\d.]/g, '')) || 0;

export default function PurchaseNew() {
  const { supplierId } = useLocalSearchParams<{ supplierId: string }>();
  const sid = Number(supplierId);
  const router = useRouter(); const { c } = useTheme(); const insets = useSafeAreaInsets(); const { toast, bump } = useApp();
  const { data: supplier } = useData(() => Repo.getSupplier(sid), [sid]);
  const [lines, setLines] = useState<PLine[]>([]); const [pick, setPick] = useState(false);
  const [paid, setPaid] = useState(''); const [method, setMethod] = useState<PayMethod>('cash'); const [notes, setNotes] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const total = useMemo(() => lines.reduce((s, l) => s + Math.round(l.qty * l.cost), 0), [lines]);
  const add = (p: Product) => setLines((ls) => (ls.some((l) => l.productId === p.id) ? ls.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + 1 } : l)) : [...ls, { key: seq++, productId: p.id, name: p.name, unit: p.unit, qty: 1, cost: p.cost }]));
  const set = (key: number, patch: Partial<PLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const save = async () => {
    if (!lines.some((l) => l.qty > 0)) { setErr('Add at least one item'); return; }
    setBusy(true);
    try { await Repo.createPurchase({ supplierId: sid, paidNow: num(paid), method, notes: notes.trim() }, lines); bump(); toast('Purchase saved, stock updated', 'success'); router.back(); }
    catch { toast('Could not save', 'error'); } finally { setBusy(false); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="New purchase" subtitle={supplier?.name} back large={false} modal />
      <Screen bottomInset={false} contentStyle={{ paddingBottom: space.xl }} stickyFooter={
        <View style={{ padding: space.lg, paddingBottom: insets.bottom + space.md, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border, gap: space.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}><T v="label" color={c.textMuted}>Total</T><T v="title">{Fmt.money(total)}</T></View>
          <Button block icon="checkmark" label="Save purchase" onPress={save} loading={busy} />
        </View>}>
        <SectionHeader title="Items bought" />
        {lines.length === 0 ? <T v="body" color={c.textMuted}>Pick the material you received. Stock goes up and cost price updates.</T> : null}
        <View style={{ gap: space.sm }}>
          {lines.map((l) => (
            <Card key={l.key} pad="md" style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}><T v="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>{l.name}</T><IconButton icon="trash-outline" label={`Remove ${l.name}`} size={20} onPress={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} /></View>
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <Field style={{ flex: 1, marginBottom: 0 }} label={`Qty (${UNIT_LABEL[l.unit] || l.unit})`} value={l.qty ? String(l.qty) : ''} onChangeText={(v) => set(l.key, { qty: num(v) })} keyboardType="decimal-pad" />
                <Field style={{ flex: 1, marginBottom: 0 }} label="Cost per unit" value={l.cost ? String(l.cost) : ''} onChangeText={(v) => set(l.key, { cost: num(v) })} keyboardType="decimal-pad" />
              </View>
              <T v="bodyStrong" align="right">{Fmt.money(Math.round(l.qty * l.cost))}</T>
            </Card>
          ))}
        </View>
        {err ? <T v="caption" color={c.danger} style={{ marginTop: space.sm }}>{err}</T> : null}
        <Button variant="soft" icon="add" label="Add item" onPress={() => setPick(true)} block style={{ marginTop: space.md }} />
        <SectionHeader title="Payment" />
        <Field label="Paid now" value={paid} onChangeText={setPaid} keyboardType="decimal-pad" placeholder="0" icon="cash-outline" right={total > 0 ? <Button size="sm" variant="soft" label="Full" onPress={() => setPaid(String(total))} /> : undefined} />
        {num(paid) > 0 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>{PAY_METHODS.map((m) => <Chip key={m} label={METHOD_LABEL[m]} selected={method === m} onPress={() => setMethod(m)} />)}</View> : null}
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Challan no., truck, remarks…" />
      </Screen>
      <ProductSheet visible={pick} onClose={() => setPick(false)} onPick={add} multi title="Add purchased item" />
    </View>
  );
}
