import React, { useState } from 'react';
import { View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Contacts from 'expo-contacts';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useApp } from '../ctx/AppContext';
import { useTheme } from '../ctx/ThemeContext';
import { Repo } from '../db/repo';
import { billsToCsv, customersToCsv, ImportRow, parseCustomerCsv, productsToCsv } from '../lib/csv';
import { space } from '../lib/theme';
import { Badge, Button, Card, Header, IconTile, Screen, T } from '../ui/kit';
import { Sheet } from '../ui/Sheet';
import { useCan } from '../license/LicenseGate';
import { LockedScreen } from '../ui/Locked';
import { haptic } from '../lib/haptics';

export default function ImportExport() {
  const can = useCan(); const { c } = useTheme(); const { bump, toast } = useApp();
  const [busy, setBusy] = useState('');
  const [preview, setPreview] = useState<{ rows: ImportRow[]; skipped: number } | null>(null);
  if (!can('data.importExport')) return <LockedScreen title="Import & export" feature="Import and export" />;

  const share = async (name: string, csv: string, title: string) => {
    const f = new File(Paths.cache, `${name}-${new Date().toISOString().slice(0, 10)}.csv`);
    if (f.exists) f.delete();
    f.create(); f.write(csv);
    if (!(await Sharing.isAvailableAsync())) { toast('Sharing is not available on this device', 'error'); return; }
    await Sharing.shareAsync(f.uri, { mimeType: 'text/csv', dialogTitle: title });
  };
  const exportWhat = async (what: 'customers' | 'products' | 'bills') => {
    setBusy(what);
    try {
      if (what === 'customers') { const l = await Repo.listCustomers(); if (!l.length) return void toast('There are no customers to export', 'error'); await share('stoneline-customers', customersToCsv(l), 'Export customers'); }
      if (what === 'products') { const l = await Repo.listProducts(); if (!l.length) return void toast('There are no items to export', 'error'); await share('stoneline-stock', productsToCsv(l), 'Export stock'); }
      if (what === 'bills') { const l = await Repo.listBills(); if (!l.length) return void toast('There are no bills to export', 'error'); await share('stoneline-bills', billsToCsv(l), 'Export bills'); }
    } catch { toast('Export failed', 'error'); } finally { setBusy(''); }
  };

  const pickCsv = async () => {
    setBusy('import');
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'], copyToCacheDirectory: true });
      if (r.canceled || !r.assets?.[0]) return;
      const p = parseCustomerCsv(await new File(r.assets[0].uri).text());
      if (p.error === 'empty') { toast('That file is empty', 'error'); return; }
      if (p.error === 'noName') { toast('No “name” column found. Use the exported file as a template.', 'error'); return; }
      setPreview({ rows: p.rows, skipped: p.skipped });
    } catch { toast('Could not read that file', 'error'); } finally { setBusy(''); }
  };
  const importContacts = async () => {
    setBusy('contacts');
    try {
      const p = await Contacts.requestPermissionsAsync();
      if (!p.granted) { toast('Contacts permission was not granted', 'error'); return; }
      const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers] });
      const rows: ImportRow[] = data.filter((x) => x.name?.trim()).map((x) => ({ name: x.name!.trim(), phone: x.phoneNumbers?.[0]?.number ?? '', city: '', address: '', notes: '' }));
      if (!rows.length) { toast('No contacts found on this phone', 'error'); return; }
      setPreview({ rows, skipped: 0 });
    } catch { toast('Could not read contacts', 'error'); } finally { setBusy(''); }
  };
  const importRows = async (rows: ImportRow[], skipped: number) => {
    const phones = await Repo.existingPhones(); let added = 0, dup = 0;
    for (const r of rows) {
      const d = r.phone.replace(/\D/g, '');
      if (d && phones.has(d)) { dup++; continue; }
      await Repo.saveCustomer(r); if (d) phones.add(d); added++;
    }
    bump(); haptic.success(); toast(`${added} imported${dup ? ` · ${dup} duplicate${dup > 1 ? 's' : ''} skipped` : ''}${skipped ? ` · ${skipped} invalid` : ''}`, 'success');
  };

  const Block = ({ icon, color, title, text, label, onPress, id, variant = 'soft' }: { icon: any; color: string; title: string; text: string; label: string; onPress: () => void; id: string; variant?: 'soft' | 'primary' }) => (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}><IconTile icon={icon} color={color} /><View style={{ flex: 1 }}><T v="bodyStrong">{title}</T><T v="caption" color={c.textMuted}>{text}</T></View></View>
      <Button label={label} variant={variant} block onPress={onPress} loading={busy === id} disabled={!!busy} />
    </Card>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title="Import & export" subtitle="Move data in and out as CSV" back />
      <Screen>
        <View style={{ gap: space.md }}>
          <Block id="customers" icon="people" color={c.primary} title="Export customers" text="Opens in Excel or Google Sheets." label="Export customers CSV" onPress={() => exportWhat('customers')} variant="primary" />
          <Block id="products" icon="cube" color={c.secondary} title="Export stock list" text="Prices, cost, quantities and barcodes." label="Export stock CSV" onPress={() => exportWhat('products')} />
          <Block id="bills" icon="receipt" color={c.accent} title="Export bills" text="All bills with totals, paid and balance." label="Export bills CSV" onPress={() => exportWhat('bills')} />
          <Block id="import" icon="document-attach" color={c.success} title="Import customers from CSV" text="Needs a “name” column. Phone numbers already in your list are skipped." label="Choose CSV file" onPress={pickCsv} />
          <Block id="contacts" icon="person-circle" color={c.accent} title="Import from phone contacts" text="Review before anything is added." label="Choose from contacts" onPress={importContacts} />
        </View>
      </Screen>
      <Sheet visible={!!preview} onClose={() => setPreview(null)} title="Ready to import" tall footer={<View style={{ flexDirection: 'row', gap: space.md }}><Button variant="ghost" label="Cancel" onPress={() => setPreview(null)} /><Button block icon="download" label={`Import ${preview?.rows.length ?? 0}`} loading={busy === 'run'} onPress={async () => { if (!preview) return; setBusy('run'); try { await importRows(preview.rows, preview.skipped); setPreview(null); } finally { setBusy(''); } }} /></View>}>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.md }}><Badge tone="success" label={`${preview?.rows.length ?? 0} customers`} />{preview?.skipped ? <Badge tone="warning" label={`${preview.skipped} invalid rows skipped`} /> : null}</View>
        {preview?.rows.slice(0, 8).map((r, i) => <View key={i} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border }}><T v="bodyStrong" numberOfLines={1}>{r.name}</T><T v="caption" color={c.textMuted} numberOfLines={1}>{[r.phone, r.city].filter(Boolean).join(' · ') || 'No details'}</T></View>)}
        {preview && preview.rows.length > 8 ? <T v="caption" color={c.textMuted} style={{ marginTop: space.md }}>and {preview.rows.length - 8} more…</T> : null}
      </Sheet>
    </View>
  );
}
