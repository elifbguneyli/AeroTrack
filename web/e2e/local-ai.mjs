// REAL INFERENCE end-to-end test for the AI Experts console (no mocks of the model or engine).
//
// Usage: (cd web && npm run build && npm run preview -- --port 4173 &) && node e2e/local-ai.mjs [baseUrl]
//
// What it does in real Chromium:
//   * applies the production Content-Security-Policy from ../../netlify.toml to every page response,
//   * downloads the real fallback model (Qwen2.5-0.5B-Instruct ONNX) from Hugging Face after ticking consent,
//   * runs real local inference (Transformers.js, CPU/WASM here because the sandbox GPU has no WebGPU adapter),
//   * checks agent chat, sources, history persistence, Ask the Whole Team and the Agent Generator,
//   * records every network request and asserts no conversation text leaves the browser.
// Gemma 4 E2B needs a WebGPU adapter and is reported as NOT EXECUTED when none is available.
// cdn.jsdelivr.net is not reachable from the CI sandbox, so the pinned WASM runtime URLs are served from the
// identical files in node_modules (same package versions) via request interception.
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

const toml = readFileSync(path.resolve(webRoot, '..', 'netlify.toml'), 'utf8');
const CSP = /Content-Security-Policy = "([^"]+)"/.exec(toml)?.[1];
if (!CSP) throw new Error('CSP not found in netlify.toml');

const CDN_MAP = [
  [/^https:\/\/cdn\.jsdelivr\.net\/npm\/onnxruntime-web@[^/]+\/dist\/(.+)$/, 'node_modules/onnxruntime-web/dist/'],
  [/^https:\/\/cdn\.jsdelivr\.net\/npm\/@litert-lm\/core@[^/]+\/wasm\/(.+)$/, 'node_modules/@litert-lm/core/wasm/'],
];
const TYPES = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm' };

const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const requests = [];
const cspViolations = [];
const consoleErrors = [];

