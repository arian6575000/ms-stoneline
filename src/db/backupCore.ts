// Backup / restore. One JSON document: { app, by, version, data: { <table>: rows[] }, files? }.
// Attachment files travel inside the backup as data URLs so a restore on a new phone is complete.
// Also imports the data of the OLD MS StoneLine web app (PWA) so existing customers, stock and bills carry over.
import { getDb, Repo, statusFor } from './repo';
import { DEFAULT_SETTINGS } from './types';
import { CREDIT } from '../lib/brand';

export interface FileIO {
  toDataUrl(file: string): Promise<string | null>;
  fromDataUrl(dataUrl: string, nameHint: string): Promise<string>;
}

export const BACKUP_APP = 'MS StoneLine';
export const BACKUP_VERSION = 1;

// Parents before children so foreign keys hold on restore.
export const TABLES = [
  'customers', 'sites', 'site_tasks', 'products', 'stock_log', 'bills', 'bill_items', 'payments', 'quotations', 'quotation_items',
  'suppliers', 'purchases', 'purchase_items', 'supplier_payments', 'employees', 'attendance', 'employee_payments', 'expenses', 'attachments', 'calc_history',
] as const;
type Table = (typeof TABLES)[number];

const COLS: Record<Table, string[]> = {
  customers: ['id', 'name', 'phone', 'city', 'address', 'notes', 'created_at', 'updated_at'],
  sites: ['id', 'customer_id', 'name', 'address', 'work_type', 'area_sqft', 'status', 'start_date', 'end_date', 'budget', 'notes', 'created_at', 'updated_at'],
  site_tasks: ['id', 'site_id', 'title', 'done', 'done_at', 'sort'],
  products: ['id', 'name', 'type', 'category', 'unit', 'price', 'cost', 'stock', 'low_stock', 'barcode', 'size', 'notes', 'created_at', 'updated_at'],
  stock_log: ['id', 'product_id', 'change', 'reason', 'ref', 'at'],
  bills: ['id', 'number', 'customer_id', 'site_id', 'date', 'due_date', 'subtotal', 'discount', 'tax_rate', 'tax', 'total', 'paid', 'status', 'notes', 'show_calc', 'created_at'],
  bill_items: ['id', 'bill_id', 'product_id', 'name', 'unit', 'qty', 'price', 'cost', 'total', 'calc_json'],
  payments: ['id', 'bill_id', 'customer_id', 'amount', 'method', 'date', 'note', 'created_at'],
  quotations: ['id', 'number', 'customer_id', 'site_id', 'date', 'valid_until', 'subtotal', 'discount', 'tax_rate', 'tax', 'total', 'status', 'notes', 'bill_id', 'show_calc', 'created_at'],
  quotation_items: ['id', 'quotation_id', 'product_id', 'name', 'unit', 'qty', 'price', 'cost', 'total', 'calc_json'],
  suppliers: ['id', 'name', 'phone', 'city', 'address', 'notes', 'created_at'],
  purchases: ['id', 'supplier_id', 'date', 'total', 'paid', 'notes', 'created_at'],
  purchase_items: ['id', 'purchase_id', 'product_id', 'name', 'qty', 'cost', 'total'],
  supplier_payments: ['id', 'supplier_id', 'purchase_id', 'amount', 'method', 'date', 'note'],
  employees: ['id', 'name', 'phone', 'role', 'pay_type', 'rate', 'active', 'created_at'],
  attendance: ['id', 'employee_id', 'date', 'status', 'site_id'],
  employee_payments: ['id', 'employee_id', 'kind', 'amount', 'date', 'note'],
  expenses: ['id', 'category', 'amount', 'date', 'payee', 'note', 'site_id', 'created_at'],
  attachments: ['id', 'site_id', 'customer_id', 'kind', 'name', 'file', 'mime', 'size', 'created_at'],
  calc_history: ['id', 'title', 'summary', 'total', 'state_json', 'created_at', 'updated_at'],
};
/** Foreign-key column → parent table (used to remap ids on merge). */
const FK: Record<string, Table> = {
  customer_id: 'customers', site_id: 'sites', product_id: 'products', bill_id: 'bills', quotation_id: 'quotations',
  supplier_id: 'suppliers', purchase_id: 'purchases', employee_id: 'employees',
};

