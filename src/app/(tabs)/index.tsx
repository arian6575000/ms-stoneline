import React from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { dashboardStats, monthly } from '../../lib/analytics';
import { Fmt } from '../../lib/format';
import { radius, space, TAB_SPACE } from '../../lib/theme';
import { AnimatedNumber, Card, Credit, EmptyState, FadeIn, Header, Hero, IconButton, IconName, Pressy, Screen, SectionHeader, Skeleton, T } from '../../ui/kit';
import { Sparkline } from '../../ui/charts';
import { BillCard, SiteCard, StatTile } from '../../ui/parts';
import { useCan } from '../../license/LicenseGate';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export default function Dashboard() {
  const router = useRouter();
  const { c } = useTheme();
  const { settings } = useApp();
  const can = useCan();
  const { data, loading, reload } = useData(async () => {
    const [rows, sites, bills, low, counts] = await Promise.all([
      Repo.analyticsRows(), Repo.listSites({ status: 'active' }), Repo.listBills({ limit: 4 }), Repo.lowStockProducts(3),
      Promise.all([Repo.listCustomers(), Repo.listProducts()]),
    ]);
    return { rows, sites, bills, low, customers: counts[0].length, products: counts[1].length };
  });
  const [refreshing, setRefreshing] = React.useState(false);
  const refresh = async () => { setRefreshing(true); await reload(); setRefreshing(false); };
  const stats = data ? dashboardStats(data.rows) : null;
  const trend = data ? monthly(data.rows, 6, (p) => p.sales).map((m) => m.value) : [];
  const empty = !!data && data.customers === 0 && data.products === 0 && data.rows.bills.length === 0;
  const name = settings.ownerName.split(' ')[0];

  const quick: { icon: IconName; label: string; go: () => void; color: string }[] = [
    { icon: 'receipt', label: 'New bill', go: () => router.push({ pathname: '/doc/edit', params: { kind: 'bill' } }), color: c.primary },
    ...(can('quotations.manage') ? [{ icon: 'document-text' as IconName, label: 'Quotation', go: () => router.push({ pathname: '/doc/edit', params: { kind: 'quote' } }), color: c.accent }] : []),
    ...(can('sites.tracker') ? [{ icon: 'home' as IconName, label: 'Site', go: () => router.push('/site/edit'), color: c.secondary }] : []),
    { icon: 'wallet', label: 'Expense', go: () => router.push('/expenses'), color: c.warning },
    ...(can('tools.calculator') ? [{ icon: 'calculator' as IconName, label: 'Calculator', go: () => router.push('/calculator'), color: c.success }] : []),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={`${greeting()}${name ? ',' : ''}${name ? '\n' + name : ''}`} subtitle={settings.businessName} right={<IconButton icon="settings-outline" tone="soft" label="Settings" onPress={() => router.push('/settings')} />} />
      <Screen contentStyle={{ paddingBottom: TAB_SPACE + 24 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} progressBackgroundColor={c.surface} />}>
        {loading || !stats ? (
          <View style={{ gap: space.lg }}><Skeleton h={190} r={radius.xl} /><View style={{ flexDirection: 'row', gap: space.md }}><Skeleton h={96} r={radius.lg} w="31%" /><Skeleton h={96} r={radius.lg} w="31%" /><Skeleton h={96} r={radius.lg} w="31%" /></View><Skeleton h={120} r={radius.lg} /></View>
        ) : empty ? (
          <FadeIn>
            <Hero><T v="overline" color="rgba(255,255,255,0.8)">Welcome</T><T v="title" color="#FFFFFF" style={{ marginTop: 6 }}>Let’s set up your stone business</T><T v="body" color="rgba(255,255,255,0.85)" style={{ marginTop: 6 }}>Add your material and customers, then create your first bill. Coming from the old StoneLine web app? Import its backup from More → Backup.</T></Hero>
            <EmptyState icon="cube" title="Nothing here yet" message="Start with your stock list so billing is one tap away." action="Add first item" onAction={() => router.push('/product/edit')} />
          </FadeIn>
        ) : (
          <>
            <FadeIn>
              <Hero>
                <T v="overline" color="rgba(255,255,255,0.78)">Sales this month</T>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 4 }}>
                  <AnimatedNumber value={stats.monthSales} format={Fmt.money} v="display" color="#FFFFFF" />
                  <Sparkline values={trend} color="#FFFFFF" width={96} height={40} />
                </View>
                <T v="label" color="rgba(255,255,255,0.85)" style={{ marginTop: 2 }}>Today {Fmt.money(stats.todaySales)} · {stats.monthBills} bill{stats.monthBills === 1 ? '' : 's'} this month</T>
                <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
                  <HeroStat label="Collected" value={Fmt.compact(stats.monthCollected)} />
                  <HeroStat label="Expenses" value={Fmt.compact(stats.monthExpenses)} />
                  <HeroStat label="Profit" value={Fmt.compact(stats.monthProfit)} />
                </View>
              </Hero>
            </FadeIn>

            <FadeIn index={1}>
              <SectionHeader title="Money" action={can('reports.view') ? 'Reports' : undefined} onAction={() => router.push('/reports')} />
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <StatTile icon="arrow-down-circle" label="To receive" value={Fmt.compact(stats.receivables)} tone={stats.receivables ? c.warning : c.textFaint} onPress={() => router.push('/receivables')} />
                <StatTile icon="alert-circle" label="Overdue" value={Fmt.compact(stats.overdueAmount)} tone={stats.overdueAmount ? c.danger : c.textFaint} sub={stats.overdueCount ? `${stats.overdueCount} bill${stats.overdueCount === 1 ? '' : 's'}` : undefined} onPress={() => router.push('/receivables')} />
                <StatTile icon="arrow-up-circle" label="To pay" value={Fmt.compact(stats.payables)} tone={stats.payables ? c.secondary : c.textFaint} onPress={() => (can('purchases.manage') ? router.push('/suppliers') : undefined)} />
              </View>
            </FadeIn>

            <FadeIn index={2}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.lg, paddingVertical: space.xl }}>
                {quick.map((q) => (
                  <Pressy key={q.label} onPress={q.go} haptics="light" accessibilityLabel={q.label} style={{ alignItems: 'center', gap: 8, width: 68 }}>
                    <View style={{ width: 56, height: 56, borderRadius: 20, backgroundColor: q.color + '1F', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={q.icon} size={26} color={q.color} /></View>
                    <T v="caption" color={c.textMuted} numberOfLines={1}>{q.label}</T>
                  </Pressy>
                ))}
              </ScrollView>
            </FadeIn>

            {data!.low.length || stats.lowStockCount ? (
              <FadeIn index={3}>
                <Card onPress={() => router.push({ pathname: '/stock', params: { low: '1' } })} pad="md" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.warningSoft }}>
                  <Ionicons name="warning" size={24} color={c.onWarningSoft} />
                  <View style={{ flex: 1 }}><T v="bodyStrong" color={c.onWarningSoft}>{stats.lowStockCount} item{stats.lowStockCount === 1 ? '' : 's'} running low</T><T v="caption" color={c.onWarningSoft} numberOfLines={1}>{data!.low.map((p) => p.name).join(', ')}</T></View>
                  <Ionicons name="chevron-forward" size={18} color={c.onWarningSoft} />
                </Card>
              </FadeIn>
            ) : null}

            {can('sites.tracker') && data!.sites.length ? (
              <FadeIn index={4}>
                <SectionHeader title="Active sites" action="All sites" onAction={() => router.push('/sites')} />
                <View style={{ gap: space.sm }}>{data!.sites.slice(0, 3).map((s) => <SiteCard key={s.id} s={s} onPress={() => router.push({ pathname: '/site/[id]', params: { id: String(s.id) } })} />)}</View>
              </FadeIn>
            ) : null}

            {data!.bills.length ? (
              <FadeIn index={5}>
                <SectionHeader title="Recent bills" action="See all" onAction={() => router.push('/sales')} />
                <View style={{ gap: space.sm }}>{data!.bills.map((b) => <BillCard key={b.id} bill={b} onPress={() => router.push({ pathname: '/bill/[id]', params: { id: String(b.id) } })} />)}</View>
              </FadeIn>
            ) : null}
          </>
        )}
        <Credit style={{ marginTop: space.xxl }} />
      </Screen>
    </View>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12 }}>
      <T v="bodyStrong" color="#FFFFFF" numberOfLines={1}>{value}</T>
      <T v="caption" color="rgba(255,255,255,0.8)" numberOfLines={1}>{label}</T>
    </View>
  );
}
