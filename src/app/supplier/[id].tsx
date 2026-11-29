import React, { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { dial, whatsapp } from '../../lib/contact';
import { sharePdf, statementHtml } from '../../lib/pdf';
import { Fmt } from '../../lib/format';
import { space } from '../../lib/theme';
import { Avatar, Button, Card, EmptyState, Header, Hero, IconButton, Pressy, Screen, SectionHeader, Skeleton, T } from '../../ui/kit';
import { ActionMenu } from '../../ui/Sheet';
import { PaymentSheet } from '../../ui/parts';
import { useCan } from '../../license/LicenseGate';

export default function SupplierDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sid = Number(id);
  const router = useRouter(); const { c } = useTheme(); const can = useCan();
  const { settings, toast, bump, confirm } = useApp();
  const [pay, setPay] = useState(false); const [menu, setMenu] = useState(false);
  const { data, loading } = useData(async () => ({ s: await Repo.getSupplier(sid), ledger: await Repo.supplierLedger(sid) }), [sid]);
  const s = data?.s;
  if (!loading && !s) return <View style={{ flex: 1, backgroundColor: c.bg }}><Header title="Supplier" back /><EmptyState icon="storefront" title="Supplier not found" message="It may have been deleted." /></View>;
  let run = 0;
  const rows = (data?.ledger ?? []).map((e) => { run += e.debit - e.credit; return { ...e, run }; }).reverse();
  const remove = async () => { if (s && (await confirm(`Delete ${s.name}? Their purchases and payments are removed too (stock is not changed).`, { danger: true, okLabel: 'Delete' }))) { await Repo.deleteSupplier(sid); bump(); toast('Supplier deleted'); router.back(); } };
  const del = async (e: (typeof rows)[number]) => {
    if (e.refId == null || !(await confirm(e.kind === 'bill' ? 'Delete this purchase? Its stock is taken back out.' : 'Delete this payment?', { danger: true, okLabel: 'Delete' }))) return;
    if (e.kind === 'bill') await Repo.deletePurchase(e.refId); else await getDbDelete(e.refId);
    bump();
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={s?.name ?? ' '} large={false} back right={<IconButton icon="ellipsis-horizontal" tone="soft" label="More actions" onPress={() => setMenu(true)} />} />
      <Screen>
        {loading || !s ? <Skeleton h={170} r={28} /> : (
          <>
            <Hero>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}><Avatar name={s.name} size={52} color="#FFFFFF" /><View style={{ flex: 1 }}><T v="title" color="#fff" numberOfLines={1}>{s.name}</T><T v="label" color="rgba(255,255,255,0.85)">{[s.city, s.phone].filter(Boolean).join(' · ') || 'No details'}</T></View></View>
              <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
                {[['Purchased', s.purchased], ['Paid', s.paid], [s.balance < 0 ? 'Advance' : 'You owe', Math.abs(s.balance)]].map(([k, v]) => <View key={String(k)} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 14, padding: 10 }}><T v="bodyStrong" color="#fff" numberOfLines={1}>{Fmt.compact(Number(v))}</T><T v="caption" color="rgba(255,255,255,0.8)">{String(k)}</T></View>)}
              </View>
            </Hero>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
              <Button size="sm" icon="add" label="Purchase" onPress={() => router.push({ pathname: '/purchase/new', params: { supplierId: String(sid) } })} style={{ flex: 1 }} />
              <Button size="sm" variant="soft" icon="cash" label="Pay" onPress={() => setPay(true)} style={{ flex: 1 }} />
              {s.phone ? <Button size="sm" variant="soft" icon="call" label="Call" onPress={() => dial(s.phone)} style={{ flex: 1 }} /> : null}
            </View>
            <SectionHeader title="Ledger" />
            <Card pad="md" style={{ gap: space.md }}>
              {rows.length === 0 ? <T v="body" color={c.textMuted}>No purchases or payments yet.</T> : rows.map((e) => (
                <Pressy key={e.id} haptics="none" scale={0.99} onLongPress={() => del(e)} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
                  <Ionicons name={e.kind === 'bill' ? 'cube' : 'cash'} size={20} color={e.kind === 'bill' ? c.warning : c.success} />
                  <View style={{ flex: 1 }}><T v="body" numberOfLines={1}>{e.title}</T><T v="caption" color={c.textFaint}>{Fmt.date(e.at, true)} · you owe {Fmt.money(e.run)}</T></View>
                  <T v="bodyStrong" color={e.kind === 'bill' ? c.text : c.success}>{e.kind === 'bill' ? Fmt.money(e.debit) : '− ' + Fmt.money(e.credit)}</T>
                </Pressy>
              ))}
              {rows.length ? <T v="caption" color={c.textFaint}>Long-press an entry to delete it.</T> : null}
            </Card>
            {s.notes ? <><SectionHeader title="Notes" /><Card pad="md"><T v="body">{s.notes}</T></Card></> : null}
          </>
        )}
      </Screen>
      <PaymentSheet visible={pay} onClose={() => setPay(false)} title="Pay supplier" suggested={s && s.balance > 0 ? s.balance : 0} saveLabel="Record payment" onSave={async (a, m, n) => { await Repo.paySupplier(sid, a, m, n); bump(); toast('Payment recorded', 'success'); }} />
      <ActionMenu visible={menu} onClose={() => setMenu(false)} title={s?.name} actions={[
        ...(s?.phone ? [{ label: 'WhatsApp', icon: 'logo-whatsapp' as const, onPress: () => whatsapp(s.phone, settings.countryCode) }] : []),
        ...(can('print.pdf') && data ? [{ label: 'Share statement (PDF)', icon: 'document-attach' as const, onPress: () => sharePdf(statementHtml('Supplier statement', s!.name, s!.phone, data.ledger, settings), `${s!.name} statement`).catch(() => toast('Could not create the PDF', 'error')) }] : []),
        { label: 'Edit supplier', icon: 'create' as const, onPress: () => router.push({ pathname: '/supplier/edit', params: { id: String(sid) } }) },
        { label: 'Delete supplier', icon: 'trash' as const, danger: true, onPress: remove },
      ]} />
    </View>
  );
}
async function getDbDelete(id: number) { const { getDb } = await import('../../db/repo'); await getDb().runAsync('DELETE FROM supplier_payments WHERE id = ?', [id]); }
