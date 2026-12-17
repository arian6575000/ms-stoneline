import assert from 'node:assert/strict';
import Module from 'node:module';
import { randomBytes } from 'node:crypto';
const load = (Module as any)._load;
(Module as any)._load = function (req: string, ...rest: any[]) { return req === 'expo-crypto' ? { getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) } : req === 'expo-print' || req === 'expo-sharing' ? {} : load.call(this, req, ...rest); };
import { createNodeDb } from './nodeDb';
import { initRepo, Repo } from '../src/db/repo';
import { exportAll, importAll } from '../src/db/backupCore';
import { calcView, createState, parseCalc } from '../src/lib/tileCalc';
import { DEFAULT_SETTINGS } from '../src/db/types';

const files = { toDataUrl: async () => '', fromDataUrl: async (_u: string, h: string) => h };
const st = createState(10);
st.zones[0] = { ...st.zones[0], name: 'Lounge', tileL: '24', tileW: '24', perBox: '4', areas: [{ label: 'Hall', shape: 'rect', a: '10', b: '12', count: '' }], cuts: [] };
const calc = JSON.stringify(st);

(async () => {
  const { billText, invoiceHtml, quotationHtml } = await import('../src/lib/pdf');
  const db = createNodeDb(); await initRepo(db);
  assert.equal((await Repo.getSettings()).showCalcDefault, false);
  const cust = await Repo.saveCustomer({ name: 'Ali' });
  const line = { productId: null, name: 'Area work', unit: 'sqft', qty: 132, price: 100, cost: 0, calc };
  const plain = { productId: null, name: 'Fitting', unit: 'job', qty: 1, price: 500, cost: 0 };

  // bill keeps the calculation and the switch
  const bid = await Repo.createBill({ customerId: cust, showCalc: true }, [line, plain]);
  const bill = (await Repo.getBill(bid))!; const items = await Repo.getBillItems(bid);
  assert.equal(bill.showCalc, true); assert.equal(items[0].calcJson, calc); assert.equal(items[1].calcJson, '');
  assert.equal(calcView(parseCalc(items[0].calcJson)!).zones[0].total, 132);
  await Repo.setShowCalc('bill', bid, false); assert.equal((await Repo.getBill(bid))!.showCalc, false);

  // PDF / text: calculation appears only while the switch is on
  const html = (b: any) => invoiceHtml(b, items, [], null, null, DEFAULT_SETTINGS);
  assert.ok(!html({ ...bill, showCalc: false }).includes('Measurement sheet'));
  const on = html({ ...bill, showCalc: true });
  assert.ok(on.includes('Measurement sheet') && on.includes('10 × 12 ft') && on.includes('Tile 24×24 in'));
  assert.ok(billText({ ...bill, showCalc: true }, items, DEFAULT_SETTINGS).includes('10 × 12 ft'));
  assert.ok(!billText({ ...bill, showCalc: false }, items, DEFAULT_SETTINGS).includes('10 × 12 ft'));

  // quotation: save, edit, convert keeps calc + switch
  const qid = await Repo.createQuotation({ customerId: cust, showCalc: true }, [line]);
  assert.equal((await Repo.getQuotation(qid))!.showCalc, true); assert.equal((await Repo.getQuoteItems(qid))[0].calcJson, calc);
  await Repo.updateQuotation(qid, { customerId: cust, showCalc: false }, [line]);
  assert.equal((await Repo.getQuotation(qid))!.showCalc, false); assert.equal((await Repo.getQuoteItems(qid))[0].calcJson, calc);
  await Repo.setShowCalc('quote', qid, true);
  assert.ok(quotationHtml((await Repo.getQuotation(qid))!, await Repo.getQuoteItems(qid), null, null, DEFAULT_SETTINGS).includes('Measurement sheet'));
  const nb = await Repo.convertQuotation(qid);
  assert.equal((await Repo.getBill(nb))!.showCalc, true); assert.equal((await Repo.getBillItems(nb))[0].calcJson, calc);

  // broken stored JSON never breaks the PDF
  const broken = [{ ...items[0], calcJson: '{oops' }];
  assert.doesNotThrow(() => invoiceHtml({ ...bill, showCalc: true }, broken, [], null, null, DEFAULT_SETTINGS));

  // backup round trip keeps both
  const backup = JSON.parse(JSON.stringify(await exportAll(files)));
  const db2 = createNodeDb(); await initRepo(db2); await importAll(backup, 'replace', files);
  const rb = (await Repo.listBills()).find((b) => b.id === nb)!; assert.equal(rb.showCalc, true);
  assert.equal((await Repo.getBillItems(nb))[0].calcJson, calc);
  // an older backup (no calc columns) still restores
  for (const r of backup.data.bills) delete r.show_calc; for (const r of backup.data.bill_items) delete r.calc_json;
  const db3 = createNodeDb(); await initRepo(db3); await importAll(backup, 'replace', files);
  assert.equal((await Repo.getBillItems(nb))[0].calcJson, ''); assert.equal((await Repo.getBill(nb))!.showCalc, false);

  console.log('calcsave tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
