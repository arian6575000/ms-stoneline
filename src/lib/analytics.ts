// Pure analytics over the raw rows from Repo.analyticsRows() (unit-tested, no React / SQLite).
export interface BillRaw { id: number; customerId: number | null; siteId: number | null; date: number; dueDate: string; total: number; tax: number; paid: number; cost: number }
export interface Rows {
  bills: BillRaw[];
  payments: { amount: number; date: number }[];
  expenses: { amount: number; date: number; category: string; siteId: number | null }[];
  purchases: { total: number; date: number }[];
  wages: { amount: number; date: number }[];
  products: { type: string; stock: number; cost: number; price: number; lowStock: number }[];
  payablesDue: number;
  openSites: number;
  agreements: number;
  estimates: number;
}

export const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const startOfMonth = (ms: number) => { const d = new Date(ms); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addMonths = (ms: number, n: number) => { const d = new Date(startOfMonth(ms)); d.setMonth(d.getMonth() + n); return d.getTime(); };
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ymd = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export interface Period { sales: number; tax: number; cost: number; grossProfit: number; expenses: number; wages: number; netProfit: number; collected: number; billCount: number }

/** Money summary for [from, to). Profit = sales − tax − cost of material sold − expenses − wages paid. */
export function periodSummary(r: Rows, from: number, to: number): Period {
  const inR = (d: number) => d >= from && d < to;
  const bills = r.bills.filter((b) => inR(b.date));
  const sales = sum(bills.map((b) => b.total)), tax = sum(bills.map((b) => b.tax)), cost = sum(bills.map((b) => b.cost));
  const expenses = sum(r.expenses.filter((e) => inR(e.date)).map((e) => e.amount));
  const wages = sum(r.wages.filter((w) => inR(w.date)).map((w) => w.amount));
  const grossProfit = sales - tax - cost;
  return { sales, tax, cost, grossProfit, expenses, wages, netProfit: grossProfit - expenses - wages, collected: sum(r.payments.filter((p) => inR(p.date)).map((p) => p.amount)), billCount: bills.length };
}

export function dashboardStats(r: Rows, nowMs = Date.now()) {
  const day = startOfDay(nowMs), month = startOfMonth(nowMs), tomorrow = day + 86400000;
  const today = periodSummary(r, day, tomorrow);
  const m = periodSummary(r, month, addMonths(nowMs, 1));
  const today0 = ymd(nowMs);
  const open = r.bills.filter((b) => b.paid < b.total);
  const overdue = open.filter((b) => b.dueDate && b.dueDate < today0);
  const materials = r.products.filter((p) => p.type === 'material');
  return {
    todaySales: today.sales, todayCollected: today.collected,
    monthSales: m.sales, monthCollected: m.collected, monthExpenses: m.expenses + m.wages, monthProfit: m.netProfit, monthBills: m.billCount,
    receivables: sum(open.map((b) => b.total - b.paid)), openBills: open.length,
    overdueAmount: sum(overdue.map((b) => b.total - b.paid)), overdueCount: overdue.length,
    payables: r.payablesDue,
    stockValue: Math.round(sum(materials.map((p) => Math.max(0, p.stock) * p.cost))),
    lowStockCount: materials.filter((p) => p.lowStock > 0 && p.stock <= p.lowStock).length,
    openSites: r.openSites, agreements: r.agreements, estimates: r.estimates,
  };
}

export function monthly(r: Rows, months: number, pick: (p: Period) => number, nowMs = Date.now()) {
  return Array.from({ length: months }, (_, i) => {
    const start = addMonths(nowMs, i - (months - 1));
    return { label: MON[new Date(start).getMonth()], value: pick(periodSummary(r, start, addMonths(start, 1))) };
  });
}

/** Receivables by how late they are (due date, or bill date when none was set). */
export function aging(bills: BillRaw[], nowMs = Date.now()) {
  const buckets = [{ key: 'current', label: 'Not due', value: 0, count: 0 }, { key: 'd30', label: '1–30 days', value: 0, count: 0 }, { key: 'd60', label: '31–60 days', value: 0, count: 0 }, { key: 'd60p', label: '60+ days', value: 0, count: 0 }];
  const today = startOfDay(nowMs);
  for (const b of bills) {
    const owed = b.total - b.paid; if (owed <= 0) continue;
    const due = b.dueDate ? new Date(b.dueDate + 'T00:00:00').getTime() : startOfDay(b.date);
    const late = Math.floor((today - due) / 86400000);
    const k = late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : 3;
    buckets[k].value += owed; buckets[k].count++;
  }
  return buckets;
}

export function topCustomers(r: Rows, names: Record<number, string>, from: number, to: number, n = 5) {
  const m = new Map<number, number>();
  for (const b of r.bills) if (b.customerId && b.date >= from && b.date < to) m.set(b.customerId, (m.get(b.customerId) || 0) + b.total);
  return [...m.entries()].map(([id, value]) => ({ id, name: names[id] || 'Customer', value })).sort((a, b) => b.value - a.value).slice(0, n);
}

export function expensesByCategory(r: Rows, from: number, to: number) {
  const m = new Map<string, number>();
  for (const e of r.expenses) if (e.date >= from && e.date < to) m.set(e.category, (m.get(e.category) || 0) + e.amount);
  const wages = sum(r.wages.filter((w) => w.date >= from && w.date < to).map((w) => w.amount));
  if (wages) m.set('Wages', wages);
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

/** Tile / marble requirement from measured areas (sq ft). Deductions (doors, columns) come off, wastage goes on. */
export function tileCalc(o: { areas: number[]; deductions: number[]; wastagePct: number; tileLenIn?: number; tileWidIn?: number; perBox?: number }) {
  const gross = sum(o.areas.map((a) => Math.max(0, a)));
  const net = Math.max(0, gross - sum(o.deductions.map((a) => Math.max(0, a))));
  const wastage = net * Math.max(0, o.wastagePct) / 100;
  const total = Math.round((net + wastage) * 100) / 100;
  const tileSqft = o.tileLenIn && o.tileWidIn ? (o.tileLenIn * o.tileWidIn) / 144 : 0;
  const pieces = tileSqft > 0 ? Math.ceil(total / tileSqft) : 0;
  const boxes = pieces > 0 && o.perBox && o.perBox > 0 ? Math.ceil(pieces / o.perBox) : 0;
  return { gross: Math.round(gross * 100) / 100, net: Math.round(net * 100) / 100, wastage: Math.round(wastage * 100) / 100, total, tileSqft, pieces, boxes };
}

/** Sites ranked by what was billed on them in the period. */
export function topSites(r: Rows, names: Record<number, string>, from: number, to: number, n = 5) {
  const m = new Map<number, number>();
  for (const b of r.bills) if (b.siteId && b.date >= from && b.date < to) m.set(b.siteId, (m.get(b.siteId) || 0) + b.total);
  return [...m.entries()].map(([id, value]) => ({ id, name: names[id] || 'Site', value })).sort((a, b) => b.value - a.value).slice(0, n);
}