export async function exportAll(files: FileIO) {
  const db = getDb();
  const data: Record<string, any[]> = {};
  for (const t of TABLES) data[t] = await db.getAllAsync<any>(`SELECT * FROM ${t} ORDER BY id`);
  const blobs: Record<string, string> = {};
  for (const a of data.attachments) {
    const u = await files.toDataUrl(a.file);
    if (u) blobs[a.file] = u;
  }
  return { app: BACKUP_APP, by: CREDIT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), settings: await Repo.getSettings(), data, files: blobs };
}

export type RestoreSummary = Record<Table, number>;

export function validateBackup(p: any): string | null {
  if (!p || typeof p !== 'object') return 'invalidBackup';
  if (p.app !== BACKUP_APP) return 'notStoneLineBackup';
  if (!p.data || typeof p.data !== 'object') return 'invalidBackup';
  for (const t of TABLES) if (p.data[t] !== undefined && !Array.isArray(p.data[t])) return 'invalidBackup';
  return null;
}

/**
 * replace: wipe everything, then load the backup with the original ids.
 * merge: keep existing data; backup rows get fresh ids (relations are remapped).
 */
export async function importAll(p: any, mode: 'merge' | 'replace', files: FileIO): Promise<RestoreSummary> {
  const bad = validateBackup(p);
  if (bad) throw new Error(bad);
  const db = getDb();
  const summary = Object.fromEntries(TABLES.map((t) => [t, 0])) as RestoreSummary;

  // Re-create attachment files first (outside the DB transaction); remember the new file names.
  const fileMap = new Map<string, string>();
  for (const a of p.data.attachments || []) {
    const url = p.files?.[a.file];
    if (typeof url === 'string' && url.startsWith('data:')) { try { fileMap.set(a.file, await files.fromDataUrl(url, String(a.name || 'file'))); } catch { /* skip unreadable file */ } }
  }

  await db.withTransactionAsync(async () => {
    if (mode === 'replace') await Repo.eraseAll(true);
    const idMap: Record<string, Map<number, number>> = {};
    const remap = (t: string, old: any) => (old == null ? null : idMap[t]?.get(Number(old)) ?? null);
    for (const t of TABLES) {
      idMap[t] = new Map();
      for (const row of p.data[t] || []) {
        const r: any = { ...row };
        if (t === 'attachments') { if (!fileMap.has(r.file)) continue; r.file = fileMap.get(r.file); }
        if (mode === 'merge') {
          let skip = false;
          for (const [col, parent] of Object.entries(FK)) {
            if (!(col in r)) continue;
            const nv = remap(parent, r[col]);
            if (nv == null && r[col] != null && NOT_NULL_FK.has(`${t}.${col}`)) skip = true;
            r[col] = nv;
          }
          if (skip) continue;
        }
        const cols = COLS[t].filter((c) => !(mode === 'merge' && c === 'id') && c in r);
        const res = await db.runAsync(`INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map((c) => r[c] ?? null));
        if (row.id != null) idMap[t].set(Number(row.id), mode === 'merge' ? res.lastInsertRowId : Number(row.id));
        summary[t]++;
      }
    }
  });

  if (mode === 'replace' && p.settings) await Repo.saveSettings({ ...DEFAULT_SETTINGS, ...p.settings });
  return summary;
}
const NOT_NULL_FK = new Set(['site_tasks.site_id', 'stock_log.product_id', 'bill_items.bill_id', 'quotation_items.quotation_id', 'purchases.supplier_id', 'purchase_items.purchase_id', 'supplier_payments.supplier_id', 'attendance.employee_id', 'employee_payments.employee_id']);

// ───────────────────────── Old web-app (PWA) import ─────────────────────────
export function isLegacyStoneLine(p: any): boolean {
  const d = p?.data ?? p;
  return !!d && typeof d === 'object' && Array.isArray(d.customers) && Array.isArray(d.bills) && (Array.isArray(d.billItems) || Array.isArray(d.products));
}

export interface LegacySummary { customers: number; sites: number; products: number; bills: number; quotations: number; suppliers: number; employees: number; expenses: number }

/** Adds the data of the old StoneLine web app to this phone (always a merge; existing data is untouched). */
export async function importLegacy(payload: any): Promise<LegacySummary> {
  if (!isLegacyStoneLine(payload)) throw new Error('notLegacyBackup');
  const d = payload.data ?? payload;
  const db = getDb();
  const arr = (k: string): any[] => (Array.isArray(d[k]) ? d[k] : []);
  const num = (v: any) => Number(v) || 0;
  const t0 = Date.now();
  const sum: LegacySummary = { customers: 0, sites: 0, products: 0, bills: 0, quotations: 0, suppliers: 0, employees: 0, expenses: 0 };
  const cust = new Map<number, number>(), site = new Map<number, number>(), prod = new Map<number, number>(), supp = new Map<number, number>(), emp = new Map<number, number>(), purch = new Map<number, number>();
  const bill = new Map<number, number>();
  const ts = (v: any) => (Number(v) > 0 ? Number(v) : t0);
  const cid = (v: any) => (v != null ? cust.get(Number(v)) ?? null : null);
  const sid = (v: any) => (v != null ? site.get(Number(v)) ?? null : null);
  const pid = (v: any) => (v != null ? prod.get(Number(v)) ?? null : null);

  await db.withTransactionAsync(async () => {
    for (const c of arr('customers')) { const r = await db.runAsync('INSERT INTO customers (name, phone, city, address, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?)', [String(c.name || 'Customer'), String(c.phone || ''), '', String(c.address || ''), String(c.notes || ''), ts(c.createdAt), ts(c.createdAt)]); cust.set(Number(c.id), r.lastInsertRowId); sum.customers++; }
    for (const s of arr('sites')) {
      const r = await db.runAsync('INSERT INTO sites (customer_id, name, address, work_type, area_sqft, status, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)', [cid(s.customerId), String(s.address || s.name || 'Site'), String(s.address || ''), String(s.workType || 'Other'), num(s.areaSqft), 'active', String(s.notes || ''), ts(s.createdAt), ts(s.createdAt)]);
      site.set(Number(s.id), r.lastInsertRowId); sum.sites++;
    }
    for (const p of arr('products')) {
      const service = p.type === 'service';
      const r = await db.runAsync('INSERT INTO products (name, type, category, unit, price, cost, stock, low_stock, barcode, size, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [String(p.name || 'Item'), service ? 'service' : 'material', String(p.category || ''), legacyUnit(p.unit, service), Math.round(num(p.price)), Math.round(num(p.cost)), service ? 0 : num(p.stock), service ? 0 : num(p.lowStockThreshold), String(p.barcode || ''), '', '', ts(p.createdAt), ts(p.createdAt)]);
      prod.set(Number(p.id), r.lastInsertRowId); sum.products++;
    }
    const s0 = await Repo.getSettings(); let billSeq = s0.billSeq, quoteSeq = s0.quoteSeq;
    const itemsByBill = new Map<number, any[]>(); for (const it of arr('billItems')) { const k = Number(it.billId); if (!itemsByBill.has(k)) itemsByBill.set(k, []); itemsByBill.get(k)!.push(it); }
    for (const b of arr('bills').sort((x, y) => num(x.date) - num(y.date))) {
      const total = Math.round(num(b.total)), paid = Math.min(total, Math.round(num(b.paid)));
      billSeq++;
      const r = await db.runAsync('INSERT INTO bills (number, customer_id, site_id, date, due_date, subtotal, discount, tax_rate, tax, total, paid, status, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [`INV-${String(billSeq).padStart(4, '0')}`, cid(b.customerId), sid(b.siteId), ts(b.date), '', Math.round(num(b.subtotal)), Math.round(num(b.discount)), 0, Math.round(num(b.tax)), total, paid, statusFor(total, paid), String(b.notes || ''), ts(b.createdAt || b.date)]);
      bill.set(Number(b.id), r.lastInsertRowId); sum.bills++;
      for (const it of itemsByBill.get(Number(b.id)) || []) {
        const q = num(it.qty); await db.runAsync('INSERT INTO bill_items (bill_id, product_id, name, unit, qty, price, cost, total) VALUES (?,?,?,?,?,?,?,?)', [r.lastInsertRowId, pid(it.productId), String(it.name || 'Item'), legacyUnit(it.unit, it.type === 'service'), q, Math.round(num(it.price)), 0, Math.round(q * num(it.price) - num(it.discount))]);
      }
    }
    for (const p of arr('payments')) { const b = bill.get(Number(p.billId)); if (!b) continue; await db.runAsync('INSERT INTO payments (bill_id, customer_id, amount, method, date, note, created_at) VALUES (?,?,?,?,?,?,?)', [b, cid(p.customerId), Math.round(num(p.amount)), p.method === 'bank' ? 'bank' : 'cash', ts(p.date), '', ts(p.date)]); }
    const qItems = new Map<number, any[]>(); for (const it of arr('quotationItems')) { const k = Number(it.quotationId); if (!qItems.has(k)) qItems.set(k, []); qItems.get(k)!.push(it); }
    for (const q of arr('quotations').sort((x, y) => num(x.date) - num(y.date))) {
      quoteSeq++;
      const status = q.status === 'pending' ? 'sent' : q.status === 'converted' ? 'converted' : q.status === 'contract' || q.status === 'completed' ? 'accepted' : 'draft';
      const notes = [q.notes, q.terms ? `Terms:\n${q.terms}` : ''].filter(Boolean).join('\n\n');
      const r = await db.runAsync('INSERT INTO quotations (number, customer_id, site_id, date, valid_until, subtotal, discount, tax_rate, tax, total, status, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [`QT-${String(quoteSeq).padStart(4, '0')}`, cid(q.customerId), sid(q.siteId), ts(q.date), '', Math.round(num(q.subtotal)), Math.round(num(q.discount)), 0, Math.round(num(q.tax)), Math.round(num(q.total)), status, notes, ts(q.date)]);
      sum.quotations++;
      for (const it of qItems.get(Number(q.id)) || []) { const n = num(it.qty); await db.runAsync('INSERT INTO quotation_items (quotation_id, product_id, name, unit, qty, price, cost, total) VALUES (?,?,?,?,?,?,?,?)', [r.lastInsertRowId, pid(it.productId), String(it.name || 'Item'), legacyUnit(it.unit, false), n, Math.round(num(it.price)), 0, Math.round(n * num(it.price))]); }
    }
    for (const s of arr('suppliers')) { const r = await db.runAsync('INSERT INTO suppliers (name, phone, city, address, notes, created_at) VALUES (?,?,?,?,?,?)', [String(s.name || 'Supplier'), String(s.phone || ''), '', String(s.address || ''), String(s.notes || ''), ts(s.createdAt)]); supp.set(Number(s.id), r.lastInsertRowId); sum.suppliers++; }
    for (const p of arr('purchases')) {
      const sp = supp.get(Number(p.supplierId)); if (!sp) continue;
      const r = await db.runAsync('INSERT INTO purchases (supplier_id, date, total, paid, notes, created_at) VALUES (?,?,?,?,?,?)', [sp, ts(p.date), Math.round(num(p.total)), Math.round(num(p.paid)), String(p.notes || ''), ts(p.createdAt || p.date)]);
      purch.set(Number(p.id), r.lastInsertRowId);
      for (const it of arr('purchaseItems').filter((x) => Number(x.purchaseId) === Number(p.id))) { const q = num(it.qty); const cost = num(it.cost ?? it.price); await db.runAsync('INSERT INTO purchase_items (purchase_id, product_id, name, qty, cost, total) VALUES (?,?,?,?,?,?)', [r.lastInsertRowId, pid(it.productId), String(it.name || 'Item'), q, Math.round(cost), Math.round(q * cost)]); }
      if (num(p.paid) > 0) await db.runAsync('INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, date, note) VALUES (?,?,?,?,?,?)', [sp, r.lastInsertRowId, Math.round(num(p.paid)), 'cash', ts(p.date), '']);
    }
    // Ledger payments that were not part of a purchase bill (the purchase's own payment was imported above).
    for (const l of arr('supplierLedger')) { if (l.type !== 'payment' || l.refId) continue; const sp = supp.get(Number(l.supplierId)); if (sp) await db.runAsync('INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, date, note) VALUES (?,NULL,?,?,?,?)', [sp, Math.round(num(l.amount)), 'cash', ts(l.date), String(l.description || '')]); }
    for (const e of arr('employees')) {
      const r = await db.runAsync('INSERT INTO employees (name, phone, role, pay_type, rate, active, created_at) VALUES (?,?,?,?,?,1,?)', [String(e.name || 'Staff'), String(e.phone || ''), String(e.role || ''), e.salaryType === 'daily' ? 'daily' : 'monthly', Math.round(num(e.baseSalary)), ts(e.createdAt)]);
      emp.set(Number(e.id), r.lastInsertRowId); sum.employees++;
    }
    for (const l of arr('employeeLedger')) {
      const ep = emp.get(Number(l.employeeId)); if (!ep) continue;
      const kind = l.type === 'payment' ? 'salary' : l.type === 'advance' ? 'advance' : 'earning';
      await db.runAsync('INSERT INTO employee_payments (employee_id, kind, amount, date, note) VALUES (?,?,?,?,?)', [ep, kind, Math.round(num(l.amount)), ts(l.date), String(l.notes || '')]);
    }
    for (const x of arr('expenses')) { await db.runAsync('INSERT INTO expenses (category, amount, date, payee, note, site_id, created_at) VALUES (?,?,?,?,?,?,?)', [String(x.category || 'Other'), Math.round(num(x.amount)), ts(x.date), '', String(x.notes || ''), sid(x.siteId), ts(x.createdAt || x.date)]); sum.expenses++; }
    const cur = await Repo.getSettings(); await Repo.saveSettings({ ...cur, billSeq, quoteSeq });
    // Old shop profile → business details (only where the new app still has the defaults).
    const old = arr('settings')[0];
    if (old && cur.businessName === DEFAULT_SETTINGS.businessName) await Repo.saveSettings({ ...cur, billSeq, quoteSeq, businessName: String(old.shopName || cur.businessName), phone: cur.phone || String(old.phone || ''), address: cur.address || String(old.address || ''), invoiceFooter: String(old.receiptFooter || cur.invoiceFooter) });
  });
  return sum;
}

function legacyUnit(u: any, service: boolean): string {
  const x = String(u || '').toLowerCase().replace(/[^a-z]/g, '');
  if (['sqft', 'sft', 'sf'].includes(x)) return 'sqft';
  if (['sqm', 'sqmtr'].includes(x)) return 'sqm';
  if (['box', 'boxes', 'ctn'].includes(x)) return 'box';
  if (['slab', 'slabs'].includes(x)) return 'slab';
  if (['rft', 'rfeet', 'runningfeet'].includes(x)) return 'rft';
  if (['bag', 'bags'].includes(x)) return 'bag';
  if (['job', 'service', 'lumpsum'].includes(x)) return 'job';
  if (['pc', 'pcs', 'piece', 'pieces'].includes(x)) return 'pcs';
  return service ? 'job' : 'sqft';
}
