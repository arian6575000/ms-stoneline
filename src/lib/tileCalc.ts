// Tile / marble calculator engine v2 (pure, unit-tested; no React / SQLite).
// A calculation is a CalcState: measurement unit + zones. Each zone has its own tile size, wastage, box size and rate,
// plus area rows (rect / triangle / circle × count) and deduction rows. Inputs are kept as strings (what the user typed);
// everything is parsed here, so the same state can be saved with a bill later and re-opened for editing.
import { tileCalc } from './analytics';

export type LenUnit = 'ft' | 'ftin' | 'in' | 'm' | 'cm' | 'mm';
export type OutUnit = 'sqft' | 'sqm';
export type Shape = 'rect' | 'tri' | 'circle';
export type TileUnit = 'in' | 'cm' | 'mm';
export type BoxUnit = 'pcs' | 'sqft';

export interface CalcRow { label: string; shape: Shape; a: string; b: string; count: string }
export interface CalcZone {
  name: string; tileL: string; tileW: string; tileUnit: TileUnit; waste: string; perBox: string; boxUnit: BoxUnit; rate: string;
  areas: CalcRow[]; cuts: CalcRow[];
}
export interface CalcState { v: 1; unit: LenUnit; out: OutUnit; zones: CalcZone[] }

export const SQFT_PER_SQM = 10.763910417;
const FT_PER: Record<Exclude<LenUnit, 'ftin'>, number> = { ft: 1, in: 1 / 12, m: 3.280839895, cm: 0.03280839895, mm: 0.003280839895 };
const IN_PER: Record<TileUnit, number> = { in: 1, cm: 1 / 2.54, mm: 1 / 25.4 };
const r2 = (n: number) => Math.round(n * 100) / 100;

export const LEN_UNIT_LABEL: Record<LenUnit, string> = { ft: 'ft', ftin: 'ft.in', in: 'in', m: 'm', cm: 'cm', mm: 'mm' };
export const SHAPE_LABEL: Record<Shape, string> = { rect: 'Rectangle', tri: 'Triangle', circle: 'Circle' };
export const TILE_PRESETS: { label: string; l: string; w: string; unit: TileUnit }[] = [
  { label: '12×12 in', l: '12', w: '12', unit: 'in' }, { label: '16×16 in', l: '16', w: '16', unit: 'in' }, { label: '24×24 in', l: '24', w: '24', unit: 'in' },
  { label: '24×48 in', l: '24', w: '48', unit: 'in' }, { label: '32×32 in', l: '32', w: '32', unit: 'in' },
  { label: '600×600 mm', l: '600', w: '600', unit: 'mm' }, { label: '800×800 mm', l: '800', w: '800', unit: 'mm' }, { label: '1200×600 mm', l: '1200', w: '600', unit: 'mm' },
];
export const ROOM_PRESETS = ['Bedroom', 'Lounge', 'Kitchen', 'Bath', 'Porch', 'Lawn path'];

