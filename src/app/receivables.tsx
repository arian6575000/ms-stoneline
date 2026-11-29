import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../ctx/AppContext';
import { useTheme } from '../ctx/ThemeContext';
import { useData } from '../lib/hooks';
import { Repo } from '../db/repo';
import { aging } from '../lib/analytics';
import { whatsapp } from '../lib/contact';
import { Fmt } from '../lib/format';
import { space } from '../lib/theme';
import { Avatar, Card, EmptyState, Header, Hero, IconButton, Pressy, Screen, SectionHeader, Skeleton, T } from '../ui/kit';
import { HBars } from '../ui/charts';
import { BillCard } from '../ui/parts';

export default function Receivables() {
  const router = useRouter(); const { c } = useTheme(); const { settings } = useApp();
  const { data, loading } = useData(async () => {
    const [rows, owing, overdue] = await Promise.all([Repo.analyticsRows(), Repo.listCustomers({ owingOnly: true }), Repo.listBills({ status: 'overdue' })]);
    return { buckets: aging(rows.bills), owing: owing.sort((a, b) => b.balance - a.balance), overdue };
  });
  const total = data?.owing.reduce((s, x) => s + x.balance, 0) ?? 0;
  const colors = [c.success, c.warning, c.secondary, c.danger];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Receivables" subtitle="Money your customers still owe" back />
      <Screen>
        {loading || !data ? <Skeleton h={160} r={28} /> : (
          <>
            <Hero><T v="overline" color="rgba(255,255,255,0.8)">Total to receive</T><T v="display" color="#fff" style={{ marginTop: 4 }}>{Fmt.money(total)}</T><T v="label" color="rgba(255,255,255,0.85)">{data.owing.length} customer{data.owing.length === 1 ? '' : 's'} · {data.overdue.length} overdue bill{data.overdue.length === 1 ? '' : 's'}</T></Hero>
            <SectionHeader title="By age" />
            <Card><HBars format={Fmt.money} rows={data.buckets.map((b, i) => ({ key: b.key, label: b.label, value: b.value, color: colors[i], sub: b.count ? `${b.count} bill${b.count === 1 ? '' : 's'}` : undefined }))} /></Card>
            <SectionHeader title="Who owes you" />
            {data.owing.length === 0 ? <EmptyState icon="checkmark-circle" title="All settled" message="No customer owes you anything right now." /> : (
              <View style={{ gap: space.sm }}>
                {data.owing.map((cu) => (
                  <Card key={cu.id} pad="md" onPress={() => router.push({ pathname: '/customer/[id]', params: { id: String(cu.id) } })} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                    <Avatar name={cu.name} size={44} />
                    <View style={{ flex: 1 }}><T v="bodyStrong" numberOfLines={1}>{cu.name}</T><T v="caption" color={c.textMuted}>{cu.phone || cu.city || 'No phone'}</T></View>
                    <T v="bodyStrong" color={c.danger}>{Fmt.money(cu.balance)}</T>
                    {cu.phone ? <IconButton icon="logo-whatsapp" tone="soft" label={`Remind ${cu.name}`} size={20} onPress={() => whatsapp(cu.phone, settings.countryCode, `Assalam o Alaikum ${cu.name}, a friendly reminder: ${Fmt.money(cu.balance)} is pending with ${settings.businessName}. Please arrange payment. Thank you.`)} /> : null}
                  </Card>
                ))}
              </View>
            )}
            {data.overdue.length ? <><SectionHeader title="Overdue bills" /><View style={{ gap: space.sm }}>{data.overdue.map((b) => <BillCard key={b.id} bill={b} onPress={() => router.push({ pathname: '/bill/[id]', params: { id: String(b.id) } })} />)}</View></> : null}
          </>
        )}
      </Screen>
    </View>
  );
}
