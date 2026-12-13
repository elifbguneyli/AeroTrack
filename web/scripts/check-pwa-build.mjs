// Post-build check (ADR-0010): dist/sw.js has no runtime routes for excluded hosts, precaches no model/runtime files,
// and the manifest is valid and installable. Run: node scripts/check-pwa-build.mjs [distDir]
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FORBIDDEN_IN_SW = ['frankfurter', 'nager', 'supabase', '.netlify/functions', 'github.com', 'huggingface', 'hf.co', 'aerotrack-local-models'];
const FORBIDDEN_PRECACHE = [/litert\//, /\.wasm/, /\.onnx/, /version\.json/, /sw\.js/];

export function checkPwaBuild(dist) {
  const errors = [];
  const swPath = `${dist}/sw.js`;
  if (!existsSync(swPath)) return ['dist/sw.js is missing'];
  const sw = readFileSync(swPath, 'utf8');
  const swCode = sw.replace(/url:\s*"[^"]*"/g, 'url:""'); // precache file names are not routes
  for (const needle of FORBIDDEN_IN_SW) if (swCode.toLowerCase().includes(needle)) errors.push(`sw.js mentions "${needle}"`);
  if (/registerRoute\(\s*\/|new\s+\w*\.?(?:StaleWhileRevalidate|NetworkFirst|CacheFirst)\b/.test(sw)) errors.push('sw.js contains a runtime caching strategy');
  if (/skipWaiting\(\)/.test(sw.replace(/self\.addEventListener\("message"[\s\S]*?SKIP_WAITING[\s\S]*?\}\)/, ''))) errors.push('sw.js calls skipWaiting outside the message handler');
  if (!/aerotrack-sw/.test(sw)) errors.push('sw.js cacheId aerotrack-sw missing');
  const urls = [...sw.matchAll(/url:\s*"([^"]+)"/g)].map((m) => m[1]);
  if (!urls.includes('index.html')) errors.push('index.html is not precached');
  if (!urls.includes('offline.html')) errors.push('offline.html is not precached');
  for (const u of urls) if (FORBIDDEN_PRECACHE.some((re) => re.test(u))) errors.push(`forbidden precache entry ${u}`);

  const mPath = `${dist}/manifest.webmanifest`;
  if (!existsSync(mPath)) return [...errors, 'manifest.webmanifest is missing'];
  let m;
  try { m = JSON.parse(readFileSync(mPath, 'utf8')); } catch { return [...errors, 'manifest is not valid JSON']; }
  if (!m.name || !m.short_name) errors.push('manifest name/short_name missing');
  if (m.start_url !== '/') errors.push('manifest start_url must be /');
  if (m.display !== 'standalone') errors.push('manifest display must be standalone');
  if (!m.theme_color || !m.background_color) errors.push('manifest colours missing');
  const icons = Array.isArray(m.icons) ? m.icons : [];
  const has = (size, purpose) => icons.some((i) => i.sizes === size && i.type === 'image/png' && (i.purpose ?? 'any') === purpose);
  if (!has('192x192', 'any')) errors.push('manifest 192 icon missing');
  if (!has('512x512', 'any')) errors.push('manifest 512 icon missing');
  if (!has('512x512', 'maskable')) errors.push('manifest 512 maskable icon missing');
  for (const i of icons) {
    const f = `${dist}${i.src}`;
    if (!existsSync(f) || statSync(f).size === 0) errors.push(`icon file missing: ${i.src}`);
  }
  if (!existsSync(`${dist}/offline.html`)) errors.push('offline.html missing from dist');
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? fileURLToPath(new URL('../dist', import.meta.url));
  const errors = checkPwaBuild(dist);
  if (errors.length) { console.error('PWA build check failed:\n- ' + errors.join('\n- ')); process.exit(1); }
  console.log('PWA build check passed');
}
