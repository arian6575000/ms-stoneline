// Searchable pickers shown in sheets: customer, site, product (with barcode scan).
import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../ctx/ThemeContext';
import { Repo } from '../db/repo';
import { Customer, Product, Site, UNIT_LABEL } from '../db/types';
import { useData, useDebounced } from '../lib/hooks';
import { Fmt } from '../lib/format';
import { Avatar, Badge, Button, IconTile, Pressy, SearchBar, T } from './kit';
import { Sheet } from './Sheet';
import { Scanner } from './Scanner';
import { radius, space } from '../lib/theme';
import { useCan } from '../license/LicenseGate';
import { CATEGORY_ICON } from './meta';

function FieldButton({ label, icon, text, placeholder, onPress, onClear, avatarName }: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; text?: string; placeholder: string; onPress: () => void; onClear?: () => void; avatarName?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ marginBottom: space.lg }}>
      <T v="label" color={c.textMuted} style={{ marginBottom: 6 }}>{label}</T>
      <Pressy onPress={onPress} scale={0.99} accessibilityLabel={`${label}: ${text ?? 'none selected'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, paddingHorizontal: space.md }}>
        {text && avatarName ? <Avatar name={avatarName} size={32} /> : <Ionicons name={icon} size={20} color={c.textFaint} />}
        <T v="body" color={text ? c.text : c.textFaint} style={{ flex: 1 }} numberOfLines={1}>{text ?? placeholder}</T>
        {text && onClear ? <Pressy onPress={onClear} hitSlop={10} accessibilityLabel={`Clear ${label}`}><Ionicons name="close-circle" size={20} color={c.textFaint} /></Pressy> : <Ionicons name="chevron-down" size={18} color={c.textFaint} />}
      </Pressy>
    </View>
  );
}

export function CustomerPicker({ label = 'Customer', value, onChange, optional = true, onAdd }: { label?: string; value: number | null; onChange: (id: number | null, c?: Customer) => void; optional?: boolean; onAdd?: () => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const { data } = useData(async () => ({ list: await Repo.listCustomers({ q: dq }), selected: value ? await Repo.getCustomer(value) : null }), [dq, value]);
  return (
    <>
      <FieldButton label={label} icon="person-outline" text={data?.selected?.name} avatarName={data?.selected?.name} placeholder={optional ? 'Walk-in customer' : 'Select a customer'} onPress={() => setOpen(true)} onClear={optional ? () => onChange(null) : undefined} />
      <Sheet visible={open} onClose={() => setOpen(false)} title="Choose customer" tall>
        <SearchBar value={q} onChangeText={setQ} placeholder="Search customers" />
        {onAdd ? <Button variant="soft" icon="person-add" label="New customer" onPress={() => { setOpen(false); onAdd(); }} style={{ marginTop: space.md }} /> : null}
        <FlatList scrollEnabled={false} data={data?.list.slice(0, 60) ?? []} keyExtractor={(i) => String(i.id)} style={{ marginTop: space.md }}
          ListEmptyComponent={<T v="body" color={c.textMuted} align="center" style={{ paddingVertical: space.xl }}>No customers found.</T>}
          renderItem={({ item }) => (
            <Pressy onPress={() => { onChange(item.id, item); setOpen(false); }} scale={0.99} accessibilityLabel={item.name} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 58 }}>
              <Avatar name={item.name} size={40} />
              <View style={{ flex: 1 }}><T v="bodyStrong" numberOfLines={1}>{item.name}</T><T v="caption" color={c.textMuted} numberOfLines={1}>{item.phone || item.city}</T></View>
              {item.balance > 0 ? <Badge label={Fmt.compact(item.balance) + ' due'} tone="danger" /> : null}
              {item.id === value ? <Ionicons name="checkmark-circle" size={22} color={c.primary} /> : null}
            </Pressy>
          )} />
      </Sheet>
    </>
  );
}

export function SitePicker({ label = 'Site (optional)', value, customerId, onChange }: { label?: string; value: number | null; customerId?: number | null; onChange: (id: number | null, s?: Site) => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const { data } = useData(async () => ({ list: await Repo.listSites({ customerId: customerId ?? undefined }), selected: value ? await Repo.getSite(value) : null }), [customerId, value]);
  return (
    <>
      <FieldButton label={label} icon="home-outline" text={data?.selected?.name} placeholder="No site" onPress={() => setOpen(true)} onClear={() => onChange(null)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={customerId ? 'Sites of this customer' : 'Choose site'} tall>
        <FlatList scrollEnabled={false} data={data?.list ?? []} keyExtractor={(i) => String(i.id)}
          ListEmptyComponent={<T v="body" color={c.textMuted} align="center" style={{ paddingVertical: space.xl }}>{customerId ? 'This customer has no sites yet.' : 'No sites yet.'}</T>}
          renderItem={({ item }) => (
            <Pressy onPress={() => { onChange(item.id, item); setOpen(false); }} scale={0.99} accessibilityLabel={item.name} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 58 }}>
              <IconTile icon="home" color={c.primary} size={40} />
              <View style={{ flex: 1 }}><T v="bodyStrong" numberOfLines={1}>{item.name}</T><T v="caption" color={c.textMuted} numberOfLines={1}>{item.customerName || item.workType}</T></View>
              {item.id === value ? <Ionicons name="checkmark-circle" size={22} color={c.primary} /> : null}
            </Pressy>
          )} />
      </Sheet>
    </>
  );
}

/** Sheet to pick a product (search or scan). `onPick` fires for each tap; the sheet stays open when `multi`. */
export function ProductSheet({ visible, onClose, onPick, multi = false, title = 'Add item' }: { visible: boolean; onClose: () => void; onPick: (p: Product) => void; multi?: boolean; title?: string }) {
  const { c } = useTheme();
  const can = useCan();
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const [scan, setScan] = useState(false); const [miss, setMiss] = useState('');
  const { data } = useData(async () => Repo.listProducts({ q: dq }), [dq]);
  const pick = (p: Product) => { onPick(p); if (!multi) onClose(); };
  return (
    <>
      <Sheet visible={visible} onClose={onClose} title={title} tall>
        <SearchBar value={q} onChangeText={(v) => { setQ(v); setMiss(''); }} placeholder="Search name, category, barcode" onFilter={can('billing.scanner') ? () => setScan(true) : undefined} />
        {miss ? <T v="caption" color={c.danger} style={{ marginTop: space.sm }}>No item with barcode {miss}.</T> : null}
        <FlatList scrollEnabled={false} data={(data ?? []).slice(0, 80)} keyExtractor={(i) => String(i.id)} style={{ marginTop: space.md }}
          ListEmptyComponent={<T v="body" color={c.textMuted} align="center" style={{ paddingVertical: space.xl }}>No items found. Add them in the Stock tab.</T>}
          renderItem={({ item }) => (
            <Pressy onPress={() => pick(item)} scale={0.99} accessibilityLabel={item.name} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60 }}>
              <IconTile icon={CATEGORY_ICON[item.category] ?? (item.type === 'service' ? 'hammer' : 'cube')} color={item.type === 'service' ? c.accent : c.primary} size={40} />
              <View style={{ flex: 1 }}><T v="bodyStrong" numberOfLines={1}>{item.name}</T><T v="caption" color={item.type === 'material' && item.stock <= 0 ? c.danger : c.textMuted}>{item.type === 'material' ? `${Fmt.qty(item.stock)} ${UNIT_LABEL[item.unit]} in stock` : 'Service'}</T></View>
              <T v="bodyStrong">{Fmt.money(item.price)}</T>
            </Pressy>
          )} />
      </Sheet>
      <Scanner visible={scan} onClose={() => setScan(false)} onCode={async (code) => { const p = await Repo.findByBarcode(code); if (p) pick(p); else { setMiss(code); setQ(code); } }} />
    </>
  );
}
