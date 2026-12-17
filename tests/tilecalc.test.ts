import assert from 'node:assert/strict';
import { calcNote, computeCalc, computeZone, createState, newRow, newZone, normalizeState, parseLen, qtyForUnit, rowAreaSqft, rowInvalid, SQFT_PER_SQM } from '../src/lib/tileCalc';

const close = (a: number, b: number, eps = 0.01, msg?: string) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} !~ ${b}`);

// ---- parseLen ----
assert.equal(parseLen('', 'ft'), 0);
assert.equal(parseLen('10.5', 'ft'), 10.5);
close(parseLen(`10'6"`, 'ft')!, 10.5); close(parseLen(`10' 6`, 'ft')!, 10.5); close(parseLen('10ft 6in', 'ft')!, 10.5); close(parseLen(`10'`, 'ft')!, 10);
assert.equal(parseLen('10.5.2', 'ft'), null, 'garbage is flagged, not silently 0');
assert.equal(parseLen('abc', 'ft'), null);
close(parseLen('10.6', 'ftin')!, 10.5); close(parseLen('10.06', 'ftin')!, 10.5); close(parseLen('10.1', 'ftin')!, 10 + 1 / 12); close(parseLen('10.11', 'ftin')!, 10 + 11 / 12);
assert.equal(parseLen('10.12', 'ftin'), null, '12 inches is a foot');
close(parseLen('3', 'm')!, 9.8425, 0.001); close(parseLen('120', 'in')!, 10); close(parseLen('3048', 'mm')!, 10, 0.001); close(parseLen('304.8', 'cm')!, 10, 0.001);
assert.equal(parseLen('10,5', 'ft'), 10.5, 'decimal comma');

// ---- row areas ----
const row = (a: string, b = '', shape: any = 'rect', count = '') => ({ label: '', shape, a, b, count });
assert.equal(rowAreaSqft(row('10', '12'), 'ft'), 120);
assert.equal(rowAreaSqft(row('10', '12', 'rect', '3'), 'ft'), 360, 'count multiplies');
assert.equal(rowAreaSqft(row('10', '12', 'tri'), 'ft'), 60);
close(rowAreaSqft(row('10', '', 'circle'), 'ft'), Math.PI * 25);
assert.equal(rowAreaSqft(row('x', '12'), 'ft'), 0);
assert.equal(rowInvalid(row('x', '12'), 'ft'), true);
assert.equal(rowInvalid(row('5', 'zzz', 'circle'), 'ft'), false, 'circle ignores B');
assert.equal(rowAreaSqft(row('10', '12', 'rect', '0'), 'ft'), 0, 'count 0 means none');

// ---- new rows / zones copy what is above ----
const r1 = row('10', '12', 'tri', '2'); const r2 = newRow(r1, 2);
assert.deepEqual({ a: r2.a, b: r2.b, shape: r2.shape, count: r2.count, label: r2.label }, { a: '10', b: '12', shape: 'tri', count: '2', label: 'Area 2' });
const st = createState(10);
st.zones[0] = { ...st.zones[0], tileL: '24', tileW: '24', waste: '12', perBox: '4', rate: '300', areas: [row('10', '12'), row('8', '9')] };
const z2 = newZone(st.zones[0], 2, 10);
assert.equal(z2.tileL, '24'); assert.equal(z2.waste, '12'); assert.equal(z2.perBox, '4'); assert.equal(z2.rate, '300');
assert.equal(z2.areas[0].a, '8'); assert.equal(z2.areas[0].b, '9', 'first row of new zone copies last row above');
assert.equal(z2.name, 'Zone 2');

// ---- zone / totals ----
const z = computeZone({ ...st.zones[0], cuts: [row('3', '7')] }, 'ft', 'sqft');
assert.equal(z.gross, 192); assert.equal(z.net, 171); // 120 + 72 - 21
close(z.total, 191.52); assert.equal(z.pieces, Math.ceil(191.52 / 4)); assert.equal(z.boxes, Math.ceil(Math.ceil(191.52 / 4) / 4));
assert.equal(z.amount, Math.round(191.52 * 300));
const bySqft = computeZone({ ...st.zones[0], boxUnit: 'sqft', perBox: '15' }, 'ft', 'sqft');
assert.equal(bySqft.boxes, Math.ceil(bySqft.total / 15), 'box size given in sq ft');
const mm = computeZone({ ...st.zones[0], tileL: '600', tileW: '600', tileUnit: 'mm' }, 'ft', 'sqft');
close(mm.pieces, Math.ceil(mm.total / ((600 / 25.4) * (600 / 25.4) / 144)), 1);
const noTile = computeZone({ ...st.zones[0], tileL: '', tileW: '' }, 'ft', 'sqft');
assert.equal(noTile.pieces, 0); assert.equal(noTile.boxes, 0);

