import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { Repo } from '../../db/repo';
import { Button, Field, Header, Screen } from '../../ui/kit';
import { space } from '../../lib/theme';

export default function SupplierEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = id ? Number(id) : null;
  const router = useRouter(); const { c } = useTheme(); const insets = useSafeAreaInsets(); const { toast, bump } = useApp();
  const [f, setF] = useState({ name: '', phone: '', city: '', address: '', notes: '' }); const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setErr(''); };
  useEffect(() => { if (editing) Repo.getSupplier(editing).then((s) => { if (s) setF({ name: s.name, phone: s.phone, city: s.city, address: s.address, notes: s.notes }); }); }, [editing]);
  const save = async () => {
    if (!f.name.trim()) { setErr('Name is required'); return; }
    const sid = await Repo.saveSupplier({ id: editing ?? undefined, ...f }); bump(); toast(editing ? 'Supplier updated' : 'Supplier added', 'success');
    if (editing) router.back(); else router.replace({ pathname: '/supplier/[id]', params: { id: String(sid) } });
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={editing ? 'Edit supplier' : 'New supplier'} back large={false} modal />
      <Screen stickyFooter={<View style={{ padding: space.lg, paddingBottom: insets.bottom + space.md, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}><Button block icon="checkmark" label={editing ? 'Save changes' : 'Add supplier'} onPress={save} /></View>} bottomInset={false} contentStyle={{ paddingBottom: space.xl }}>
        <Field label="Supplier name *" value={f.name} onChangeText={set('name')} placeholder="e.g. Master Tiles" icon="storefront-outline" autoCapitalize="words" error={err || undefined} autoFocus={!editing} />
        <Field label="Phone" value={f.phone} onChangeText={set('phone')} placeholder="0300 1234567" icon="call-outline" keyboardType="phone-pad" />
        <View style={{ flexDirection: 'row', gap: space.md }}><Field style={{ flex: 1 }} label="City" value={f.city} onChangeText={set('city')} autoCapitalize="words" /><Field style={{ flex: 1.4 }} label="Address" value={f.address} onChangeText={set('address')} /></View>
        <Field label="Notes" value={f.notes} onChangeText={set('notes')} multiline placeholder="Terms, products they supply…" />
      </Screen>
    </View>
  );
}
