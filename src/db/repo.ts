// MS StoneLine data layer (offline, SQLite).
import type { Db } from './schema';
import { migrate } from './schema';
import {
  Attachment, AttendanceRow, AttendanceStatus, Bill, BillItem, BillStatus, Customer, CustomerWithBalance, DEFAULT_SETTINGS, DEFAULT_STAGES, Employee,
  CalcHistory, EmployeePayment, EmployeeSummary, Expense, LineInput, PayMethod, Payment, Product, ProductType, Purchase, PurchaseItem, QuoteItem, QuoteStatus,
  Quotation, Settings, Site, SiteStatus, SiteTask, StockLog, Supplier, SupplierPayment, SupplierWithBalance, Unit,
} from './types';

let db: Db;
export async function initRepo(d: Db) { db = d; await migrate(d); }
export const getDb = () => db;

const bool = (v: any) => (v ? 1 : 0);
const parseJson = <T,>(s: any, fallback: T): T => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
const now = () => Date.now();
const rnd = (n: number) => Math.round(Number(n) || 0);
const qty2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const like = (q: string) => `%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`;
const pad4 = (n: number) => String(n).padStart(4, '0');

// ---------- row mappers ----------
const toCustomer = (r: any): Customer => ({ id: r.id, name: r.name, phone: r.phone || '', city: r.city || '', address: r.address || '', notes: r.notes || '', createdAt: r.created_at, updatedAt: r.updated_at });
const toSite = (r: any): Site => ({
  id: r.id, customerId: r.customer_id ?? null, name: r.name, address: r.address || '', workType: r.work_type || '', areaSqft: r.area_sqft || 0, status: (r.status || 'planned') as SiteStatus,
  startDate: r.start_date || '', endDate: r.end_date || '', budget: r.budget || 0, notes: r.notes || '', createdAt: r.created_at, updatedAt: r.updated_at,
});
const toTask = (r: any): SiteTask => ({ id: r.id, siteId: r.site_id, title: r.title, done: !!r.done, doneAt: r.done_at ?? null, sort: r.sort });
const toProduct = (r: any): Product => ({
  id: r.id, name: r.name, type: (r.type || 'material') as ProductType, category: r.category || '', unit: (r.unit || 'sqft') as Unit, price: r.price || 0, cost: r.cost || 0, stock: r.stock || 0,
  lowStock: r.low_stock || 0, barcode: r.barcode || '', size: r.size || '', notes: r.notes || '', createdAt: r.created_at, updatedAt: r.updated_at,
});
const toBill = (r: any): Bill => ({
  id: r.id, number: r.number, customerId: r.customer_id ?? null, siteId: r.site_id ?? null, date: r.date, dueDate: r.due_date || '', subtotal: r.subtotal || 0, discount: r.discount || 0,
  taxRate: r.tax_rate || 0, tax: r.tax || 0, total: r.total || 0, paid: r.paid || 0, status: (r.status || 'unpaid') as BillStatus, notes: r.notes || '', showCalc: !!r.show_calc, createdAt: r.created_at,
});
const toLine = (r: any): BillItem => ({ id: r.id, billId: r.bill_id, productId: r.product_id ?? null, name: r.name, unit: r.unit || '', qty: r.qty || 0, price: r.price || 0, cost: r.cost || 0, total: r.total || 0, calcJson: r.calc_json || '' });
const toPayment = (r: any): Payment => ({ id: r.id, billId: r.bill_id ?? null, customerId: r.customer_id ?? null, amount: r.amount, method: (r.method || 'cash') as PayMethod, date: r.date, note: r.note || '', createdAt: r.created_at });
const toQuote = (r: any): Quotation => ({
  id: r.id, number: r.number, customerId: r.customer_id ?? null, siteId: r.site_id ?? null, date: r.date, validUntil: r.valid_until || '', subtotal: r.subtotal || 0, discount: r.discount || 0,
  taxRate: r.tax_rate || 0, tax: r.tax || 0, total: r.total || 0, status: (r.status || 'draft') as QuoteStatus, notes: r.notes || '', billId: r.bill_id ?? null, showCalc: !!r.show_calc, createdAt: r.created_at,
});
const toSupplier = (r: any): Supplier => ({ id: r.id, name: r.name, phone: r.phone || '', city: r.city || '', address: r.address || '', notes: r.notes || '', createdAt: r.created_at });
const toPurchase = (r: any): Purchase => ({ id: r.id, supplierId: r.supplier_id, date: r.date, total: r.total || 0, paid: r.paid || 0, notes: r.notes || '', createdAt: r.created_at });
const toEmployee = (r: any): Employee => ({ id: r.id, name: r.name, phone: r.phone || '', role: r.role || '', payType: r.pay_type === 'monthly' ? 'monthly' : 'daily', rate: r.rate || 0, active: !!r.active, createdAt: r.created_at });
const toExpense = (r: any): Expense => ({ id: r.id, category: r.category || 'Other', amount: r.amount, date: r.date, payee: r.payee || '', note: r.note || '', siteId: r.site_id ?? null, createdAt: r.created_at });
const toAttachment = (r: any): Attachment => ({ id: r.id, siteId: r.site_id ?? null, customerId: r.customer_id ?? null, kind: r.kind || 'doc', name: r.name, file: r.file, mime: r.mime || '', size: r.size || 0, createdAt: r.created_at });

/** Totals for a document (bill / quotation): lines, flat discount, tax %. Pure; exported for the editor and tests. */
export function computeTotals(lines: Pick<LineInput, 'qty' | 'price'>[], discount: number, taxRate: number) {
  const subtotal = lines.reduce((s, l) => s + rnd(qty2(l.qty) * (Number(l.price) || 0)), 0);
  const disc = Math.min(Math.max(0, rnd(discount)), subtotal);
  const taxable = subtotal - disc;
  const tax = rnd((taxable * Math.max(0, Number(taxRate) || 0)) / 100);
  return { subtotal, discount: disc, tax, total: taxable + tax };
}
export const statusFor = (total: number, paid: number): BillStatus => (paid <= 0 ? 'unpaid' : paid >= total ? 'paid' : 'partial');

export interface BillRow extends Bill { customerName: string; siteName: string }
export interface QuoteRow extends Quotation { customerName: string; siteName: string }
export interface SiteRow extends Site { customerName: string; tasksDone: number; tasksTotal: number }
export interface SiteCosting { billed: number; tax: number; received: number; materialCost: number; labourCost: number; expenses: number; profit: number; budget: number }
export interface LedgerEntry { id: string; at: number; kind: 'bill' | 'payment'; title: string; debit: number; credit: number; refId: number | null }

