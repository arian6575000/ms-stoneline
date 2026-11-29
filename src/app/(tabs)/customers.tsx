import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData, useDebounced } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { CustomerWithBalance } from '../../db/types';
import { dial, whatsapp } from '../../lib/contact';
import { Fmt } from '../../lib/format';
import { space, TAB_SPACE } from '../../lib/theme';
import { Chip, EmptyState, Fab, Header, IconButton, ListSkeleton, SearchBar } from '../../ui/kit';
import { ActionMenu } from '../../ui/Sheet';
import { CustomerRow } from '../../ui/parts';

export default function Customers() {
  const router = useRouter();
  const { c } = useTheme();
  const { settings, confirm, toast, bump } = useApp();
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const [owing, setOwing] = useState(false);
  const [menu, setMenu] = useState<CustomerWithBalance | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { data, loading, reload } = useData(async () => {
    const [list, all] = await Promise.all([Repo.listCustomers({ q: dq, owingOnly: owing }), Repo.listCustomers()]);
    return { list, total: all.length, due: all.reduce((s, x) => s + Math.max(0, x.balance), 0) };
  }, [dq, owing]);
  const open = useCallback((id: number) => router.push({ pathname: '/customer/[id]', params: { id: String(id) } }), [router]);
  const remove = async (cu: CustomerWithBalance) => {
    if (!(await confirm(`Delete ${cu.name}? Their bills and payments stay on record as walk-in sales. Sites are unlinked. This can’t be undone.`, { title: 'Delete customer', danger: true, okLabel: 'Delete' }))) return;
    (await import('../../lib/files')).deleteFiles(await Repo.deleteCustomer(cu.id));
    bump(); toast('Customer deleted');
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Customers" subtitle={data ? `${data.total} total · ${Fmt.money(data.due)} to receive` : ' '} right={<IconButton icon="person-add-outline" tone="soft" label="Add customer" onPress={() => router.push('/customer/edit')} />} />
      <FlatList
        data={loading ? [] : data?.list ?? []} keyExtractor={(i) => String(i.id)} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: TAB_SPACE + 80 }} ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListHeaderComponent={<View style={{ gap: space.md, paddingBottom: space.md }}><SearchBar value={q} onChangeText={setQ} placeholder="Search name, phone, city…" /><View style={{ flexDirection: 'row', gap: space.sm }}><Chip label="All" selected={!owing} onPress={() => setOwing(false)} /><Chip label="Owing money" icon="alert-circle" selected={owing} onPress={() => setOwing(true)} /></View></View>}
        initialNumToRender={12} maxToRenderPerBatch={10} windowSize={9} removeClippedSubviews
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.surface} />}
        ListEmptyComponent={loading ? <ListSkeleton /> : data && data.total === 0
          ? <EmptyState icon="people" title="No customers yet" message="Add your first customer, or bring them over from the old app or a CSV in More → Import." action="Add customer" onAction={() => router.push('/customer/edit')} />
          : <EmptyState icon="search" title="No matches" message="Try a different name or show everyone." action="Clear filters" onAction={() => { setQ(''); setOwing(false); }} />}
        renderItem={({ item }) => <CustomerRow customer={item} onPress={() => open(item.id)} onLongPress={() => setMenu(item)} />}
      />
      <Fab label="Add customer" icon="add" bottom={TAB_SPACE - 18} onPress={() => router.push('/customer/edit')} />
      <ActionMenu visible={!!menu} onClose={() => setMenu(null)} title={menu?.name} subtitle={menu && menu.balance > 0 ? `${Fmt.money(menu.balance)} due` : undefined} actions={menu ? [
        ...(menu.phone ? [{ label: 'Call', icon: 'call' as const, onPress: () => dial(menu.phone) }, { label: 'WhatsApp', icon: 'logo-whatsapp' as const, onPress: () => whatsapp(menu.phone, settings.countryCode) }] : []),
        { label: 'New bill', icon: 'receipt' as const, onPress: () => router.push({ pathname: '/doc/edit', params: { kind: 'bill', customerId: String(menu.id) } }) },
        { label: 'Edit', icon: 'create' as const, onPress: () => router.push({ pathname: '/customer/edit', params: { id: String(menu.id) } }) },
        { label: 'Delete', icon: 'trash' as const, danger: true, onPress: () => remove(menu) },
      ] : []} />
    </View>
  );
}
