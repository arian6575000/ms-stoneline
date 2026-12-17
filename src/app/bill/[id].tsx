import React, { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { UNIT_LABEL } from '../../db/types';
import { billText, invoiceHtml, sharePdf } from '../../lib/pdf';
import { whatsapp } from '../../lib/contact';
import { Fmt } from '../../lib/format';
import { space } from '../../lib/theme';
import { Badge, Button, Card, EmptyState, Header, Hero, IconButton, Pressy, Screen, SectionHeader, Skeleton, T } from '../../ui/kit';
import { ActionMenu } from '../../ui/Sheet';
import { CalcDetail } from '../../ui/CalcDetail';
import { PaymentSheet } from '../../ui/parts';
import { BILL_STATUS_META, METHOD_LABEL } from '../../ui/meta';
import { useCan } from '../../license/LicenseGate';
import { Share } from 'react-native';

export default function BillDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bid = Number(id);
  const router = useRouter(); const { c } = useTheme(); const can = useCan();
  const { settings, toast, bump, confirm } = useApp();
  const [pay, setPay] = useState(false); const [menu, setMenu] = useState(false);
  const { data, loading } = useData(async () => {
    const bill = await Repo.getBill(bid); if (!bill) return null;
    const [items, payments, customer, site] = await Promise.all([Repo.getBillItems(bid), Repo.billPayments(bid), bill.customerId ? Repo.getCustomer(bill.customerId) : null, bill.siteId ? Repo.getSite(bill.siteId) : null]);
    return { bill, items, payments, customer, site };
  }, [bid]);
  if (!loading && !data) return <View style={{ flex: 1, backgroundColor: c.bg }}><Header title="Bill" back /><EmptyState icon="receipt" title="Bill not found" message="It may have been deleted." /></View>;
  const b = data?.bill; const due = b ? b.total - b.paid : 0; const m = b ? BILL_STATUS_META[b.status] : null;

  const pdf = async () => { if (!data) return; try { await sharePdf(invoiceHtml(data.bill, data.items, data.payments, data.customer, data.site, settings), `${data.bill.number}`); } catch { toast('Could not create the PDF', 'error'); } };
  const wa = () => { if (!data) return; const text = billText(data.bill, data.items, settings); if (data.customer?.phone) whatsapp(data.customer.phone, settings.countryCode, text); else Share.share({ message: text }); };
  const remove = async () => {
    if (!b || !(await confirm(`Delete ${b.number}? Stock of sold material goes back and its payments are removed. This can’t be undone.`, { title: 'Delete bill', danger: true, okLabel: 'Delete' }))) return;
    await Repo.deleteBill(bid); bump(); toast('Bill deleted'); router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={b?.number ?? ' '} large={false} back right={<IconButton icon="ellipsis-horizontal" tone="soft" label="More actions" onPress={() => setMenu(true)} />} />
      <Screen>
        {loading || !data || !b || !m ? <Skeleton h={170} r={28} /> : (
          <>
            <Hero>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T v="overline" color="rgba(255,255,255,0.8)">{Fmt.date(b.date)}</T><Badge label={m.label} tone={m.tone} icon={m.icon} /></View>
              <T v="display" color="#fff" style={{ marginTop: 4 }}>{Fmt.money(b.total)}</T>
              <T v="label" color="rgba(255,255,255,0.85)">{due > 0 ? `${Fmt.money(b.paid)} paid · ${Fmt.money(due)} due${b.dueDate ? ` by ${Fmt.date(b.dueDate, true)}` : ''}` : 'Paid in full'}</T>
            </Hero>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
              {due > 0 ? <Button size="sm" icon="cash" label="Receive" onPress={() => setPay(true)} style={{ flex: 1 }} /> : null}
              <Button size="sm" variant="soft" icon="logo-whatsapp" label="Send" onPress={wa} style={{ flex: 1 }} />
              {can('print.pdf') ? <Button size="sm" variant="soft" icon="document-attach" label="PDF" onPress={pdf} style={{ flex: 1 }} /> : null}
            </View>

            <Card pad="md" style={{ marginTop: space.lg, gap: space.sm }}>
              <Pressy disabled={!data.customer} onPress={() => data.customer && router.push({ pathname: '/customer/[id]', params: { id: String(data.customer.id) } })} haptics="tap" scale={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Ionicons name="person" size={20} color={c.textFaint} /><T v="bodyStrong" style={{ flex: 1 }}>{data.customer?.name ?? 'Walk-in customer'}</T>{data.customer ? <Ionicons name="chevron-forward" size={18} color={c.textFaint} /> : null}
              </Pressy>
              {data.site ? <Pressy onPress={() => router.push({ pathname: '/site/[id]', params: { id: String(data.site!.id) } })} haptics="tap" scale={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}><Ionicons name="home" size={20} color={c.textFaint} /><T v="body" style={{ flex: 1 }}>{data.site.name}</T><Ionicons name="chevron-forward" size={18} color={c.textFaint} /></Pressy> : null}
            </Card>

            <SectionHeader title="Items" />
            <Card pad="md" style={{ gap: space.md }}>
              {data.items.map((i) => (
                <View key={i.id} style={{ flexDirection: 'row', gap: space.md }}>
                  <View style={{ flex: 1 }}><T v="bodyStrong">{i.name}</T><T v="caption" color={c.textMuted}>{Fmt.qty(i.qty)} {UNIT_LABEL[i.unit] || i.unit} × {Fmt.money(i.price)}</T><CalcDetail json={i.calcJson} name={i.name} sub={`${b.number} · ${data.customer?.name ?? 'Walk-in customer'}`} /></View>
                  <T v="bodyStrong">{Fmt.money(i.total)}</T>
                </View>
              ))}
              <View style={{ height: 1, backgroundColor: c.border }} />
              <Row2 k="Subtotal" v={Fmt.money(b.subtotal)} />
              {b.discount ? <Row2 k="Discount" v={`− ${Fmt.money(b.discount)}`} /> : null}
              {b.tax ? <Row2 k={`Tax (${Fmt.qty(b.taxRate)}%)`} v={Fmt.money(b.tax)} /> : null}
              <Row2 k="Total" v={Fmt.money(b.total)} strong />
            </Card>

            <SectionHeader title="Payments" />
            {data.payments.length === 0 ? <T v="body" color={c.textMuted}>No payments received yet.</T> : (
              <Card pad="md" style={{ gap: space.md }}>
                {data.payments.map((p) => (
                  <Pressy key={p.id} haptics="none" scale={0.99} onLongPress={async () => { if (await confirm('Remove this payment?', { danger: true, okLabel: 'Remove' })) { await Repo.deletePayment(p.id); bump(); toast('Payment removed'); } }} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
                    <Ionicons name="cash" size={20} color={c.success} />
                    <View style={{ flex: 1 }}><T v="body">{METHOD_LABEL[p.method] ?? p.method}{p.note ? ` · ${p.note}` : ''}</T><T v="caption" color={c.textFaint}>{Fmt.dateTime(p.date)}</T></View>
                    <T v="bodyStrong" color={c.success}>{Fmt.money(p.amount)}</T>
                  </Pressy>
                ))}
                <T v="caption" color={c.textFaint}>Long-press a payment to remove it.</T>
              </Card>
            )}
            {b.notes ? <><SectionHeader title="Notes" /><Card pad="md"><T v="body">{b.notes}</T></Card></> : null}
          </>
        )}
      </Screen>
      <PaymentSheet visible={pay} onClose={() => setPay(false)} suggested={due} hint={`${Fmt.money(due)} is still due on this bill.`} onSave={async (a, mth, n) => { const got = await Repo.addBillPayment(bid, a, mth, n); bump(); toast(got < a ? `Recorded ${Fmt.money(got)} (the amount still due)` : 'Payment recorded', 'success'); }} />
      <ActionMenu visible={menu} onClose={() => setMenu(false)} title={b?.number} actions={[
        ...(data?.items.some((i) => i.calcJson) ? [{ label: b?.showCalc ? 'Hide calculation on invoice' : 'Show calculation on invoice', icon: 'calculator' as const, hint: 'Applies to the PDF and shared text', onPress: async () => { await Repo.setShowCalc('bill', bid, !b?.showCalc); bump(); toast(b?.showCalc ? 'Calculation hidden' : 'Calculation will show on the invoice'); } }] : []),
        { label: 'Share as text', icon: 'share-social' as const, onPress: () => b && data && Share.share({ message: billText(b, data.items, settings) }) },
        { label: 'Delete bill', icon: 'trash' as const, danger: true, onPress: remove },
      ]} />
    </View>
  );
}
function Row2({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v={strong ? 'bodyStrong' : 'body'} color={strong ? c.text : c.textMuted}>{k}</T><T v={strong ? 'heading' : 'body'}>{v}</T></View>;
}
