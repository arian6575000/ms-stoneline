import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { useData } from '../../lib/hooks';
import { Repo } from '../../db/repo';
import { QUOTE_STATUSES, QuoteStatus, UNIT_LABEL } from '../../db/types';
import { itemCalcLines, quotationHtml, sharePdf } from '../../lib/pdf';
import { whatsapp } from '../../lib/contact';
import { Fmt } from '../../lib/format';
import { space } from '../../lib/theme';
import { Badge, Button, Card, EmptyState, Header, Hero, IconButton, Pressy, Screen, SectionHeader, Skeleton, T } from '../../ui/kit';
import { ActionMenu, OptionSheet } from '../../ui/Sheet';
import { CalcDetail } from '../../ui/CalcDetail';
import { QUOTE_STATUS_META } from '../../ui/meta';
import { useCan } from '../../license/LicenseGate';

export default function QuotationDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qid = Number(id);
  const router = useRouter(); const { c } = useTheme(); const can = useCan();
  const { settings, toast, bump, confirm } = useApp();
  const [menu, setMenu] = useState(false); const [statusOpen, setStatusOpen] = useState(false); const [busy, setBusy] = useState(false);
  const { data, loading } = useData(async () => {
    const q = await Repo.getQuotation(qid); if (!q) return null;
    const [items, customer, site] = await Promise.all([Repo.getQuoteItems(qid), q.customerId ? Repo.getCustomer(q.customerId) : null, q.siteId ? Repo.getSite(q.siteId) : null]);
    return { q, items, customer, site };
  }, [qid]);
  if (!loading && !data) return <View style={{ flex: 1, backgroundColor: c.bg }}><Header title="Quotation" back /><EmptyState icon="document-text" title="Quotation not found" message="It may have been deleted." /></View>;
  const q = data?.q; const m = q ? QUOTE_STATUS_META[q.status] : null;

  const text = () => { if (!data) return ''; const { q: x, items } = data; return [`*${settings.businessName}*`, `Quotation ${x.number} · ${Fmt.date(x.date, true)}`, '', ...items.flatMap((i) => [`• ${i.name} — ${Fmt.qty(i.qty)} ${UNIT_LABEL[i.unit] || i.unit} × ${Fmt.money(i.price)}`, ...(x.showCalc ? itemCalcLines(i.calcJson) : [])]), '', `*Total: ${Fmt.money(x.total)}*`, x.validUntil ? `Valid until ${Fmt.date(x.validUntil, true)}` : '', '', settings.invoiceFooter].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n'); };
  const send = () => { if (!data) return; if (data.customer?.phone) { whatsapp(data.customer.phone, settings.countryCode, text()); } else Share.share({ message: text() }); if (q!.status === 'draft') Repo.setQuoteStatus(qid, 'sent').then(bump); };
  const pdf = async () => { if (!data) return; try { await sharePdf(quotationHtml(data.q, data.items, data.customer, data.site, settings), data.q.number); } catch { toast('Could not create the PDF', 'error'); } };
  const convert = async () => {
    if (!q || !(await confirm('Create a bill from this quotation? Stock is deducted when the bill is created.', { title: 'Convert to bill', okLabel: 'Create bill' }))) return;
    setBusy(true);
    try { const bid = await Repo.convertQuotation(qid, { dueDate: new Date(Date.now() + settings.defaultDueDays * 86400000).toISOString().slice(0, 10) }); bump(); toast('Bill created', 'success'); router.replace({ pathname: '/bill/[id]', params: { id: String(bid) } }); }
    catch { toast('Could not create the bill', 'error'); } finally { setBusy(false); }
  };
  const remove = async () => { if (q && (await confirm(`Delete ${q.number}?`, { danger: true, okLabel: 'Delete' }))) { await Repo.deleteQuotation(qid); bump(); toast('Quotation deleted'); router.back(); } };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={q?.number ?? ' '} large={false} back right={<IconButton icon="ellipsis-horizontal" tone="soft" label="More actions" onPress={() => setMenu(true)} />} />
      <Screen>
        {loading || !data || !q || !m ? <Skeleton h={170} r={28} /> : (
          <>
            <Hero>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T v="overline" color="rgba(255,255,255,0.8)">{Fmt.date(q.date)}</T><Pressy onPress={() => q.status !== 'converted' && setStatusOpen(true)} haptics="tap"><Badge label={m.label} tone={m.tone} icon={m.icon} /></Pressy></View>
              <T v="display" color="#fff" style={{ marginTop: 4 }}>{Fmt.money(q.total)}</T>
              <T v="label" color="rgba(255,255,255,0.85)">{q.validUntil ? `Valid until ${Fmt.date(q.validUntil, true)}` : 'No expiry'}</T>
            </Hero>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
              <Button size="sm" variant="soft" icon="logo-whatsapp" label="Send" onPress={send} style={{ flex: 1 }} />
              {can('print.pdf') ? <Button size="sm" variant="soft" icon="document-attach" label="PDF" onPress={pdf} style={{ flex: 1 }} /> : null}
              {q.status !== 'converted' ? <Button size="sm" icon="receipt" label="Make bill" onPress={convert} loading={busy} style={{ flex: 1 }} /> : q.billId ? <Button size="sm" icon="open" label="Open bill" onPress={() => router.push({ pathname: '/bill/[id]', params: { id: String(q.billId) } })} style={{ flex: 1 }} /> : null}
            </View>
            <Card pad="md" style={{ marginTop: space.lg, gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}><Ionicons name="person" size={20} color={c.textFaint} /><T v="bodyStrong" style={{ flex: 1 }}>{data.customer?.name ?? 'No customer'}</T></View>
              {data.site ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}><Ionicons name="home" size={20} color={c.textFaint} /><T v="body" style={{ flex: 1 }}>{data.site.name}</T></View> : null}
            </Card>
            <SectionHeader title="Items" />
            <Card pad="md" style={{ gap: space.md }}>
              {data.items.map((i) => <View key={i.id} style={{ flexDirection: 'row', gap: space.md }}><View style={{ flex: 1 }}><T v="bodyStrong">{i.name}</T><T v="caption" color={c.textMuted}>{Fmt.qty(i.qty)} {UNIT_LABEL[i.unit] || i.unit} × {Fmt.money(i.price)}</T><CalcDetail json={i.calcJson} name={i.name} sub={`${q.number} · ${data.customer?.name ?? 'No customer'}`} /></View><T v="bodyStrong">{Fmt.money(i.total)}</T></View>)}
              <View style={{ height: 1, backgroundColor: c.border }} />
              {q.discount ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="body" color={c.textMuted}>Discount</T><T v="body">− {Fmt.money(q.discount)}</T></View> : null}
              {q.tax ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="body" color={c.textMuted}>Tax ({Fmt.qty(q.taxRate)}%)</T><T v="body">{Fmt.money(q.tax)}</T></View> : null}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="bodyStrong">Total</T><T v="heading">{Fmt.money(q.total)}</T></View>
            </Card>
            {q.notes ? <><SectionHeader title="Notes & terms" /><Card pad="md"><T v="body">{q.notes}</T></Card></> : null}
          </>
        )}
      </Screen>
      <OptionSheet<QuoteStatus> visible={statusOpen} onClose={() => setStatusOpen(false)} title="Quotation status" value={q?.status} options={QUOTE_STATUSES.filter((s) => s !== 'converted').map((s) => ({ key: s, label: QUOTE_STATUS_META[s].label, icon: QUOTE_STATUS_META[s].icon }))} onPick={async (s) => { await Repo.setQuoteStatus(qid, s); bump(); }} />
      <ActionMenu visible={menu} onClose={() => setMenu(false)} title={q?.number} actions={[
        ...(q && q.status !== 'converted' ? [{ label: 'Edit quotation', icon: 'create' as const, onPress: () => router.push({ pathname: '/doc/edit', params: { kind: 'quote', id: String(qid) } }) }, { label: 'Change status', icon: 'flag' as const, onPress: () => setStatusOpen(true) }] : []),
        ...(data?.items.some((i) => i.calcJson) ? [{ label: q?.showCalc ? 'Hide calculation on quotation' : 'Show calculation on quotation', icon: 'calculator' as const, hint: 'Applies to the PDF and shared text', onPress: async () => { await Repo.setShowCalc('quote', qid, !q?.showCalc); bump(); toast(q?.showCalc ? 'Calculation hidden' : 'Calculation will show on the quotation'); } }] : []),
        { label: 'Delete quotation', icon: 'trash' as const, danger: true, onPress: remove },
      ]} />
    </View>
  );
}
