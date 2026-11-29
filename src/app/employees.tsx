import React from 'react';
import { FlatList, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../ctx/AppContext';
import { useTheme } from '../ctx/ThemeContext';
import { useData } from '../lib/hooks';
import { Repo } from '../db/repo';
import { ATTENDANCE, AttendanceStatus } from '../db/types';
import { todayStr } from '../lib/dates';
import { Fmt } from '../lib/format';
import { haptic } from '../lib/haptics';
import { space } from '../lib/theme';
import { Avatar, Badge, Button, Card, EmptyState, Fab, Header, IconButton, ListSkeleton, Pressy, T } from '../ui/kit';
import { ATTENDANCE_META } from '../ui/meta';
import { useCan } from '../license/LicenseGate';
import { LockedScreen } from '../ui/Locked';

export default function Employees() {
  const router = useRouter(); const { c } = useTheme(); const can = useCan();
  const { bump } = useApp();
  const today = todayStr();
  const { data, loading } = useData(async () => ({ list: await Repo.listEmployees(), marks: await Repo.attendanceOn(today) }), [today]);
  if (!can('employees.manage')) return <LockedScreen title="Staff" feature="Staff and attendance" />;
  const active = (data?.list ?? []).filter((e) => e.active);
  const mark = async (id: number, s: AttendanceStatus) => { haptic.tap(); await Repo.markAttendance(id, today, data?.marks[id]?.status === s ? null : s); bump(); };
  const markAll = async () => { for (const e of active) if (!data?.marks[e.id]) await Repo.markAttendance(e.id, today, 'present'); haptic.success(); bump(); };
  const payable = (data?.list ?? []).reduce((s, e) => s + Math.max(0, e.balance), 0);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Staff" subtitle={data ? `${active.length} active · ${Fmt.money(payable)} payable` : ' '} back right={<IconButton icon="add-circle-outline" tone="soft" label="Add staff" onPress={() => router.push('/employee/edit')} />} />
      <FlatList data={loading ? [] : data?.list ?? []} keyExtractor={(i) => String(i.id)} contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 120 }} ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListHeaderComponent={active.length ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: space.md }}><T v="heading">Today · {Fmt.date(Date.now(), true)}</T><Button size="sm" variant="soft" icon="checkmark-done" label="All present" onPress={markAll} /></View> : undefined}
        ListEmptyComponent={loading ? <ListSkeleton /> : <EmptyState icon="people-circle" title="No staff yet" message="Add masons, cutters and helpers to mark attendance and track wages and advances." action="Add staff" onAction={() => router.push('/employee/edit')} />}
        renderItem={({ item }) => (
          <Card pad="md" onPress={() => router.push({ pathname: '/employee/[id]', params: { id: String(item.id) } })} style={{ gap: space.sm, opacity: item.active ? 1 : 0.6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Avatar name={item.name} size={44} />
              <View style={{ flex: 1 }}><T v="bodyStrong" numberOfLines={1}>{item.name}</T><T v="caption" color={c.textMuted} numberOfLines={1}>{[item.role, `${Fmt.money(item.rate)} / ${item.payType === 'daily' ? 'day' : 'month'}`].filter(Boolean).join(' · ')}</T></View>
              <View style={{ alignItems: 'flex-end' }}>{item.active ? null : <Badge label="Inactive" />}<T v="bodyStrong" color={item.balance > 0 ? c.warning : c.textMuted}>{Fmt.money(item.balance)}</T><T v="caption" color={c.textFaint}>payable</T></View>
            </View>
            {item.active ? (
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                {ATTENDANCE.map((s) => { const on = data?.marks[item.id]?.status === s; const col = ATTENDANCE_META[s].color(c); return (
                  <Pressy key={s} onPress={() => mark(item.id, s)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${item.name} ${ATTENDANCE_META[s].label}`} style={{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? col : c.surfaceAlt, borderWidth: 1, borderColor: on ? col : c.border }}>
                    <T v="label" color={on ? '#fff' : c.textMuted}>{ATTENDANCE_META[s].label}</T>
                  </Pressy>); })}
              </View>
            ) : null}
          </Card>
        )} />
      <Fab label="Add staff" onPress={() => router.push('/employee/edit')} />
    </View>
  );
}
