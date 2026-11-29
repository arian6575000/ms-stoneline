import assert from 'node:assert/strict';
import { aging, dashboardStats, expensesByCategory, monthly, periodSummary, tileCalc, topCustomers, Rows } from '../src/lib/analytics';

const NOW = new Date(2026, 10, 15, 12).getTime(); // 15 Nov 2026
const d = (y: number, m: number, day: number) => new Date(y, m, day, 10).getTime();
const rows: Rows = {
  bills: [
    { id: 1, customerId: 1, siteId: null, date: d(2026, 10, 3), dueDate: '2026-11-10', total: 10000, tax: 0, paid: 4000, cost: 6000 },
    { id: 2, customerId: 2, siteId: null, date: d(2026, 10, 15), dueDate: '2026-12-15', total: 5000, tax: 500, paid: 5000, cost: 2000 },
    { id: 3, customerId: 1, siteId: null, date: d(2026, 9, 20), dueDate: '', total: 8000, tax: 0, paid: 0, cost: 5000 },
  ],
  payments: [{ amount: 4000, date: d(2026, 10, 3) }, { amount: 5000, date: d(2026, 10, 15) }],
  expenses: [{ amount: 700, date: d(2026, 10, 5), category: 'Fuel', siteId: null }, { amount: 300, date: d(2026, 10, 6), category: 'Transport', siteId: null }, { amount: 900, date: d(2026, 9, 6), category: 'Fuel', siteId: null }],
  purchases: [], wages: [{ amount: 1000, date: d(2026, 10, 8) }],
  products: [{ type: 'material', stock: 10, cost: 100, price: 150, lowStock: 20 }, { type: 'material', stock: 200, cost: 50, price: 80, lowStock: 20 }, { type: 'service', stock: 0, cost: 0, price: 500, lowStock: 0 }],
  payablesDue: 2500, openSites: 3,
};

// period: November
const nov = periodSummary(rows, new Date(2026, 10, 1).getTime(), new Date(2026, 11, 1).getTime());
assert.equal(nov.sales, 15000); assert.equal(nov.tax, 500); assert.equal(nov.cost, 8000); assert.equal(nov.grossProfit, 6500);
assert.equal(nov.expenses, 1000); assert.equal(nov.wages, 1000); assert.equal(nov.netProfit, 4500); assert.equal(nov.collected, 9000); assert.equal(nov.billCount, 2);

const s = dashboardStats(rows, NOW);
assert.equal(s.monthSales, 15000); assert.equal(s.todaySales, 5000); assert.equal(s.monthProfit, 4500);
assert.equal(s.receivables, 6000 + 8000); assert.equal(s.openBills, 2);
assert.equal(s.overdueAmount, 6000, 'only bill 1 is past its due date; bill 3 has no due date'); assert.equal(s.overdueCount, 1);
assert.equal(s.stockValue, 10 * 100 + 200 * 50); assert.equal(s.lowStockCount, 1); assert.equal(s.payables, 2500); assert.equal(s.openSites, 3);

// monthly series ends with the current month
const m = monthly(rows, 3, (p) => p.sales, NOW);
assert.deepEqual(m.map((x) => x.label), ['Sep', 'Oct', 'Nov']); assert.deepEqual(m.map((x) => x.value), [0, 8000, 15000]);

// aging buckets: bill 1 is 5 days late; bill 3 (no due date, 26 days old) counts from its bill date
const a = aging(rows.bills, NOW);
assert.equal(a[1].value, 14000, 'bill 1 (5 days late) and bill 3 (26 days from its bill date) are both in 1–30'); assert.equal(a[1].count, 2); assert.equal(a[0].value, 0);

const old = aging([{ id: 9, customerId: 1, siteId: null, date: d(2026, 5, 1), dueDate: '', total: 1000, tax: 0, paid: 0, cost: 0 }], NOW);
assert.equal(old[3].value, 1000, '60+ days bucket');

assert.deepEqual(topCustomers(rows, { 1: 'Ali', 2: 'Sara' }, new Date(2026, 10, 1).getTime(), new Date(2026, 11, 1).getTime()).map((x) => [x.name, x.value]), [['Ali', 10000], ['Sara', 5000]]);
const cats = expensesByCategory(rows, new Date(2026, 10, 1).getTime(), new Date(2026, 11, 1).getTime());
assert.deepEqual(cats.map((x) => [x.label, x.value]), [['Wages', 1000], ['Fuel', 700], ['Transport', 300]]);

// tile calculator: (12x10 + 8x8) - 3x7 = 163 sq ft net; +10% wastage = 179.3
const t1 = tileCalc({ areas: [120, 64], deductions: [21], wastagePct: 10, tileLenIn: 24, tileWidIn: 24, perBox: 4 });
assert.equal(t1.net, 163); assert.equal(t1.total, 179.3); assert.equal(t1.tileSqft, 4); assert.equal(t1.pieces, 45); assert.equal(t1.boxes, 12);
assert.equal(tileCalc({ areas: [10], deductions: [50], wastagePct: 10 }).total, 0, 'deductions never go negative');
assert.equal(tileCalc({ areas: [100], deductions: [], wastagePct: 0 }).pieces, 0, 'no tile size, no piece count');
console.log('analytics tests passed');
