import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs module without types
import { checkPwaBuild } from './check-pwa-build.mjs';

const GOOD_SW = `importScripts();self.addEventListener("message",e=>{e.data&&e.data.type==="SKIP_WAITING"&&self.skipWaiting()});
precacheAndRoute([{url:"index.html",revision:"a"},{url:"offline.html",revision:"b"},{url:"assets/supabase-x.js",revision:null}]);
registerRoute(new NavigationRoute(h,{denylist:[/^\\/\\.netlify\\//]}));cacheId:"aerotrack-sw"`;
const MANIFEST = {
  name: 'AeroTrack', short_name: 'AeroTrack', start_url: '/', display: 'standalone', theme_color: '#0f2340', background_color: '#f4f6f9',
  icons: [
    { src: '/icons/a.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/b.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/c.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

function makeDist(sw: string, manifest: unknown = MANIFEST): string {
  const d = mkdtempSync(join(tmpdir(), 'pwa-'));
  mkdirSync(join(d, 'icons'));
  for (const n of ['a', 'b', 'c']) writeFileSync(join(d, 'icons', `${n}.png`), 'x');
  writeFileSync(join(d, 'sw.js'), sw);
  writeFileSync(join(d, 'offline.html'), '<html></html>');
  writeFileSync(join(d, 'manifest.webmanifest'), JSON.stringify(manifest));
  return d;
}

describe('PWA build check', () => {
  it('accepts a shell-only service worker and a valid manifest (precache file names are not routes)', () => {
    expect(checkPwaBuild(makeDist(GOOD_SW))).toEqual([]);
  });
  it.each([
    ['frankfurter', 'registerRoute(/api\\.frankfurter\\.dev/,new NetworkFirst())'],
    ['supabase', 'registerRoute(({url})=>url.host.endsWith("supabase.co"),h)'],
    ['functions', 'registerRoute(/\\/.netlify\\/functions\\//,h)'],
    ['github', 'fetch("https://api.github.com/x")'],
    ['huggingface', 'registerRoute(/huggingface\\.co/,h)'],
  ])('rejects a runtime route for %s', (_n, extra) => {
    expect(checkPwaBuild(makeDist(`${GOOD_SW};${extra}`)).length).toBeGreaterThan(0);
  });
  it('rejects precached model or runtime files', () => {
    const sw = GOOD_SW.replace('assets/supabase-x.js', 'litert/1/x.wasm');
    expect(checkPwaBuild(makeDist(sw)).some((e: string) => e.includes('forbidden precache'))).toBe(true);
  });
  it('rejects an invalid manifest', () => {
    const errors = checkPwaBuild(makeDist(GOOD_SW, { ...MANIFEST, display: 'browser', icons: [] }));
    expect(errors).toEqual(expect.arrayContaining(['manifest display must be standalone', 'manifest 512 maskable icon missing']));
  });
});
