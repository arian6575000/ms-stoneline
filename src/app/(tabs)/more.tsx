import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { Card, Credit, Header, Row, Screen, T } from '../../ui/kit';
import { Logo } from '../../ui/Logo';
import { APP_NAME, APP_TAGLINE } from '../../lib/brand';
import { space, TAB_SPACE } from '../../lib/theme';
import { useCan } from '../../license/LicenseGate';

export default function More() {
  const router = useRouter();
  const { c } = useTheme();
  const { settings } = useApp();
  const can = useCan();
  const go = (p: string) => () => router.push(p as any);
  const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <View style={{ marginBottom: space.lg }}><T v="overline" color={c.textMuted} style={{ marginBottom: space.sm, marginLeft: 4 }}>{title}</T><Card pad={0}>{children}</Card></View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="More" subtitle={settings.businessName} />
      <Screen contentStyle={{ paddingBottom: TAB_SPACE + space.xl }}>
        {can('sites.tracker') ? <Group title="Jobs"><Row icon="home" iconColor={c.primary} title="Sites" subtitle="Stages, photos and job profit" onPress={go('/sites')} chevron last /></Group> : null}
        <Group title="Money">
          <Row icon="arrow-down-circle" iconColor={c.warning} title="Receivables" subtitle="Who owes you, and how late" onPress={go('/receivables')} chevron />
          <Row icon="wallet" iconColor={c.danger} title="Expenses" subtitle="Daily costs, linked to sites" onPress={go('/expenses')} chevron last={!can('reports.view')} />
          {can('reports.view') ? <Row icon="stats-chart" iconColor={c.accent} title="Reports" subtitle="Sales, profit, aging and stock value" onPress={go('/reports')} chevron last /> : null}
        </Group>
        {can('purchases.manage') || can('employees.manage') ? (
          <Group title="Operations">
            {can('purchases.manage') ? <Row icon="storefront" iconColor={c.secondary} title="Suppliers & purchases" subtitle="Buy stock, track what you owe" onPress={go('/suppliers')} chevron last={!can('employees.manage')} /> : null}
            {can('employees.manage') ? <Row icon="people-circle" iconColor={c.success} title="Staff & attendance" subtitle="Daily attendance, wages and advances" onPress={go('/employees')} chevron last /> : null}
          </Group>
        ) : null}
        {can('tools.calculator') ? <Group title="Tools"><Row icon="calculator" iconColor={c.primary} title="Tile & marble calculator" subtitle="Area, wastage, tiles and boxes" onPress={go('/calculator')} chevron last /></Group> : null}
        <Group title="Data">
          <Row icon="swap-vertical" iconColor={c.success} title="Import & export" subtitle="CSV files and phone contacts" onPress={go('/import-export')} chevron />
          <Row icon="cloud-upload" iconColor={c.warning} title="Backup & restore" subtitle="Encrypted backups · import old StoneLine app" onPress={go('/backup')} chevron last />
        </Group>
        <Group title="App"><Row icon="settings" iconColor={c.textMuted} title="Settings" subtitle="Appearance, security, business, invoices" onPress={go('/settings')} chevron last /></Group>
        <View style={{ alignItems: 'center', gap: 6, marginTop: space.md }}><Logo size={44} /><T v="bodyStrong">{APP_NAME}</T><T v="caption" color={c.textMuted}>{APP_TAGLINE}</T><Credit /></View>
      </Screen>
    </View>
  );
}
