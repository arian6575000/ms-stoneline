import React, { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../ctx/AppContext';
import { useTheme } from '../ctx/ThemeContext';
import { useData } from '../lib/hooks';
import { Repo } from '../db/repo';
import { EXPENSE_CATEGORIES, Expense } from '../db/types';
import { startOfMonth } from '../lib/analytics';
import { Fmt } from '../lib/format';
import { space } from '../lib/theme';
import { Button, Card, Chip, EmptyState, Fab, Field, Header, IconTile, ListSkeleton, Pressy, Segmented, T } from '../ui/kit';
import { ActionMenu, Sheet } from '../ui/Sheet';
import { SitePicker } from '../ui/pickers';

type Range = 'month' | 'last' | 'all';
const rangeOf = (r: Range): [number | undefined, number | undefined] => {
  const m = startOfMonth(Date.now());
  const last = new Date(m); last.setMonth(last.getMonth() - 1);
  return r === 'month' ? [m, undefined] : r === 'last' ? [last.getTime(), m - 1] : [undefined, undefined];
};

export default function Expenses() {
  const { c } = useTheme();
  const { siteId: siteParam } = useLocalSearchParams<{ siteId?: string }>();
  const { toast, bump, confirm } = useApp();
  const [range, setRange] = useState<Range>('month'); const [cat, setCat] = useState<string | null>(null);
  const [open, setOpen] = useState(false); const [edit, setEdit] = useState<Expense | null>(null); const [menu, setMenu] = useState<Expense | null>(null);
  const [f, setF] = useState({ amount: '', payee: '', note: '' }); const [category, setCategory] = useState<string>('Transport'); const [siteId, setSiteId] = useState<number | null>(null); const [daysAgo, setDaysAgo] = useState(0); const [err, setErr] = useState('');
  const { data, loading } = useData(async () => { const [from, to] = rangeOf(range); const list = await Repo.listExpenses({ from, to, category: cat ?? undefined }); const sites = await Repo.listSites(); return { list, sites: Object.fromEntries(sites.map((s) => [s.id, s.name])) as Record<number, string> }; }, [range, cat]);
  const total = (data?.list ?? []).reduce((s, e) => s + e.amount, 0);
  const show = (e?: Expense, site?: number | null) => { setEdit(e ?? null); setF({ amount: e ? String(e.amount) : '', payee: e?.payee ?? '', note: e?.note ?? '' }); setCategory(e?.category ?? 'Transport'); setSiteId(e ? e.siteId : site ?? null); setDaysAgo(0); setErr(''); setOpen(true); };
  useEffect(() => { if (siteParam) show(undefined, Number(siteParam)); }, [siteParam]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    const a = Number(f.amount.replace(/[^\d.]/g, '')); if (!(a > 0)) { setErr('Enter an amount'); return; }
    await Repo.saveExpense({ id: edit?.id, amount: a, category, payee: f.payee.trim(), note: f.note.trim(), siteId, date: edit && daysAgo === 0 ? edit.date : Date.now() - daysAgo * 86400000 });
    setOpen(false); bump(); toast('Expense saved', 'success');
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Expenses" subtitle={data ? `${data.list.length} entries · ${Fmt.money(total)}` : ' '} back />
      <FlatList data={loading ? [] : data?.list ?? []} keyExtractor={(i) => String(i.id)} contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 120 }} ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListHeaderComponent={<View style={{ gap: space.md, paddingBottom: space.md }}>
          <Segmented<Range> value={range} onChange={setRange} options={[{ key: 'month', label: 'This month' }, { key: 'last', label: 'Last month' }, { key: 'all', label: 'All' }]} />
          <FlatList horizontal showsHorizontalScrollIndicator={false} data={[null, ...EXPENSE_CATEGORIES] as (string | null)[]} keyExtractor={(i) => i ?? 'all'} contentContainerStyle={{ gap: space.sm }} renderItem={({ item }) => <Chip label={item ?? 'All'} selected={cat === item} onPress={() => setCat(item)} />} /></View>}
        ListEmptyComponent={loading ? <ListSkeleton /> : <EmptyState icon="wallet" title="No expenses" message="Log fuel, transport, labour and shop costs so your profit is real." action="Add expense" onAction={() => show()} />}
        renderItem={({ item }) => (
          <Card pad="md" onPress={() => show(item)} onLongPress={() => setMenu(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <IconTile icon="wallet" color={c.danger} />
            <View style={{ flex: 1 }}><T v="bodyStrong" numberOfLines={1}>{item.category}{item.payee ? ` · ${item.payee}` : ''}</T><T v="caption" color={c.textMuted} numberOfLines={1}>{Fmt.date(item.date, true)}{item.siteId && data?.sites[item.siteId] ? ` · ${data.sites[item.siteId]}` : ''}{item.note ? ` · ${item.note}` : ''}</T></View>
            <T v="bodyStrong" color={c.danger}>{Fmt.money(item.amount)}</T>
          </Card>
        )} />
      <Fab label="Add expense" onPress={() => show()} />
      <ActionMenu visible={!!menu} onClose={() => setMenu(null)} title={menu ? `${menu.category} · ${Fmt.money(menu.amount)}` : undefined} actions={menu ? [{ label: 'Edit', icon: 'create' as const, onPress: () => show(menu) }, { label: 'Delete', icon: 'trash' as const, danger: true, onPress: async () => { if (await confirm('Delete this expense?', { danger: true, okLabel: 'Delete' })) { await Repo.deleteExpense(menu.id); bump(); toast('Expense deleted'); } } }] : []} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={edit ? 'Edit expense' : 'New expense'} tall footer={<Button block icon="checkmark" label="Save" onPress={save} />}>
        <Field label="Amount" value={f.amount} onChangeText={(v) => { setF({ ...f, amount: v }); setErr(''); }} keyboardType="decimal-pad" placeholder="0" icon="cash-outline" error={err || undefined} autoFocus />
        <T v="label" color={c.textMuted} style={{ marginBottom: 8 }}>Category</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>{EXPENSE_CATEGORIES.map((k) => <Chip key={k} label={k} selected={category === k} onPress={() => setCategory(k)} />)}</View>
        <Field label="Paid to (optional)" value={f.payee} onChangeText={(v) => setF({ ...f, payee: v })} placeholder="Driver, shop, mason…" />
        <SitePicker label="Charge to site (optional)" value={siteId} onChange={(id) => setSiteId(id)} />
        {!edit ? <><T v="label" color={c.textMuted} style={{ marginBottom: 8 }}>Date</T><View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg }}>{[[0, 'Today'], [1, 'Yesterday'], [2, '2 days ago']].map(([d, l]) => <Chip key={String(d)} label={String(l)} selected={daysAgo === d} onPress={() => setDaysAgo(Number(d))} />)}</View></> : null}
        <Field label="Note" value={f.note} onChangeText={(v) => setF({ ...f, note: v })} placeholder="Optional" />
      </Sheet>
    </View>
  );
}
