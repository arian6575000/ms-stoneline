import React, { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { dial, whatsapp } from '../../lib/contact';
import { statementHtml, sharePdf } from '../../lib/pdf';
import { Fmt } from '../../lib/format';
import { space } from '../../lib/theme';
import { Avatar, Button, Card, EmptyState, Header, Hero, IconButton, Pressy, Screen, SectionHeader, Segmented, Skeleton, T } from '../../ui/kit';
import { ActionMenu } from '../../ui/Sheet';
import { BillCard, InfoLine, PaymentSheet, QuoteCard, SiteCard } from '../../ui/parts';
import { useCan } from '../../license/LicenseGate';

export default function CustomerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const cid = Number(id);
  const router = useRouter(); const { c } = useTheme(); const can = useCan();
  const { settings, toast, bump, confirm } = useApp();
  const [tab, setTab] = useState<'bills' | 'sites' | 'ledger'>('bills');
  const [pay, setPay] = useState(false); const [menu, setMenu] = useState(false);
  const { data, loading } = useData(async () => {
    const [cu, bills, sites, quotes, ledger] = await Promise.all([Repo.getCustomer(cid), Repo.listBills({ customerId: cid }), Repo.listSites({ customerId: cid }), Repo.listQuotations({ customerId: cid }), Repo.customerLedger(cid)]);
    return { cu, bills, sites, quotes, ledger };
  }, [cid]);
  const cu = data?.cu;
  if (!loading && !cu) return <View style={{ flex: 1, backgroundColor: c.bg }}><Header title="Customer" back /><EmptyState icon="person" title="Customer not found" message="It may have been deleted." /></View>;

  const remind = () => { if (!cu) return; whatsapp(cu.phone, settings.countryCode, `Assalam o Alaikum ${cu.name}, a friendly reminder: ${Fmt.money(cu.balance)} is pending with ${settings.businessName}. Please arrange payment. Thank you.`); };
  const statement = async () => { if (!cu || !data) return; try { await sharePdf(statementHtml('Statement', cu.name, cu.phone, data.ledger, settings), `${cu.name} statement`); } catch { toast('Could not create the PDF', 'error'); } };
  const remove = async () => {
    if (!cu || !(await confirm(`Delete ${cu.name}? Bills and payments stay on record as walk-in sales.`, { title: 'Delete customer', danger: true, okLabel: 'Delete' }))) return;
    (await import('../../lib/files')).deleteFiles(await Repo.deleteCustomer(cu.id)); bump(); toast('Customer deleted'); router.back();
  };
  let run = 0;
  const ledger = (data?.ledger ?? []).map((e) => { run += e.debit - e.credit; return { ...e, run }; }).reverse();

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={cu?.name ?? ' '} large={false} back right={<IconButton icon="ellipsis-horizontal" tone="soft" label="More actions" onPress={() => setMenu(true)} />} />
      <Screen>
        {loading || !cu ? <Skeleton h={180} r={28} /> : (
          <>
            <Hero>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Avatar name={cu.name} size={52} color="#FFFFFF" />
                <View style={{ flex: 1 }}><T v="title" color="#fff" numberOfLines={1}>{cu.name}</T><T v="label" color="rgba(255,255,255,0.85)" numberOfLines={1}>{[cu.city, cu.phone].filter(Boolean).join(' · ') || 'No contact details'}</T></View>
              </View>
              <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
                {[['Billed', cu.billed], ['Paid', cu.paid], [cu.balance < 0 ? 'Credit' : 'Due', Math.abs(cu.balance)]].map(([k, v]) => (
                  <View key={String(k)} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 14, padding: 10 }}><T v="bodyStrong" color="#fff" numberOfLines={1}>{Fmt.compact(Number(v))}</T><T v="caption" color="rgba(255,255,255,0.8)">{String(k)}</T></View>
                ))}
              </View>
            </Hero>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
              {cu.phone ? <Button size="sm" variant="soft" icon="call" label="Call" onPress={() => dial(cu.phone)} style={{ flex: 1 }} /> : null}
              {cu.phone ? <Button size="sm" variant="soft" icon="logo-whatsapp" label="WhatsApp" onPress={() => whatsapp(cu.phone, settings.countryCode)} style={{ flex: 1 }} /> : null}
              <Button size="sm" icon="receipt" label="New bill" onPress={() => router.push({ pathname: '/doc/edit', params: { kind: 'bill', customerId: String(cid) } })} style={{ flex: 1 }} />
            </View>
            {cu.balance > 0 ? <Button variant="soft" icon="cash" label={`Receive payment · ${Fmt.money(cu.balance)} due`} onPress={() => setPay(true)} block style={{ marginTop: space.sm }} /> : <Button variant="outline" icon="cash" label="Receive advance payment" onPress={() => setPay(true)} block style={{ marginTop: space.sm }} />}
            {cu.address || cu.notes ? <Card pad="md" style={{ marginTop: space.lg, gap: 2 }}>{cu.address ? <InfoLine icon="location" text={cu.address} /> : null}{cu.notes ? <InfoLine icon="document-text" text={cu.notes} /> : null}</Card> : null}

            <View style={{ marginTop: space.xl }}><Segmented value={tab} onChange={setTab} options={[{ key: 'bills', label: `Bills ${data!.bills.length}` }, ...(can('sites.tracker') ? [{ key: 'sites' as const, label: `Sites ${data!.sites.length}` }] : []), { key: 'ledger', label: 'Ledger' }]} /></View>
            <View style={{ gap: space.sm, marginTop: space.lg }}>
              {tab === 'bills' ? (
                <>
                  {data!.bills.length === 0 ? <EmptyState icon="receipt" title="No bills yet" message="Create the first bill for this customer." action="New bill" onAction={() => router.push({ pathname: '/doc/edit', params: { kind: 'bill', customerId: String(cid) } })} /> : data!.bills.map((b) => <BillCard key={b.id} bill={b} onPress={() => router.push({ pathname: '/bill/[id]', params: { id: String(b.id) } })} />)}
                  {data!.quotes.length ? <><SectionHeader title="Quotations" />{data!.quotes.map((q) => <QuoteCard key={q.id} q={q} onPress={() => router.push({ pathname: '/quotation/[id]', params: { id: String(q.id) } })} />)}</> : null}
                </>
              ) : tab === 'sites' ? (
                <>
                  {data!.sites.length === 0 ? <EmptyState icon="home" title="No sites yet" message="Track each job location with stages, photos and profit." action="Add site" onAction={() => router.push({ pathname: '/site/edit', params: { customerId: String(cid) } })} /> : data!.sites.map((s) => <SiteCard key={s.id} s={s} onPress={() => router.push({ pathname: '/site/[id]', params: { id: String(s.id) } })} />)}
                  {data!.sites.length ? <Button variant="soft" icon="add" label="Add site" onPress={() => router.push({ pathname: '/site/edit', params: { customerId: String(cid) } })} block /> : null}
                </>
              ) : (
                <Card pad="md" style={{ gap: space.md }}>
                  {ledger.length === 0 ? <T v="body" color={c.textMuted}>No transactions yet.</T> : ledger.map((e) => (
                    <Pressy key={e.id} haptics="none" scale={0.99} onPress={e.kind === 'bill' ? () => router.push({ pathname: '/bill/[id]', params: { id: String(e.refId) } }) : undefined} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
                      <Ionicons name={e.kind === 'bill' ? 'receipt' : 'cash'} size={20} color={e.kind === 'bill' ? c.warning : c.success} />
                      <View style={{ flex: 1 }}><T v="body" numberOfLines={1}>{e.title}</T><T v="caption" color={c.textFaint}>{Fmt.date(e.at, true)} · balance {Fmt.money(e.run)}</T></View>
                      <T v="bodyStrong" color={e.kind === 'bill' ? c.text : c.success}>{e.kind === 'bill' ? Fmt.money(e.debit) : '− ' + Fmt.money(e.credit)}</T>
                    </Pressy>
                  ))}
                </Card>
              )}
            </View>
          </>
        )}
      </Screen>
      <PaymentSheet visible={pay} onClose={() => setPay(false)} suggested={cu && cu.balance > 0 ? cu.balance : 0} hint="The payment settles the oldest unpaid bills first. Anything extra stays as credit." onSave={async (a, m, n) => { const r = await Repo.receiveCustomerPayment(cid, a, m, n); bump(); toast(r.credit ? `${Fmt.money(r.applied)} applied, ${Fmt.money(r.credit)} kept as credit` : 'Payment recorded', 'success'); }} />
      <ActionMenu visible={menu} onClose={() => setMenu(false)} title={cu?.name} actions={[
        ...(cu && cu.balance > 0 && cu.phone ? [{ label: 'Send payment reminder', icon: 'logo-whatsapp' as const, onPress: remind }] : []),
        ...(can('print.pdf') ? [{ label: 'Share statement (PDF)', icon: 'document-attach' as const, onPress: statement }] : []),
        { label: 'Edit customer', icon: 'create' as const, onPress: () => router.push({ pathname: '/customer/edit', params: { id: String(cid) } }) },
        { label: 'Delete customer', icon: 'trash' as const, danger: true, onPress: remove },
      ]} />
    </View>
  );
}
