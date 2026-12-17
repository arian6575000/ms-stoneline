// PDF documents via expo-print: invoices, quotations and account statements. Every PDF carries the company credit in its footer.
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { BillItem, Customer, Payment, QuoteItem, Settings, Site } from '../db/types';
import type { BillRow, LedgerEntry, QuoteRow } from '../db/repo';
import { Fmt } from './format';
import { CREDIT } from './brand';
import { UNIT_LABEL } from '../db/types';
import { calcShort, calcView, parseCalc } from './tileCalc';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]!));
type Biz = Pick<Settings, 'businessName' | 'phone' | 'address' | 'invoiceFooter' | 'currency'>;

const CSS = `
  @page { margin: 26px 26px 60px; }
  body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; color: #16201E; font-size: 12px; }
  h1 { margin: 0; font-size: 22px; letter-spacing: -.4px; } .muted { color: #5B6764; } .r { text-align: right; }
  .top { display: flex; justify-content: space-between; border-bottom: 3px solid #12615A; padding-bottom: 12px; }
  .tag { display: inline-block; background: #DBF0EC; color: #0B4A44; border-radius: 6px; padding: 3px 8px; font-weight: 700; font-size: 11px; letter-spacing: .6px; text-transform: uppercase; }
  .two { display: flex; gap: 24px; margin: 16px 0; } .two > div { flex: 1; }
  .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: .8px; color: #5B6764; margin-bottom: 3px; }
  table { width: 100%; border-collapse: collapse; } th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .6px; color: #5B6764; padding: 8px 6px; background: #F6F7F5; border-bottom: 1px solid #E0E4DE; }
  td { padding: 8px 6px; border-bottom: 1px solid #E0E4DE; vertical-align: top; } td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
  .tot { margin-left: auto; width: 55%; margin-top: 12px; } .tot td { border: 0; padding: 4px 6px; } .tot tr.g td { border-top: 2px solid #12615A; font-weight: 800; font-size: 14px; padding-top: 8px; }
  .due td { color: #C73A37; font-weight: 700; }
  .note { margin-top: 18px; padding: 10px 12px; background: #F6F7F5; border-radius: 8px; white-space: pre-wrap; }
  footer { position: fixed; bottom: 0; left: 0; right: 0; text-align: center; font-size: 10px; color: #5B6764; border-top: 1px solid #E0E4DE; padding-top: 8px; }
  .ms { margin-top: 10px; page-break-inside: avoid; } .ms h3 { margin: 0 0 4px; font-size: 12px; } .ms .zn { font-size: 10px; text-transform: uppercase; letter-spacing: .6px; color: #5B6764; margin: 8px 0 2px; }
  .ms td { padding: 4px 6px; } .ms tr.cut td { color: #C73A37; } .ms tr.sum td { font-weight: 700; border-top: 1px solid #E0E4DE; }
  .st { display:inline-block; padding:2px 8px; border-radius: 6px; font-weight: 700; font-size: 11px; }
`;
const wrap = (body: string, footerText: string) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}<footer>${esc(footerText)}<br/>${esc(CREDIT)}</footer></body></html>`;
const header = (b: Biz, tag: string, number: string, date: string) => `
  <div class="top"><div><h1>${esc(b.businessName)}</h1><div class="muted">${esc([b.address, b.phone].filter(Boolean).join(' · '))}</div></div>
  <div class="r"><span class="tag">${esc(tag)}</span><div style="font-size:16px;font-weight:800;margin-top:6px">${esc(number)}</div><div class="muted">${esc(date)}</div></div></div>`;

const linesTable = (items: { name: string; unit: string; qty: number; price: number; total: number }[]) => `
  <table><tr><th>#</th><th>Description</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr>
  ${items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.name)}</td><td class="n">${esc(Fmt.qty(i.qty))} ${esc(UNIT_LABEL[i.unit] || i.unit)}</td><td class="n">${Fmt.money(i.price)}</td><td class="n">${Fmt.money(i.total)}</td></tr>`).join('')}</table>`;

