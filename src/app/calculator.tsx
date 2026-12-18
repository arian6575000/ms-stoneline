// Calculator home: every calculation is saved automatically and listed here (newest first), so it can be opened again any time.
import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import { useTheme } from '../ctx/ThemeContext';
import { useApp } from '../ctx/AppContext';
import { Repo } from '../db/repo';
import { CalcHistory } from '../db/types';
import { Fmt } from '../lib/format';
import { useData } from '../lib/hooks';
import { space } from '../lib/theme';
import { parseCalc } from '../lib/tileCalc';
import { Card, EmptyState, Fab, Header, IconTile, ListSkeleton, T } from '../ui/kit';
import { CalculatorSheet } from '../ui/CalculatorSheet';
import { ActionMenu } from '../ui/Sheet';
import { useCan } from '../license/LicenseGate';
import { LockedScreen } from '../ui/Locked';

export default function Calculator() {
  const { c } = useTheme(); const can = useCan(); const { bump, confirm, toast } = useApp();
  const [open, setOpen] = useState(false); const [cur, setCur] = useState<CalcHistory | null>(null); const [menu, setMenu] = useState<CalcHistory | null>(null);
  const { data, loading } = useData(() => Repo.listCalcHistory(), []);
  if (!can('tools.calculator')) return <LockedScreen title="Calculator" feature="The tile calculator" />;
  const show = (h: CalcHistory | null) => { setCur(h); setOpen(true); };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Calculator" subtitle={data ? `${data.length} saved` : ' '} back />
      <FlatList data={loading ? [] : data ?? []} keyExtractor={(i) => String(i.id)} contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 120 }} ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListEmptyComponent={loading ? <ListSkeleton /> : <EmptyState icon="calculator" title="No calculations yet" message="Every calculation is saved here automatically, so you can open it again any time." action="New calculation" onAction={() => show(null)} />}
        renderItem={({ item }) => (
          <Card pad="md" onPress={() => show(item)} onLongPress={() => setMenu(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <IconTile icon="calculator" color={c.primary} />
            <View style={{ flex: 1 }}>
              <T v="bodyStrong" numberOfLines={1}>{item.title}</T>
              <T v="caption" color={c.textMuted} numberOfLines={1}>{item.summary}</T>
              <T v="caption" color={c.textFaint}>{Fmt.date(item.updatedAt, true)}</T>
            </View>
          </Card>
        )} />
      <Fab label="New calculation" onPress={() => show(null)} />
      <ActionMenu visible={!!menu} onClose={() => setMenu(null)} title={menu?.title} subtitle={menu?.summary}
        actions={menu ? [{ label: 'Open', icon: 'open-outline' as const, onPress: () => show(menu) }, { label: 'Delete', icon: 'trash' as const, danger: true, onPress: async () => { if (await confirm('Delete this saved calculation?', { danger: true, okLabel: 'Delete' })) { await Repo.deleteCalcHistory(menu.id); bump(); toast('Calculation deleted'); } } }] : []} />
      <CalculatorSheet visible={open} onClose={() => setOpen(false)} initial={cur ? parseCalc(cur.stateJson) : null} historyId={cur?.id ?? null} />
    </View>
  );
}
