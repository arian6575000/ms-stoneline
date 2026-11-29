import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { Repo } from '../../db/repo';
import { EMPLOYEE_PAY_TYPES, EmployeePayType } from '../../db/types';
import { Button, Field, Header, Screen, Segmented, T, ToggleRow } from '../../ui/kit';
import { space } from '../../lib/theme';

export default function EmployeeEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = id ? Number(id) : null;
  const router = useRouter(); const { c } = useTheme(); const insets = useSafeAreaInsets(); const { toast, bump } = useApp();
  const [f, setF] = useState({ name: '', phone: '', role: '', rate: '' }); const [payType, setPayType] = useState<EmployeePayType>('daily'); const [active, setActive] = useState(true); const [err, setErr] = useState<{ name?: string; rate?: string }>({});
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setErr({}); };
  useEffect(() => { if (editing) Repo.getEmployee(editing).then((e) => { if (e) { setF({ name: e.name, phone: e.phone, role: e.role, rate: String(e.rate || '') }); setPayType(e.payType); setActive(e.active); } }); }, [editing]);
  const save = async () => {
    const rate = Number(f.rate.replace(/[^\d.]/g, ''));
    const e: typeof err = {}; if (!f.name.trim()) e.name = 'Name is required'; if (!(rate > 0)) e.rate = 'Enter the wage';
    setErr(e); if (e.name || e.rate) return;
    const eid = await Repo.saveEmployee({ id: editing ?? undefined, name: f.name, phone: f.phone, role: f.role, payType, rate, active });
    bump(); toast(editing ? 'Staff updated' : 'Staff added', 'success');
    if (editing) router.back(); else router.replace({ pathname: '/employee/[id]', params: { id: String(eid) } });
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={editing ? 'Edit staff' : 'New staff'} back large={false} modal />
      <Screen stickyFooter={<View style={{ padding: space.lg, paddingBottom: insets.bottom + space.md, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}><Button block icon="checkmark" label={editing ? 'Save changes' : 'Add staff'} onPress={save} /></View>} bottomInset={false} contentStyle={{ paddingBottom: space.xl }}>
        <Field label="Name *" value={f.name} onChangeText={set('name')} placeholder="e.g. Usman Mistri" icon="person-outline" autoCapitalize="words" error={err.name} autoFocus={!editing} />
        <Field label="Role" value={f.role} onChangeText={set('role')} placeholder="Mason, cutter, polisher, driver…" />
        <Field label="Phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" icon="call-outline" />
        <T v="label" color={c.textMuted} style={{ marginBottom: 8 }}>Paid</T>
        <View style={{ marginBottom: space.lg }}><Segmented<EmployeePayType> value={payType} onChange={setPayType} options={EMPLOYEE_PAY_TYPES.map((k) => ({ key: k, label: k === 'daily' ? 'Daily wage' : 'Monthly salary' }))} /></View>
        <Field label={payType === 'daily' ? 'Wage per day *' : 'Salary per month *'} value={f.rate} onChangeText={set('rate')} keyboardType="decimal-pad" placeholder="0" icon="cash-outline" error={err.rate} />
        <ToggleRow label="Currently working" hint="Inactive staff are hidden from daily attendance" value={active} onChange={setActive} />
      </Screen>
    </View>
  );
}