const totals = (d: { subtotal: number; discount: number; taxRate: number; tax: number; total: number }, extra = '') => `
  <table class="tot">
    <tr><td class="muted">Subtotal</td><td class="n">${Fmt.money(d.subtotal)}</td></tr>
    ${d.discount ? `<tr><td class="muted">Discount</td><td class="n">- ${Fmt.money(d.discount)}</td></tr>` : ''}
    ${d.tax ? `<tr><td class="muted">Tax (${esc(Fmt.qty(d.taxRate))}%)</td><td class="n">${Fmt.money(d.tax)}</td></tr>` : ''}
    <tr class="g"><td>Total</td><td class="n">${Fmt.money(d.total)}</td></tr>${extra}
  </table>`;

const party = (c: Customer | null, site: Site | null) => `
  <div class="two"><div><div class="lbl">Bill to</div><b>${esc(c?.name || 'Walk-in customer')}</b><div class="muted">${esc([c?.phone, c?.address].filter(Boolean).join(' · '))}</div></div>
  ${site ? `<div><div class="lbl">Site</div><b>${esc(site.name)}</b><div class="muted">${esc([site.workType, site.areaSqft ? `${Fmt.qty(site.areaSqft)} sq ft` : '', site.address].filter(Boolean).join(' · '))}</div></div>` : '<div></div>'}</div>`;

/** "Measurement sheet": the saved calculation of every line that has one (rooms, deductions, wastage, pieces, boxes). */
export function measurementHtml(items: { name: string; calcJson: string }[]): string {
  const blocks = items.map((it) => {
    const st = parseCalc(it.calcJson); if (!st) return '';
    const v = calcView(st); if (!v.zones.some((z) => z.rows.length)) return '';
    const zones = v.zones.filter((z) => z.rows.length).map((z) => `
      ${v.zones.length > 1 || z.tile ? `<div class="zn">${esc(v.zones.length > 1 ? z.name : '')}${v.zones.length > 1 && z.tile ? ' · ' : ''}${z.tile ? `Tile ${esc(z.tile)}` : ''}</div>` : ''}
      <table>${z.rows.map((r) => `<tr class="${r.cut ? 'cut' : ''}"><td>${esc(r.label)}</td><td class="muted">${esc(r.dims)}</td><td class="n">${r.cut ? '− ' : ''}${esc(Fmt.qty(r.area))} ${esc(v.unit)}</td></tr>`).join('')}
      <tr class="sum"><td colspan="2">Net area</td><td class="n">${esc(Fmt.qty(z.net))} ${esc(v.unit)}</td></tr>
      <tr><td colspan="2">Wastage (${esc(Fmt.qty(z.wastePct))}%)</td><td class="n">+ ${esc(Fmt.qty(z.wastage))} ${esc(v.unit)}</td></tr>
      <tr class="sum"><td colspan="2">Order quantity</td><td class="n">${esc(Fmt.qty(z.total))} ${esc(v.unit)}</td></tr>
      ${z.pieces ? `<tr><td colspan="2">Tiles</td><td class="n">${z.pieces} pcs</td></tr>` : ''}${z.boxes ? `<tr><td colspan="2">Boxes</td><td class="n">${z.boxes}</td></tr>` : ''}</table>`).join('');
    return `<div class="ms"><h3>${esc(it.name)}</h3>${zones}</div>`;
  }).join('');
  return blocks ? `<div class="lbl" style="margin-top:18px">Measurement sheet</div>${blocks}` : '';
}

