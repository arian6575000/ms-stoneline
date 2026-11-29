import assert from 'node:assert/strict';
import { createNodeDb } from './nodeDb';
import { computeTotals, initRepo, Repo, statusFor } from '../src/db/repo';
import { SCHEMA_VERSION } from '../src/db/schema';

(async () => {
  const db = createNodeDb();
  await initRepo(db);
  assert.equal((await db.getFirstAsync<any>('PRAGMA user_version'))!.user_version, SCHEMA_VERSION);
  await initRepo(db); // idempotent

  // totals
  assert.deepEqual(computeTotals([{ qty: 10.5, price: 450 }, { qty: 2, price: 1000 }], 500, 5), { subtotal: 6725, discount: 500, tax: 311, total: 6536 });
  assert.equal(computeTotals([{ qty: 1, price: 100 }], 999, 0).total, 0, 'discount never exceeds subtotal');
  assert.equal(statusFor(100, 0), 'unpaid'); assert.equal(statusFor(100, 50), 'partial'); assert.equal(statusFor(100, 100), 'paid');

  // customers, sites (default stages), products
  const ali = await Repo.saveCustomer({ name: 'Ali Raza', phone: '0300 111', city: 'Lahore' });
  const sara = await Repo.saveCustomer({ name: 'Sara Khan' });
  const site = await Repo.saveSite({ name: 'House 12 DHA', customerId: ali, areaSqft: 1200, budget: 500000 });
  let tasks = await Repo.listTasks(site); assert.equal(tasks.length, 5); assert.equal(tasks[0].title, 'Measurement');
  const marble = await Repo.saveProduct({ name: 'Carrara', type: 'material', category: 'Marble', unit: 'sqft', price: 450, cost: 300, stock: 1000, lowStock: 100, barcode: 'MSL111' });
  const fitting = await Repo.saveProduct({ name: 'Fitting', type: 'service', unit: 'sqft', price: 60, cost: 0 });
  assert.equal((await Repo.findByBarcode('MSL111'))!.id, marble);
  assert.equal((await Repo.getProduct(fitting))!.stock, 0);
  assert.equal((await Repo.stockLog(marble))[0].reason, 'opening');

  // bill: stock deducted for material only, payment recorded, numbering
  const lines = [{ productId: marble, name: 'Carrara', unit: 'sqft', qty: 100, price: 450, cost: 300 }, { productId: fitting, name: 'Fitting', unit: 'sqft', qty: 100, price: 60, cost: 0 }];
  const b1 = await Repo.createBill({ customerId: ali, siteId: site, dueDate: '2026-01-01', paidNow: 20000, method: 'bank' }, lines);
  let bill = (await Repo.getBill(b1))!;
  assert.equal(bill.number, 'INV-0001'); assert.equal(bill.total, 51000); assert.equal(bill.paid, 20000); assert.equal(bill.status, 'partial'); assert.equal(bill.customerName, 'Ali Raza'); assert.equal(bill.siteName, 'House 12 DHA');
  assert.equal((await Repo.getProduct(marble))!.stock, 900); assert.equal((await Repo.getProduct(fitting))!.stock, 0);
  await assert.rejects(() => Repo.createBill({ customerId: ali }, []), /noLines/);
  assert.equal((await Repo.getSettings()).billSeq, 1, 'failed bill does not burn a number');

  // payments: capped to what is due; recalculated; deletable
  assert.equal(await Repo.addBillPayment(b1, 999999), 31000); bill = (await Repo.getBill(b1))!; assert.equal(bill.status, 'paid'); assert.equal(bill.paid, 51000);
  assert.equal(await Repo.addBillPayment(b1, 10), 0, 'nothing left to pay');
  const pays = await Repo.billPayments(b1); await Repo.deletePayment(pays[pays.length - 1].id);
  bill = (await Repo.getBill(b1))!; assert.equal(bill.paid, 20000); assert.equal(bill.status, 'partial');

  // customer balance + FIFO lump-sum payment (with credit left over)
  const b2 = await Repo.createBill({ customerId: ali }, [{ productId: marble, name: 'Carrara', unit: 'sqft', qty: 10, price: 450, cost: 300 }]);
  let cu = (await Repo.getCustomer(ali))!; assert.equal(cu.billed, 55500); assert.equal(cu.balance, 35500);
  const r = await Repo.receiveCustomerPayment(ali, 40000, 'cash');
  assert.deepEqual(r, { applied: 35500, credit: 4500 });
  assert.equal((await Repo.getBill(b1))!.status, 'paid'); assert.equal((await Repo.getBill(b2))!.status, 'paid');
  cu = (await Repo.getCustomer(ali))!; assert.equal(cu.balance, -4500, 'advance shows as credit');
  const ledger = await Repo.customerLedger(ali); assert.equal(ledger.filter((l) => l.kind === 'bill').length, 2);
  assert.equal((await Repo.listCustomers({ owingOnly: true })).length, 0);

  // delete bill restores stock and removes payments
  assert.equal((await Repo.getProduct(marble))!.stock, 890);
  await Repo.deleteBill(b2); assert.equal((await Repo.getProduct(marble))!.stock, 900); assert.equal(await Repo.getBill(b2), null);

  // quotation -> bill
  const q = await Repo.createQuotation({ customerId: sara, validUntil: '2026-12-01', discount: 1000 }, [{ productId: marble, name: 'Carrara', unit: 'sqft', qty: 50, price: 450, cost: 300 }]);
  let quote = (await Repo.getQuotation(q))!; assert.equal(quote.number, 'QT-0001'); assert.equal(quote.total, 21500); assert.equal(quote.status, 'draft');
  assert.equal((await Repo.getProduct(marble))!.stock, 900, 'a quotation never touches stock');
  await Repo.updateQuotation(q, { customerId: sara, discount: 0 }, [{ productId: marble, name: 'Carrara', unit: 'sqft', qty: 40, price: 450, cost: 300 }]);
  assert.equal((await Repo.getQuotation(q))!.total, 18000);
  const bq = await Repo.convertQuotation(q, { paidNow: 5000 });
  quote = (await Repo.getQuotation(q))!; assert.equal(quote.status, 'converted'); assert.equal(quote.billId, bq);
  assert.equal((await Repo.getBill(bq))!.total, 18000); assert.equal((await Repo.getProduct(marble))!.stock, 860);
  assert.equal(await Repo.convertQuotation(q), bq, 'converting twice returns the same bill');
  await Repo.deleteBill(bq); assert.equal((await Repo.getQuotation(q))!.status, 'accepted'); assert.equal((await Repo.getQuotation(q))!.billId, null);

  // site tasks drive site status; costing
  await Repo.toggleTask(tasks[0].id); assert.equal((await Repo.getSite(site))!.status, 'active');
  for (const t of tasks.slice(1)) await Repo.toggleTask(t.id);
  assert.equal((await Repo.getSite(site))!.status, 'completed');
  await Repo.toggleTask(tasks[2].id); assert.equal((await Repo.getSite(site))!.status, 'active');
  await Repo.addTask(site, 'Grouting'); assert.equal((await Repo.listTasks(site)).length, 6);

  // suppliers & purchases: stock up, cost updated, ledger
  const sup = await Repo.saveSupplier({ name: 'Master Tiles' });
  const pu = await Repo.createPurchase({ supplierId: sup, paidNow: 10000 }, [{ productId: marble, name: 'Carrara', qty: 200, cost: 320 }]);
  assert.equal((await Repo.getProduct(marble))!.stock, 1100); assert.equal((await Repo.getProduct(marble))!.cost, 320);
  let sb = (await Repo.getSupplier(sup))!; assert.equal(sb.purchased, 64000); assert.equal(sb.balance, 54000);
  await Repo.paySupplier(sup, 4000); assert.equal((await Repo.getSupplier(sup))!.balance, 50000);
  assert.equal((await Repo.supplierLedger(sup)).length, 3);
  await Repo.deletePurchase(pu); assert.equal((await Repo.getProduct(marble))!.stock, 900); assert.equal((await Repo.getSupplier(sup))!.purchased, 0);

  // staff: attendance earns wage; monthly salary is rate/30; payments reduce balance; labour hits site costing
  const mason = await Repo.saveEmployee({ name: 'Usman', payType: 'daily', rate: 1500 });
  const clerk = await Repo.saveEmployee({ name: 'Bilal', payType: 'monthly', rate: 30000 });
  await Repo.markAttendance(mason, '2026-11-01', 'present', site); await Repo.markAttendance(mason, '2026-11-02', 'half', site); await Repo.markAttendance(mason, '2026-11-03', 'absent');
  await Repo.markAttendance(clerk, '2026-11-01', 'present');
  await Repo.markAttendance(mason, '2026-11-01', 'half', site); // upsert, no duplicate
  assert.equal((await Repo.attendanceFor(mason, '2026-11')).length, 3);
  await Repo.markAttendance(mason, '2026-11-01', 'present', site);
  let em = (await Repo.getEmployee(mason))!; assert.equal(em.earned, 2250); assert.equal(em.balance, 2250);
  assert.equal((await Repo.getEmployee(clerk))!.earned, 1000);
  await Repo.addEmployeePayment(mason, 'advance', 500); await Repo.addEmployeePayment(mason, 'earning', 300, 'bonus');
  em = (await Repo.getEmployee(mason))!; assert.equal(em.earned, 2550); assert.equal(em.paid, 500); assert.equal(em.balance, 2050);
  await Repo.markAttendance(mason, '2026-11-03', null); assert.equal((await Repo.attendanceFor(mason, '2026-11')).length, 2);
  await Repo.saveExpense({ amount: 2000, category: 'Transport', siteId: site });
  const k = await Repo.siteCosting(site);
  assert.equal(k.billed, 51000); assert.equal(k.materialCost, 30000); assert.equal(k.labourCost, 2250); assert.equal(k.expenses, 2000); assert.equal(k.profit, 51000 - 30000 - 2250 - 2000); assert.equal(k.received, 51000, 'bill 1 was settled by the lump-sum payment');

  // analytics rows
  const rows = await Repo.analyticsRows(); assert.equal(rows.bills.length, 1); assert.equal(rows.bills[0].cost, 30000); assert.equal(rows.wages.length, 1, 'only cash-out payments count as wages'); assert.equal(rows.openSites, 1);

  // list filters
  assert.equal((await Repo.listBills({ status: 'paid' })).length, 1); assert.equal((await Repo.listBills({ q: 'Ali' })).length, 1); assert.equal((await Repo.listBills({ status: 'overdue' })).length, 0, 'a paid bill is never overdue');
  const od = await Repo.createBill({ customerId: sara, dueDate: '2026-01-01' }, [{ productId: null, name: 'Custom', unit: 'job', qty: 1, price: 1000, cost: 0 }]);
  assert.deepEqual((await Repo.listBills({ status: 'overdue' })).map((x) => x.id), [od], 'unpaid bill past its due date');
  await Repo.deleteBill(od);
  assert.equal((await Repo.listProducts({ lowOnly: true })).length, 0); await Repo.adjustStock(marble, -850, 'recount'); assert.equal((await Repo.listProducts({ lowOnly: true })).length, 1);
  assert.equal((await Repo.listCustomers({ q: 'sar' })).length, 1);
  assert.equal((await Repo.listCustomers({ q: '%' })).length, 0, 'LIKE wildcards are escaped');

  // deleting a customer keeps their bills as walk-in
  await Repo.deleteCustomer(ali); assert.equal((await Repo.getBill(b1))!.customerName, 'Walk-in');
  console.log('repo tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
