import assert from 'node:assert/strict';
import Module from 'node:module';
import { randomBytes } from 'node:crypto';
// backupCrypto only needs random bytes from expo-crypto; serve them from node for the test run.
const load = (Module as any)._load;
(Module as any)._load = function (req: string, ...rest: any[]) { return req === 'expo-crypto' ? { getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) } : load.call(this, req, ...rest); };
import { createNodeDb } from './nodeDb';
import { initRepo, Repo } from '../src/db/repo';
import { exportAll, importAll, importLegacy, isLegacyStoneLine, validateBackup } from '../src/db/backupCore';

const files = { toDataUrl: async (f: string) => `data:text/plain;base64,${Buffer.from(f).toString('base64')}`, fromDataUrl: async (_u: string, hint: string) => `restored-${hint}` };

async function seed() {
  const db = createNodeDb(); await initRepo(db);
  const ali = await Repo.saveCustomer({ name: 'Ali' });
  const site = await Repo.saveSite({ name: 'Villa', customerId: ali });
  const p = await Repo.saveProduct({ name: 'Granite', type: 'material', unit: 'sqft', price: 300, cost: 200, stock: 500 });
  const bill = await Repo.createBill({ customerId: ali, siteId: site, paidNow: 1000 }, [{ productId: p, name: 'Granite', unit: 'sqft', qty: 10, price: 300, cost: 200 }]);
  await Repo.createQuotation({ customerId: ali }, [{ productId: p, name: 'Granite', unit: 'sqft', qty: 5, price: 300, cost: 200 }]);
  const emp = await Repo.saveEmployee({ name: 'Usman', rate: 1500 }); await Repo.markAttendance(emp, '2026-11-01', 'present', site);
  await Repo.addAttachment({ siteId: site, name: 'before.jpg', file: 'f1.jpg', mime: 'image/jpeg', size: 3 });
  return { db, bill };
}

