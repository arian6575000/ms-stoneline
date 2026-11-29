import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../ctx/ThemeContext';
import { useData } from '../lib/hooks';
import { Repo } from '../db/repo';
import { expensesByCategory, monthly, periodSummary, startOfMonth, topCustomers, dashboardStats } from '../lib/analytics';
import { Fmt } from '../lib/format';
import { space } from '../lib/theme';
import { Card, Header, Hero, Screen, SectionHeader, Segmented, Skeleton, T } from '../ui/kit';
import { BarChart, DonutChart, HBars } from '../ui/charts';
import { useCan } from '../license/LicenseGate';
import { LockedScreen } from '../ui/Locked';

type R = 'month' | 'last' | '3m' | 'year';
const range = (r: R): [number, number] => {
  const now = Date.now(); const m = startOfMonth(now); const d = new Date(m);
  if (r === 'month') { d.setMonth(d.getMonth() + 1); return [m, d.getTime()]; }
  if (r === 'last') { d.setMonth(d.getMonth() - 1); return [d.getTime(), m]; }
  if (r === '3m') { d.setMonth(d.getMonth() - 2); const e = new Date(m); e.setMonth(e.getMonth() + 1); return [d.getTime(), e.getTime()]; }
  return [new Date(new Date(now).getFullYear(), 0, 1).getTime(), new Date(new Date(now).getFullYear() + 1, 0, 1).getTime()];
};

export default function Reports() {
  const { c } = useTheme(); const can = useCan();
  const [r, setR] = useState<R>('month');
  const { data, loading } = useData(async () => ({ rows: await Repo.analyticsRows(), names: Object.fromEntries(Object.entries(await Repo.customerMap()).map(([k, v]) => [k, v.name])) as Record<number, string> }));
  if (!can('reports.view')) return <LockedScreen title="Reports" feature="Reports and analytics" />;
  const [from, to] = range(r);
  const p = data ? periodSummary(data.rows, from, to) : null;
  const s = data ? dashboardStats(data.rows) : null;
  const cats = data ? expensesByCategory(data.rows, from, to) : [];
  const palette = [c.primary, c.secondary, c.accent, c.warning, c.success, c.danger, c.textFaint];
  const top = data ? topCustomers(data.rows, data.names, from, to) : [];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Reports" subtitle="How the business is doing" back />
      <Screen>
        <Segmented<R> value={r} onChange={setR} options={[{ key: 'month', label: 'This month' }, { key: 'last', label: 'Last month' }, { key: '3m', label: '3 months' }, { key: 'year', label: 'This year' }]} />
        {loading || !data || !p || !s ? <View style={{ marginTop: space.lg, gap: space.lg }}><Skeleton h={160} r={28} /><Skeleton h={200} r={20} /></View> : (
          <>
            <View style={{ marginTop: space.lg }}>
              <Hero>
                <T v="overline" color="rgba(255,255,255,0.8)">Net profit</T>
                <T v="display" color="#fff" style={{ marginTop: 4 }}>{Fmt.money(p.netProfit)}</T>
                <T v="label" color="rgba(255,255,255,0.85)">{p.billCount} bill{p.billCount === 1 ? '' : 's'} · sales {Fmt.money(p.sales)}</T>
              </Hero>
            </View>
            <SectionHeader title="Profit breakdown" />
            <Card pad="md" style={{ gap: space.sm }}>
              <L k="Sales (incl. tax)" v={Fmt.money(p.sales)} /><L k="Tax collected" v={`− ${Fmt.money(p.tax)}`} muted /><L k="Cost of material sold" v={`− ${Fmt.money(p.cost)}`} muted />
              <View style={{ height: 1, backgroundColor: c.border }} /><L k="Gross profit" v={Fmt.money(p.grossProfit)} strong />
              <L k="Expenses" v={`− ${Fmt.money(p.expenses)}`} muted /><L k="Wages & advances paid" v={`− ${Fmt.money(p.wages)}`} muted />
              <View style={{ height: 1, backgroundColor: c.border }} /><L k="Net profit" v={Fmt.money(p.netProfit)} strong color={p.netProfit >= 0 ? c.success : c.danger} />
              <T v="caption" color={c.textFaint}>Collected in this period: {Fmt.money(p.collected)}</T>
            </Card>

            <SectionHeader title="Sales, last 6 months" />
            <Card><BarChart data={monthly(data.rows, 6, (x) => x.sales)} format={Fmt.compact} summary="Monthly sales for the last six months" /></Card>
            <SectionHeader title="Profit, last 6 months" />
            <Card><BarChart data={monthly(data.rows, 6, (x) => x.netProfit)} format={Fmt.compact} color={c.success} summary="Monthly net profit for the last six months" /></Card>

            {cats.length ? (<><SectionHeader title="Where the money went" /><Card style={{ gap: space.lg }}>
              <View style={{ alignItems: 'center' }}><DonutChart segments={cats.map((x, i) => ({ key: x.label, label: x.label, value: x.value, color: palette[i % palette.length] }))} centerValue={Fmt.compact(cats.reduce((a, x) => a + x.value, 0))} centerLabel="spent" /></View>
              <HBars format={Fmt.money} rows={cats.map((x, i) => ({ key: x.label, label: x.label, value: x.value, color: palette[i % palette.length] }))} /></Card></>) : null}

            {top.length ? (<><SectionHeader title="Top customers" /><Card><HBars format={Fmt.money} rows={top.map((x) => ({ key: String(x.id), label: x.name, value: x.value, color: c.primary }))} /></Card></>) : null}

            <SectionHeader title="Right now" />
            <Card pad="md" style={{ gap: space.sm }}>
              <L k="To receive" v={Fmt.money(s.receivables)} /><L k="Overdue" v={Fmt.money(s.overdueAmount)} color={s.overdueAmount ? c.danger : undefined} /><L k="To pay suppliers" v={Fmt.money(s.payables)} />
              <L k="Stock value (at cost)" v={Fmt.money(s.stockValue)} /><L k="Low-stock items" v={String(s.lowStockCount)} color={s.lowStockCount ? c.warning : undefined} /><L k="Open sites" v={String(s.openSites)} />
            </Card>
          </>
        )}
      </Screen>
    </View>
  );
}
function L({ k, v, strong, muted, color }: { k: string; v: string; strong?: boolean; muted?: boolean; color?: string }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v={strong ? 'bodyStrong' : 'body'} color={muted ? c.textMuted : undefined}>{k}</T><T v={strong ? 'heading' : 'body'} color={color ?? (muted ? c.textMuted : undefined)}>{v}</T></View>;
}
