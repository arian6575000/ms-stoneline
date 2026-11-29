import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { Repo } from '../../db/repo';
import { SITE_STATUSES, SiteStatus, WORK_TYPES } from '../../db/types';
import { Button, Chip, Field, Header, Screen, T } from '../../ui/kit';
import { CustomerPicker } from '../../ui/pickers';
import { SITE_STATUS_META } from '../../ui/meta';
import { CalculatorSheet } from '../../ui/CalculatorSheet';
import { space } from '../../lib/theme';

export default function SiteEdit() {
  const p = useLocalSearchParams<{ id?: string; customerId?: string }>();
  const editing = p.id ? Number(p.id) : null;
  const router = useRouter(); const { c } = useTheme(); const insets = useSafeAreaInsets();
  const { toast, bump } = useApp();
  const [customerId, setCustomerId] = useState<number | null>(p.customerId ? Number(p.customerId) : null);
  const [f, setF] = useState({ name: '', address: '', area: '', budget: '', start: '', end: '', notes: '' });
  const [work, setWork] = useState<string>('Flooring'); const [status, setStatus] = useState<SiteStatus>('planned');
  const [err, setErr] = useState(''); const [calc, setCalc] = useState(false); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setErr(''); };
  useEffect(() => { if (editing) Repo.getSite(editing).then((s) => { if (s) { setCustomerId(s.customerId); setWork(s.workType); setStatus(s.status); setF({ name: s.name, address: s.address, area: s.areaSqft ? String(s.areaSqft) : '', budget: s.budget ? String(s.budget) : '', start: s.startDate, end: s.endDate, notes: s.notes }); } }); }, [editing]);
  const save = async () => {
    if (!f.name.trim()) { setErr('Give the site a name, e.g. “House 12, DHA Phase 5”'); return; }
    setBusy(true);
    try {
      const id = await Repo.saveSite({ id: editing ?? undefined, customerId, name: f.name, address: f.address, workType: work, areaSqft: Number(f.area) || 0, status, budget: Number(f.budget.replace(/[^\d.]/g, '')) || 0, startDate: f.start, endDate: f.end, notes: f.notes });
      bump(); toast(editing ? 'Site updated' : 'Site added', 'success');
      if (editing) router.back(); else router.replace({ pathname: '/site/[id]', params: { id: String(id) } });
    } finally { setBusy(false); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={editing ? 'Edit site' : 'New site'} back large={false} modal />
      <Screen stickyFooter={<View style={{ padding: space.lg, paddingBottom: insets.bottom + space.md, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}><Button block icon="checkmark" label={editing ? 'Save changes' : 'Add site'} onPress={save} loading={busy} /></View>} bottomInset={false} contentStyle={{ paddingBottom: space.xl }}>
        <Field label="Site name *" value={f.name} onChangeText={set('name')} placeholder="e.g. House 12, DHA Phase 5" icon="home-outline" autoCapitalize="words" error={err || undefined} autoFocus={!editing} />
        <CustomerPicker value={customerId} onChange={(id) => setCustomerId(id)} />
        <Field label="Address" value={f.address} onChangeText={set('address')} placeholder="Street, area, city" icon="location-outline" />
        <T v="label" color={c.textMuted} style={{ marginBottom: 8 }}>Type of work</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>{WORK_TYPES.map((w) => <Chip key={w} label={w} selected={work === w} onPress={() => setWork(w)} />)}</View>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Field style={{ flex: 1 }} label="Area (sq ft)" value={f.area} onChangeText={set('area')} keyboardType="decimal-pad" placeholder="1200" right={<Button size="sm" variant="ghost" icon="calculator" label="Calc" onPress={() => setCalc(true)} />} />
          <Field style={{ flex: 1 }} label="Budget / contract" value={f.budget} onChangeText={set('budget')} keyboardType="decimal-pad" placeholder="0" />
        </View>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Field style={{ flex: 1 }} label="Start (YYYY-MM-DD)" value={f.start} onChangeText={set('start')} placeholder="optional" autoCapitalize="none" />
          <Field style={{ flex: 1 }} label="Finish (YYYY-MM-DD)" value={f.end} onChangeText={set('end')} placeholder="optional" autoCapitalize="none" />
        </View>
        <T v="label" color={c.textMuted} style={{ marginBottom: 8 }}>Status</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>{SITE_STATUSES.map((s) => <Chip key={s} label={SITE_STATUS_META[s].label} selected={status === s} onPress={() => setStatus(s)} />)}</View>
        <Field label="Notes" value={f.notes} onChangeText={set('notes')} multiline placeholder="Design, material choice, special instructions…" />
      </Screen>
      <CalculatorSheet visible={calc} onClose={() => setCalc(false)} applyLabel="Use as site area" onApply={(sqft) => set('area')(String(sqft))} />
    </View>
  );
}