const numOf = (s: string) => { const n = Number(String(s ?? '').replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };

/**
 * Length typed by the user → feet. '' → 0, unreadable → null.
 * 'ft' also accepts 10'6" / 10' 6 / 10ft 6in; 'ftin' reads 10.6 as 10 ft 6 in (builder's notation, decimal-pad friendly).
 */
export function parseLen(s: string, unit: LenUnit): number | null {
  const t = String(s ?? '').trim().replace(',', '.');
  if (!t) return 0;
  if (unit === 'ftin') {
    const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
    if (!m) return null;
    const inch = m[2] ? Number(m[2]) : 0;
    return inch >= 12 ? null : Number(m[1]) + inch / 12;
  }
  if (/^\d*\.?\d+$/.test(t) || /^\d+\.$/.test(t)) return Number(t) * FT_PER[unit];
  if (unit === 'ft') {
    const m = /^(\d*\.?\d+)\s*(?:'|’|ft)\s*(?:(\d*\.?\d+)\s*(?:"|”|in)?)?$/i.exec(t);
    if (m) return Number(m[1]) + (m[2] ? Number(m[2]) / 12 : 0);
  }
  return null;
}

export function rowInvalid(r: CalcRow, unit: LenUnit): boolean {
  return parseLen(r.a, unit) === null || (r.shape !== 'circle' && parseLen(r.b, unit) === null);
}
const rowCount = (r: CalcRow) => (String(r.count).trim() === '' ? 1 : Math.max(0, numOf(r.count)));

/** Area of one row in sq ft (shape × count). Unreadable lengths count as 0. */
export function rowAreaSqft(r: CalcRow, unit: LenUnit): number {
  const a = parseLen(r.a, unit) ?? 0; const b = parseLen(r.b, unit) ?? 0;
  const one = r.shape === 'circle' ? Math.PI * (a / 2) ** 2 : r.shape === 'tri' ? (a * b) / 2 : a * b;
  return one * rowCount(r);
}

export function newRow(prev?: CalcRow, n = 1, kind: 'Area' | 'Cut' = 'Area'): CalcRow {
  return prev ? { label: `${kind} ${n}`, shape: prev.shape, a: prev.a, b: prev.b, count: prev.count } : { label: `${kind} ${n}`, shape: 'rect', a: '', b: '', count: '' };
}
/** New zone inherits tile size, wastage, box and rate from the previous one; its first row copies that zone's last area row. */
export function newZone(prev?: CalcZone, n = 1, wastePct = 10): CalcZone {
  const last = prev?.areas[prev.areas.length - 1];
  return {
    name: `Zone ${n}`, tileL: prev?.tileL ?? '', tileW: prev?.tileW ?? '', tileUnit: prev?.tileUnit ?? 'in', waste: prev?.waste ?? String(wastePct), perBox: prev?.perBox ?? '', boxUnit: prev?.boxUnit ?? 'pcs', rate: prev?.rate ?? '',
    areas: [newRow(last, 1)], cuts: [],
  };
}
export const createState = (wastePct = 10): CalcState => ({ v: 1, unit: 'ft', out: 'sqft', zones: [newZone(undefined, 1, wastePct)] });

/** Defensive loader for saved / draft JSON (older or hand-edited data never crashes the sheet). */
export function normalizeState(x: any, wastePct = 10): CalcState {
  if (!x || typeof x !== 'object' || !Array.isArray(x.zones) || !x.zones.length) return createState(wastePct);
  const S = (v: any) => (v == null ? '' : String(v));
  const row = (r: any): CalcRow => ({ label: S(r?.label), shape: r?.shape === 'tri' || r?.shape === 'circle' ? r.shape : 'rect', a: S(r?.a), b: S(r?.b), count: S(r?.count) });
  const units: LenUnit[] = ['ft', 'ftin', 'in', 'm', 'cm', 'mm'];
  return {
    v: 1, unit: units.includes(x.unit) ? x.unit : 'ft', out: x.out === 'sqm' ? 'sqm' : 'sqft',
    zones: x.zones.slice(0, 20).map((z: any, i: number): CalcZone => ({
      name: S(z?.name) || `Zone ${i + 1}`, tileL: S(z?.tileL), tileW: S(z?.tileW), tileUnit: z?.tileUnit === 'cm' || z?.tileUnit === 'mm' ? z.tileUnit : 'in', waste: z?.waste == null ? String(wastePct) : S(z.waste),
      perBox: S(z?.perBox), boxUnit: z?.boxUnit === 'sqft' ? 'sqft' : 'pcs', rate: S(z?.rate),
      areas: Array.isArray(z?.areas) && z.areas.length ? z.areas.map(row) : [newRow()], cuts: Array.isArray(z?.cuts) ? z.cuts.map(row) : [],
    })),
  };
}

export interface ZoneResult { name: string; gross: number; net: number; wastage: number; total: number; pieces: number; boxes: number; amount: number; wastePct: number }
export interface CalcResult { zones: ZoneResult[]; gross: number; net: number; wastage: number; total: number; totalSqm: number; totalOut: number; pieces: number; boxes: number; amount: number }

export function computeZone(z: CalcZone, unit: LenUnit, out: OutUnit): ZoneResult {
  const tl = numOf(z.tileL) * IN_PER[z.tileUnit]; const tw = numOf(z.tileW) * IN_PER[z.tileUnit];
  const perBox = numOf(z.perBox); const wastePct = numOf(z.waste);
  const r = tileCalc({
    areas: z.areas.map((x) => rowAreaSqft(x, unit)), deductions: z.cuts.map((x) => rowAreaSqft(x, unit)), wastagePct: wastePct,
    tileLenIn: tl, tileWidIn: tw, perBox: z.boxUnit === 'pcs' ? perBox : 0,
  });
  const boxes = z.boxUnit === 'sqft' ? (perBox > 0 && r.total > 0 ? Math.ceil(r.total / perBox - 1e-9) : 0) : r.boxes;
  const unitQty = out === 'sqm' ? r.total / SQFT_PER_SQM : r.total;
  return { name: z.name, gross: r.gross, net: r.net, wastage: r.wastage, total: r.total, pieces: r.pieces, boxes, amount: Math.round(unitQty * numOf(z.rate)), wastePct };
}

export function computeCalc(s: CalcState): CalcResult {
  const zones = s.zones.map((z) => computeZone(z, s.unit, s.out));
  const sum = (f: (z: ZoneResult) => number) => zones.reduce((a, z) => a + f(z), 0);
  const total = r2(sum((z) => z.total));
  const totalSqm = r2(total / SQFT_PER_SQM);
  return { zones, gross: r2(sum((z) => z.gross)), net: r2(sum((z) => z.net)), wastage: r2(sum((z) => z.wastage)), total, totalSqm, totalOut: s.out === 'sqm' ? totalSqm : total, pieces: sum((z) => z.pieces), boxes: sum((z) => z.boxes), amount: sum((z) => z.amount) };
}

/** Quantity to put on a bill / quotation line, in that line's own unit (fixes sq ft landing in a sq m / box / pcs line). */
export function qtyForUnit(r: CalcResult, unit: string): number {
  switch (unit) {
    case 'sqm': return r.totalSqm;
    case 'box': return r.boxes;
    case 'pcs': case 'slab': return r.pieces;
    default: return r.total;
  }
}

/** One-line description kept on the bill line. */
export function calcNote(r: CalcResult, s: CalcState): string {
  const unit = s.out === 'sqm' ? 'sq m' : 'sq ft';
  if (r.zones.length === 1) return `${r.totalOut} ${unit} incl. ${r.zones[0].wastePct}% wastage`;
  return `${r.zones.length} zones · ${r.totalOut} ${unit} incl. wastage`;
}

// ---------- read-only view of a saved calculation (invoice PDF, bill detail, WhatsApp text, PNG card) ----------
export interface CalcViewRow { label: string; dims: string; area: number; cut: boolean }
export interface CalcViewZone { name: string; tile: string; rows: CalcViewRow[]; net: number; wastePct: number; wastage: number; total: number; pieces: number; boxes: number; amount: number }
export interface CalcView { unit: string; zones: CalcViewZone[]; total: number; pieces: number; boxes: number; amount: number }

const dimsOf = (r: CalcRow, u: LenUnit) => {
  const lu = LEN_UNIT_LABEL[u]; const a = r.a.trim() || '0'; const b = r.b.trim() || '0'; const n = rowCount(r);
  const base = r.shape === 'circle' ? `⌀ ${a} ${lu}` : r.shape === 'tri' ? `½ × ${a} × ${b} ${lu}` : `${a} × ${b} ${lu}`;
  return n === 1 ? base : `${base} × ${n}`;
};

/** Parse stored calc JSON ('' or broken → null). */
export function parseCalc(json: string | null | undefined, wastePct = 10): CalcState | null {
  if (!json) return null;
  try { return normalizeState(JSON.parse(json), wastePct); } catch { return null; }
}

export function calcView(s: CalcState): CalcView {
  const res = computeCalc(s); const div = s.out === 'sqm' ? SQFT_PER_SQM : 1;
  const zones = s.zones.map((z, zi): CalcViewZone => {
    const zr = res.zones[zi];
    const rows: CalcViewRow[] = [];
    z.areas.forEach((r, i) => { const area = r2(rowAreaSqft(r, s.unit) / div); if (area > 0) rows.push({ label: r.label.trim() || `Area ${i + 1}`, dims: dimsOf(r, s.unit), area, cut: false }); });
    z.cuts.forEach((r, i) => { const area = r2(rowAreaSqft(r, s.unit) / div); if (area > 0) rows.push({ label: r.label.trim() || `Cut ${i + 1}`, dims: dimsOf(r, s.unit), area, cut: true }); });
    const tile = numOf(z.tileL) > 0 && numOf(z.tileW) > 0 ? `${z.tileL.trim()}×${z.tileW.trim()} ${z.tileUnit}` : '';
    return { name: z.name.trim() || `Zone ${zi + 1}`, tile, rows, net: r2(zr.net / div), wastePct: zr.wastePct, wastage: r2(zr.wastage / div), total: r2(zr.total / div), pieces: zr.pieces, boxes: zr.boxes, amount: zr.amount };
  });
  return { unit: s.out === 'sqm' ? 'sq m' : 'sq ft', zones, total: res.totalOut, pieces: res.pieces, boxes: res.boxes, amount: res.amount };
}

/** Compact one-liner per zone for WhatsApp / text shares. */
export function calcShort(v: CalcView): string[] {
  return v.zones.filter((z) => z.rows.length).map((z) => {
    const adds = z.rows.filter((r) => !r.cut).map((r) => r.dims).join(' + ');
    const cuts = z.rows.filter((r) => r.cut).map((r) => r.dims).join(', ');
    const head = v.zones.length > 1 ? `${z.name}: ` : '';
    return `${head}${adds}${cuts ? ` − ${cuts}` : ''} · ${z.wastePct}% wastage = ${z.total} ${v.unit}${z.pieces ? ` · ${z.pieces} pcs` : ''}${z.boxes ? ` · ${z.boxes} boxes` : ''}`;
  });
}

/** Title / summary line of a calculation for the saved-calculations list ('' title never; empty calculation → total 0, not saved). */
export function historyMeta(s: CalcState): { title: string; summary: string; total: number } {
  const res = computeCalc(s);
  const labels = s.zones.flatMap((z) => z.areas.filter((r) => rowAreaSqft(r, s.unit) > 0).map((r) => r.label.trim()).filter(Boolean));
  const title = labels.length ? labels.slice(0, 2).join(', ') + (labels.length > 2 ? ` +${labels.length - 2}` : '') : 'Calculation';
  const unit = s.out === 'sqm' ? 'sq m' : 'sq ft';
  const summary = [`${res.totalOut} ${unit}`, res.pieces ? `${res.pieces} tiles` : '', res.boxes ? `${res.boxes} boxes` : ''].filter(Boolean).join(' · ');
  return { title, summary, total: res.totalOut };
}
