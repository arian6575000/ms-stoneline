import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { Repo } from '../../db/repo';
import { MATERIAL_CATEGORIES, ProductType, SERVICE_CATEGORIES, StockLog, Unit, UNITS, UNIT_LABEL } from '../../db/types';
import { Button, Card, Chip, Field, Header, Screen, SectionHeader, Segmented, T } from '../../ui/kit';
import { Scanner } from '../../ui/Scanner';
import { Fmt } from '../../lib/format';
import { space } from '../../lib/theme';
import { useCan } from '../../license/LicenseGate';

const num = (s: string) => Number(String(s).replace(/[^\d.]/g, '')) || 0;

export default function ProductEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = id ? Number(id) : null;
  const router = useRouter(); const { c } = useTheme(); const insets = useSafeAreaInsets(); const can = useCan();
  const { toast, bump } = useApp();
  const [type, setType] = useState<ProductType>('material');
  const [f, setF] = useState({ name: '', category: '', size: '', price: '', cost: '', stock: '', lowStock: '', barcode: '', notes: '' });
  const [unit, setUnit] = useState<Unit>('sqft');
  const [log, setLog] = useState<StockLog[]>([]);
  const [err, setErr] = useState<{ name?: string; price?: string; barcode?: string }>({});
  const [scan, setScan] = useState(false); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => { setF((p) => ({ ...p, [k]: v })); setErr({}); };

  useEffect(() => {
    if (!editing) return;
    (async () => {
      const p = await Repo.getProduct(editing); if (!p) return;
      setType(p.type); setUnit(p.unit);
      setF({ name: p.name, category: p.category, size: p.size, price: String(p.price || ''), cost: String(p.cost || ''), stock: String(p.stock), lowStock: String(p.lowStock || ''), barcode: p.barcode, notes: p.notes });
      setLog(await Repo.stockLog(editing, 15));
    })();
  }, [editing]);

  const gen = () => set('barcode')('MSL' + Math.floor(100000 + Math.random() * 899999));
  const save = async () => {
    const e: typeof err = {};
    if (!f.name.trim()) e.name = 'Name is required';
    if (!num(f.price)) e.price = 'Enter the selling price';
    if (f.barcode.trim()) { const ex = await Repo.findByBarcode(f.barcode); if (ex && ex.id !== editing) e.barcode = `Already used by ${ex.name}`; }
    setErr(e); if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await Repo.saveProduct({ id: editing ?? undefined, name: f.name, type, category: f.category, unit, size: f.size, price: num(f.price), cost: num(f.cost), stock: num(f.stock), lowStock: num(f.lowStock), barcode: f.barcode, notes: f.notes });
      bump(); toast(editing ? 'Item updated' : 'Item added', 'success'); router.back();
    } finally { setBusy(false); }
  };
  const cats = type === 'material' ? MATERIAL_CATEGORIES : SERVICE_CATEGORIES;
  const margin = num(f.price) && num(f.cost) ? Math.round(((num(f.price) - num(f.cost)) / num(f.price)) * 100) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={editing ? 'Edit item' : 'New item'} back large={false} modal />
      <Screen stickyFooter={<View style={{ padding: space.lg, paddingBottom: insets.bottom + space.md, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}><Button block icon="checkmark" label={editing ? 'Save changes' : 'Add item'} onPress={save} loading={busy} /></View>} bottomInset={false} contentStyle={{ paddingBottom: space.xl }}>
        <View style={{ marginBottom: space.lg }}><Segmented<ProductType> value={type} onChange={(t) => { setType(t); setUnit(t === 'service' ? 'job' : 'sqft'); set('category')(''); }} options={[{ key: 'material', label: 'Material' }, { key: 'service', label: 'Service' }]} /></View>
        <Field label="Name *" value={f.name} onChangeText={set('name')} placeholder={type === 'material' ? 'e.g. Carrara White Marble' : 'e.g. Floor installation'} icon="cube-outline" autoCapitalize="words" error={err.name} autoFocus={!editing} />
        <T v="label" color={c.textMuted} style={{ marginBottom: 8 }}>Category</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>{cats.map((k) => <Chip key={k} label={k} selected={f.category === k} onPress={() => set('category')(f.category === k ? '' : k)} />)}</View>
        <T v="label" color={c.textMuted} style={{ marginBottom: 8 }}>Sold per</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>{UNITS.map((u) => <Chip key={u} label={UNIT_LABEL[u]} selected={unit === u} onPress={() => setUnit(u)} />)}</View>
        {type === 'material' ? <Field label="Size / finish" value={f.size} onChangeText={set('size')} placeholder="e.g. 24×24 in, polished, 18 mm" /> : null}
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Field style={{ flex: 1 }} label={`Price per ${UNIT_LABEL[unit]} *`} value={f.price} onChangeText={set('price')} keyboardType="decimal-pad" placeholder="0" icon="pricetag-outline" error={err.price} />
          <Field style={{ flex: 1 }} label="Cost price" value={f.cost} onChangeText={set('cost')} keyboardType="decimal-pad" placeholder="0" />
        </View>
        {margin != null ? <T v="caption" color={margin >= 0 ? c.success : c.danger} style={{ marginTop: -space.sm, marginBottom: space.lg }}>Margin {margin}% · {Fmt.money(num(f.price) - num(f.cost))} per {UNIT_LABEL[unit]}</T> : null}
        {type === 'material' ? (
          <View style={{ flexDirection: 'row', gap: space.md }}>
            {!editing ? <Field style={{ flex: 1 }} label="Opening stock" value={f.stock} onChangeText={set('stock')} keyboardType="decimal-pad" placeholder="0" /> : null}
            <Field style={{ flex: 1 }} label="Low-stock alert at" value={f.lowStock} onChangeText={set('lowStock')} keyboardType="decimal-pad" placeholder="e.g. 50" />
          </View>
        ) : null}
        <Field label="Barcode" value={f.barcode} onChangeText={set('barcode')} autoCapitalize="characters" placeholder="Scan or type" icon="barcode-outline" error={err.barcode}
          right={<View style={{ flexDirection: 'row', gap: 4 }}>{can('billing.scanner') ? <Button size="sm" variant="soft" icon="scan" label="Scan" onPress={() => setScan(true)} /> : null}<Button size="sm" variant="ghost" label="Generate" onPress={gen} /></View>} />
        <Field label="Notes" value={f.notes} onChangeText={set('notes')} multiline placeholder="Origin, supplier, batch…" />
        {editing && type === 'material' && log.length ? (
          <>
            <SectionHeader title="Stock history" />
            <Card pad="md" style={{ gap: space.sm }}>{log.map((l) => (
              <View key={l.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1 }}><T v="body" numberOfLines={1}>{l.reason}{l.ref ? ` · ${l.ref}` : ''}</T><T v="caption" color={c.textFaint}>{Fmt.dateTime(l.at)}</T></View>
                <T v="bodyStrong" color={l.change >= 0 ? c.success : c.danger}>{l.change > 0 ? '+' : ''}{Fmt.qty(l.change)}</T>
              </View>))}</Card>
          </>
        ) : null}
      </Screen>
      <Scanner visible={scan} onClose={() => setScan(false)} onCode={(code) => set('barcode')(code)} />
    </View>
  );
}