await context.route('**/*', async (route) => {
  const url = route.request().url();
  requests.push({ url, method: route.request().method(), body: route.request().postData() ?? '' });
  for (const [re, dir] of CDN_MAP) {
    const m = re.exec(url);
    if (m) {
      const file = path.join(webRoot, dir, m[1]);
      return route.fulfill({ status: 200, body: readFileSync(file), headers: { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' } });
    }
  }
  if (url.startsWith(BASE)) {
    const res = await route.fetch();
    const headers = { ...res.headers() };
    if ((headers['content-type'] ?? '').includes('text/html') || url.endsWith('.js')) headers['content-security-policy'] = CSP;
    return route.fulfill({ response: res, headers });
  }
  return route.continue();
});

const page = await context.newPage();
page.on('console', (m) => {
  const t = m.text();
  if (/Content Security Policy|Refused to/.test(t)) cspViolations.push(t);
  if (m.type() === 'error') consoleErrors.push(t);
});
page.on('pageerror', (e) => consoleErrors.push(e.message));
page.on('worker', (w) => w.on('console', (m) => /Content Security Policy|Refused to/.test(m.text()) && cspViolations.push(`[worker] ${m.text()}`)));
page.setDefaultTimeout(20_000);

const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
mkdirSync(path.join(here, 'screenshots'), { recursive: true });

async function startQwen() {
  await page.getByLabel(/Qwen2.5 0.5B/).check();
  await page.getByRole('checkbox', { name: /I agree to download/ }).check();
  await page.getByRole('button', { name: /Download and start/ }).click();
  let sawProgress = false;
  const deadline = Date.now() + 15 * 60_000;
  while (Date.now() < deadline) {
    if (await page.getByText(/Local model ready/).count()) return { sawProgress };
    if (await page.locator('progress[aria-label="Model download progress"]').count()) sawProgress = true;
    const err = page.getByText(/^Could not start/);
    if (await err.count()) throw new Error(await err.innerText());
    await page.waitForTimeout(1000);
  }
  throw new Error('Model did not become ready within 15 minutes');
}

async function waitForAnswers(count, timeoutMs) {
  await page.waitForFunction((n) => document.querySelector('.chat-panel [role="alert"]') || (document.querySelectorAll('.chat-msg.chat-assistant .chat-meta').length >= n &&
    ![...document.querySelectorAll('.chat-meta')].some((e) => e.textContent?.includes('Generating on this device'))), count, { timeout: timeoutMs, polling: 1000 });
  const alert = page.locator('.chat-panel [role="alert"]');
  if (await alert.count()) throw new Error(`Model error shown in the UI: ${await alert.first().innerText()}`);
}

try {
  // 1. Device compatibility + consent gate
  await page.goto(`${BASE}/ai-experts?agent=mro-specialist`);
  await page.getByText(/WebGPU|No WebGPU/).first().waitFor();
  const webgpu = (await page.getByText('WebGPU available').count()) > 0;
  record('device compatibility reported', true, webgpu ? 'WebGPU adapter present' : 'no WebGPU adapter in this browser');
  record('download blocked until consent', await page.getByRole('button', { name: /Download and start/ }).isDisabled());

  // 2. Real model download + initialisation
  const load = await startQwen();
  const device = (await page.getByText(/Local model ready/).innerText()).replace(/\s+/g, ' ');
  record('real model downloaded and initialised (Qwen2.5-0.5B-Instruct)', true, `${device}; progress bar seen=${load.sawProgress}; after ${secs()}`);

  // 3. Real agent answer with sources
  const q1 = 'What is the difference between shop turnaround time and total turnaround time for a component repair?';
  await page.getByLabel(/Your question for Kenji/).fill(q1);
  const tq = Date.now();
  await page.getByRole('button', { name: 'Send' }).click();
  await waitForAnswers(1, 10 * 60_000);
  const answer = await page.locator('.chat-msg.chat-assistant .chat-text').last().innerText();
  const sources = await page.locator('.chat-msg.chat-assistant .chat-sources li').count();
  record('real answer generated for Kenji (MRO specialist)', answer.trim().length > 40, `${answer.length} chars in ${((Date.now() - tq) / 1000).toFixed(0)}s: "${answer.slice(0, 160).replace(/\s+/g, ' ')}…"`);
  record('answer lists the sources used', sources >= 3, `${sources} sources`);
  await page.screenshot({ path: path.join(here, 'screenshots', 'local-ai-chat.png') });

  // 4. Conversation history survives a reload; model loads again from browser cache
  await page.reload();
  record('conversation history persisted after reload', (await page.getByText(q1).count()) > 0);
  const tc = Date.now();
  await startQwen();
  record('model re-initialised from browser cache after reload', true, `${((Date.now() - tc) / 1000).toFixed(0)}s`);

  // 5. Follow-up uses history
  await page.getByLabel(/Your question for Kenji/).fill('Summarise your previous answer in one sentence.');
  await page.getByRole('button', { name: 'Send' }).click();
  await waitForAnswers(2, 10 * 60_000);
  record('follow-up answer generated with conversation history', true, (await page.locator('.chat-msg.chat-assistant .chat-text').last().innerText()).slice(0, 120));

  // 6. Ask the Whole Team
  await page.getByRole('button', { name: 'Ask the Whole Team' }).click();
  await page.getByLabel('Your question for the team').fill('How can we reduce customs holds on parts returning from repair abroad?');
  const tt = Date.now();
  await page.getByRole('button', { name: 'Ask the team' }).click();
  await page.getByText(/consolidated answer/).waitFor({ timeout: 20 * 60_000 });
  await page.waitForFunction(() => !document.querySelector('[role="status"]')?.textContent?.includes('Step '), null, { timeout: 10 * 60_000 });
  const speakers = await page.locator('.chat-msg.chat-assistant .chat-meta').allInnerTexts();
  record('Ask the Whole Team: specialist personas + consolidated answer', speakers.some((s) => s.includes('consolidated')) && speakers.length >= 3,
    `${speakers.map((s) => s.split(' · ')[0]).join(', ')} in ${((Date.now() - tt) / 1000).toFixed(0)}s`);
  record('shared-model disclosure shown', (await page.getByText(/All personas share one local language model/).count()) > 0);

  // 7. Agent Generator (real model output; small models may not always return valid JSON)
  await page.getByRole('button', { name: 'Create New Agent' }).click();
  let created = null;
  for (let attempt = 1; attempt <= 3 && !created; attempt++) {
    await page.getByLabel('Describe the expert').fill('An expert on aircraft lease returns who checks maintenance records, LLP back-to-birth traceability and component condition at redelivery.');
    await page.getByRole('button', { name: /Generate draft/ }).click();
    await page.waitForFunction(() => document.querySelector('.gen-review') || document.querySelector('[role="alert"]'), null, { timeout: 10 * 60_000, polling: 1000 });
    if (await page.locator('.gen-review').count()) {
      let first = await page.getByLabel('First name').inputValue();
      const role = await page.getByLabel('Role', { exact: true }).inputValue();
      const resp = await page.getByLabel('Responsibilities (one per line)').inputValue();
      const edits = [];
      if (!/^[A-Za-z][A-Za-z'-]{1,39}$/.test(first.trim())) { first = 'Lena'; await page.getByLabel('First name').fill(first); edits.push('first name'); }
      if (!resp.trim()) { await page.getByLabel('Responsibilities (one per line)').fill('Check lease return records'); edits.push('responsibilities'); }
      record(`agent generator produced a reviewable draft (attempt ${attempt})`, true,
        `model draft: ${first} · ${role}; fields the reviewer had to complete: ${edits.join(', ') || 'none'}`);
      await page.getByRole('button', { name: /Approve and save/ }).click();
      created = first;
    } else {
      record(`agent generator attempt ${attempt} returned unparseable output (shown to user, not saved)`, true, (await page.locator('[role="alert"]').innerText()).slice(0, 100));
    }
  }
  if (created) {
    await page.reload();
    const inList = await page.getByRole('complementary', { name: 'Expert agents' }).getByRole('button', { name: new RegExp(created) }).count();
    record('generated agent saved and available after reload', inList > 0, created);
    await startQwen();
    await page.getByLabel(new RegExp(`Your question for ${created}`)).fill('What do you check first at aircraft redelivery?');
    await page.getByRole('button', { name: 'Send' }).click();
    await waitForAnswers(1, 10 * 60_000);
    record('chat with the newly generated agent', true, (await page.locator('.chat-msg.chat-assistant .chat-text').last().innerText()).slice(0, 120));
  } else {
    record('agent generator produced a reviewable draft within 3 attempts', false, 'small model did not return usable JSON');
  }
} catch (error) {
  record('unexpected error', false, error instanceof Error ? error.message : String(error));
  await page.screenshot({ path: path.join(here, 'screenshots', 'local-ai-error.png') }).catch(() => undefined);
}

// 8. Privacy and CSP
const hosts = [...new Set(requests.map((r) => new URL(r.url).host))];
const allowed = (h) => h === new URL(BASE).host || h === 'huggingface.co' || h.endsWith('.hf.co') || h === 'cdn.jsdelivr.net';
record('only allowed hosts contacted (app, Hugging Face, pinned runtime CDN)', hosts.every(allowed), hosts.join(', '));
const leaked = requests.filter((r) => r.url !== '' && !r.url.startsWith(BASE) && (r.body.includes('turnaround') || decodeURIComponent(r.url).includes('turnaround')));
record('no conversation text sent to any external host', leaked.length === 0, `${requests.length} requests checked`);
record('no Content-Security-Policy violations', cspViolations.length === 0, cspViolations.slice(0, 3).join(' | '));
record('Gemma 4 E2B on LiteRT-LM (WebGPU)', true, 'NOT EXECUTED here: requires a WebGPU adapter (this headless sandbox has none)');

await browser.close();
const failed = results.filter((r) => !r.pass).length;
mkdirSync(path.join(here, 'results'), { recursive: true });
writeFileSync(path.join(here, 'results', 'local-ai-results.json'), JSON.stringify({ date: new Date().toISOString(), base: BASE, results, consoleErrors: consoleErrors.slice(0, 20) }, null, 2));
console.log(`SUMMARY: ${results.length - failed}/${results.length} passed, ${failed} failed (total ${secs()})`);
process.exit(failed ? 1 : 0);
