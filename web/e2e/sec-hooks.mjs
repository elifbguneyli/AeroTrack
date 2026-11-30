// SEC test hooks from docs/security/threat-model.md (T1, T2, T4, T5): tampered localStorage and script-injection attempts.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] ?? 'http://localhost:4173';
const b = await chromium.launch();
let fails = 0;
const rep = (n, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' :: ' + d : ''}`); };
async function fresh() {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.dialogs = 0; p.on('dialog', (d) => { p.dialogs++; d.dismiss(); });
  await p.goto(BASE + '/'); await p.waitForSelector('.kpi-tile');
  return p;
}
async function tamper(name, mutate) {
  const p = await fresh();
  await p.evaluate((src) => { const db = JSON.parse(localStorage.getItem('aerotrack:db')); new Function('db', src)(db); localStorage.setItem('aerotrack:db', JSON.stringify(db)); }, mutate);
  await p.reload(); await p.waitForTimeout(500);
  const body = await p.locator('body').innerText();
  const tiles = await p.locator('.kpi-tile').count();
  const crashed = /something went wrong|unexpected error/i.test(body) && tiles === 0;
  rep(`T1 ${name}: app loads, no crash`, tiles === 6 && !crashed && p.errors.length === 0, `kpiTiles=${tiles} pageErrors=${p.errors.length} notice=${(await p.locator('.store-notice').count())}`);
  await p.close();
}
await tamper('supplier name is an object', 'db.suppliers[0].name = {a:1};');
await tamper('amount is "abc"', 'db.purchaseOrders[0].lines[0].unitPrice = "abc";');
await tamper('unknown enum status', 'db.purchaseOrders[0].status = "HACKED";');
await tamper('schemaVersion 999', 'db.schemaVersion = 999;');
await tamper('__proto__ key injected', 'db.__proto__ = {polluted:true}; db.suppliers[0]["__proto__"]={x:1};');
{
  const p = await fresh();
  await p.evaluate(() => localStorage.setItem('aerotrack:db', 'null'));
  await p.reload(); await p.waitForTimeout(400);
  rep('T1 db = "null": app loads', (await p.locator('.kpi-tile').count()) === 6 && p.errors.length === 0);
  await p.close();
}
{
  const p = await fresh();
  rep('T2 Object.prototype not polluted', await p.evaluate(() => ({}).polluted === undefined));
  await p.close();
}
{
  const p = await fresh();
  await p.goto(BASE + '/procurement'); await p.getByRole('button', { name: 'New purchase order' }).first().click();
  const dlg = p.getByRole('dialog');
  await dlg.getByLabel('Supplier').first().selectOption({ index: 1 });
  await dlg.getByLabel(/^Part number/).fill('SYN-XSS-00001-01');
  await dlg.getByLabel(/^Description/).first().fill('<img src=x onerror=alert(1)>');
  await dlg.getByLabel(/^Unit price/).fill('1');
  await dlg.getByLabel(/^Notes/).fill('<script>alert(2)</script><img src=x onerror=alert(3)>');
  await dlg.getByRole('button', { name: 'Save purchase order' }).click();
  await p.waitForFunction(() => /^PO-/.test(document.querySelector('main h1')?.textContent ?? ''));
  await p.waitForTimeout(500);
  const imgs = await p.locator('main img').count();
  const txt = await p.locator('main').innerText();
  rep('T4 stored XSS in note/description rendered as text, no script/dialog', imgs === 0 && txt.includes('<script>alert(2)</script>') && p.dialogs === 0, `imgInMain=${imgs} alerts=${p.dialogs}`);
  await p.goto(BASE + '/procurement?q=%3Cimg%20src%3Dx%20onerror%3Dalert(9)%3E'); await p.waitForTimeout(400);
  rep('T4 ?q= payload not executed', p.dialogs === 0 && (await p.locator('main img').count()) === 0);
  await p.close();
}
{
  const p = await fresh();
  await p.goto(BASE + '/procurement?status=%3Cb%3EX&filter=javascript:alert(1)'); await p.waitForTimeout(400);
  rep('T5 hostile URL params do not crash/execute', p.dialogs === 0 && p.errors.length === 0 && (await p.locator('h1').count()) > 0, `pageErrors=${p.errors.length}`);
  await p.close();
}
await b.close();
console.log(fails ? `${fails} FAILED` : 'ALL SEC HOOKS PASSED');
process.exit(fails ? 1 : 0);
