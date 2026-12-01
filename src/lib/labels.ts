// Product labels: Code 128 barcode or QR code, printed on A4 sheets (cut-out stickers) as PDF.
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import type { Product } from '../db/types';
import { UNIT_LABEL } from '../db/types';
import { Fmt } from './format';
import { CREDIT } from './brand';
import { esc } from './html';

export type LabelKind = 'barcode' | 'qr';

/** Code 128 as an SVG made of black runs (stretches to any width). */
export function barcodeSvg(text: string): string {
  const out: { encodings?: { data: string }[] } = {};
  (JsBarcode as any)(out, text, { format: 'CODE128' });
  const bits = out.encodings?.map((e) => e.data).join('') ?? '';
  if (!bits) return '';
  let rects = ''; let i = 0;
  while (i < bits.length) { if (bits[i] === '1') { let j = i; while (j < bits.length && bits[j] === '1') j++; rects += `<rect x="${i}" y="0" width="${j - i}" height="40" fill="#000"/>`; i = j; } else i++; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bits.length} 40" preserveAspectRatio="none" style="width:100%;height:34px;display:block">${rects}</svg>`;
}

/** QR code drawn from the module matrix (no renderer dependency). */
export function qrSvg(text: string): string {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size; let rects = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) rects += `<rect x="${c}" y="${r}" width="1.02" height="1.02"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" style="width:62px;height:62px;display:block" fill="#000">${rects}</svg>`;
}

export interface LabelOpts { kind: LabelKind; copies: number; showPrice: boolean; business: string }

export function labelsHtml(products: Product[], o: LabelOpts): string {
  const cells: string[] = [];
  for (const p of products) {
    if (!p.barcode) continue;
    const code = o.kind === 'qr' ? qrSvg(p.barcode) : barcodeSvg(p.barcode);
    const cell = `<div class="l"><div class="b">${esc(o.business)}</div><div class="n">${esc(p.name)}</div><div class="s">${esc([p.category, p.size].filter(Boolean).join(' · '))}</div>
      <div class="c ${o.kind}">${code}</div><div class="t">${esc(p.barcode)}</div>${o.showPrice ? `<div class="p">${Fmt.money(p.price)} / ${esc(UNIT_LABEL[p.unit] || p.unit)}</div>` : ''}</div>`;
    for (let i = 0; i < Math.max(1, o.copies); i++) cells.push(cell);
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { margin: 12mm 10mm; } body { font-family: Roboto, Arial, sans-serif; margin: 0; }
    .g { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
    .l { border: 1px dashed #999; border-radius: 4px; padding: 4mm; height: 36mm; box-sizing: border-box; overflow: hidden; page-break-inside: avoid; text-align: center; }
    .b { font-size: 8px; color: #555; letter-spacing: .5px; text-transform: uppercase; } .n { font-size: 12px; font-weight: 700; margin-top: 2px; max-height: 30px; overflow: hidden; }
    .s { font-size: 9px; color: #555; } .c { margin: 4px auto 0; } .c.qr { width: 62px; } .t { font-size: 9px; font-family: 'Courier New', monospace; margin-top: 2px; } .p { font-size: 11px; font-weight: 800; }
    .f { text-align: center; font-size: 9px; color: #777; margin-top: 8mm; }
  </style></head><body><div class="g">${cells.join('')}</div><div class="f">${esc(CREDIT)}</div></body></html>`;
}