const two = { ...st, zones: [st.zones[0], { ...z2, areas: [row('5', '5')] }] };
const res = computeCalc(two);
close(res.total, computeZone(two.zones[0], 'ft', 'sqft').total + computeZone(two.zones[1], 'ft', 'sqft').total, 0.02);
close(res.totalSqm, res.total / SQFT_PER_SQM, 0.01);
const sqm = computeCalc({ ...two, out: 'sqm' });
assert.equal(sqm.totalOut, sqm.totalSqm);

// ---- quantity for the line's own unit ----
assert.equal(qtyForUnit(res, 'sqft'), res.total); assert.equal(qtyForUnit(res, 'sqm'), res.totalSqm);
assert.equal(qtyForUnit(res, 'box'), res.boxes); assert.equal(qtyForUnit(res, 'pcs'), res.pieces); assert.equal(qtyForUnit(res, 'slab'), res.pieces);
assert.equal(qtyForUnit(res, 'job'), res.total, 'unknown units fall back to sq ft');
assert.match(calcNote(computeCalc(createState(10)), createState(10)), /sq ft incl\. 10% wastage/);
assert.match(calcNote(res, two), /^2 zones/);

// ---- loader never crashes ----
for (const bad of [null, undefined, 5, 'x', {}, { zones: [] }, { zones: 'no' }]) assert.equal(normalizeState(bad, 7).zones[0].waste, '7');
const n = normalizeState({ unit: 'weird', out: 'sqm', zones: [{ name: '', areas: [{ a: 4, b: 5, shape: 'hex' }], cuts: [null] }] });
assert.equal(n.unit, 'ft'); assert.equal(n.out, 'sqm'); assert.equal(n.zones[0].name, 'Zone 1'); assert.equal(n.zones[0].areas[0].a, '4'); assert.equal(n.zones[0].areas[0].shape, 'rect'); assert.equal(n.zones[0].cuts.length, 1);
assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(st))), st, 'state survives JSON round trip');

console.log('tilecalc tests passed');

// ---- saved-calculation view ----
import { calcShort, calcView, parseCalc } from '../src/lib/tileCalc';
{
  const s = createState(10);
  s.zones[0] = { ...s.zones[0], name: 'Lounge', tileL: '24', tileW: '24', waste: '10', perBox: '4', areas: [row('10', '12'), row('8', '9', 'tri')], cuts: [row('3', '7')] };
  const v = calcView(s);
  assert.equal(v.unit, 'sq ft'); assert.equal(v.zones[0].rows.length, 3); assert.equal(v.zones[0].rows[2].cut, true);
  assert.equal(v.zones[0].rows[0].dims, '10 × 12 ft'); assert.equal(v.zones[0].rows[1].dims, '½ × 8 × 9 ft');
  assert.equal(v.zones[0].net, 135); // 120 + 36 - 21
  close(v.total, 148.5); assert.equal(v.zones[0].tile, '24×24 in'); assert.ok(v.pieces > 0);
  const short = calcShort(v); assert.equal(short.length, 1); assert.match(short[0], /10 × 12 ft \+ ½ × 8 × 9 ft − 3 × 7 ft · 10% wastage = 148.5 sq ft/);
  assert.equal(calcView({ ...s, out: 'sqm' }).unit, 'sq m');
  assert.equal(calcView(createState(10)).zones[0].rows.length, 0, 'blank rows are not listed');
  assert.equal(parseCalc(''), null); assert.equal(parseCalc('{oops'), null); assert.equal(parseCalc(JSON.stringify(s))!.zones[0].name, 'Lounge');
}
console.log('tilecalc view tests passed');
