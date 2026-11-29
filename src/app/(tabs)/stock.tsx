import React, { useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData, useDebounced } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { Product, ProductType, UNIT_LABEL } from '../../db/types';
import { Fmt } from '../../lib/format';
import { space, TAB_SPACE } from '../../lib/theme';
import { Button, Chip, EmptyState, Fab, Field, Header, IconButton, ListSkeleton, SearchBar } from '../../ui/kit';
import { ActionMenu, Sheet } from '../../ui/Sheet';
import { ProductRow } from '../../ui/parts';
import { Scanner } from '../../ui/Scanner';
import { useCan } from '../../license/LicenseGate';

export default function Stock() {
  const router = useRouter();
  const { c } = useTheme();
  const can = useCan();
  const { low } = useLocalSearchParams<{ low?: string }>();
  const { confirm, toast, bump } = useApp();
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const [type, setType] = useState<ProductType | 'all'>('all');
  const [lowOnly, setLowOnly] = useState(low === '1');
  const [menu, setMenu] = useState<Product | null>(null);
  const [adj, setAdj] = useState<Product | null>(null); const [delta, setDelta] = useState(''); const [reason, setReason] = useState('');
  const [scan, setScan] = useState(false); const [refreshing, setRefreshing] = useState(false);
  React.useEffect(() => { setLowOnly(low === '1'); }, [low]);
  const { data, loading, reload } = useData(async () => {
    const [list, all] = await Promise.all([Repo.listProducts({ q: dq, type, lowOnly }), Repo.listProducts()]);
    const value = all.filter((p) => p.type === 'material').reduce((s, p) => s + Math.max(0, p.stock) * p.cost, 0);
    return { list, total: all.length, value };
  }, [dq, type, lowOnly]);
  const edit = (id?: number) => router.push({ pathname: '/product/edit', params: id ? { id: String(id) } : {} });
  const applyAdj = async () => {
    const d = Number(delta.replace(/[^\d.\-]/g, '')); if (!adj || !d) return;
    await Repo.adjustStock(adj.id, d, reason.trim() || 'manual adjustment'); bump(); toast('Stock updated', 'success'); setAdj(null); setDelta(''); setReason('');
  };
  const remove = async (p: Product) => {
    if (!(await confirm(`Delete ${p.name}? Old bills keep the item name.`, { title: 'Delete item', danger: true, okLabel: 'Delete' }))) return;
    await Repo.deleteProduct(p.id); bump(); toast('Item deleted');
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Stock" subtitle={data ? `${data.total} items · stock worth ${Fmt.money(data.value)}` : ' '} right={<IconButton icon="add-circle-outline" tone="soft" label="Add item" onPress={() => edit()} />} />
      <FlatList
        data={loading ? [] : data?.list ?? []} keyExtractor={(i) => String(i.id)} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: TAB_SPACE + 80 }} ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListHeaderComponent={<View style={{ gap: space.md, paddingBottom: space.md }}>
          <SearchBar value={q} onChangeText={setQ} placeholder="Search name, category, barcode…" onFilter={can('billing.scanner') ? () => setScan(true) : undefined} />
          <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
            <Chip label="All" selected={type === 'all' && !lowOnly} onPress={() => { setType('all'); setLowOnly(false); }} />
            <Chip label="Material" icon="cube" selected={type === 'material'} onPress={() => { setType('material'); setLowOnly(false); }} />
            <Chip label="Services" icon="hammer" selected={type === 'service'} onPress={() => { setType('service'); setLowOnly(false); }} />
            <Chip label="Low stock" icon="warning" selected={lowOnly} onPress={() => { setLowOnly(!lowOnly); setType('all'); }} />
          </View></View>}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.surface} />}
        ListEmptyComponent={loading ? <ListSkeleton /> : <EmptyState icon="cube" title={data && data.total ? 'No items match' : 'Your stock list is empty'} message="Add marble, granite, tiles and your services with price per sq ft, box or job." action="Add item" onAction={() => edit()} />}
        renderItem={({ item }) => <ProductRow p={item} onPress={() => edit(item.id)} onLongPress={() => setMenu(item)} />}
      />
      <Fab label="Add item" bottom={TAB_SPACE - 18} onPress={() => edit()} />
      <Scanner visible={scan} onClose={() => setScan(false)} onCode={async (code) => { const p = await Repo.findByBarcode(code); if (p) edit(p.id); else { setQ(code); toast('No item with that barcode', 'error'); } }} />
      <ActionMenu visible={!!menu} onClose={() => setMenu(null)} title={menu?.name} subtitle={menu?.type === 'material' ? `${Fmt.qty(menu.stock)} ${UNIT_LABEL[menu.unit]} in stock` : 'Service'} actions={menu ? [
        ...(menu.type === 'material' ? [{ label: 'Adjust stock', icon: 'swap-vertical' as const, onPress: () => setAdj(menu) }] : []),
        { label: 'Edit', icon: 'create' as const, onPress: () => edit(menu.id) },
        { label: 'Delete', icon: 'trash' as const, danger: true, onPress: () => remove(menu) },
      ] : []} />
      <Sheet visible={!!adj} onClose={() => setAdj(null)} title="Adjust stock" footer={<Button block icon="checkmark" label="Apply" onPress={applyAdj} />}>
        <Field label={`Change (${adj ? UNIT_LABEL[adj.unit] : ''}) — use − to remove`} value={delta} onChangeText={setDelta} keyboardType="numbers-and-punctuation" placeholder="e.g. 120 or -15" autoFocus />
        <Field label="Reason" value={reason} onChangeText={setReason} placeholder="Recount, breakage, returned…" />
      </Sheet>
    </View>
  );
}