export function invoiceHtml(b: BillRow, items: BillItem[], payments: Payment[], c: Customer | null, site: Site | null, s: Biz): string {
  const due = b.total - b.paid;
  const extra = `<tr><td class="muted">Paid</td><td class="n">${Fmt.money(b.paid)}</td></tr>${due > 0 ? `<tr class="due"><td>Balance due</td><td class="n">${Fmt.money(due)}</td></tr>` : '<tr><td colspan="2" class="r"><span class="st" style="background:#DCF7EC;color:#046C4E">PAID IN FULL</span></td></tr>'}`;
  const pay = payments.length ? `<div class="lbl" style="margin-top:18px">Payments received</div><table>${payments.map((p) => `<tr><td>${esc(Fmt.date(p.date, true))}</td><td>${esc(p.method)}</td><td class="n">${Fmt.money(p.amount)}</td></tr>`).join('')}</table>` : '';
  return wrap(`${header(s, 'Invoice', b.number, Fmt.date(b.date))}${party(c, site)}${b.dueDate ? `<div class="muted" style="margin-bottom:8px">Due date: <b>${esc(Fmt.date(b.dueDate))}</b></div>` : ''}${linesTable(items)}${totals(b, extra)}${b.showCalc ? measurementHtml(items) : ''}${pay}${b.notes ? `<div class="note">${esc(b.notes)}</div>` : ''}`, s.invoiceFooter);
}

export function quotationHtml(q: QuoteRow, items: QuoteItem[], c: Customer | null, site: Site | null, s: Biz): string {
  return wrap(`${header(s, 'Quotation', q.number, Fmt.date(q.date))}${party(c, site)}${q.validUntil ? `<div class="muted" style="margin-bottom:8px">Valid until: <b>${esc(Fmt.date(q.validUntil))}</b></div>` : ''}${linesTable(items)}${totals(q)}${q.showCalc ? measurementHtml(items) : ''}${q.notes ? `<div class="note">${esc(q.notes)}</div>` : ''}`, s.invoiceFooter);
}

/** Account statement for a customer or supplier. `entries` oldest → newest; debit = billed/purchased, credit = paid. */
export function statementHtml(title: string, name: string, phone: string, entries: LedgerEntry[], s: Biz): string {
  let run = 0;
  const rows = entries.map((e) => { run += e.debit - e.credit; return `<tr><td>${esc(Fmt.date(e.at, true))}</td><td>${esc(e.title)}</td><td class="n">${e.debit ? Fmt.money(e.debit) : ''}</td><td class="n">${e.credit ? Fmt.money(e.credit) : ''}</td><td class="n">${Fmt.money(run)}</td></tr>`; }).join('');
  return wrap(`${header(s, title, name, Fmt.date(Date.now()))}<div class="muted" style="margin:10px 0">${esc(phone)}</div>
    <table><tr><th>Date</th><th>Details</th><th class="n">Billed</th><th class="n">Paid</th><th class="n">Balance</th></tr>${rows || '<tr><td colspan="5" class="muted">No transactions.</td></tr>'}</table>
    <table class="tot"><tr class="g"><td>${run > 0 ? 'Balance due' : 'Balance'}</td><td class="n">${Fmt.money(run)}</td></tr></table>`, s.invoiceFooter);
}

export async function sharePdf(html: string, fileName: string) {
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: fileName, UTI: 'com.adobe.pdf' });
}

/** Indented calculation lines under an item in share texts. */
export function itemCalcLines(json: string): string[] {
  const st = parseCalc(json); return st ? calcShort(calcView(st)).map((l) => `   ${l}`) : [];
}

/** Short WhatsApp / SMS text for a bill. */
export function billText(b: BillRow, items: BillItem[], s: Biz): string {
  const lines = items.flatMap((i) => [`• ${i.name} — ${Fmt.qty(i.qty)} ${UNIT_LABEL[i.unit] || i.unit} × ${Fmt.money(i.price)}`, ...(b.showCalc ? itemCalcLines(i.calcJson) : [])]);
  const due = b.total - b.paid;
  return [`*${s.businessName}*`, `Invoice ${b.number} · ${Fmt.date(b.date, true)}`, '', ...lines, '', `Total: ${Fmt.money(b.total)}`, `Paid: ${Fmt.money(b.paid)}`, due > 0 ? `*Balance due: ${Fmt.money(due)}*` : 'Paid in full ✔', '', s.invoiceFooter].join('\n');
}
