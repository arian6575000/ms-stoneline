// Generates the MS StoneLine icons: a 2×2 tile grid with a gold marble vein on a teal gradient.
// Run: node scripts/make-icons.mjs  (needs `npm i --no-save sharp`). CI runs it before every build.
import fs from 'node:fs';
import sharp from 'sharp';

fs.mkdirSync('assets', { recursive: true });
const S = 1024;
const defs = '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0B4F49"/><stop offset="1" stop-color="#14786F"/></linearGradient></defs>';
// Mark: four rounded tiles with a gold vein through them. k scales the mark around the centre (for adaptive / splash icons).
const mark = (tile = '#FFFFFF', vein = '#F2B45A', k = 1, dim = 0.72) => {
  const u = 230 * k, g = 36 * k, c = 512, r = 52 * k;
  const t = (x, y, o) => `<rect x="${c + x}" y="${c + y}" width="${u}" height="${u}" rx="${r}" fill="${tile}" opacity="${o}"/>`;
  return `${t(-u - g / 2, -u - g / 2, 1)}${t(g / 2, -u - g / 2, dim)}${t(-u - g / 2, g / 2, dim)}${t(g / 2, g / 2, 1)}
  <path d="M${c - 330 * k} ${c + 140 * k} C ${c - 170 * k} ${c + 90 * k}, ${c - 120 * k} ${c - 60 * k}, ${c} ${c - 30 * k} S ${c + 190 * k} ${c - 150 * k}, ${c + 330 * k} ${c - 210 * k}" stroke="${vein}" stroke-width="${44 * k}" stroke-linecap="round" fill="none"/>`;
};
const svg = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${defs}${body}</svg>`);
const out = (name, body, size = S) => sharp(svg(body)).resize(size, size).png().toFile(`assets/${name}`);

const jobs = {
  'icon.png': `<rect width="${S}" height="${S}" fill="url(#g)"/>${mark()}`,
  'splash-icon.png': `<rect x="262" y="262" width="500" height="500" rx="140" fill="url(#g)"/>${mark('#FFFFFF', '#F2B45A', 0.5)}`,
  'android-icon-foreground.png': mark('#FFFFFF', '#F2B45A', 0.78),
  'android-icon-background.png': `<rect width="${S}" height="${S}" fill="url(#g)"/>`,
  'android-icon-monochrome.png': mark('#000000', '#000000', 0.78, 0.6),
};
for (const [n, b] of Object.entries(jobs)) await out(n, b);
await out('favicon.png', jobs['icon.png'], 48);
console.log('icons ready');