const BILL_SELECT = `SELECT b.*, COALESCE(c.name, 'Walk-in') AS customer_name, COALESCE(s.name, '') AS site_name FROM bills b LEFT JOIN customers c ON c.id = b.customer_id LEFT JOIN sites s ON s.id = b.site_id`;
const toBillRow = (r: any): BillRow => ({ ...toBill(r), customerName: r.customer_name, siteName: r.site_name });
const QUOTE_SELECT = `SELECT q.*, COALESCE(c.name, 'No customer') AS customer_name, COALESCE(s.name, '') AS site_name FROM quotations q LEFT JOIN customers c ON c.id = q.customer_id LEFT JOIN sites s ON s.id = q.site_id`;
const toQuoteRow = (r: any): QuoteRow => ({ ...toQuote(r), customerName: r.customer_name, siteName: r.site_name });

const DAY_EARN = `CASE a.status WHEN 'present' THEN 1.0 WHEN 'half' THEN 0.5 ELSE 0 END * CASE e.pay_type WHEN 'monthly' THEN e.rate / 30.0 ELSE e.rate END`;

export const Repo = {
  // ---------------- Settings ----------------
  async getSettings(): Promise<Settings> {
    const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM settings WHERE id = ?', ['main']);
    if (!row) { await db.runAsync('INSERT INTO settings (id, data) VALUES (?, ?)', ['main', JSON.stringify(DEFAULT_SETTINGS)]); return { ...DEFAULT_SETTINGS }; }
    return { ...DEFAULT_SETTINGS, ...parseJson<Partial<Settings>>(row.data, {}) };
  },
  async saveSettings(s: Settings) {
    await db.runAsync('INSERT INTO settings (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data', ['main', JSON.stringify(s)]);
  },
  async markBackup() { const s = await Repo.getSettings(); await Repo.saveSettings({ ...s, lastBackupAt: now() }); },
  /** Next document number. Call inside the transaction that creates the document. */
  async nextNumber(kind: 'bill' | 'quote'): Promise<string> {
    const s = await Repo.getSettings();
    const seq = (kind === 'bill' ? s.billSeq : s.quoteSeq) + 1;
    await Repo.saveSettings(kind === 'bill' ? { ...s, billSeq: seq } : { ...s, quoteSeq: seq });
    return `${kind === 'bill' ? 'INV' : 'QT'}-${pad4(seq)}`;
  },

  // ---------------- Customers ----------------
  async listCustomers(f: { q?: string; owingOnly?: boolean } = {}): Promise<CustomerWithBalance[]> {
    const where: string[] = []; const p: any[] = [];
    if (f.q?.trim()) { where.push("(c.name LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\' OR c.city LIKE ? ESCAPE '\\')"); const l = like(f.q.trim()); p.push(l, l, l); }
    const rows = await db.getAllAsync<any>(
      `SELECT c.*, COALESCE((SELECT SUM(total) FROM bills WHERE customer_id = c.id), 0) AS billed, COALESCE((SELECT SUM(amount) FROM payments WHERE customer_id = c.id), 0) AS paid
       FROM customers c ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.name COLLATE NOCASE`, p);
    const list = rows.map((r) => ({ ...toCustomer(r), billed: r.billed, paid: r.paid, balance: r.billed - r.paid }));
    return f.owingOnly ? list.filter((c) => c.balance > 0) : list;
  },
  async getCustomer(id: number): Promise<CustomerWithBalance | null> {
    const r = await db.getFirstAsync<any>(
      `SELECT c.*, COALESCE((SELECT SUM(total) FROM bills WHERE customer_id = c.id), 0) AS billed, COALESCE((SELECT SUM(amount) FROM payments WHERE customer_id = c.id), 0) AS paid FROM customers c WHERE c.id = ?`, [id]);
    return r ? { ...toCustomer(r), billed: r.billed, paid: r.paid, balance: r.billed - r.paid } : null;
  },
  async customerMap(): Promise<Record<number, Customer>> {
    const out: Record<number, Customer> = {};
    (await db.getAllAsync<any>('SELECT * FROM customers')).forEach((r) => { out[r.id] = toCustomer(r); });
    return out;
  },
  async saveCustomer(c: Partial<Customer> & { name: string }): Promise<number> {
    const t = now();
    if (c.id) {
      await db.runAsync('UPDATE customers SET name=?, phone=?, city=?, address=?, notes=?, updated_at=? WHERE id=?', [c.name.trim(), c.phone || '', c.city || '', c.address || '', c.notes || '', t, c.id]);
      return c.id;
    }
    return (await db.runAsync('INSERT INTO customers (name, phone, city, address, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?)', [c.name.trim(), c.phone || '', c.city || '', c.address || '', c.notes || '', t, t])).lastInsertRowId;
  },
  /** Bills and payments of the customer stay (as walk-in); sites are unlinked; attachments are removed (returns their files). */
  async deleteCustomer(id: number): Promise<string[]> {
    const files = (await db.getAllAsync<any>('SELECT file FROM attachments WHERE customer_id = ?', [id])).map((r) => r.file as string);
    await db.runAsync('DELETE FROM customers WHERE id = ?', [id]);
    return files;
  },
  async existingPhones(): Promise<Set<string>> {
    const rows = await db.getAllAsync<{ phone: string }>("SELECT phone FROM customers WHERE phone <> ''");
    return new Set(rows.map((r) => r.phone.replace(/\D/g, '')).filter(Boolean));
  },
  /** Statement rows (bills = debit, payments = credit) oldest → newest with a running balance computed by the caller. */
  async customerLedger(customerId: number): Promise<LedgerEntry[]> {
    const bills = await db.getAllAsync<any>('SELECT id, number, date, total FROM bills WHERE customer_id = ?', [customerId]);
    const pays = await db.getAllAsync<any>('SELECT p.id, p.date, p.amount, p.method, p.note, b.number FROM payments p LEFT JOIN bills b ON b.id = p.bill_id WHERE p.customer_id = ?', [customerId]);
    const out: LedgerEntry[] = [
      ...bills.map((b): LedgerEntry => ({ id: `b${b.id}`, at: b.date, kind: 'bill', title: `Bill ${b.number}`, debit: b.total, credit: 0, refId: b.id })),
      ...pays.map((p): LedgerEntry => ({ id: `p${p.id}`, at: p.date, kind: 'payment', title: `Payment${p.number ? ` for ${p.number}` : ' on account'} (${p.method})`, debit: 0, credit: p.amount, refId: p.id })),
    ];
    return out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  },

  // ---------------- Sites ----------------
  async listSites(f: { q?: string; status?: SiteStatus | 'all'; customerId?: number } = {}): Promise<SiteRow[]> {
    const where: string[] = []; const p: any[] = [];
    if (f.q?.trim()) { where.push("(s.name LIKE ? ESCAPE '\\' OR s.address LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\')"); const l = like(f.q.trim()); p.push(l, l, l); }
    if (f.status && f.status !== 'all') { where.push('s.status = ?'); p.push(f.status); }
    if (f.customerId != null) { where.push('s.customer_id = ?'); p.push(f.customerId); }
    const rows = await db.getAllAsync<any>(
      `SELECT s.*, COALESCE(c.name, '') AS customer_name, (SELECT COUNT(*) FROM site_tasks t WHERE t.site_id = s.id) AS tt, (SELECT COUNT(*) FROM site_tasks t WHERE t.site_id = s.id AND t.done = 1) AS td
       FROM sites s LEFT JOIN customers c ON c.id = s.customer_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY CASE s.status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 WHEN 'on_hold' THEN 2 ELSE 3 END, s.updated_at DESC`, p);
    return rows.map((r) => ({ ...toSite(r), customerName: r.customer_name, tasksTotal: r.tt, tasksDone: r.td }));
  },
  async getSite(id: number): Promise<Site | null> {
    const r = await db.getFirstAsync<any>('SELECT * FROM sites WHERE id = ?', [id]);
    return r ? toSite(r) : null;
  },
  async saveSite(s: Partial<Site> & { name: string }): Promise<number> {
    const t = now();
    const args = [s.customerId ?? null, s.name.trim(), s.address || '', s.workType || 'Flooring', Number(s.areaSqft) || 0, s.status || 'planned', s.startDate || '', s.endDate || '', rnd(s.budget || 0), s.notes || ''];
    if (s.id) {
      await db.runAsync('UPDATE sites SET customer_id=?, name=?, address=?, work_type=?, area_sqft=?, status=?, start_date=?, end_date=?, budget=?, notes=?, updated_at=? WHERE id=?', [...args, t, s.id]);
      return s.id;
    }
    let id = 0;
    await db.withTransactionAsync(async () => {
      id = (await db.runAsync('INSERT INTO sites (customer_id, name, address, work_type, area_sqft, status, start_date, end_date, budget, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [...args, t, t])).lastInsertRowId;
      for (let i = 0; i < DEFAULT_STAGES.length; i++) await db.runAsync('INSERT INTO site_tasks (site_id, title, done, sort) VALUES (?,?,0,?)', [id, DEFAULT_STAGES[i], i]);
    });
    return id;
  },
  async setSiteStatus(id: number, status: SiteStatus) { await db.runAsync('UPDATE sites SET status=?, updated_at=? WHERE id=?', [status, now(), id]); },
  async deleteSite(id: number): Promise<string[]> {
    const files = (await db.getAllAsync<any>('SELECT file FROM attachments WHERE site_id = ?', [id])).map((r) => r.file as string);
    await db.runAsync('DELETE FROM sites WHERE id = ?', [id]);
    return files;
  },
  async listTasks(siteId: number): Promise<SiteTask[]> { return (await db.getAllAsync<any>('SELECT * FROM site_tasks WHERE site_id = ? ORDER BY sort, id', [siteId])).map(toTask); },
  async addTask(siteId: number, title: string) {
    const m = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(sort) AS m FROM site_tasks WHERE site_id = ?', [siteId]);
    await db.runAsync('INSERT INTO site_tasks (site_id, title, done, sort) VALUES (?,?,0,?)', [siteId, title.trim(), (m?.m ?? -1) + 1]);
    await db.runAsync("UPDATE sites SET status = CASE WHEN status = 'completed' THEN 'active' ELSE status END, updated_at = ? WHERE id = ?", [now(), siteId]);
  },
  /** Toggling a stage moves the site along: first tick → active, all ticked → completed, untick → back to active. */
  async toggleTask(id: number) {
    const t = await db.getFirstAsync<any>('SELECT * FROM site_tasks WHERE id = ?', [id]);
    if (!t) return;
    const done = !t.done;
    await db.runAsync('UPDATE site_tasks SET done=?, done_at=? WHERE id=?', [bool(done), done ? now() : null, id]);
    const c = await db.getFirstAsync<any>('SELECT COUNT(*) AS n, SUM(done) AS d FROM site_tasks WHERE site_id = ?', [t.site_id]);
    const status: SiteStatus = c && c.n > 0 && c.d === c.n ? 'completed' : (c?.d ?? 0) > 0 ? 'active' : 'planned';
    const cur = await db.getFirstAsync<any>('SELECT status FROM sites WHERE id = ?', [t.site_id]);
    if (cur?.status !== 'on_hold' || status === 'completed') await db.runAsync('UPDATE sites SET status=?, updated_at=? WHERE id=?', [status, now(), t.site_id]);
  },
  async deleteTask(id: number) { await db.runAsync('DELETE FROM site_tasks WHERE id = ?', [id]); },
  /** Job costing: what the site billed vs what it cost (material at cost price, wages of attended staff, site expenses). */
  async siteCosting(id: number): Promise<SiteCosting> {
    const b = await db.getFirstAsync<any>('SELECT COALESCE(SUM(total),0) AS total, COALESCE(SUM(tax),0) AS tax FROM bills WHERE site_id = ?', [id]);
    const rec = await db.getFirstAsync<any>('SELECT COALESCE(SUM(p.amount),0) AS s FROM payments p JOIN bills b ON b.id = p.bill_id WHERE b.site_id = ?', [id]);
    const mat = await db.getFirstAsync<any>('SELECT COALESCE(SUM(i.qty * i.cost),0) AS s FROM bill_items i JOIN bills b ON b.id = i.bill_id WHERE b.site_id = ?', [id]);
    const lab = await db.getFirstAsync<any>(`SELECT COALESCE(SUM(${DAY_EARN}),0) AS s FROM attendance a JOIN employees e ON e.id = a.employee_id WHERE a.site_id = ?`, [id]);
    const exp = await db.getFirstAsync<any>('SELECT COALESCE(SUM(amount),0) AS s FROM expenses WHERE site_id = ?', [id]);
    const site = await Repo.getSite(id);
    const billed = b?.total ?? 0, tax = b?.tax ?? 0, materialCost = rnd(mat?.s ?? 0), labourCost = rnd(lab?.s ?? 0), expenses = exp?.s ?? 0;
    return { billed, tax, received: rec?.s ?? 0, materialCost, labourCost, expenses, profit: billed - tax - materialCost - labourCost - expenses, budget: site?.budget ?? 0 };
  },

  // ---------------- Products & stock ----------------
  async listProducts(f: { q?: string; type?: ProductType | 'all'; lowOnly?: boolean } = {}): Promise<Product[]> {
    const where: string[] = []; const p: any[] = [];
    if (f.q?.trim()) { where.push("(name LIKE ? ESCAPE '\\' OR barcode LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\')"); const l = like(f.q.trim()); p.push(l, l, l); }
    if (f.type && f.type !== 'all') { where.push('type = ?'); p.push(f.type); }
    if (f.lowOnly) where.push("type = 'material' AND stock <= low_stock AND low_stock > 0");
    return (await db.getAllAsync<any>(`SELECT * FROM products ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY name COLLATE NOCASE`, p)).map(toProduct);
  },
  async getProduct(id: number): Promise<Product | null> { const r = await db.getFirstAsync<any>('SELECT * FROM products WHERE id = ?', [id]); return r ? toProduct(r) : null; },
  async findByBarcode(code: string): Promise<Product | null> {
    const c = code.trim(); if (!c) return null;
    const r = await db.getFirstAsync<any>('SELECT * FROM products WHERE barcode = ? LIMIT 1', [c]); return r ? toProduct(r) : null;
  },
  async saveProduct(p: Partial<Product> & { name: string }): Promise<number> {
    const t = now();
    const type: ProductType = p.type === 'service' ? 'service' : 'material';
    const args = [p.name.trim(), type, p.category || '', p.unit || (type === 'service' ? 'job' : 'sqft'), rnd(p.price || 0), rnd(p.cost || 0), type === 'service' ? 0 : p.lowStock || 0, (p.barcode || '').trim(), p.size || '', p.notes || ''];
    if (p.id) {
      await db.runAsync('UPDATE products SET name=?, type=?, category=?, unit=?, price=?, cost=?, low_stock=?, barcode=?, size=?, notes=?, updated_at=? WHERE id=?', [...args, t, p.id]);
      return p.id;
    }
    const stock = type === 'service' ? 0 : qty2(p.stock || 0);
    const id = (await db.runAsync('INSERT INTO products (name, type, category, unit, price, cost, low_stock, barcode, size, notes, stock, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', [...args, stock, t, t])).lastInsertRowId;
    if (stock) await db.runAsync('INSERT INTO stock_log (product_id, change, reason, ref, at) VALUES (?,?,?,?,?)', [id, stock, 'opening', '', t]);
    return id;
  },
  async adjustStock(id: number, change: number, reason: string, ref = '') {
    const c = qty2(change); if (!c) return;
    await db.runAsync('UPDATE products SET stock = ROUND(stock + ?, 2), updated_at = ? WHERE id = ?', [c, now(), id]);
    await db.runAsync('INSERT INTO stock_log (product_id, change, reason, ref, at) VALUES (?,?,?,?,?)', [id, c, reason, ref, now()]);
  },
  async stockLog(productId: number, limit = 100): Promise<StockLog[]> {
    return (await db.getAllAsync<any>('SELECT * FROM stock_log WHERE product_id = ? ORDER BY at DESC, id DESC LIMIT ?', [productId, limit])).map((r) => ({ id: r.id, productId: r.product_id, change: r.change, reason: r.reason, ref: r.ref || '', at: r.at }));
  },
  async deleteProduct(id: number) { await db.runAsync('DELETE FROM products WHERE id = ?', [id]); },
  async lowStockProducts(limit = 50): Promise<Product[]> {
    return (await db.getAllAsync<any>("SELECT * FROM products WHERE type = 'material' AND low_stock > 0 AND stock <= low_stock ORDER BY (stock - low_stock) LIMIT ?", [limit])).map(toProduct);
  },
  async productCategories(): Promise<string[]> { return (await db.getAllAsync<any>("SELECT DISTINCT category FROM products WHERE category <> '' ORDER BY category COLLATE NOCASE")).map((r) => r.category as string); },

  // ---------------- Bills ----------------
  async createBill(b: { customerId: number | null; siteId?: number | null; date?: number; dueDate?: string; discount?: number; taxRate?: number; notes?: string; paidNow?: number; method?: PayMethod; showCalc?: boolean }, lines: LineInput[]): Promise<number> {
    const clean = lines.filter((l) => l.name.trim() && qty2(l.qty) > 0);
    if (!clean.length) throw new Error('noLines');
    const tot = computeTotals(clean, b.discount || 0, b.taxRate || 0);
    const paid = Math.min(Math.max(0, rnd(b.paidNow || 0)), tot.total);
    const t = now(); const date = b.date ?? t;
    let id = 0;
    await db.withTransactionAsync(async () => {
      const number = await Repo.nextNumber('bill');
      id = (await db.runAsync(
        'INSERT INTO bills (number, customer_id, site_id, date, due_date, subtotal, discount, tax_rate, tax, total, paid, status, notes, show_calc, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [number, b.customerId ?? null, b.siteId ?? null, date, b.dueDate || '', tot.subtotal, tot.discount, b.taxRate || 0, tot.tax, tot.total, paid, statusFor(tot.total, paid), b.notes || '', bool(b.showCalc), t])).lastInsertRowId;
      for (const l of clean) {
        const q = qty2(l.qty);
        await db.runAsync('INSERT INTO bill_items (bill_id, product_id, name, unit, qty, price, cost, total, calc_json) VALUES (?,?,?,?,?,?,?,?,?)', [id, l.productId ?? null, l.name.trim(), l.unit || '', q, rnd(l.price), rnd(l.cost), rnd(q * l.price), l.calc || '']);
        if (l.productId) {
          const pr = await db.getFirstAsync<any>('SELECT type FROM products WHERE id = ?', [l.productId]);
          if (pr?.type === 'material') await Repo.adjustStock(l.productId, -q, 'sale', number);
        }
      }
      if (paid > 0) await db.runAsync('INSERT INTO payments (bill_id, customer_id, amount, method, date, note, created_at) VALUES (?,?,?,?,?,?,?)', [id, b.customerId ?? null, paid, b.method || 'cash', date, '', t]);
    });
    return id;
  },
  async listBills(f: { q?: string; status?: BillStatus | 'all' | 'overdue'; customerId?: number; siteId?: number; from?: number; to?: number; limit?: number } = {}): Promise<BillRow[]> {
    const where: string[] = []; const p: any[] = [];
    if (f.q?.trim()) { where.push("(b.number LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR s.name LIKE ? ESCAPE '\\')"); const l = like(f.q.trim()); p.push(l, l, l); }
    if (f.status === 'overdue') { where.push("b.paid < b.total AND b.due_date <> '' AND b.due_date < ?"); p.push(new Date().toISOString().slice(0, 10)); }
    else if (f.status && f.status !== 'all') { where.push('b.status = ?'); p.push(f.status); }
    if (f.customerId != null) { where.push('b.customer_id = ?'); p.push(f.customerId); }
    if (f.siteId != null) { where.push('b.site_id = ?'); p.push(f.siteId); }
    if (f.from != null) { where.push('b.date >= ?'); p.push(f.from); }
    if (f.to != null) { where.push('b.date <= ?'); p.push(f.to); }
    p.push(f.limit ?? 1000);
    return (await db.getAllAsync<any>(`${BILL_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY b.date DESC, b.id DESC LIMIT ?`, p)).map(toBillRow);
  },
  async getBill(id: number): Promise<BillRow | null> { const r = await db.getFirstAsync<any>(`${BILL_SELECT} WHERE b.id = ?`, [id]); return r ? toBillRow(r) : null; },
  async getBillItems(billId: number): Promise<BillItem[]> { return (await db.getAllAsync<any>('SELECT * FROM bill_items WHERE bill_id = ? ORDER BY id', [billId])).map(toLine); },
  async billPayments(billId: number): Promise<Payment[]> { return (await db.getAllAsync<any>('SELECT * FROM payments WHERE bill_id = ? ORDER BY date, id', [billId])).map(toPayment); },
  async recalcBill(billId: number) {
    const bill = await db.getFirstAsync<any>('SELECT total FROM bills WHERE id = ?', [billId]);
    if (!bill) return;
    const s = await db.getFirstAsync<any>('SELECT COALESCE(SUM(amount),0) AS s FROM payments WHERE bill_id = ?', [billId]);
    const paid = s?.s ?? 0;
    await db.runAsync('UPDATE bills SET paid=?, status=? WHERE id=?', [paid, statusFor(bill.total, paid), billId]);
  },
  /** Record a payment against one bill (never more than what is still due). Returns the amount actually recorded. */
  async addBillPayment(billId: number, amount: number, method: PayMethod = 'cash', note = '', date = now()): Promise<number> {
    const b = await db.getFirstAsync<any>('SELECT * FROM bills WHERE id = ?', [billId]);
    if (!b) throw new Error('Bill not found');
    const amt = Math.min(rnd(amount), b.total - b.paid);
    if (amt <= 0) return 0;
    await db.withTransactionAsync(async () => {
      await db.runAsync('INSERT INTO payments (bill_id, customer_id, amount, method, date, note, created_at) VALUES (?,?,?,?,?,?,?)', [billId, b.customer_id ?? null, amt, method, date, note, now()]);
      await Repo.recalcBill(billId);
    });
    return amt;
  },
  async deletePayment(id: number) {
    const p = await db.getFirstAsync<any>('SELECT bill_id FROM payments WHERE id = ?', [id]);
    await db.runAsync('DELETE FROM payments WHERE id = ?', [id]);
    if (p?.bill_id) await Repo.recalcBill(p.bill_id);
  },
  /** Customer pays a lump sum: settle the oldest open bills first; whatever is left stays as credit on the account. */
  async receiveCustomerPayment(customerId: number, amount: number, method: PayMethod = 'cash', note = ''): Promise<{ applied: number; credit: number }> {
    let left = rnd(amount); const start = left;
    if (left <= 0) return { applied: 0, credit: 0 };
    await db.withTransactionAsync(async () => {
      const open = await db.getAllAsync<any>('SELECT id, total, paid FROM bills WHERE customer_id = ? AND paid < total ORDER BY date, id', [customerId]);
      for (const b of open) {
        if (left <= 0) break;
        const take = Math.min(left, b.total - b.paid);
        await db.runAsync('INSERT INTO payments (bill_id, customer_id, amount, method, date, note, created_at) VALUES (?,?,?,?,?,?,?)', [b.id, customerId, take, method, now(), note, now()]);
        await Repo.recalcBill(b.id);
        left -= take;
      }
      if (left > 0) await db.runAsync('INSERT INTO payments (bill_id, customer_id, amount, method, date, note, created_at) VALUES (NULL,?,?,?,?,?,?)', [customerId, left, method, now(), note || 'Advance / on account', now()]);
    });
    return { applied: start - left, credit: left };
  },
  /** Delete a bill: stock of sold materials goes back, items and payments disappear with it. */
  async deleteBill(id: number) {
    const b = await db.getFirstAsync<any>('SELECT number FROM bills WHERE id = ?', [id]);
    if (!b) return;
    await db.withTransactionAsync(async () => {
      const items = await db.getAllAsync<any>('SELECT i.product_id, i.qty, p.type FROM bill_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.bill_id = ?', [id]);
      for (const it of items) if (it.product_id && it.type === 'material') await Repo.adjustStock(it.product_id, it.qty, 'sale voided', b.number);
      await db.runAsync('UPDATE quotations SET bill_id = NULL, status = ? WHERE bill_id = ?', ['accepted', id]);
      await db.runAsync('DELETE FROM bills WHERE id = ?', [id]);
    });
  },

  // ---------------- Quotations ----------------
  async createQuotation(q: { customerId: number | null; siteId?: number | null; date?: number; validUntil?: string; discount?: number; taxRate?: number; notes?: string; status?: QuoteStatus; showCalc?: boolean }, lines: LineInput[]): Promise<number> {
    const clean = lines.filter((l) => l.name.trim() && qty2(l.qty) > 0);
    if (!clean.length) throw new Error('noLines');
    const tot = computeTotals(clean, q.discount || 0, q.taxRate || 0);
    let id = 0;
    await db.withTransactionAsync(async () => {
      const number = await Repo.nextNumber('quote');
      id = (await db.runAsync('INSERT INTO quotations (number, customer_id, site_id, date, valid_until, subtotal, discount, tax_rate, tax, total, status, notes, show_calc, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [number, q.customerId ?? null, q.siteId ?? null, q.date ?? now(), q.validUntil || '', tot.subtotal, tot.discount, q.taxRate || 0, tot.tax, tot.total, q.status || 'draft', q.notes || '', bool(q.showCalc), now()])).lastInsertRowId;
      for (const l of clean) await db.runAsync('INSERT INTO quotation_items (quotation_id, product_id, name, unit, qty, price, cost, total, calc_json) VALUES (?,?,?,?,?,?,?,?,?)', [id, l.productId ?? null, l.name.trim(), l.unit || '', qty2(l.qty), rnd(l.price), rnd(l.cost), rnd(qty2(l.qty) * l.price), l.calc || '']);
    });
    return id;
  },
  async updateQuotation(id: number, q: { customerId: number | null; siteId?: number | null; validUntil?: string; discount?: number; taxRate?: number; notes?: string; showCalc?: boolean }, lines: LineInput[]) {
    const clean = lines.filter((l) => l.name.trim() && qty2(l.qty) > 0);
    if (!clean.length) throw new Error('noLines');
    const tot = computeTotals(clean, q.discount || 0, q.taxRate || 0);
    await db.withTransactionAsync(async () => {
      await db.runAsync('UPDATE quotations SET customer_id=?, site_id=?, valid_until=?, subtotal=?, discount=?, tax_rate=?, tax=?, total=?, notes=?, show_calc=? WHERE id=?', [q.customerId ?? null, q.siteId ?? null, q.validUntil || '', tot.subtotal, tot.discount, q.taxRate || 0, tot.tax, tot.total, q.notes || '', bool(q.showCalc), id]);
      await db.runAsync('DELETE FROM quotation_items WHERE quotation_id = ?', [id]);
      for (const l of clean) await db.runAsync('INSERT INTO quotation_items (quotation_id, product_id, name, unit, qty, price, cost, total, calc_json) VALUES (?,?,?,?,?,?,?,?,?)', [id, l.productId ?? null, l.name.trim(), l.unit || '', qty2(l.qty), rnd(l.price), rnd(l.cost), rnd(qty2(l.qty) * l.price), l.calc || '']);
    });
  },
  async listQuotations(f: { q?: string; status?: QuoteStatus | 'all'; customerId?: number } = {}): Promise<QuoteRow[]> {
    const where: string[] = []; const p: any[] = [];
    if (f.q?.trim()) { where.push("(q.number LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\')"); const l = like(f.q.trim()); p.push(l, l); }
    if (f.status && f.status !== 'all') { where.push('q.status = ?'); p.push(f.status); }
    if (f.customerId != null) { where.push('q.customer_id = ?'); p.push(f.customerId); }
    return (await db.getAllAsync<any>(`${QUOTE_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY q.date DESC, q.id DESC`, p)).map(toQuoteRow);
  },
  async getQuotation(id: number): Promise<QuoteRow | null> { const r = await db.getFirstAsync<any>(`${QUOTE_SELECT} WHERE q.id = ?`, [id]); return r ? toQuoteRow(r) : null; },
  async getQuoteItems(id: number): Promise<QuoteItem[]> {
    return (await db.getAllAsync<any>('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY id', [id])).map((r) => ({ id: r.id, quotationId: r.quotation_id, productId: r.product_id ?? null, name: r.name, unit: r.unit || '', qty: r.qty, price: r.price, cost: r.cost, total: r.total, calcJson: r.calc_json || '' }));
  },
  /** Turn the calculation on / off on a saved bill or quotation (PDF, share text). */
  async setShowCalc(kind: 'bill' | 'quote', id: number, on: boolean) { await db.runAsync(`UPDATE ${kind === 'bill' ? 'bills' : 'quotations'} SET show_calc = ? WHERE id = ?`, [bool(on), id]); },
  async setQuoteStatus(id: number, status: QuoteStatus) { await db.runAsync('UPDATE quotations SET status=? WHERE id=?', [status, id]); },
  async deleteQuotation(id: number) { await db.runAsync('DELETE FROM quotations WHERE id = ?', [id]); },
  /** Turn an accepted quotation into a bill (stock is deducted then) and link the two. */
  async convertQuotation(id: number, o: { paidNow?: number; method?: PayMethod; dueDate?: string } = {}): Promise<number> {
    const q = await Repo.getQuotation(id);
    if (!q) throw new Error('Quotation not found');
    if (q.billId) return q.billId;
    const items = await Repo.getQuoteItems(id);
    const billId = await Repo.createBill({ customerId: q.customerId, siteId: q.siteId, discount: q.discount, taxRate: q.taxRate, notes: q.notes, dueDate: o.dueDate, paidNow: o.paidNow, method: o.method, showCalc: q.showCalc },
      items.map((i) => ({ productId: i.productId, name: i.name, unit: i.unit, qty: i.qty, price: i.price, cost: i.cost, calc: i.calcJson })));
    await db.runAsync("UPDATE quotations SET status='converted', bill_id=? WHERE id=?", [billId, id]);
    return billId;
  },

  // ---------------- Suppliers & purchases ----------------
  async listSuppliers(q = ''): Promise<SupplierWithBalance[]> {
    const p: any[] = []; let where = '';
    if (q.trim()) { where = "WHERE s.name LIKE ? ESCAPE '\\' OR s.phone LIKE ? ESCAPE '\\' OR s.city LIKE ? ESCAPE '\\'"; const l = like(q.trim()); p.push(l, l, l); }
    const rows = await db.getAllAsync<any>(
      `SELECT s.*, COALESCE((SELECT SUM(total) FROM purchases WHERE supplier_id = s.id),0) AS purchased, COALESCE((SELECT SUM(amount) FROM supplier_payments WHERE supplier_id = s.id),0) AS paid FROM suppliers s ${where} ORDER BY s.name COLLATE NOCASE`, p);
    return rows.map((r) => ({ ...toSupplier(r), purchased: r.purchased, paid: r.paid, balance: r.purchased - r.paid }));
  },
  async getSupplier(id: number): Promise<SupplierWithBalance | null> { return (await Repo.listSuppliers()).find((s) => s.id === id) ?? null; },
  async saveSupplier(s: Partial<Supplier> & { name: string }): Promise<number> {
    if (s.id) { await db.runAsync('UPDATE suppliers SET name=?, phone=?, city=?, address=?, notes=? WHERE id=?', [s.name.trim(), s.phone || '', s.city || '', s.address || '', s.notes || '', s.id]); return s.id; }
    return (await db.runAsync('INSERT INTO suppliers (name, phone, city, address, notes, created_at) VALUES (?,?,?,?,?,?)', [s.name.trim(), s.phone || '', s.city || '', s.address || '', s.notes || '', now()])).lastInsertRowId;
  },
  async deleteSupplier(id: number) { await db.runAsync('DELETE FROM suppliers WHERE id = ?', [id]); },
  async createPurchase(p: { supplierId: number; date?: number; paidNow?: number; method?: PayMethod; notes?: string }, lines: { productId: number | null; name: string; qty: number; cost: number }[]): Promise<number> {
    const clean = lines.filter((l) => l.name.trim() && qty2(l.qty) > 0);
    if (!clean.length) throw new Error('noLines');
    const total = clean.reduce((s, l) => s + rnd(qty2(l.qty) * l.cost), 0);
    const paid = Math.min(Math.max(0, rnd(p.paidNow || 0)), total);
    const date = p.date ?? now(); let id = 0;
    await db.withTransactionAsync(async () => {
      id = (await db.runAsync('INSERT INTO purchases (supplier_id, date, total, paid, notes, created_at) VALUES (?,?,?,?,?,?)', [p.supplierId, date, total, paid, p.notes || '', now()])).lastInsertRowId;
      for (const l of clean) {
        const q = qty2(l.qty);
        await db.runAsync('INSERT INTO purchase_items (purchase_id, product_id, name, qty, cost, total) VALUES (?,?,?,?,?,?)', [id, l.productId ?? null, l.name.trim(), q, rnd(l.cost), rnd(q * l.cost)]);
        if (l.productId) {
          const pr = await db.getFirstAsync<any>('SELECT type FROM products WHERE id = ?', [l.productId]);
          if (pr?.type === 'material') { await Repo.adjustStock(l.productId, q, 'purchase', `PUR-${id}`); await db.runAsync('UPDATE products SET cost = ? WHERE id = ?', [rnd(l.cost), l.productId]); }
        }
      }
      if (paid > 0) await db.runAsync('INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, date, note) VALUES (?,?,?,?,?,?)', [p.supplierId, id, paid, p.method || 'cash', date, '']);
    });
    return id;
  },
  async listPurchases(supplierId?: number): Promise<Purchase[]> {
    const rows = supplierId != null ? await db.getAllAsync<any>('SELECT * FROM purchases WHERE supplier_id = ? ORDER BY date DESC, id DESC', [supplierId]) : await db.getAllAsync<any>('SELECT * FROM purchases ORDER BY date DESC, id DESC');
    return rows.map(toPurchase);
  },
  async getPurchaseItems(id: number): Promise<PurchaseItem[]> {
    return (await db.getAllAsync<any>('SELECT * FROM purchase_items WHERE purchase_id = ? ORDER BY id', [id])).map((r) => ({ id: r.id, purchaseId: r.purchase_id, productId: r.product_id ?? null, name: r.name, qty: r.qty, cost: r.cost, total: r.total }));
  },
  async paySupplier(supplierId: number, amount: number, method: PayMethod = 'cash', note = ''): Promise<void> {
    const a = rnd(amount); if (a <= 0) return;
    await db.runAsync('INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, date, note) VALUES (?,NULL,?,?,?,?)', [supplierId, a, method, now(), note]);
  },
  async supplierLedger(supplierId: number): Promise<LedgerEntry[]> {
    const pur = await db.getAllAsync<any>('SELECT id, date, total FROM purchases WHERE supplier_id = ?', [supplierId]);
    const pay = await db.getAllAsync<any>('SELECT id, date, amount, method, note FROM supplier_payments WHERE supplier_id = ?', [supplierId]);
    const out: LedgerEntry[] = [
      ...pur.map((r): LedgerEntry => ({ id: `u${r.id}`, at: r.date, kind: 'bill', title: `Purchase PUR-${r.id}`, debit: r.total, credit: 0, refId: r.id })),
      ...pay.map((r): LedgerEntry => ({ id: `s${r.id}`, at: r.date, kind: 'payment', title: `Paid (${r.method})${r.note ? ` · ${r.note}` : ''}`, debit: 0, credit: r.amount, refId: r.id })),
    ];
    return out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  },
  async deletePurchase(id: number) {
    await db.withTransactionAsync(async () => {
      const items = await db.getAllAsync<any>('SELECT i.product_id, i.qty, p.type FROM purchase_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.purchase_id = ?', [id]);
      for (const it of items) if (it.product_id && it.type === 'material') await Repo.adjustStock(it.product_id, -it.qty, 'purchase voided', `PUR-${id}`);
      await db.runAsync('DELETE FROM supplier_payments WHERE purchase_id = ?', [id]);
      await db.runAsync('DELETE FROM purchases WHERE id = ?', [id]);
    });
  },

  // ---------------- Employees ----------------
  async listEmployees(activeOnly = false): Promise<EmployeeSummary[]> {
    const rows = await db.getAllAsync<any>(
      `SELECT e.*, COALESCE((SELECT SUM(${DAY_EARN}) FROM attendance a WHERE a.employee_id = e.id),0) + COALESCE((SELECT SUM(amount) FROM employee_payments WHERE employee_id = e.id AND kind = 'earning'),0) AS earned, COALESCE((SELECT SUM(amount) FROM employee_payments WHERE employee_id = e.id AND kind <> 'earning'),0) AS paid
       FROM employees e ${activeOnly ? 'WHERE e.active = 1' : ''} ORDER BY e.active DESC, e.name COLLATE NOCASE`);
    return rows.map((r) => { const earned = rnd(r.earned); return { ...toEmployee(r), earned, paid: r.paid, balance: earned - r.paid }; });
  },
  async getEmployee(id: number): Promise<EmployeeSummary | null> { return (await Repo.listEmployees()).find((e) => e.id === id) ?? null; },
  async saveEmployee(e: Partial<Employee> & { name: string }): Promise<number> {
    const a = [e.name.trim(), e.phone || '', e.role || '', e.payType === 'monthly' ? 'monthly' : 'daily', rnd(e.rate || 0), bool(e.active ?? true)];
    if (e.id) { await db.runAsync('UPDATE employees SET name=?, phone=?, role=?, pay_type=?, rate=?, active=? WHERE id=?', [...a, e.id]); return e.id; }
    return (await db.runAsync('INSERT INTO employees (name, phone, role, pay_type, rate, active, created_at) VALUES (?,?,?,?,?,?,?)', [...a, now()])).lastInsertRowId;
  },
  async deleteEmployee(id: number) { await db.runAsync('DELETE FROM employees WHERE id = ?', [id]); },
  async attendanceFor(employeeId: number, month: string): Promise<AttendanceRow[]> {
    return (await db.getAllAsync<any>('SELECT * FROM attendance WHERE employee_id = ? AND date LIKE ? ORDER BY date', [employeeId, `${month}-%`])).map((r) => ({ id: r.id, employeeId: r.employee_id, date: r.date, status: r.status as AttendanceStatus, siteId: r.site_id ?? null }));
  },
  async attendanceOn(date: string): Promise<Record<number, AttendanceRow>> {
    const out: Record<number, AttendanceRow> = {};
    (await db.getAllAsync<any>('SELECT * FROM attendance WHERE date = ?', [date])).forEach((r) => { out[r.employee_id] = { id: r.id, employeeId: r.employee_id, date: r.date, status: r.status, siteId: r.site_id ?? null }; });
    return out;
  },
  /** status null clears the mark. */
  async markAttendance(employeeId: number, date: string, status: AttendanceStatus | null, siteId: number | null = null) {
    if (!status) { await db.runAsync('DELETE FROM attendance WHERE employee_id = ? AND date = ?', [employeeId, date]); return; }
    await db.runAsync('INSERT INTO attendance (employee_id, date, status, site_id) VALUES (?,?,?,?) ON CONFLICT(employee_id, date) DO UPDATE SET status = excluded.status, site_id = excluded.site_id', [employeeId, date, status, siteId]);
  },
  async employeePayments(employeeId: number): Promise<EmployeePayment[]> {
    return (await db.getAllAsync<any>('SELECT * FROM employee_payments WHERE employee_id = ? ORDER BY date DESC, id DESC', [employeeId])).map((r) => ({ id: r.id, employeeId: r.employee_id, kind: r.kind, amount: r.amount, date: r.date, note: r.note || '' }));
  },
  async addEmployeePayment(employeeId: number, kind: 'salary' | 'advance' | 'earning', amount: number, note = '', date = now()) {
    const a = rnd(amount); if (a <= 0) return;
    await db.runAsync('INSERT INTO employee_payments (employee_id, kind, amount, date, note) VALUES (?,?,?,?,?)', [employeeId, kind, a, date, note]);
  },
  async deleteEmployeePayment(id: number) { await db.runAsync('DELETE FROM employee_payments WHERE id = ?', [id]); },

  // ---------------- Calculator history ----------------
  async listCalcHistory(): Promise<CalcHistory[]> {
    return (await db.getAllAsync<any>('SELECT * FROM calc_history ORDER BY updated_at DESC, id DESC')).map((r) => ({ id: r.id, title: r.title, summary: r.summary, total: r.total, stateJson: r.state_json, createdAt: r.created_at, updatedAt: r.updated_at }));
  },
  /** Insert or update one saved calculation. A new entry whose state is identical to an existing one only refreshes that one (no duplicates). */
  async saveCalcHistory(h: { id?: number | null; title: string; summary: string; total: number; stateJson: string }): Promise<number> {
    const t = now();
    if (h.id) { await db.runAsync('UPDATE calc_history SET title=?, summary=?, total=?, state_json=?, updated_at=? WHERE id=?', [h.title, h.summary, h.total, h.stateJson, t, h.id]); return h.id; }
    const same = await db.getFirstAsync<any>('SELECT id FROM calc_history WHERE state_json = ?', [h.stateJson]);
    if (same) { await db.runAsync('UPDATE calc_history SET updated_at=? WHERE id=?', [t, same.id]); return same.id; }
    return (await db.runAsync('INSERT INTO calc_history (title, summary, total, state_json, created_at, updated_at) VALUES (?,?,?,?,?,?)', [h.title, h.summary, h.total, h.stateJson, t, t])).lastInsertRowId;
  },
  async deleteCalcHistory(id: number) { await db.runAsync('DELETE FROM calc_history WHERE id = ?', [id]); },

  // ---------------- Expenses ----------------
  async listExpenses(f: { from?: number; to?: number; category?: string; siteId?: number } = {}): Promise<Expense[]> {
    const where: string[] = []; const p: any[] = [];
    if (f.from != null) { where.push('date >= ?'); p.push(f.from); }
    if (f.to != null) { where.push('date <= ?'); p.push(f.to); }
    if (f.category) { where.push('category = ?'); p.push(f.category); }
    if (f.siteId != null) { where.push('site_id = ?'); p.push(f.siteId); }
    return (await db.getAllAsync<any>(`SELECT * FROM expenses ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY date DESC, id DESC`, p)).map(toExpense);
  },
  async saveExpense(e: Partial<Expense> & { amount: number }): Promise<number> {
    const a = [e.category || 'Other', rnd(e.amount), e.date ?? now(), e.payee || '', e.note || '', e.siteId ?? null];
    if (e.id) { await db.runAsync('UPDATE expenses SET category=?, amount=?, date=?, payee=?, note=?, site_id=? WHERE id=?', [...a, e.id]); return e.id; }
    return (await db.runAsync('INSERT INTO expenses (category, amount, date, payee, note, site_id, created_at) VALUES (?,?,?,?,?,?,?)', [...a, now()])).lastInsertRowId;
  },
  async deleteExpense(id: number) { await db.runAsync('DELETE FROM expenses WHERE id = ?', [id]); },

  // ---------------- Attachments (site photos / documents) ----------------
  async listAttachments(o: { siteId?: number; customerId?: number } = {}): Promise<Attachment[]> {
    const where: string[] = []; const p: any[] = [];
    if (o.siteId != null) { where.push('site_id = ?'); p.push(o.siteId); }
    if (o.customerId != null) { where.push('customer_id = ?'); p.push(o.customerId); }
    return (await db.getAllAsync<any>(`SELECT * FROM attachments ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC`, p)).map(toAttachment);
  },
  async addAttachment(a: { siteId?: number | null; customerId?: number | null; kind?: string; name: string; file: string; mime?: string; size?: number }): Promise<number> {
    return (await db.runAsync('INSERT INTO attachments (site_id, customer_id, kind, name, file, mime, size, created_at) VALUES (?,?,?,?,?,?,?,?)', [a.siteId ?? null, a.customerId ?? null, a.kind || 'doc', a.name, a.file, a.mime || '', a.size || 0, now()])).lastInsertRowId;
  },
  async deleteAttachment(id: number): Promise<string | null> {
    const r = await db.getFirstAsync<any>('SELECT file FROM attachments WHERE id = ?', [id]);
    await db.runAsync('DELETE FROM attachments WHERE id = ?', [id]);
    return r?.file ?? null;
  },
  async allAttachmentFiles(): Promise<string[]> { return (await db.getAllAsync<any>('SELECT file FROM attachments')).map((r) => r.file as string); },

  // ---------------- Raw rows for analytics ----------------
  async analyticsRows() {
    const [bills, payments, expenses, purchases, empPays, products, supplierBal] = await Promise.all([
      db.getAllAsync<any>('SELECT b.id, b.customer_id, b.site_id, b.date, b.due_date, b.total, b.tax, b.paid, COALESCE((SELECT SUM(qty * cost) FROM bill_items WHERE bill_id = b.id),0) AS cost FROM bills b'),
      db.getAllAsync<any>('SELECT amount, date FROM payments'),
      db.getAllAsync<any>('SELECT amount, date, category, site_id FROM expenses'),
      db.getAllAsync<any>('SELECT total, date FROM purchases'),
      db.getAllAsync<any>("SELECT amount, date FROM employee_payments WHERE kind <> 'earning'"),
      db.getAllAsync<any>('SELECT type, stock, cost, price, low_stock FROM products'),
      db.getFirstAsync<any>('SELECT COALESCE((SELECT SUM(total) FROM purchases),0) - COALESCE((SELECT SUM(amount) FROM supplier_payments),0) AS due'),
    ]);
    const sites = await db.getFirstAsync<any>("SELECT COUNT(*) AS n FROM sites WHERE status IN ('planned','active')");
    return {
      bills: bills.map((r) => ({ id: r.id as number, customerId: (r.customer_id ?? null) as number | null, siteId: (r.site_id ?? null) as number | null, date: r.date as number, dueDate: (r.due_date || '') as string, total: r.total as number, tax: r.tax as number, paid: r.paid as number, cost: Math.round(r.cost) })),
      payments: payments.map((r) => ({ amount: r.amount as number, date: r.date as number })),
      expenses: expenses.map((r) => ({ amount: r.amount as number, date: r.date as number, category: r.category as string, siteId: (r.site_id ?? null) as number | null })),
      purchases: purchases.map((r) => ({ total: r.total as number, date: r.date as number })),
      wages: empPays.map((r) => ({ amount: r.amount as number, date: r.date as number })),
      products: products.map((r) => ({ type: r.type as ProductType, stock: r.stock as number, cost: r.cost as number, price: r.price as number, lowStock: r.low_stock as number })),
      payablesDue: Math.max(0, Math.round(supplierBal?.due ?? 0)),
      openSites: (sites?.n ?? 0) as number,
    };
  },

  // ---------------- Danger zone ----------------
  async eraseAll(inTransaction = false) {
    const wipe = async () => {
      for (const t of ['calc_history', 'attachments', 'expenses', 'employee_payments', 'attendance', 'employees', 'supplier_payments', 'purchase_items', 'purchases', 'suppliers', 'quotation_items', 'quotations', 'payments', 'bill_items', 'bills', 'stock_log', 'products', 'site_tasks', 'sites', 'customers']) await db.runAsync(`DELETE FROM ${t}`);
    };
    if (inTransaction) await wipe(); else await db.withTransactionAsync(wipe);
  },
};
