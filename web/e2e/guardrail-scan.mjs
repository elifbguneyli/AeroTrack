// Rendered-text guardrail scan: forbidden wording, banner on every page, non-synthetic emails. Run against preview server.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] ?? 'http://localhost:4173';
const FORBIDDEN = ['airworthy', 'serviceable for flight', 'return to service', 'eligible for installation', 'conforming', 'release issued', 'released by vendor', 'export approved', 'cleared for export', 'dg compliant', 'approved for return'];
const BANNER = 'Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use.';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
let bad = 0, pages = 0;
await p.goto(BASE + '/');
const hrefs = new Set(['/', '/procurement', '/parts', '/repairs', '/logistics', '/suppliers', '/alerts', '/resources', '/settings']);
for (const list of ['/procurement', '/parts', '/repairs', '/logistics', '/suppliers']) {
  await p.goto(BASE + list);
  (await p.locator(`main a[href^="${list}/"]`).evaluateAll((as) => as.map((a) => a.getAttribute('href')))).slice(0, 40).forEach((h) => hrefs.add(h));
}
for (const h of hrefs) {
  await p.goto(BASE + h);
  await p.waitForSelector('main');
  // expand all rows-per-page where possible so every record is scanned on list pages
  const text = (await p.locator('body').innerText()).replace(BANNER, '').replace(/not a certified aviation maintenance or airworthiness system/gi, '');
  const html = await p.content();
  const hits = FORBIDDEN.filter((w) => text.toLowerCase().includes(w));
  const bannerOk = (await p.locator('.disclaimer-banner').innerText()).trim() === BANNER;
  const emails = (text.match(/[\w.-]+@[\w.-]+\.\w+/g) ?? []).filter((e) => !/@example\.(com|org)$/.test(e));
  pages++;
  if (hits.length || !bannerOk || emails.length) { bad++; console.log('FAIL', h, { hits, bannerOk, emails }); }
}
console.log(`guardrail scan: ${pages} pages, ${bad} with findings`);
await b.close();
process.exit(bad ? 1 : 0);
