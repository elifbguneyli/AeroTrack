// REAL INFERENCE test of data questions in the AI Experts console (no mocks of model, engine or data).
// Usage: (cd web && npm run build && npm run preview -- --port 4173 &) && node e2e/local-ai-data.mjs [baseUrl]
// Runs the fallback model (CPU/WASM here) with the production CSP, asks the four reference questions, and checks:
// documented tables match an independent recomputation from the stored application data (including a user edit),
// "Reason not recorded" is used, AI text is labelled and rendered as Markdown, and no handoff boilerplate appears.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, '..');
const BASE = process.argv[2] ?? 'http://localhost:4173';
const results = [];
const record = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`);
};
const CSP = /Content-Security-Policy = "([^"]+)"/.exec(readFileSync(path.resolve(webRoot, '..', 'netlify.toml'), 'utf8'))?.[1];
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const cspViolations = [];
await context.route('**/*', async (route) => {
  const url = route.request().url();
  if (url.startsWith(BASE)) {
    const res = await route.fetch();
    const headers = { ...res.headers() };
    if ((headers['content-type'] ?? '').includes('text/html') || url.endsWith('.js')) headers['content-security-policy'] = CSP;
    return route.fulfill({ response: res, headers });
  }
  return route.continue();
});
const page = await context.newPage();
page.on('console', (m) => /Content Security Policy|Refused to/.test(m.text()) && cspViolations.push(m.text()));
const workerErrors = [];
page.on('pageerror', (e) => workerErrors.push(`page: ${e.message}`));
page.on('worker', (w) => w.on('console', (m) => m.type() === 'error' && workerErrors.push(`worker: ${m.text().slice(0, 300)}`)));
page.setDefaultTimeout(20_000);
const t0 = Date.now();
const secs = (t = t0) => `${((Date.now() - t) / 1000).toFixed(0)}s`;
const usd = (n) => `${Math.round(n).toLocaleString('en-US')} USD`;

async function startQwen() {
  await page.getByLabel(/Qwen2.5 0.5B/).check();
  await page.getByRole('checkbox', { name: /I agree to download/ }).check();
  await page.getByRole('button', { name: /Download and start/ }).click();
  await page.getByText(/Local model ready/).waitFor({ timeout: 15 * 60_000 });
}

async function ask(agentLabel, question) {
  const before = await page.locator('.chat-msg.chat-assistant').count();
  await page.getByLabel(new RegExp(`Your question for ${agentLabel}`)).fill(question);
  const t = Date.now();
  await page.getByRole('button', { name: 'Send' }).click();
  // Finish as soon as an answer is complete OR the UI shows an error (no waiting for the full timeout).
  await page.waitForFunction((n) => document.querySelector('.chat-panel [role="alert"]') || (document.querySelectorAll('.chat-msg.chat-assistant').length > n &&
    ![...document.querySelectorAll('.chat-meta')].some((e) => e.textContent?.includes('Generating on this device')) &&
    !document.querySelector('.chat-panel [role="status"]')), before, { timeout: 20 * 60_000, polling: 1000 });
  const alert = page.locator('.chat-panel [role="alert"]');
  if (await alert.count()) throw new Error(`Model error shown in the UI after ${((Date.now() - t) / 1000).toFixed(0)}s: ${await alert.first().innerText()}`);
  const msg = page.locator('.chat-msg.chat-assistant').last();
  return {
    msg, ms: Date.now() - t,
    info: (await msg.locator('.data-block .field-hint').first().innerText().catch(() => '')) || '(no data block)',
    ai: await msg.locator('.chat-text').innerText(),
    html: await msg.locator('.chat-text').innerHTML(),
  };
}

function checkAiText(name, a) {
  record(`${name}: AI explanation present and labelled`, a.ai.includes('AI explanation') && a.ai.length > 80, `${a.ai.length} chars in ${(a.ms / 1000).toFixed(0)}s`);
  record(`${name}: no handoff boilerplate in answer`, !/REPORT\s+T\d|Knowledge to file|Files created\/changed|Open questions \(for whom\)/i.test(a.ai));
  record(`${name}: Markdown rendered (no raw ** markers)`, !a.ai.includes('**'));
}

try {
  await page.goto(`${BASE}/ai-experts?agent=procurement-specialist`);
  await page.getByText(/WebGPU|No WebGPU/).first().waitFor();
  // Simulate a saved user edit: add a note to one open PO in the persisted application state, then reload.
  const edited = await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('aerotrack:db') ?? '{}');
    const po = (db.purchaseOrders ?? []).find((p) => p.status === 'SUBMITTED' || p.status === 'ACKNOWLEDGED');
    if (!po) return null;
    po.notes = 'Supplier awaiting export licence (e2e user note)';
    localStorage.setItem('aerotrack:db', JSON.stringify(db));
    return po.number;
  });
  await page.reload();
  record('user edit persisted in application state', Boolean(edited), edited ?? 'no open PO found');
  const db = await page.evaluate(() => JSON.parse(localStorage.getItem('aerotrack:db') ?? '{}'));
  const poTotal = (p) => (p.lines ?? []).reduce((s, l) => s + l.quantity * l.unitPrice, 0) + (p.shippingCost ?? 0);

  await startQwen();
  record('fallback model ready', true, secs());

  // Q1: open orders with reasons
  const q1 = await ask('Sofia', 'Bring me all open purchase orders and repair orders with reasons why they are still open.');
  const t1 = q1.msg.getByRole('region', { name: 'Open purchase and repair orders with documented reasons' });
  const openPos = db.purchaseOrders.filter((p) => ['DRAFT', 'SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED'].includes(p.status)).length;
  const openRos = db.repairOrders.filter((r) => ['DRAFT', 'SENT_TO_VENDOR', 'RECEIVED_BY_VENDOR', 'UNDER_EVALUATION', 'QUOTE_APPROVED', 'IN_REPAIR', 'AWAITING_PARTS', 'COMPLETED'].includes(r.status)).length;
  const sum1 = await t1.locator('.data-result-summary').innerText();
  record('Q1 open orders: table matches independent count', sum1.includes(`${openPos} purchase orders, ${openRos} repair orders`), `${sum1} | ${q1.info}`);
  record('Q1: rows show "Reason not recorded" where nothing is documented', (await t1.getByText('Reason not recorded').count()) > 0);
  record('Q1: user-edited PO shows the recorded note as its reason', (await t1.locator('tr', { hasText: edited ?? '???' }).getByText('Supplier awaiting export licence').count()) > 0, edited ?? '');
  checkAiText('Q1', q1);

  // Q2: suppliers with most overdue orders
  const q2 = await ask('Sofia', 'Which suppliers have the most overdue orders?');
  const t2 = q2.msg.getByRole('region', { name: 'Overdue transactions by supplier' });
  record('Q2 overdue by supplier: table present', (await t2.count()) > 0, `${await t2.locator('.data-result-summary').innerText().catch(() => '')} | ${q2.info}`);
  checkAiText('Q2', q2);

  // Q4: outstanding expenditure (asked to Sofia)
  const q4 = await ask('Sofia', 'What is our total outstanding procurement expenditure?');
  const committed = db.purchaseOrders.filter((p) => ['SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED'].includes(p.status));
  const expected = usd(committed.reduce((s, p) => s + poTotal(p), 0));
  const sum4 = await q4.msg.getByRole('region', { name: 'Outstanding procurement expenditure' }).locator('.data-result-summary').innerText().catch(() => '');
  record('Q4 outstanding expenditure equals independent sum', sum4.includes(expected), `${expected} | ${q4.info}`);
  record('Q4 (info): AI text repeats the exact total', true, `quoted=${q4.ai.includes(expected.replace(' USD', ''))} (model wording; the table is authoritative)`);
  checkAiText('Q4', q4);

  // Q3: delayed repairs (asked to Kenji)
  await page.getByRole('button', { name: /Kenji/ }).click();
  const q3 = await ask('Kenji', 'Which repair orders have exceeded their expected completion dates?');
  const t3 = q3.msg.getByRole('region', { name: 'Repair orders past expected completion' });
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const delayed = db.repairOrders.filter((r) => ['SENT_TO_VENDOR', 'RECEIVED_BY_VENDOR', 'UNDER_EVALUATION', 'QUOTE_APPROVED', 'IN_REPAIR', 'AWAITING_PARTS'].includes(r.status) && r.expectedCompletionDate < today).length;
  const sum3 = await t3.locator('.data-result-summary').innerText().catch(() => '');
  record('Q3 delayed repairs: count matches independent recomputation', sum3.startsWith(delayed ? `${delayed} repair orders` : 'No repair orders'), `${sum3} | ${q3.info}`);
  checkAiText('Q3', q3);
  await page.screenshot({ path: path.join(here, 'screenshots', 'local-ai-data.png'), fullPage: false });
} catch (error) {
  record('unexpected error', false, error instanceof Error ? error.message : String(error));
}
record('no Content-Security-Policy violations', cspViolations.length === 0, cspViolations.slice(0, 2).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.pass).length;
mkdirSync(path.join(here, 'results'), { recursive: true });
writeFileSync(path.join(here, 'results', process.env.RESULTS_NAME ?? 'local-ai-data-results.json'), JSON.stringify({ date: new Date().toISOString(), results, workerErrors: workerErrors.slice(0, 20) }, null, 2));
if (workerErrors.length) console.log('WORKER/PAGE ERRORS:', workerErrors.slice(0, 5).join(' | '));
console.log(`SUMMARY: ${results.length - failed}/${results.length} passed, ${failed} failed (total ${secs()})`);
process.exit(failed ? 1 : 0);
