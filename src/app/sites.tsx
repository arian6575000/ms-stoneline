import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../ctx/AppContext';
import { useTheme } from '../ctx/ThemeContext';
import { useData, useDebounced } from '../lib/hooks';
import { Repo } from '../db/repo';
import { SITE_STATUSES, SiteStatus } from '../db/types';
import { space } from '../lib/theme';
import { Chip, EmptyState, Fab, Header, IconButton, ListSkeleton, SearchBar } from '../ui/kit';
import { ActionMenu } from '../ui/Sheet';
import { SiteCard } from '../ui/parts';
import { SITE_STATUS_META } from '../ui/meta';
import { useCan } from '../license/LicenseGate';
import { LockedScreen } from '../ui/Locked';

export default function Sites() {
  const router = useRouter(); const { c } = useTheme(); const can = useCan();
  const { confirm, toast, bump } = useApp();
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const [status, setStatus] = useState<SiteStatus | 'all'>('all');
  const [menu, setMenu] = useState<number | null>(null);
  const { data, loading } = useData(async () => Repo.listSites({ q: dq, status }), [dq, status]);
  if (!can('sites.tracker')) return <LockedScreen title="Sites" feature="The site job tracker" />;
  const sel = data?.find((s) => s.id === menu);
  const go = (id?: number) => router.push(id ? { pathname: '/site/[id]', params: { id: String(id) } } : '/site/edit');
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Sites" subtitle="Every job, with its stages and profit" back right={<IconButton icon="add-circle-outline" tone="soft" label="Add site" onPress={() => go()} />} />
      <FlatList
        data={loading ? [] : data ?? []} keyExtractor={(i) => String(i.id)} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 120 }} ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListHeaderComponent={<View style={{ gap: space.md, paddingBottom: space.md }}><SearchBar value={q} onChangeText={setQ} placeholder="Search site, address, customer…" />
          <FlatList horizontal showsHorizontalScrollIndicator={false} data={['all', ...SITE_STATUSES] as (SiteStatus | 'all')[]} keyExtractor={(i) => i} contentContainerStyle={{ gap: space.sm }} renderItem={({ item }) => <Chip label={item === 'all' ? 'All' : SITE_STATUS_META[item].label} selected={status === item} onPress={() => setStatus(item)} />} /></View>}
        ListEmptyComponent={loading ? <ListSkeleton /> : <EmptyState icon="home" title="No sites yet" message="Add each job location to track stages, photos, bills and profit." action="Add site" onAction={() => go()} />}
        renderItem={({ item }) => <SiteCard s={item} onPress={() => go(item.id)} onLongPress={() => setMenu(item.id)} />}
      />
      <Fab label="Add site" onPress={() => go()} />
      <ActionMenu visible={menu != null} onClose={() => setMenu(null)} title={sel?.name} actions={sel ? [
        { label: 'Edit', icon: 'create' as const, onPress: () => router.push({ pathname: '/site/edit', params: { id: String(sel.id) } }) },
        { label: 'New bill for this site', icon: 'receipt' as const, onPress: () => router.push({ pathname: '/doc/edit', params: { kind: 'bill', siteId: String(sel.id), ...(sel.customerId ? { customerId: String(sel.customerId) } : {}) } }) },
        { label: 'Delete', icon: 'trash' as const, danger: true, onPress: async () => { if (await confirm(`Delete ${sel.name}? Its photos and stages are removed; bills stay on record.`, { danger: true, okLabel: 'Delete' })) { (await import('../lib/files')).deleteFiles(await Repo.deleteSite(sel.id)); bump(); toast('Site deleted'); } } },
      ] : []} />
    </View>
  );
}
