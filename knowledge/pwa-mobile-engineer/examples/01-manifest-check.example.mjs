// Worked example 1 (Mateo): check a draft manifest against the installability members listed by MDN
// (name/short_name, icons with 192 and 512 px, start_url, display or display_override). Retrieved 2026-12-12.
import assert from 'node:assert/strict';

function installabilityProblems(m) {
  const p = [];
  if (!m.name && !m.short_name) p.push('name or short_name');
  const sizes = new Set((m.icons ?? []).flatMap((i) => String(i.sizes ?? '').split(/\s+/)));
  if (!sizes.has('192x192')) p.push('192x192 icon');
  if (!sizes.has('512x512')) p.push('512x512 icon');
  if (!m.start_url) p.push('start_url');
  if (!m.display && !m.display_override) p.push('display');
  return p;
}

const draft = {
  name: 'AeroTrack — Aviation Procurement & Repair (educational prototype)', short_name: 'AeroTrack',
  start_url: '/', scope: '/', display: 'standalone', theme_color: '#0b3d91', background_color: '#ffffff',
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
assert.deepEqual(installabilityProblems(draft), []);
assert.deepEqual(installabilityProblems({ name: 'x', icons: [] }), ['192x192 icon', '512x512 icon', 'start_url', 'display']);
console.log('PASS draft manifest meets the MDN installability members');
