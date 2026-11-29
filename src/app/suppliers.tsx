import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../ctx/ThemeContext';
import { useData, useDebounced } from '../lib/hooks';
import { Repo } from '../db/repo';
import { Fmt } from '../lib/format';
import { space } from '../lib/theme';
import { Avatar, Card, EmptyState, Fab, Header, IconButton, ListSkeleton, SearchBar, T } from '../ui/kit';
import { useCan } from '../license/LicenseGate';
import { LockedScreen } from '../ui/Locked';

export default function Suppliers() {
  const router = useRouter(); const { c } = useTheme(); const can = useCan();
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const { data, loading } = useData(async () => Repo.listSuppliers(dq), [dq]);
  if (!can('purchases.manage')) return <LockedScreen title="Suppliers" feature="Suppliers and purchases" />;
  const due = (data ?? []).reduce((s, x) => s + Math.max(0, x.balance), 0);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Suppliers" subtitle={data ? `${data.length} suppliers · you owe ${Fmt.money(due)}` : ' '} back right={<IconButton icon="add-circle-outline" tone="soft" label="Add supplier" onPress={() => router.push('/supplier/edit')} />} />
      <FlatList data={loading ? [] : data ?? []} keyExtractor={(i) => String(i.id)} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 120 }} ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListHeaderComponent={<View style={{ paddingBottom: space.md }}><SearchBar value={q} onChangeText={setQ} placeholder="Search suppliers…" /></View>}
        ListEmptyComponent={loading ? <ListSkeleton /> : <EmptyState icon="storefront" title="No suppliers yet" message="Add the people you buy marble and tiles from to track purchases and what you owe." action="Add supplier" onAction={() => router.push('/supplier/edit')} />}
        renderItem={({ item }) => (
          <Card pad="md" onPress={() => router.push({ pathname: '/supplier/[id]', params: { id: String(item.id) } })} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Avatar name={item.name} size={46} />
            <View style={{ flex: 1 }}><T v="bodyStrong" numberOfLines={1}>{item.name}</T><T v="caption" color={c.textMuted} numberOfLines={1}>{[item.city, item.phone].filter(Boolean).join(' · ') || 'No details'}</T></View>
            {item.balance > 0 ? <View style={{ alignItems: 'flex-end' }}><T v="bodyStrong" color={c.secondary}>{Fmt.money(item.balance)}</T><T v="caption" color={c.textFaint}>you owe</T></View> : null}
          </Card>
        )} />
      <Fab label="Add supplier" onPress={() => router.push('/supplier/edit')} />
    </View>
  );
}
