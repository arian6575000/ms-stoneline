import React, { useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData, useDebounced } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { BillStatus, QuoteStatus } from '../../db/types';
import { Fmt } from '../../lib/format';
import { space, TAB_SPACE } from '../../lib/theme';
import { Chip, EmptyState, Fab, Header, IconButton, ListSkeleton, SearchBar, Segmented } from '../../ui/kit';
import { BillCard, QuoteCard } from '../../ui/parts';
import { useCan } from '../../license/LicenseGate';

type BF = BillStatus | 'all' | 'overdue';
const BILL_FILTERS: { key: BF; label: string }[] = [{ key: 'all', label: 'All' }, { key: 'unpaid', label: 'Unpaid' }, { key: 'partial', label: 'Partial' }, { key: 'overdue', label: 'Overdue' }, { key: 'paid', label: 'Paid' }];
const QUOTE_FILTERS: { key: QuoteStatus | 'all'; label: string }[] = [{ key: 'all', label: 'All' }, { key: 'draft', label: 'Draft' }, { key: 'sent', label: 'Sent' }, { key: 'accepted', label: 'Accepted' }, { key: 'converted', label: 'Billed' }];

export default function Sales() {
  const router = useRouter();
  const { c } = useTheme();
  const can = useCan();
  const [mode, setMode] = useState<'bills' | 'quotes'>('bills');
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const [bf, setBf] = useState<BF>('all'); const [qf, setQf] = useState<QuoteStatus | 'all'>('all');
  const [refreshing, setRefreshing] = useState(false);
  const { data, loading, reload } = useData(async () => (
    mode === 'bills' ? { bills: await Repo.listBills({ q: dq, status: bf }), quotes: [] } : { bills: [], quotes: await Repo.listQuotations({ q: dq, status: qf }) }
  ), [mode, dq, bf, qf]);
  const bills = data?.bills ?? [], quotes = data?.quotes ?? [];
  const total = bills.reduce((s, b) => s + b.total, 0), due = bills.reduce((s, b) => s + (b.total - b.paid), 0);
  const add = () => router.push({ pathname: '/doc/edit', params: { kind: mode === 'bills' ? 'bill' : 'quote' } });
  const quotesOn = can('quotations.manage');
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Sales" subtitle={mode === 'bills' ? (data ? `${bills.length} bills · ${Fmt.money(total)} · ${Fmt.money(due)} due` : ' ') : data ? `${quotes.length} quotations` : ' '} right={<IconButton icon="add-circle-outline" tone="soft" label={mode === 'bills' ? 'New bill' : 'New quotation'} onPress={add} />} />
      <FlatList
        data={loading ? [] : (mode === 'bills' ? bills : quotes) as any[]} keyExtractor={(i: any) => `${mode}${i.id}`} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: TAB_SPACE + 80 }} ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListHeaderComponent={
          <View style={{ gap: space.md, paddingBottom: space.md }}>
            {quotesOn ? <Segmented value={mode} onChange={setMode} options={[{ key: 'bills', label: 'Bills' }, { key: 'quotes', label: 'Quotations' }]} /> : null}
            <SearchBar value={q} onChangeText={setQ} placeholder={mode === 'bills' ? 'Search bill no., customer, site…' : 'Search quotation or customer…'} />
            <FlatList horizontal showsHorizontalScrollIndicator={false} data={mode === 'bills' ? BILL_FILTERS : (QUOTE_FILTERS as any[])} keyExtractor={(i: any) => i.key} contentContainerStyle={{ gap: space.sm }}
              renderItem={({ item }: any) => <Chip label={item.label} selected={(mode === 'bills' ? bf : qf) === item.key} onPress={() => (mode === 'bills' ? setBf(item.key) : setQf(item.key))} />} />
          </View>
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.surface} />}
        ListEmptyComponent={loading ? <ListSkeleton /> : <EmptyState icon={mode === 'bills' ? 'receipt' : 'document-text'} title={mode === 'bills' ? 'No bills here' : 'No quotations here'} message={mode === 'bills' ? 'Create a bill from your stock list — scan or search, add quantity, done.' : 'Send customers a priced quotation, then convert it to a bill when accepted.'} action={mode === 'bills' ? 'New bill' : 'New quotation'} onAction={add} />}
        renderItem={({ item }: any) => mode === 'bills'
          ? <BillCard bill={item} onPress={() => router.push({ pathname: '/bill/[id]', params: { id: String(item.id) } })} />
          : <QuoteCard q={item} onPress={() => router.push({ pathname: '/quotation/[id]', params: { id: String(item.id) } })} />}
      />
      <Fab label={mode === 'bills' ? 'New bill' : 'New quotation'} bottom={TAB_SPACE - 18} onPress={add} />
    </View>
  );
}
