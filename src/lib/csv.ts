// CSV export / import. Pure TypeScript.
import type { Customer, Product } from '../db/types';
import type { BillRow } from '../db/repo';
import { CREDIT } from './brand';

const esc = (v: unknown) => {
  let s = v == null ? '' : String(v);
  // Neutralise spreadsheet formula injection (=, +, -, @ at the start of a cell)
  if (/^[=+\-@]/.test(s) && !/^[+\-]?\d[\d\s.,-]*$/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (head: string[], rows: unknown[][]) => [head.join(','), ...rows.map((r) => r.map(esc).join(',')), '', esc(`Exported from MS StoneLine - ${CREDIT}`)].join('\r\n');
const d = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const CUSTOMER_COLUMNS = ['name', 'phone', 'city', 'address', 'notes'] as const;
export const customersToCsv = (list: Customer[]) => toCsv([...CUSTOMER_COLUMNS], list.map((c) => [c.name, c.phone, c.city, c.address, c.notes]));
export const PRODUCT_COLUMNS = ['name', 'type', 'category', 'unit', 'size', 'price', 'cost', 'stock', 'low_stock', 'barcode'] as const;
export const productsToCsv = (list: Product[]) => toCsv([...PRODUCT_COLUMNS], list.map((p) => [p.name, p.type, p.category, p.unit, p.size, p.price, p.cost, p.stock, p.lowStock, p.barcode]));
export const billsToCsv = (list: BillRow[]) => toCsv(['number', 'date', 'customer', 'site', 'subtotal', 'discount', 'tax', 'total', 'paid', 'balance', 'status'], list.map((b) => [b.number, d(b.date), b.customerName, b.siteName, b.subtotal, b.discount, b.tax, b.total, b.paid, b.total - b.paid, b.status]));

/** RFC-4180-style parser: quoted fields, escaped quotes, CRLF/LF, BOM. Returns rows of cells. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && src[i + 1] === '\n') i++; row.push(cell); cell = ''; rows.push(row); row = []; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const ALIASES: Record<string, string> = {
  name: 'name', fullname: 'name', 'full name': 'name', customer: 'name', 'customer name': 'name', 'display name': 'name',
  phone: 'phone', mobile: 'phone', 'phone number': 'phone', cell: 'phone', whatsapp: 'phone', 'mobile number': 'phone',
  city: 'city', town: 'city', address: 'address', notes: 'notes', note: 'notes',
};
export interface ImportRow { name: string; phone: string; city: string; address: string; notes: string }
export interface ImportParse { rows: ImportRow[]; skipped: number; error?: 'empty' | 'noName' }

export function parseCustomerCsv(text: string): ImportParse {
  const table = parseCsv(text);
  if (table.length < 2) return { rows: [], skipped: 0, error: 'empty' };
  const header = table[0].map((h) => ALIASES[h.trim().toLowerCase()] || '');
  if (!header.includes('name')) return { rows: [], skipped: 0, error: 'noName' };
  const rows: ImportRow[] = []; let skipped = 0;
  for (const cells of table.slice(1)) {
    const g = (k: string) => { const i = header.indexOf(k); return i >= 0 ? (cells[i] || '').trim() : ''; };
    const name = g('name');
    if (!name || name.startsWith('Exported from MS StoneLine')) { skipped++; continue; }
    rows.push({ name, phone: g('phone'), city: g('city'), address: g('address'), notes: g('notes') });
  }
  return { rows, skipped };
}
