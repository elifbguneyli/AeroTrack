// Generates the synthetic AeroTrack PWA icons (plain plane mark) with Node built-ins only (zlib PNG encoder).
// Run: node scripts/generate-icons.mjs   -> writes web/public/icons/*.png (committed; not part of the build).
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BG = [0x0f, 0x23, 0x40]; // --sidebar-bg
const FG = [0xff, 0xff, 0xff];

// Plane silhouette in a 100x100 box, pointing up: fuselage, wings, tail.
const POLYS = [
  [[50, 8], [56, 20], [56, 44], [92, 64], [92, 72], [56, 60], [56, 78], [66, 86], [66, 92], [50, 88], [34, 92], [34, 86], [44, 78], [44, 60], [8, 72], [8, 64], [44, 44], [44, 20]],
];
function inside(x, y) {
  return POLYS.some((p) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i], [xj, yj] = p[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  });
}
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, markScale) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const SS = 3; // supersampling for smooth edges
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let hit = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const u = ((x + (sx + 0.5) / SS) / size - 0.5) / markScale * 100 + 50;
        const v = ((y + (sy + 0.5) / SS) / size - 0.5) / markScale * 100 + 50;
        if (inside(u, v)) hit++;
      }
      const a = hit / (SS * SS);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      for (let k = 0; k < 3; k++) raw[o + k] = Math.round(BG[k] + (FG[k] - BG[k]) * a);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const out = fileURLToPath(new URL('../public/icons/', import.meta.url));
mkdirSync(out, { recursive: true });
const files = { 'icon-192.png': [192, 0.7], 'icon-512.png': [512, 0.7], 'icon-512-maskable.png': [512, 0.5], 'apple-touch-icon.png': [180, 0.62] };
for (const [name, [size, scale]] of Object.entries(files)) writeFileSync(out + name, png(size, scale));
console.log('wrote', Object.keys(files).join(', '));
