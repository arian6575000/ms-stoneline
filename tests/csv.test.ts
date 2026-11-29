import assert from 'node:assert/strict';
import { billsToCsv, customersToCsv, parseCsv, parseCustomerCsv, productsToCsv } from '../src/lib/csv';
import type { Customer, Product } from '../src/db/types';

const c = (o: Partial<Customer>): Customer => ({ id: 1, name: 'X', phone: '', city: '', address: '', notes: '', createdAt: 0, updatedAt: 0, ...o });
assert.deepEqual(parseCsv('\ufeffa,b\r\n"x, y","he said ""hi"""\n"line1\nline2",z'), [['a', 'b'], ['x, y', 'he said "hi"'], ['line1\nline2', 'z']]);

const out = customersToCsv([c({ name: 'Ali, Raza', phone: '0300', city: 'Lahore', notes: 'multi\nline' })]);
assert.ok(out.includes('03286575000'), 'company credit is part of every export');
const back = parseCustomerCsv(out);
assert.equal(back.rows.length, 1, 'credit line is not imported as a customer');
assert.deepEqual(back.rows[0], { name: 'Ali, Raza', phone: '0300', city: 'Lahore', address: '', notes: 'multi\nline' });

const inj = customersToCsv([c({ name: '=HYPERLINK("x")', phone: '+92 300 1234567' })]);
assert.ok(inj.includes("'=HYPERLINK")); assert.ok(inj.includes('+92 300 1234567') && !inj.includes("'+92"));

const g = parseCustomerCsv('Full Name,Mobile\nSara,0311\n,0322\nBilal,');
assert.equal(g.rows.length, 2); assert.equal(g.skipped, 1); assert.equal(g.rows[0].phone, '0311');
assert.equal(parseCustomerCsv('phone\n0300').error, 'noName');
assert.equal(parseCustomerCsv('name').error, 'empty');

const p: Product = { id: 1, name: 'Carrara', type: 'material', category: 'Marble', unit: 'sqft', price: 450, cost: 300, stock: 120.5, lowStock: 20, barcode: 'MSL1', size: '24x24', notes: '', createdAt: 0, updatedAt: 0 };
assert.ok(productsToCsv([p]).split('\r\n')[1].startsWith('Carrara,material,Marble,sqft,24x24,450,300,120.5,20,MSL1'));
assert.ok(billsToCsv([]).startsWith('number,date,customer'));
console.log('csv tests passed');
