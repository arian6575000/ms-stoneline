import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { AttendanceStatus } from '../../db/types';
import { ymd } from '../../lib/dates';
import { Fmt } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { space } from '../../lib/theme';
import { Avatar, Button, Card, EmptyState, Header, Hero, IconButton, Pressy, Screen, SectionHeader, Skeleton, T } from '../../ui/kit';
import { ActionMenu } from '../../ui/Sheet';
import { PaymentSheet } from '../../ui/parts';
import { SitePicker } from '../../ui/pickers';
import { ATTENDANCE_META } from '../../ui/meta';

const NEXT: Record<string, AttendanceStatus | null> = { none: 'present', present: 'half', half: 'absent', absent: null };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function EmployeeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eid = Number(id);
  const router = useRouter(); const { c } = useTheme();
  const { toast, bump, confirm } = useApp();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [kind, setKind] = useState<null | 'salary' | 'advance' | 'earning'>(null); const [menu, setMenu] = useState(false); const [site, setSite] = useState<number | null>(null);
  const key = `${ym.y}-${String(ym.m + 1).padStart(2, '0')}`;
  const { data, loading } = useData(async () => ({ e: await Repo.getEmployee(eid), att: await Repo.attendanceFor(eid, key), pays: await Repo.employeePayments(eid) }), [eid, key]);
  const e = data?.e;
  if (!loading && !e) return <View style={{ flex: 1, backgroundColor: c.bg }}><Header title="Staff" back /><EmptyState icon="person" title="Not found" message="This staff member may have been deleted." /></View>;
  const att = new Map((data?.att ?? []).map((a) => [a.date, a.status]));
  const first = new Date(ym.y, ym.m, 1).getDay(); const days = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const count = (s: AttendanceStatus) => [...att.values()].filter((x) => x === s).length;
  const tap = async (d: number) => { const date = ymd(new Date(ym.y, ym.m, d)); const nx = NEXT[att.get(date) ?? 'none']; haptic.tap(); await Repo.markAttendance(eid, date, nx, nx ? site : null); bump(); };
  const move = (n: number) => { const d = new Date(ym.y, ym.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }); };
  const titles = { salary: 'Pay salary / wages', advance: 'Give advance', earning: 'Add earning (bonus, overtime, salary accrual)' } as const;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={e?.name ?? ' '} large={false} back right={<IconButton icon="ellipsis-horizontal" tone="soft" label="More actions" onPress={() => setMenu(true)} />} />
      <Screen>
        {loading || !e ? <Skeleton h={170} r={28} /> : (
          <>
            <Hero>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}><Avatar name={e.name} size={52} color="#FFFFFF" /><View style={{ flex: 1 }}><T v="title" color="#fff" numberOfLines={1}>{e.name}</T><T v="label" color="rgba(255,255,255,0.85)">{[e.role, `${Fmt.money(e.rate)} / ${e.payType === 'daily' ? 'day' : 'month'}`].filter(Boolean).join(' · ')}</T></View></View>
              <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
                {[['Earned', e.earned], ['Paid', e.paid], ['Payable', e.balance]].map(([k, v]) => <View key={String(k)} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 14, padding: 10 }}><T v="bodyStrong" color="#fff" numberOfLines={1}>{Fmt.compact(Number(v))}</T><T v="caption" color="rgba(255,255,255,0.8)">{String(k)}</T></View>)}
              </View>
            </Hero>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
              <Button size="sm" icon="cash" label="Pay" onPress={() => setKind('salary')} style={{ flex: 1 }} />
              <Button size="sm" variant="soft" icon="arrow-redo" label="Advance" onPress={() => setKind('advance')} style={{ flex: 1 }} />
              <Button size="sm" variant="soft" icon="add" label="Earning" onPress={() => setKind('earning')} style={{ flex: 1 }} />
            </View>

            <SectionHeader title="Attendance" />
            <Card pad="md" style={{ gap: space.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <IconButton icon="chevron-back" label="Previous month" onPress={() => move(-1)} /><T v="heading">{MONTHS[ym.m]} {ym.y}</T><IconButton icon="chevron-forward" label="Next month" onPress={() => move(1)} />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <View key={i} style={{ width: '14.28%', alignItems: 'center', paddingBottom: 6 }}><T v="caption" color={c.textFaint}>{d}</T></View>)}
                {cells.map((d, i) => {
                  const st = d ? att.get(ymd(new Date(ym.y, ym.m, d))) : undefined; const col = st ? ATTENDANCE_META[st].color(c) : null;
                  return <View key={i} style={{ width: '14.28%', alignItems: 'center', paddingVertical: 3 }}>{d ? (
                    <Pressy onPress={() => tap(d)} haptics="none" accessibilityLabel={`${d} ${MONTHS[ym.m]} ${st ? ATTENDANCE_META[st].label : 'not marked'}`} style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: col ?? c.surfaceAlt }}>
                      <T v="label" color={col ? '#fff' : c.textMuted}>{d}</T></Pressy>) : null}</View>;
                })}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>{(['present', 'half', 'absent'] as const).map((s) => <View key={s} style={{ alignItems: 'center' }}><T v="heading" color={ATTENDANCE_META[s].color(c)}>{count(s)}</T><T v="caption" color={c.textMuted}>{ATTENDANCE_META[s].label}</T></View>)}</View>
              <T v="caption" color={c.textFaint}>Tap a day to cycle: present → half day → absent → clear.</T>
              <SitePicker label="Working at site (for job costing)" value={site} onChange={(i) => setSite(i)} />
            </Card>

            <SectionHeader title="Payments & earnings" />
            {data!.pays.length === 0 ? <T v="body" color={c.textMuted}>Nothing recorded yet.</T> : (
              <Card pad="md" style={{ gap: space.md }}>
                {data!.pays.map((p) => (
                  <Pressy key={p.id} haptics="none" scale={0.99} onLongPress={async () => { if (await confirm('Delete this entry?', { danger: true, okLabel: 'Delete' })) { await Repo.deleteEmployeePayment(p.id); bump(); } }} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                    <View style={{ flex: 1 }}><T v="body">{p.kind === 'salary' ? 'Salary / wages paid' : p.kind === 'advance' ? 'Advance given' : 'Earning added'}{p.note ? ` · ${p.note}` : ''}</T><T v="caption" color={c.textFaint}>{Fmt.dateTime(p.date)}</T></View>
                    <T v="bodyStrong" color={p.kind === 'earning' ? c.success : c.text}>{p.kind === 'earning' ? '+ ' : '− '}{Fmt.money(p.amount)}</T>
                  </Pressy>
                ))}
                <T v="caption" color={c.textFaint}>Long-press an entry to delete it.</T>
              </Card>
            )}
          </>
        )}
      </Screen>
      <PaymentSheet visible={kind != null} onClose={() => setKind(null)} title={kind ? titles[kind] : ''} suggested={kind === 'salary' && e && e.balance > 0 ? e.balance : 0} saveLabel="Save" onSave={async (a, _m, n) => { await Repo.addEmployeePayment(eid, kind!, a, n); bump(); toast('Saved', 'success'); }} />
      <ActionMenu visible={menu} onClose={() => setMenu(false)} title={e?.name} actions={[
        { label: 'Edit', icon: 'create' as const, onPress: () => router.push({ pathname: '/employee/edit', params: { id: String(eid) } }) },
        { label: 'Delete', icon: 'trash' as const, danger: true, onPress: async () => { if (await confirm(`Delete ${e?.name}? Attendance and payments are removed too.`, { danger: true, okLabel: 'Delete' })) { await Repo.deleteEmployee(eid); bump(); toast('Staff deleted'); router.back(); } } },
      ]} />
    </View>
  );
}
