// Reusable domain components built from the kit: rows and cards for customers, bills, products, sites; payment sheet.
import React, { memo, useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../ctx/ThemeContext';
import { Avatar, Badge, Button, Card, Chip, Field, IconTile, Pressy, Progress, T } from './kit';
import { Sheet } from './Sheet';
import { BILL_STATUS_META, CATEGORY_ICON, METHOD_LABEL, QUOTE_STATUS_META, SITE_STATUS_META } from './meta';
import { PAY_METHODS, PayMethod, Product, UNIT_LABEL, CustomerWithBalance } from '../db/types';
import type { BillRow, QuoteRow, SiteRow } from '../db/repo';
import { Fmt } from '../lib/format';
import { radius, space } from '../lib/theme';
import { daysFromToday } from '../lib/dates';
import { measureLines } from '../lib/measure';
import type { CalcDetails } from '../db/types';

export const CustomerRow = memo(function CustomerRow({ customer, onPress, onLongPress, onCall }: { customer: CustomerWithBalance; onPress: () => void; onLongPress: () => void; onCall?: () => void }) {
  const { c } = useTheme();
  const sub = [customer.city, customer.phone].filter(Boolean).join(' · ') || customer.address || 'No contact details';
  return (
    <Card onPress={onPress} onLongPress={onLongPress} pad="md" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Avatar name={customer.name} size={48} />
      <View style={{ flex: 1, gap: 3 }}>
        <T v="bodyStrong" numberOfLines={1}>{customer.name}</T>
        <T v="caption" color={c.textMuted} numberOfLines={1}>{sub}</T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        {customer.balance > 0 ? <><T v="bodyStrong" color={c.danger}>{Fmt.money(customer.balance)}</T><T v="caption" color={c.textFaint}>due</T></> : customer.balance < 0 ? <><T v="bodyStrong" color={c.success}>{Fmt.money(-customer.balance)}</T><T v="caption" color={c.textFaint}>credit</T></> : onCall && customer.phone ? null : <Ionicons name="chevron-forward" size={18} color={c.textFaint} />}
      </View>
    </Card>
  );
});

export const BillCard = memo(function BillCard({ bill, onPress, onLongPress }: { bill: BillRow; onPress: () => void; onLongPress?: () => void }) {
  const { c } = useTheme();
  const m = BILL_STATUS_META[bill.status];
  const late = bill.status !== 'paid' && bill.dueDate ? daysFromToday(bill.dueDate) : null;
  return (
    <Card onPress={onPress} onLongPress={onLongPress} pad="md" style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <IconTile icon="receipt" color={m.tone === 'success' ? c.success : m.tone === 'warning' ? c.warning : c.danger} />
        <View style={{ flex: 1 }}>
          <T v="bodyStrong" numberOfLines={1}>{bill.customerName}</T>
          <T v="caption" color={c.textMuted} numberOfLines={1}>{bill.number} · {Fmt.date(bill.date, true)}{bill.siteName ? ` · ${bill.siteName}` : ''}</T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <T v="bodyStrong">{Fmt.money(bill.total)}</T>
          <Badge label={m.label} tone={m.tone} />
        </View>
      </View>
      {bill.status !== 'paid' ? <T v="caption" color={late != null && late < 0 ? c.danger : c.textMuted}>{Fmt.money(bill.total - bill.paid)} due{late != null ? (late < 0 ? ` · ${-late} day${late === -1 ? '' : 's'} overdue` : late === 0 ? ' · due today' : ` · in ${late} day${late === 1 ? '' : 's'}`) : ''}</T> : null}
    </Card>
  );
});

export const QuoteCard = memo(function QuoteCard({ q, onPress }: { q: QuoteRow; onPress: () => void }) {
  const { c } = useTheme();
  const m = QUOTE_STATUS_META[q.status];
  return (
    <Card onPress={onPress} pad="md" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <IconTile icon="document-text" color={c.accent} />
      <View style={{ flex: 1 }}>
        <T v="bodyStrong" numberOfLines={1}>{q.customerName}</T>
        <T v="caption" color={c.textMuted} numberOfLines={1}>{q.number} · {Fmt.date(q.date, true)}{q.siteName ? ` · ${q.siteName}` : ''}</T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}><T v="bodyStrong">{Fmt.money(q.total)}</T><Badge label={m.label} tone={m.tone} /></View>
    </Card>
  );
});

export const ProductRow = memo(function ProductRow({ p, onPress, onLongPress }: { p: Product; onPress: () => void; onLongPress?: () => void }) {
  const { c } = useTheme();
  const low = p.type === 'material' && p.lowStock > 0 && p.stock <= p.lowStock;
  const out = p.type === 'material' && p.stock <= 0;
  return (
    <Card onPress={onPress} onLongPress={onLongPress} pad="md" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <IconTile icon={CATEGORY_ICON[p.category] ?? (p.type === 'service' ? 'hammer' : 'cube')} color={p.type === 'service' ? c.accent : c.primary} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="bodyStrong" numberOfLines={1}>{p.name}</T>
        <T v="caption" color={c.textMuted} numberOfLines={1}>{[p.category, p.size].filter(Boolean).join(' · ') || (p.type === 'service' ? 'Service' : 'Material')}</T>
        {p.type === 'material' ? <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><T v="caption" color={out ? c.danger : low ? c.warning : c.textMuted}>{Fmt.qty(p.stock)} {UNIT_LABEL[p.unit]} in stock</T>{out ? <Badge label="Out" tone="danger" /> : low ? <Badge label="Low" tone="warning" /> : null}</View> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}><T v="bodyStrong">{Fmt.money(p.price)}</T><T v="caption" color={c.textFaint}>per {UNIT_LABEL[p.unit]}</T></View>
    </Card>
  );
});

