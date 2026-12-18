import assert from 'node:assert/strict';
import Module from 'node:module';
import { randomBytes } from 'node:crypto';
const load = (Module as any)._load;
(Module as any)._load = function (req: string, ...rest: any[]) { return req === 'expo-crypto' ? { getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) } : load.call(this, req, ...rest); };
import { createNodeDb } from './nodeDb';
import { initRepo, Repo } from '../src/db/repo';
import { exportAll, importAll } from '../src/db/backupCore';
import { createState, historyMeta } from '../src/lib/tileCalc';
import { demoLabel, demoStatus, DEMO_DAYS } from '../src/license/demo';

const files = { toDataUrl: async () => '', fromDataUrl: async (_u: string, h: string) => h };
const DAY = 86400000;
(async () => {
  // ---- calculator history ----
  const st = createState(10);
  st.zones[0] = { ...st.zones[0], tileL: '24', tileW: '24', perBox: '4', areas: [{ label: 'Hall', shape: 'rect', a: '10', b: '12', count: '' }, { label: 'Bedroom', shape: 'rect', a: '10', b: '10', count: '' }, { label: 'Porch', shape: 'rect', a: '5', b: '5', count: '' }], cuts: [] };
  const m = historyMeta(st);
  assert.equal(m.title, 'Hall, Bedroom +1'); assert.equal(m.total, 269.5); assert.match(m.summary, /sq ft/);
  assert.equal(historyMeta(createState(10)).total, 0, 'empty calculation has no total, so it is never saved');

  const db = createNodeDb(); await initRepo(db);
  const json = JSON.stringify(st);
  const id = await Repo.saveCalcHistory({ title: m.title, summary: m.summary, total: m.total, stateJson: json });
  assert.equal((await Repo.listCalcHistory()).length, 1);
  assert.equal(await Repo.saveCalcHistory({ title: m.title, summary: m.summary, total: m.total, stateJson: json }), id, 'same calculation is not duplicated');
  st.zones[0].areas[0].a = '20'; const m2 = historyMeta(st);
  await Repo.saveCalcHistory({ id, title: m2.title, summary: m2.summary, total: m2.total, stateJson: JSON.stringify(st) });
  let list = await Repo.listCalcHistory();
  assert.equal(list.length, 1); assert.equal(list[0].total, m2.total); assert.ok(JSON.parse(list[0].stateJson).zones[0].areas[0].a === '20');
  const id2 = await Repo.saveCalcHistory({ title: 'Other', summary: 's', total: 5, stateJson: '{"x":1}' });
  list = await Repo.listCalcHistory(); assert.equal(list.length, 2); assert.equal(list[0].id, id2, 'newest first');

  // backup round trip keeps the history
  const dump = JSON.parse(JSON.stringify(await exportAll(files as any)));
  const db2 = createNodeDb(); await initRepo(db2);
  await importAll(dump, 'replace', files as any);
  assert.equal((await Repo.listCalcHistory()).length, 2);
  await Repo.deleteCalcHistory(id2); assert.equal((await Repo.listCalcHistory()).length, 1);

  // ---- 7-day demo ----
  const t0 = Date.UTC(2026, 11, 18, 5, 0, 0);
  let s = demoStatus(t0, t0 + 1000, t0); assert.equal(s.state, 'active'); if (s.state === 'active') assert.equal(s.daysLeft, DEMO_DAYS);
  s = demoStatus(t0, t0 + 3 * DAY, t0 + 3 * DAY - 5000); assert.equal(s.state, 'active'); if (s.state === 'active') assert.equal(s.daysLeft, 4);
  assert.equal(demoStatus(t0, t0 + 7 * DAY, t0).state, 'expired', 'ends after exactly 7 days');
  assert.equal(demoStatus(t0, t0 + 2 * DAY, t0 + 6 * DAY).state, 'clock', 'clock set back after using the phone for days is caught');
  assert.equal(demoStatus(t0, t0 - 5 * DAY).state, 'clock', 'clock before the start');
  assert.equal(demoStatus(t0, t0 + 10 * DAY, t0 + 10 * DAY).state, 'expired');
  assert.equal(demoLabel(6.5 * DAY), '7 days left'); assert.equal(demoLabel(DAY), 'Last day'); assert.equal(demoLabel(5 * 3600000), '5 h left');
  console.log('history + demo tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
