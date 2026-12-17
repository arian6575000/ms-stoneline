// Shared editor for bills and quotations: customer, site, line items (search / scan / calculator), discount, tax, due date, payment.
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../ctx/AppContext';
import { useTheme } from '../../ctx/ThemeContext';
import { computeTotals, Repo } from '../../db/repo';
import { LineInput, PAY_METHODS, PayMethod, Product, UNIT_LABEL } from '../../db/types';
import { Badge, Button, Card, Chip, Field, Header, IconButton, Screen, SectionHeader, T, ToggleRow } from '../../ui/kit';
import { CustomerPicker, ProductSheet, SitePicker } from '../../ui/pickers';
import { CalculatorSheet } from '../../ui/CalculatorSheet';
import { CalcState, parseCalc } from '../../lib/tileCalc';
import { METHOD_LABEL } from '../../ui/meta';
import { addDays } from '../../lib/dates';
import { Fmt } from '../../lib/format';
import { space } from '../../lib/theme';
import { useCan } from '../../license/LicenseGate';
import { haptic } from '../../lib/haptics';

interface Line extends LineInput { key: number; stock: number | null; isMaterial: boolean }
let seq = 1;
const num = (s: string) => Number(String(s).replace(/[^\d.]/g, '')) || 0;

export default function DocEdit() {
  const p = useLocalSearchParams<{ kind?: string; id?: string; customerId?: string; siteId?: string }>();
  const isQuote = p.kind === 'quote';
  const editing = p.id ? Number(p.id) : null;
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { settings, toast, bump } = useApp();
  const can = useCan();
  const [customerId, setCustomerId] = useState<number | null>(p.customerId ? Number(p.customerId) : null);
  const [siteId, setSiteId] = useState<number | null>(p.siteId ? Number(p.siteId) : null);
  const [lines, setLines] = useState<Line[]>([]);
  const [discount, setDiscount] = useState(''); const [taxRate, setTaxRate] = useState(String(settings.defaultTaxRate || ''));
  const [days, setDays] = useState<number>(isQuote ? 15 : settings.defaultDueDays);
  const [paid, setPaid] = useState(''); const [method, setMethod] = useState<PayMethod>('cash'); const [notes, setNotes] = useState('');
  const [pick, setPick] = useState(false); const [calcFor, setCalcFor] = useState<number | null>(null);
  const [showCalc, setShowCalc] = useState(settings.showCalcDefault);
  const [calcs, setCalcs] = useState<Record<number, CalcState>>({}); // saved calculation per line key, so each line reopens its own
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      if (!editing) return;
      const [q, items] = await Promise.all([Repo.getQuotation(editing), Repo.getQuoteItems(editing)]);
      if (!q) return;
      setCustomerId(q.customerId); setSiteId(q.siteId); setDiscount(q.discount ? String(q.discount) : ''); setTaxRate(q.taxRate ? String(q.taxRate) : ''); setNotes(q.notes); setShowCalc(q.showCalc);
      const saved: Record<number, CalcState> = {};
      setLines(items.map((i) => { const k = seq++; const cs = parseCalc(i.calcJson, settings.wastagePct); if (cs) saved[k] = cs; return { key: k, productId: i.productId, name: i.name, unit: i.unit, qty: i.qty, price: i.price, cost: i.cost, stock: null, isMaterial: false }; }));
      setCalcs(saved);
    })();
  }, [editing]);

  const addProduct = (pr: Product) => {
    haptic.tap();
    setLines((ls) => {
      const ex = ls.find((l) => l.productId === pr.id);
      if (ex) return ls.map((l) => (l === ex ? { ...l, qty: l.qty + 1 } : l));
      return [...ls, { key: seq++, productId: pr.id, name: pr.name, unit: pr.unit, qty: 1, price: pr.price, cost: pr.cost, stock: pr.type === 'material' ? pr.stock : null, isMaterial: pr.type === 'material' }];
    });
    setErr('');
  };
  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const totals = useMemo(() => computeTotals(lines, num(discount), num(taxRate)), [lines, discount, taxRate]);
  const paidNum = Math.min(num(paid), totals.total);
  const hasCalc = lines.some((l) => !!calcs[l.key]);
  /** Lines as saved: each carries its own calculation (JSON) when it has one. */
  const payload = () => lines.map((l) => ({ ...l, calc: calcs[l.key] ? JSON.stringify(calcs[l.key]) : '' }));

  const save = async () => {
    if (!lines.some((l) => l.qty > 0 && l.name.trim())) { setErr('Add at least one item'); return; }
    setBusy(true);
    try {
      const date = addDays(days);
      if (isQuote) {
        const body = { customerId, siteId, validUntil: date, discount: num(discount), taxRate: num(taxRate), notes: notes.trim(), showCalc: showCalc && hasCalc };
        const id = editing ?? await Repo.createQuotation(body, payload());
        if (editing) await Repo.updateQuotation(editing, body, payload());
        bump(); toast(editing ? 'Quotation updated' : 'Quotation saved', 'success');
        router.replace({ pathname: '/quotation/[id]', params: { id: String(id) } });
      } else {
        const id = await Repo.createBill({ customerId, siteId, dueDate: days > 0 ? date : '', discount: num(discount), taxRate: num(taxRate), notes: notes.trim(), paidNow: paidNum, method, showCalc: showCalc && hasCalc }, payload());
        bump(); toast('Bill saved', 'success');
        router.replace({ pathname: '/bill/[id]', params: { id: String(id) } });
      }
    } catch { toast('Could not save', 'error'); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Header title={isQuote ? (editing ? 'Edit quotation' : 'New quotation') : 'New bill'} back large={false} modal />
      <Screen bottomInset={false} contentStyle={{ paddingBottom: space.xl }}
        stickyFooter={
          <View style={{ padding: space.lg, paddingBottom: insets.bottom + space.md, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border, gap: space.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}><T v="label" color={c.textMuted}>Total</T><T v="title">{Fmt.money(totals.total)}</T></View>
            {!isQuote && paidNum > 0 && totals.total - paidNum > 0 ? <T v="caption" color={c.danger} align="right">{Fmt.money(totals.total - paidNum)} will remain due</T> : null}
            <Button block icon="checkmark" label={isQuote ? 'Save quotation' : 'Save bill'} onPress={save} loading={busy} />
          </View>
        }>
        <CustomerPicker value={customerId} onChange={(id) => { setCustomerId(id); setSiteId(null); }} onAdd={() => router.push('/customer/edit')} />
        {can('sites.tracker') ? <SitePicker value={siteId} customerId={customerId} onChange={(id, s) => { setSiteId(id); if (s?.customerId && !customerId) setCustomerId(s.customerId); }} /> : null}

        <SectionHeader title="Items" action={can('tools.calculator') ? 'Calculator' : undefined} onAction={() => setCalcFor(-1)} />
        {lines.length === 0 ? <T v="body" color={c.textMuted} style={{ marginBottom: space.md }}>No items yet. Search or scan material and services.</T> : null}
        <View style={{ gap: space.sm }}>
          {lines.map((l) => {
            const over = l.isMaterial && l.stock != null && l.qty > l.stock;
            return (
              <Card key={l.key} pad="md" style={{ gap: space.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <T v="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>{l.name}</T>
                  {can('tools.calculator') ? <IconButton icon="calculator" tone="soft" label="Calculate area" size={20} onPress={() => setCalcFor(l.key)} /> : null}
                  <IconButton icon="trash-outline" label={`Remove ${l.name}`} size={20} onPress={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />
                </View>
                <View style={{ flexDirection: 'row', gap: space.md }}>
                  <Field style={{ flex: 1, marginBottom: 0 }} label={`Qty (${UNIT_LABEL[l.unit] || l.unit || 'unit'})`} value={l.qty ? String(l.qty) : ''} onChangeText={(v) => setLine(l.key, { qty: num(v) })} keyboardType="decimal-pad" />
                  <Field style={{ flex: 1, marginBottom: 0 }} label="Rate" value={l.price ? String(l.price) : ''} onChangeText={(v) => setLine(l.key, { price: num(v) })} keyboardType="decimal-pad" />
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  {over ? <Badge label={`Only ${Fmt.qty(l.stock!)} in stock`} tone="warning" icon="warning" /> : <View />}
                  <T v="bodyStrong">{Fmt.money(Math.round(l.qty * l.price))}</T>
                </View>
              </Card>
            );
          })}
        </View>
        {err ? <T v="caption" color={c.danger} style={{ marginTop: space.sm }}>{err}</T> : null}
        <Button variant="soft" icon="add" label="Add item" onPress={() => setPick(true)} block style={{ marginTop: space.md }} />

        <SectionHeader title="Charges" />
        {hasCalc ? <Card pad="md" style={{ marginBottom: space.lg }}><ToggleRow label="Show calculation on invoice" hint={showCalc ? 'Rooms, deductions and wastage are printed under the items' : 'Off: only the quantity is shown. The calculation stays saved.'} value={showCalc} onChange={setShowCalc} /></Card> : null}
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Field style={{ flex: 1 }} label="Discount" value={discount} onChangeText={setDiscount} keyboardType="decimal-pad" placeholder="0" icon="pricetag-outline" />
          <Field style={{ flex: 1 }} label="Tax %" value={taxRate} onChangeText={setTaxRate} keyboardType="decimal-pad" placeholder="0" icon="receipt-outline" />
        </View>
        <T v="label" color={c.textMuted} style={{ marginBottom: 8 }}>{isQuote ? 'Valid for' : 'Payment due'}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>
          {(isQuote ? [7, 15, 30] : [0, 7, 15, 30]).map((d) => <Chip key={d} label={d === 0 ? 'No due date' : `${d} days`} selected={days === d} onPress={() => setDays(d)} />)}
        </View>

        {!isQuote ? (
          <>
            <Field label="Received now" value={paid} onChangeText={setPaid} keyboardType="decimal-pad" placeholder="0" icon="cash-outline" right={totals.total > 0 ? <Button size="sm" variant="soft" label="Full" onPress={() => setPaid(String(totals.total))} /> : undefined} />
            {paidNum > 0 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>{PAY_METHODS.map((m) => <Chip key={m} label={METHOD_LABEL[m]} selected={method === m} onPress={() => setMethod(m)} />)}</View> : null}
          </>
        ) : null}
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder={isQuote ? 'Terms, scope of work, advance required…' : 'Optional'} />
      </Screen>

      <ProductSheet visible={pick} onClose={() => setPick(false)} onPick={addProduct} multi />
      <CalculatorSheet visible={calcFor !== null} onClose={() => setCalcFor(null)} applyLabel={calcFor === -1 ? 'Add as custom line' : 'Use this area'}
        unit={calcFor != null && calcFor !== -1 ? lines.find((l) => l.key === calcFor)?.unit || 'sqft' : 'sqft'}
        initial={calcFor != null && calcFor !== -1 ? calcs[calcFor] ?? null : null}
        onApply={(r) => {
          if (calcFor === -1) { const k = seq++; setLines((ls) => [...ls, { key: k, productId: null, name: `Area work — ${r.note}`, unit: 'sqft', qty: r.sqft, price: 0, cost: 0, stock: null, isMaterial: false }]); setCalcs((m) => ({ ...m, [k]: r.state })); }
          else if (calcFor != null) { setLine(calcFor, { qty: r.qty }); setCalcs((m) => ({ ...m, [calcFor]: r.state })); }
        }} />
    </View>
  );
}