export const SiteCard = memo(function SiteCard({ s, onPress, onLongPress }: { s: SiteRow; onPress: () => void; onLongPress?: () => void }) {
  const { c } = useTheme();
  const m = SITE_STATUS_META[s.status];
  const pct = s.tasksTotal ? Math.round((s.tasksDone / s.tasksTotal) * 100) : 0;
  return (
    <Card onPress={onPress} onLongPress={onLongPress} pad="md" style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <IconTile icon="home" color={m.color(c)} />
        <View style={{ flex: 1 }}>
          <T v="bodyStrong" numberOfLines={1}>{s.name}</T>
          <T v="caption" color={c.textMuted} numberOfLines={1}>{[s.customerName, s.workType, s.areaSqft ? `${Fmt.qty(s.areaSqft)} sq ft` : ''].filter(Boolean).join(' · ')}</T>
        </View>
        <Badge label={m.label} tone={m.tone} />
      </View>
      {s.tasksTotal ? <View style={{ gap: 4 }}><Progress value={pct} tone={s.status === 'completed' ? 'success' : 'primary'} /><T v="caption" color={c.textFaint}>{s.tasksDone} of {s.tasksTotal} stages done</T></View> : null}
    </Card>
  );
});

export function StatTile({ label, value, tone, icon, onPress, sub }: { label: string; value: string; tone?: string; icon?: React.ComponentProps<typeof Ionicons>['name']; onPress?: () => void; sub?: string }) {
  const { c } = useTheme();
  return (
    <Card onPress={onPress} pad="md" style={{ flex: 1, gap: 4 }}>
      {icon ? <Ionicons name={icon} size={20} color={tone ?? c.primary} /> : null}
      <T v="heading" numberOfLines={1} color={tone}>{value}</T>
      <T v="caption" color={c.textMuted} numberOfLines={1}>{label}</T>
      {sub ? <T v="caption" color={c.textFaint} numberOfLines={1}>{sub}</T> : null}
    </Card>
  );
}

/** Record a payment: amount + method + note. onSave gets the amount (caller caps it). */
export function PaymentSheet({ visible, onClose, onSave, title = 'Receive payment', suggested = 0, hint, saveLabel = 'Save payment' }: { visible: boolean; onClose: () => void; onSave: (amount: number, method: PayMethod, note: string) => Promise<void> | void; title?: string; suggested?: number; hint?: string; saveLabel?: string }) {
  const { c } = useTheme();
  const [amount, setAmount] = useState(''); const [method, setMethod] = useState<PayMethod>('cash'); const [note, setNote] = useState(''); const [err, setErr] = useState('');
  React.useEffect(() => { if (visible) { setAmount(suggested > 0 ? String(suggested) : ''); setErr(''); setNote(''); } }, [visible, suggested]);
  const save = async () => {
    const n = Number(amount.replace(/[^\d.]/g, ''));
    if (!(n > 0)) { setErr('Enter an amount'); return; }
    await onSave(Math.round(n), method, note.trim()); onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={title} footer={<Button block icon="checkmark" label={saveLabel} onPress={save} />}>
      {hint ? <T v="caption" color={c.textMuted} style={{ marginBottom: space.md }}>{hint}</T> : null}
      <Field label="Amount" value={amount} onChangeText={(v) => { setAmount(v); setErr(''); }} keyboardType="decimal-pad" placeholder="0" icon="cash-outline" error={err || undefined} autoFocus />
      <T v="label" color={c.textMuted} style={{ marginBottom: 8 }}>Method</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>{PAY_METHODS.map((m) => <Chip key={m} label={METHOD_LABEL[m]} selected={method === m} onPress={() => setMethod(m)} />)}</View>
      <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. cheque no., receipt no." />
    </Sheet>
  );
}

export function InfoLine({ icon, text, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressy onPress={onPress} disabled={!onPress} haptics="tap" scale={0.99} accessibilityLabel={text} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 36 }}>
      <Ionicons name={icon} size={18} color={c.textFaint} /><T v="body" color={onPress ? c.primary : c.text} style={{ flex: 1 }}>{text}</T>
    </Pressy>
  );
}
export const Divider = () => { const { c } = useTheme(); return <View style={{ height: 1, backgroundColor: c.border, marginVertical: space.sm, borderRadius: radius.sm }} />; };

/** The measurement sheet under an item: areas, deductions, wastage and the total square feet. */
export function MeasureBlock({ calc, qty, compact }: { calc: CalcDetails | null | undefined; qty: number; compact?: boolean }) {
  const { c } = useTheme();
  const lines = measureLines(calc, qty);
  if (!lines.length) return null;
  return (
    <View style={{ marginTop: 6, padding: compact ? 8 : 10, backgroundColor: c.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, gap: 1 }}>
      {lines.map((l, i) => <T key={i} v="caption" color={l.kind === 'head' ? c.textMuted : l.kind === 'total' ? c.text : c.textMuted} style={{ paddingLeft: l.kind === 'head' ? 0 : 14, fontFamily: undefined }}>{l.text}</T>)}
    </View>
  );
}
