import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Contacts from 'expo-contacts';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { Repo } from '../../db/repo';
import { Button, Field, Header, Screen } from '../../ui/kit';
import { space } from '../../lib/theme';

export default function CustomerEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = id ? Number(id) : null;
  const router = useRouter(); const { c } = useTheme(); const insets = useSafeAreaInsets();
  const { toast, bump, confirm } = useApp();
  const [f, setF] = useState({ name: '', phone: '', city: '', address: '', notes: '' });
  const [err, setErr] = useState<{ name?: string }>({}); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => { setF((p) => ({ ...p, [k]: v })); setErr({}); };
  useEffect(() => { if (editing) Repo.getCustomer(editing).then((cu) => { if (cu) setF({ name: cu.name, phone: cu.phone, city: cu.city, address: cu.address, notes: cu.notes }); }); }, [editing]);

  const pickContact = async () => {
    try {
      const p = await Contacts.requestPermissionsAsync();
      if (!p.granted) { toast('Contacts permission was not granted', 'error'); return; }
      const picked = await Contacts.presentContactPickerAsync(); if (!picked) return;
      setF((x) => ({ ...x, name: picked.name || [picked.firstName, picked.lastName].filter(Boolean).join(' ') || x.name, phone: picked.phoneNumbers?.[0]?.number || x.phone }));
    } catch { toast('Could not open contacts', 'error'); }
  };
  const save = async () => {
    if (!f.name.trim()) { setErr({ name: 'Name is required' }); return; }
    if (!editing && f.phone.trim() && (await Repo.existingPhones()).has(f.phone.replace(/\D/g, '')) && !(await confirm('A customer with this phone number already exists. Save anyway?', { title: 'Possible duplicate', okLabel: 'Save anyway' }))) return;
    setBusy(true);
    try {
      const newId = await Repo.saveCustomer({ id: editing ?? undefined, ...f });
      bump(); toast(editing ? 'Customer updated' : 'Customer added', 'success');
      if (editing || router.canGoBack()) router.back(); else router.replace({ pathname: '/customer/[id]', params: { id: String(newId) } });
    } finally { setBusy(false); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={editing ? 'Edit customer' : 'New customer'} back large={false} modal right={!editing ? <Button size="sm" variant="soft" icon="person-circle" label="Contacts" onPress={pickContact} /> : undefined} />
      <Screen stickyFooter={<View style={{ padding: space.lg, paddingBottom: insets.bottom + space.md, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}><Button block icon="checkmark" label={editing ? 'Save changes' : 'Add customer'} onPress={save} loading={busy} /></View>} bottomInset={false} contentStyle={{ paddingBottom: space.xl }}>
        <Field label="Full name *" value={f.name} onChangeText={set('name')} placeholder="e.g. Ali Raza" icon="person-outline" autoCapitalize="words" error={err.name} autoFocus={!editing} />
        <Field label="Phone" value={f.phone} onChangeText={set('phone')} placeholder="0300 1234567" icon="call-outline" keyboardType="phone-pad" />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Field style={{ flex: 1 }} label="City" value={f.city} onChangeText={set('city')} placeholder="Karachi" autoCapitalize="words" />
          <Field style={{ flex: 1.4 }} label="Address" value={f.address} onChangeText={set('address')} placeholder="Street, area" />
        </View>
        <Field label="Notes" value={f.notes} onChangeText={set('notes')} multiline placeholder="Preferences, references, anything useful…" />
      </Screen>
    </View>
  );
}
