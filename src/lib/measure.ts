// Measurement sheets: the areas, deductions and wastage behind a quantity, formatted for screens, PDFs and WhatsApp text.
import type { CalcDetails, CalcRow } from '../db/types';
import { Fmt } from './format';

export const rowArea = (r: CalcRow) => Math.round((Number(r.l) || 0) * (Number(r.w) || 0) * 100) / 100;

/** Net area before wastage, wastage, and the total that goes on the bill. */
export function calcTotals(c: CalcDetails) {
  const gross = c.areas.reduce((s, r) => s + rowArea(r), 0);
  const cut = c.deducts.reduce((s, r) => s + rowArea(r), 0);
  const net = Math.max(0, gross - cut);
  const wastage = net * Math.max(0, Number(c.waste) || 0) / 100;
  return { gross, cut, net, wastage, total: Math.round((net + wastage) * 100) / 100 };
}

export interface MeasureLine { kind: 'head' | 'row' | 'total'; text: string }

/** Printable breakdown, one entry per line:  Areas / Hall = 12 h × 10 w = 120 sq ft / Deduction / … / Wastage +10% / Total. */
export function measureLines(c: CalcDetails | null | undefined, qty: number): MeasureLine[] {
  if (!c) return [];
  const row = (r: CalcRow, fallback: string): MeasureLine => ({ kind: 'row', text: `${r.label || fallback} = ${Fmt.qty(r.l)} h × ${Fmt.qty(r.w)} w = ${Fmt.qty(rowArea(r))} sq ft` });
  const out: MeasureLine[] = [];
  if (c.areas.length) { out.push({ kind: 'head', text: 'Areas' }); c.areas.forEach((r) => out.push(row(r, 'Area'))); }
  if (c.deducts.length) { out.push({ kind: 'head', text: 'Deduction' }); c.deducts.forEach((r) => out.push(row(r, 'Door / cut'))); }
  if (c.waste) out.push({ kind: 'row', text: `Wastage = +${Fmt.qty(c.waste)}%` });
  out.push({ kind: 'total', text: `Total sq ft = ${Fmt.qty(qty)}` });
  return out;
}

/** One-line version for WhatsApp / SMS text. */
export function measureOneLine(c: CalcDetails | null | undefined, qty: number): string {
  if (!c) return '';
  const part = (r: CalcRow, f: string) => `${r.label || f} ${Fmt.qty(r.l)}×${Fmt.qty(r.w)}=${Fmt.qty(rowArea(r))}`;
  const bits = [c.areas.map((r) => part(r, 'Area')).join(', ')];
  if (c.deducts.length) bits.push('less ' + c.deducts.map((r) => part(r, 'Cut')).join(', '));
  if (c.waste) bits.push(`+${Fmt.qty(c.waste)}% wastage`);
  return `${bits.join('; ')} → ${Fmt.qty(qty)} sq ft`;
}
