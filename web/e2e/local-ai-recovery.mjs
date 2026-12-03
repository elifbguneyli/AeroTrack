// TARGETED REAL-INFERENCE REGRESSION for the CPU/WASM stall seen in local-ai-data.mjs (Q3 hung after three earlier
// data questions in the same session). Reproduces the same sequence in one session and checks that every question
// ends with an answer — either directly or after the provider's automatic worker restart — and that errors are
// detected immediately instead of after a timeout.
// Usage: (cd web && npm run build && npm run preview -- --port 4173 &) && node e2e/local-ai-recovery.mjs [baseUrl]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] ?? 'http://localhost:4173';
const CSP = /Content-Security-Policy = "([^"]+)"/.exec(readFileSync(path.resolve(here, '..', '..', 'netlify.toml'), 'utf8'))?.[1];
const results = [];
const record = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`);
};

const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.route('**/*', async (route) => {
  const url = route.request().url();
  if (!url.startsWith(BASE)) return route.continue();
  const res = await route.fetch();
  const headers = { ...res.headers() };
  if ((headers['content-type'] ?? '').includes('text/html') || url.endsWith('.js')) headers['content-security-policy'] = CSP;
  return route.fulfill({ response: res, headers });
});
const page = await context.newPage();
const diagnostics = [];
page.on('pageerror', (e) => diagnostics.push(`page: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && diagnostics.push(`console: ${m.text().slice(0, 300)}`));
page.on('worker', (w) => w.on('console', (m) => m.type() === 'error' && diagnostics.push(`worker: ${m.text().slice(0, 300)}`)));
page.setDefaultTimeout(20_000);
const t0 = Date.now();

const QUESTIONS = [
  'Bring me all open purchase orders and repair orders with reasons why they are still open.',
  'Which suppliers have the most overdue orders?',
  'What is our total outstanding procurement expenditure?',
  'Which repair orders have exceeded their expected completion dates?', // the question that stalled
];

try {
  await page.goto(`${BASE}/ai-experts?agent=mro-specialist`);
  await page.getByLabel(/Qwen2.5 0.5B/).check();
  await page.getByRole('checkbox', { name: /I agree to download/ }).check();
  await page.getByRole('button', { name: /Download and start/ }).click();
  await page.getByText(/Local model ready/).waitFor({ timeout: 15 * 60_000 });
  record('fallback model ready (CPU/WASM)', true, `${((Date.now() - t0) / 1000).toFixed(0)}s`);

  let restarts = 0;
  for (const [i, q] of QUESTIONS.entries()) {
    const before = await page.locator('.chat-msg.chat-assistant').count();
    await page.getByLabel(/Your question for Kenji/).fill(q);
    const t = Date.now();
    await page.getByRole('button', { name: 'Send' }).click();
    let sawRestart = false;
    // Poll: finish on a complete answer or an error; note automatic restarts.
    for (;;) {
      if (await page.getByText(/Restarting the local model after it stopped responding/).count()) sawRestart = true;
      const alert = page.locator('.chat-panel [role="alert"]');
      if (await alert.count()) throw new Error(`Q${i + 1} error shown after ${((Date.now() - t) / 1000).toFixed(0)}s: ${await alert.first().innerText()}`);
      const done = await page.evaluate((n) => document.querySelectorAll('.chat-msg.chat-assistant').length > n &&
        ![...document.querySelectorAll('.chat-meta')].some((e) => e.textContent?.includes('Generating on this device')) &&
        !document.querySelector('.chat-panel [role="status"]'), before);
      if (done) break;
      if (Date.now() - t > 20 * 60_000) throw new Error(`Q${i + 1} still running after 20 minutes`);
      await page.waitForTimeout(1000);
    }
    if (sawRestart) restarts++;
    const msg = page.locator('.chat-msg.chat-assistant').last();
    const tables = await msg.locator('.data-result').count();
    const ai = await msg.locator('.chat-text').innerText();
    record(`Q${i + 1} answered in the same session${sawRestart ? ' after an automatic worker restart' : ''}`, tables > 0 && ai.length > 40,
      `${((Date.now() - t) / 1000).toFixed(0)}s; ${tables} data table(s); ${ai.length} chars: "${ai.replace(/\s+/g, ' ').slice(0, 140)}…"`);
  }
  record('automatic restarts during the sequence', true, String(restarts));
} catch (error) {
  record('sequence completed without a user-visible failure', false, error instanceof Error ? error.message : String(error));
}
await browser.close();
const failed = results.filter((r) => !r.pass).length;
mkdirSync(path.join(here, 'results'), { recursive: true });
writeFileSync(path.join(here, 'results', 'local-ai-recovery-results.json'), JSON.stringify({ date: new Date().toISOString(), results, diagnostics: diagnostics.slice(0, 30) }, null, 2));
if (diagnostics.length) console.log('DIAGNOSTICS:', diagnostics.slice(0, 8).join(' | '));
console.log(`SUMMARY: ${results.length - failed}/${results.length} passed, ${failed} failed (total ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
process.exit(failed ? 1 : 0);