(async () => {
  const a = await seed();
  const backup = await exportAll(files);
  assert.equal(validateBackup(backup), null); assert.equal(validateBackup({ app: 'Other' }), 'notStoneLineBackup'); assert.equal(validateBackup(null), 'invalidBackup');
  assert.ok(backup.files['f1.jpg']);

  // replace restore into a fresh db keeps ids and relations
  const b = createNodeDb(); await initRepo(b);
  const sum = await importAll(JSON.parse(JSON.stringify(backup)), 'replace', files);
  assert.equal(sum.customers, 1); assert.equal(sum.bills, 1); assert.equal(sum.bill_items, 1); assert.equal(sum.attendance, 1); assert.equal(sum.attachments, 1);
  const bill = (await Repo.listBills())[0]; assert.equal(bill.customerName, 'Ali'); assert.equal(bill.siteName, 'Villa'); assert.equal(bill.paid, 1000);
  assert.equal((await Repo.listAttachments({}))[0].file, 'restored-before.jpg');
  assert.equal((await Repo.getSettings()).billSeq, 1);

  // merge twice => doubles, relations remapped (new ids), nothing dangling
  await importAll(JSON.parse(JSON.stringify(backup)), 'merge', files);
  const bills = await Repo.listBills(); assert.equal(bills.length, 2);
  assert.ok(bills.every((x) => x.customerName === 'Ali' && x.siteName === 'Villa'));
  assert.equal((await Repo.listCustomers()).length, 2); assert.equal((await Repo.listEmployees()).length, 2);
  assert.equal((await Repo.getBillItems(bills[0].id)).length, 1);

  // bad backup leaves data untouched
  const before = (await Repo.listBills()).length;
  await assert.rejects(() => importAll({ app: 'MS StoneLine', data: { customers: [{ id: 1, name: 'Z' }], bills: [{ id: 1, number: 'X', date: 'bad', created_at: 1, nope: 1 }] } }, 'replace', files));
  assert.equal((await Repo.listBills()).length, before, 'failed restore rolls back');

  // encryption round trip
  const { decryptBackup, encryptBackup, isEncryptedBackup } = await import('../src/lib/backupCrypto');
  const env = JSON.parse(encryptBackup(JSON.stringify(backup), 'secret1'));
  assert.ok(isEncryptedBackup(env)); assert.ok(!JSON.stringify(env).includes('Ali'), 'ciphertext does not leak data');
  assert.equal(decryptBackup(env, 'secret1').app, 'MS StoneLine');
  assert.throws(() => decryptBackup(env, 'wrong'), /wrongBackupPassword/);

  // ---- legacy PWA import ----
  const old = { data: {
    customers: [{ id: 1, name: 'Hamid', phone: '0301', address: 'Gulberg', createdAt: 1700000000000 }],
    sites: [{ id: 1, customerId: 1, address: 'Plot 5', workType: 'Flooring', areaSqft: 900 }],
    products: [{ id: 1, name: 'Tile 2x2', unit: 'sq ft', price: 120, stock: 300, lowStockThreshold: 30, barcode: 'B1', type: 'material' }, { id: 2, name: 'Labour', unit: 'job', price: 5000, type: 'service' }],
    bills: [{ id: 1, customerId: 1, siteId: 1, date: 1700000100000, subtotal: 12000, discount: 1000, tax: 0, total: 11000, paid: 4000 }],
    billItems: [{ billId: 1, productId: 1, name: 'Tile 2x2', price: 120, qty: 100, unit: 'sq ft', type: 'material' }],
    payments: [{ billId: 1, customerId: 1, amount: 4000, method: 'cash', date: 1700000100000 }],
    quotations: [{ id: 1, customerId: 1, date: 1700000200000, subtotal: 5000, total: 5000, status: 'contract', terms: 'Advance 50%' }],
    quotationItems: [{ quotationId: 1, name: 'Fitting', qty: 50, price: 100, unit: 'sqft' }],
    suppliers: [{ id: 1, name: 'Stone Co' }], purchases: [{ id: 1, supplierId: 1, date: 1700000300000, total: 20000, paid: 5000 }], purchaseItems: [{ purchaseId: 1, productId: 1, name: 'Tile 2x2', qty: 200, cost: 100 }],
    supplierLedger: [{ supplierId: 1, type: 'payment', amount: 3000, date: 1700000400000, refId: null }],
    employees: [{ id: 1, name: 'Mistri', salaryType: 'daily', baseSalary: 1200 }], employeeLedger: [{ employeeId: 1, type: 'wage', amount: 6000, date: 1700000500000 }, { employeeId: 1, type: 'advance', amount: 1000, date: 1700000600000 }],
    expenses: [{ category: 'Fuel', amount: 800, date: 1700000700000, notes: 'van' }],
    settings: [{ shopName: 'Old Shop', phone: '0300', receiptFooter: 'Shukriya' }],
  } };
  assert.ok(isLegacyStoneLine(old)); assert.ok(!isLegacyStoneLine({ app: 'MS StoneLine', data: {} }));
  const c = createNodeDb(); await initRepo(c);
  const s = await importLegacy(old);
  assert.deepEqual(s, { customers: 1, sites: 1, products: 2, bills: 1, quotations: 1, suppliers: 1, employees: 1, expenses: 1 });
  const lb = (await Repo.listBills())[0]; assert.equal(lb.number, 'INV-0001'); assert.equal(lb.customerName, 'Hamid'); assert.equal(lb.total, 11000); assert.equal(lb.status, 'partial'); assert.equal(lb.siteName, 'Plot 5');
  assert.equal((await Repo.getCustomer(lb.customerId!))!.balance, 7000);
  assert.equal((await Repo.listProducts({ type: 'service' })).length, 1); assert.equal((await Repo.listProducts({ q: 'Tile' }))[0].unit, 'sqft');
  const lq = (await Repo.listQuotations())[0]; assert.equal(lq.status, 'accepted'); assert.ok(lq.notes.includes('Advance 50%')); assert.equal(lq.number, 'QT-0001');
  const sup = (await Repo.listSuppliers())[0]; assert.equal(sup.purchased, 20000); assert.equal(sup.balance, 20000 - 5000 - 3000);
  const emp = (await Repo.listEmployees())[0]; assert.equal(emp.earned, 6000); assert.equal(emp.paid, 1000); assert.equal(emp.balance, 5000);
  assert.equal((await Repo.getSettings()).businessName, 'Old Shop'); assert.equal((await Repo.getSettings()).billSeq, 1);
  await assert.rejects(() => importLegacy({ nothing: true }), /notLegacyBackup/);
  console.log('backup tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
