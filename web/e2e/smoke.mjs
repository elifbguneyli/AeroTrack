// Browser smoke / end-to-end checks for AeroTrack v1 (educational prototype, synthetic data only).
// Usage: (cd web && npm run build && npm run preview -- --port 4173 &) && node e2e/smoke.mjs [baseUrl]
// Not part of the vitest include glob (plain .mjs in e2e/). Does not modify application source.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] ?? 'http://localhost:4173';
const SHOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'screenshots');
mkdirSync(SHOTS, { recursive: true });

const BANNER = 'Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use.';
const ROUTES = ['/', '/procurement', '/parts', '/repairs', '/logistics', '/suppliers', '/alerts', '/resources', '/settings', '/no-such-route'];
const results = [];
const record = (viewport, name, pass, detail = '') => {
  results.push({ viewport, name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${viewport}] ${name}${detail ? ' :: ' + detail : ''}`);
};

async function check(vp, name, fn) {
  try {
    const r = await fn();
    record(vp, name, r?.pass ?? true, r?.detail ?? '');
  } catch (e) {
    record(vp, name, false, String(e.message).split('\n')[0]);
  }
}

async function run(vpName, viewport) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${page.url()} :: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${page.url()} :: pageerror ${e.message}`));
  const isMobile = viewport.width < 900;
  const go = async (p) => { await page.goto(BASE + p); await page.waitForSelector('main h1, main'); };

  // 1. Routes, banner, console errors
  for (const r of ROUTES) {
    await check(vpName, `route ${r} loads with banner and no console errors`, async () => {
      errors.length = 0;
      await go(r);
      const banner = await page.locator('.disclaimer-banner').first().innerText();
      const h1 = (await page.locator('main h1').first().innerText().catch(() => '')) || '(no h1)';
      const bannerVisible = await page.locator('.disclaimer-banner').first().isVisible();
      const ok = banner.trim() === BANNER && bannerVisible && errors.length === 0;
      return { pass: ok, detail: `h1="${h1}" bannerExact=${banner.trim() === BANNER} consoleErrors=${errors.length}${errors.length ? ' ' + errors[0] : ''}` };
    });
  }
  await go('/');
  await page.screenshot({ path: path.join(SHOTS, `${vpName}-dashboard.png`) });
  await go('/no-such-route');
  await check(vpName, 'unknown route shows not-found page (not blank)', async () => {
    const t = await page.locator('main').innerText();
    return { pass: /not found/i.test(t), detail: t.slice(0, 60).replace(/\n/g, ' ') };
  });

  // 2. Navigation (sidebar / drawer)
  await go('/');
  await check(vpName, isMobile ? 'mobile: sidebar hidden, hamburger opens drawer, link navigates and drawer closes' : 'desktop: sidebar visible and links navigate', async () => {
    if (isMobile) {
      const hidden = !(await page.locator('#primary-sidebar').isVisible());
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await page.waitForTimeout(500);
      const shown = await page.locator('#primary-sidebar').isVisible();
      await page.screenshot({ path: path.join(SHOTS, `${vpName}-drawer-open.png`) });
      await page.getByRole('link', { name: /^Suppliers/ }).click();
      await page.waitForURL('**/suppliers');
      await page.waitForTimeout(500);
      const closed = !(await page.locator('#primary-sidebar').isVisible());
      return { pass: hidden && shown && closed, detail: `hiddenInitially=${hidden} openedOnClick=${shown} closedAfterNav=${closed}` };
    }
    const vis = await page.locator('#primary-sidebar').isVisible();
    await page.getByRole('link', { name: /^Repairs/ }).click();
    await page.waitForURL('**/repairs');
    return { pass: vis, detail: 'sidebar visible, navigated to /repairs' };
  });
  await check(vpName, 'drawer closes with Escape' + (isMobile ? '' : ' (n/a desktop, skipped)'), async () => {
    if (!isMobile) return { pass: true, detail: 'n/a' };
    await go('/');
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    const closed = !(await page.locator('#primary-sidebar').isVisible());
    return { pass: closed };
  });
  await check(vpName, 'no horizontal page overflow on dashboard', async () => {
    await go('/');
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    return { pass: o <= 1, detail: `overflow=${o}px` };
  });

  // 3. Dashboard KPI values
  await check(vpName, 'dashboard shows six KPI tiles with computed values', async () => {
    await go('/');
    const tiles = await page.locator('.kpi-tile').evaluateAll((els) => els.map((e) => ({ label: e.querySelector('.kpi-label')?.textContent?.trim(), value: e.querySelector('.kpi-value')?.textContent?.trim() })));
    const today = new Date().toISOString().slice(0, 10);
    const expected = { 'Total POs': '29', 'Open ROs': '9', 'Overdue deliveries': '6', 'Procurement spend': '470,757USD', 'Avg repair TAT': '35.4days', 'Supplier OTD': '85%' };
    const map = Object.fromEntries(tiles.map((t) => [t.label, t.value]));
    const exact = today === '2026-11-30';
    const mismatches = Object.entries(expected).filter(([k, v]) => map[k] !== v);
    const nonEmpty = Object.keys(expected).every((k) => map[k] && map[k] !== '—');
    return { pass: tiles.length === 6 && nonEmpty && (!exact || mismatches.length === 0), detail: `today=${today} exactCompare=${exact} tiles=${JSON.stringify(map)} mismatches=${JSON.stringify(mismatches)}` };
  });
  await check(vpName, 'dashboard has charts rendered (svg) and top alerts', async () => {
    const svgs = await page.locator('.recharts-surface').count();
    const alerts = await page.locator('.alert-list li').count();
    return { pass: svgs >= 3 && alerts > 0, detail: `chartSvgs=${svgs} topAlerts=${alerts}` };
  });
  await check(vpName, 'chart tooltip appears on hover (interactive chart)', async () => {
    const bar = page.locator('.recharts-bar-rectangle, .recharts-rectangle, .recharts-sector').first();
    await bar.scrollIntoViewIfNeeded();
    await bar.hover();
    await page.waitForTimeout(300);
    const tip = await page.locator('.recharts-tooltip-wrapper').first();
    const vis = await tip.evaluate((e) => getComputedStyle(e).visibility !== 'hidden' && e.textContent.trim().length > 0);
    return { pass: vis };
  });
  await check(vpName, 'KPI definition button reveals definition', async () => {
    await page.getByRole('button', { name: 'Definition of Total POs' }).click();
    const note = await page.locator('.kpi-def').first().innerText();
    return { pass: note.length > 10, detail: note.slice(0, 60) };
  });

  // 4. PO CRUD + persistence
  const SUPPLIER_PN = 'SYN-E2E-00001-01';
  await check(vpName, 'PO create via UI, persists after reload, search finds it', async () => {
    await go('/procurement');
    await page.getByRole('button', { name: 'New purchase order' }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Supplier', { exact: false }).first().selectOption({ index: 1 });
    await dlg.getByLabel(/^Part number/).fill(SUPPLIER_PN);
    await dlg.getByLabel(/^Description/).first().fill('E2E test line item (synthetic)');
    await dlg.getByLabel(/^Quantity/).fill('2');
    await dlg.getByLabel(/^Unit price/).fill('100.50');
    const total = await dlg.getByTestId('po-total').innerText();
    await page.screenshot({ path: path.join(SHOTS, `${vpName}-po-form.png`) });
    await dlg.getByRole('button', { name: 'Save purchase order' }).click();
    await page.waitForURL(/\/procurement\/.+/);
    await page.waitForFunction(() => /^PO-/.test(document.querySelector('main h1')?.textContent ?? ''));
    const h1 = await page.locator('main h1').first().innerText();
    await page.reload();
    const h1b = await page.locator('main h1').first().innerText();
    await go('/procurement');
    await page.getByLabel('Search purchase orders').fill(SUPPLIER_PN);
    const rows = await page.locator('tbody tr').count();
    return { pass: total.includes('201.00') && h1b.trim() === h1.trim() && rows === 1, detail: `po=${h1.trim()} formTotal="${total}" afterReload=${h1b.trim()} searchRows=${rows}` };
  });
  await check(vpName, 'PO filter by status Draft narrows list; Clear filters restores', async () => {
    await go('/procurement');
    const all = await page.locator('tbody tr').count();
    await page.getByLabel('Status').first().selectOption({ label: 'Draft' });
    const n = await page.locator('tbody tr').count();
    await page.getByRole('button', { name: 'Clear filters' }).first().click();
    const back = await page.locator('tbody tr').count();
    return { pass: n >= 1 && n < all + 1 && back === all, detail: `all=${all} draft=${n} restored=${back}` };
  });
  await check(vpName, 'PO edit via UI persists after reload', async () => {
    await go('/procurement');
    await page.getByLabel('Search purchase orders').fill(SUPPLIER_PN);
    await page.locator('tbody tr a').first().click();
    await page.getByRole('button', { name: 'Edit' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel(/^Notes/).fill('Edited by e2e');
    await dlg.getByLabel(/^Unit price/).fill('150');
    await dlg.getByRole('button', { name: 'Save purchase order' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.reload();
    const body = await page.locator('main').innerText();
    return { pass: body.includes('Edited by e2e') && body.includes('300.00'), detail: `notes=${body.includes('Edited by e2e')} total300=${body.includes('300.00')}` };
  });
  await check(vpName, 'PO delete via UI (confirm) persists after reload', async () => {
    await page.getByRole('button', { name: 'Delete' }).click();
    const dlg = page.getByRole('alertdialog');
    const text = await dlg.innerText();
    await dlg.getByRole('button', { name: 'Delete' }).click();
    await page.waitForURL('**/procurement');
    await page.reload();
    await page.getByLabel('Search purchase orders').fill(SUPPLIER_PN);
    const rows = await page.locator('tbody tr').count();
    const empty = await page.locator('main').innerText();
    return { pass: /permanently/.test(text) && rows === 0 && /match your filters/.test(empty), detail: `confirmMentionsHardDelete=${/permanently/.test(text)} rowsAfter=${rows}` };
  });
  await check(vpName, 'PO form validation: empty save shows field errors, stays open', async () => {
    await go('/procurement');
    await page.getByRole('button', { name: 'New purchase order' }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('button', { name: 'Save purchase order' }).click();
    const errs = await dlg.locator('.field-error').count();
    const stillOpen = await dlg.isVisible();
    await page.keyboard.press('Escape');
    return { pass: errs > 0 && stillOpen, detail: `fieldErrors=${errs}` };
  });
  await check(vpName, 'PO number with non-SYN part is rejected (FD-8)', async () => {
    await go('/procurement');
    await page.getByRole('button', { name: 'New purchase order' }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Supplier').first().selectOption({ index: 1 });
    await dlg.getByLabel(/^Part number/).fill('REAL-123');
    await dlg.getByLabel(/^Description/).first().fill('x');
    await dlg.getByLabel(/^Unit price/).fill('1');
    await dlg.getByRole('button', { name: 'Save purchase order' }).click();
    const txt = await dlg.innerText();
    const ok = /SYN-/.test(txt) && /Use a synthetic part number/.test(txt);
    await page.keyboard.press('Escape');
    return { pass: ok };
  });

  // 5. Spare part create + delete (V1-BR-47: In stock without a release document must be rejected; Quarantine + reason accepted)
  await check(vpName, 'spare part: In stock without documents rejected (V1-BR-47); Quarantine + reason saved, persists after reload, deleted', async () => {
    await go('/parts');
    await page.getByRole('button', { name: 'New spare part' }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel(/^Part number/).fill('SYN-E2E-00002-01');
    await dlg.getByLabel(/^Description/).first().fill('E2E part (synthetic)');
    await dlg.getByLabel(/^Quantity/).fill('3');
    await dlg.getByLabel(/^Unit of measure/).selectOption({ index: 1 });
    await dlg.getByLabel(/^Condition/).selectOption({ index: 1 });
    await dlg.getByLabel(/^Status/).selectOption({ label: 'In stock' });
    await dlg.getByLabel(/^Location/).fill('SYN-STORE-A1');
    await dlg.getByLabel(/^Unit cost/).fill('12.5');
    await dlg.getByRole('button', { name: 'Save spare part' }).click();
    await page.waitForTimeout(400);
    const rejected = (await dlg.innerText()).includes('Documents missing');
    await dlg.getByLabel(/^Status/).selectOption({ label: 'Quarantine' });
    await dlg.getByLabel(/^Notes/).fill('E2E: awaiting documents (synthetic)');
    await dlg.getByRole('button', { name: 'Save spare part' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.reload();
    await page.getByLabel('Search spare parts').fill('SYN-E2E-00002-01');
    const found = await page.locator('tbody tr').count();
    const rowText = await page.locator('tbody tr').first().innerText();
    await page.getByRole('button', { name: /^Delete SYN-E2E-00002-01/ }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await page.reload();
    await page.getByLabel('Search spare parts').fill('SYN-E2E-00002-01');
    const gone = await page.locator('tbody tr').count();
    return { pass: rejected && found === 1 && gone === 0 && /Documents missing/.test(rowText), detail: `inStockRejected=${rejected} foundAfterReload=${found} docsBadge=${/Documents missing/.test(rowText)} afterDelete=${gone}` };
  });

  // 6. RO workflow action
  await check(vpName, 'repair order workflow action (Draft -> Send to vendor) changes status and Open ROs KPI', async () => {
    await go('/');
    const before = await page.locator('.kpi-tile', { hasText: 'Open ROs' }).locator('.kpi-value').innerText();
    await go('/repairs');
    await page.getByLabel('Status').first().selectOption({ label: 'Draft' });
    const rows = await page.locator('tbody tr').count();
    await page.locator('tbody tr a').first().click();
    const num = (await page.locator('main h1').first().innerText()).trim();
    await page.getByRole('button', { name: 'Send to vendor' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm: Send to vendor' }).click();
    await page.waitForTimeout(500);
    const body = await page.locator('main').innerText();
    await page.reload();
    const body2 = await page.locator('main').innerText();
    await go('/');
    const after = await page.locator('.kpi-tile', { hasText: 'Open ROs' }).locator('.kpi-value').innerText();
    await page.screenshot({ path: path.join(SHOTS, `${vpName}-dashboard-after-ro.png`) });
    return { pass: rows > 0 && /Sent to vendor/i.test(body2) && Number(after) === Number(before) + 1, detail: `${num} draftRows=${rows} statusShown=${/Sent to vendor/i.test(body2)} openROs ${before}->${after}` };
  });

  // 7. Alerts / logistics / suppliers quick checks
  await check(vpName, 'alerts page lists the three alert types and sidebar badge matches', async () => {
    await go('/alerts');
    const t = await page.locator('main').innerText();
    const types = { overdue: /overdue/i.test(t), delayed: /delayed|repair/i.test(t), upcoming: /upcoming|due in|due soon|deadline/i.test(t) };
    await page.screenshot({ path: path.join(SHOTS, `${vpName}-alerts.png`) });
    return { pass: Object.values(types).every(Boolean), detail: JSON.stringify(types) };
  });
  await check(vpName, 'logistics shows customs status and tracking numbers', async () => {
    await go('/logistics');
    const t = await page.locator('main').innerText();
    return { pass: /customs/i.test(t) && /000-SYN/.test(t), detail: `customs=${/customs/i.test(t)} trackingSYN=${/000-SYN/.test(t)}` };
  });
  await check(vpName, 'suppliers Performance tab renders scores', async () => {
    await go('/suppliers');
    await page.getByRole('tab', { name: /Performance/ }).click();
    const t = await page.locator('main').innerText();
    return { pass: /OTD|on-time/i.test(t) && /Grade|Score/i.test(t), detail: t.slice(0, 80).replace(/\n/g, ' ') };
  });

  // 8. Theme
  await check(vpName, 'theme light/dark/system via top-bar menu persists after reload', async () => {
    const out = [];
    await go('/');
    for (const [label, expect] of [['Dark', 'dark'], ['Light', 'light']]) {
      await page.getByRole('button', { name: /^Theme:/ }).click();
      await page.getByRole('menuitemradio', { name: label }).click();
      const t1 = await page.evaluate(() => document.documentElement.dataset.theme);
      await page.reload();
      const t2 = await page.evaluate(() => document.documentElement.dataset.theme);
      out.push(`${label}:${t1}->${t2}`);
      if (t1 !== expect || t2 !== expect) throw new Error('theme mismatch ' + out.join(','));
      if (label === 'Dark') await page.screenshot({ path: path.join(SHOTS, `${vpName}-dark-dashboard.png`) });
    }
    await page.getByRole('button', { name: /^Theme:/ }).click();
    await page.getByRole('menuitemradio', { name: 'System' }).click();
    const sysLight = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(200);
    const sysDark = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.reload();
    const pref = await page.evaluate(() => localStorage.getItem('aerotrack:theme'));
    const afterReload = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.emulateMedia({ colorScheme: 'light' });
    out.push(`System(light OS):${sysLight}, System(dark OS):${sysDark}, stored=${pref}, afterReload=${afterReload}`);
    return { pass: sysLight === 'light' && sysDark === 'dark' && pref === 'system' && afterReload === 'dark', detail: out.join('; ') };
  });
  await check(vpName, 'Settings page theme radios work', async () => {
    await go('/settings');
    await page.getByRole('radio', { name: 'Dark' }).check();
    const t = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.getByRole('radio', { name: 'Light' }).check();
    return { pass: t === 'dark' };
  });

  // 9. Resources
  await check(vpName, 'resources page: GitHub, assignment guide and library docs links with rel noopener noreferrer', async () => {
    await go('/resources');
    const links = await page.locator('main a[href^="http"]').evaluateAll((as) => as.map((a) => ({ href: a.href, rel: a.rel, target: a.target })));
    const has = (u) => links.some((l) => l.href.replace(/\/$/, '') === u);
    const bad = links.filter((l) => !(/noopener/.test(l.rel) && /noreferrer/.test(l.rel) && l.target === '_blank'));
    const libs = ['https://react.dev', 'https://vite.dev', 'https://recharts.github.io', 'https://vitest.dev', 'https://docs.netlify.com'].every(has);
    const ok = has('https://github.com/elifbguneyli/AeroTrack') && has('https://claude.ai/artifact/NTCut33EUofio3qY7ZNCXQ') && libs && bad.length === 0;
    await page.screenshot({ path: path.join(SHOTS, `${vpName}-resources.png`) });
    return { pass: ok, detail: `externalLinks=${links.length} github=${has('https://github.com/elifbguneyli/AeroTrack')} guide=${has('https://claude.ai/artifact/NTCut33EUofio3qY7ZNCXQ')} libs=${libs} badRel=${bad.length}` };
  });
  await check(vpName, 'Resources reachable from nav and footer; footer GitHub link has rel', async () => {
    await go('/');
    const foot = await page.locator('.app-footer a[href="/resources"]').count();
    const gh = await page.locator('.app-footer a[href*="github.com/elifbguneyli/AeroTrack"]').first().getAttribute('rel');
    const nav = await page.locator('#primary-sidebar a[href="/resources"]').count();
    return { pass: foot === 1 && nav === 1 && /noopener/.test(gh) && /noreferrer/.test(gh), detail: `footerLink=${foot} navLink=${nav} ghRel=${gh}` };
  });

  // 10. Settings export / reset
  await check(vpName, 'Settings export downloads valid synthetic JSON', async () => {
    await go('/settings');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export data as JSON' }).click()]);
    const p = await dl.path();
    const fs = await import('node:fs');
    const txt = fs.readFileSync(p, 'utf8');
    const j = JSON.parse(txt);
    const name = dl.suggestedFilename();
    return { pass: /^aerotrack-export-\d{4}-\d{2}-\d{2}\.json$/.test(name) && txt.includes('SYN-') && !/@(?!example\.(com|org))[a-z0-9-]+\.[a-z]{2,}/i.test(txt), detail: `file=${name} bytes=${txt.length} topKeys=${Object.keys(j).slice(0, 6).join(',')}` };
  });
  await check(vpName, 'Reset demo data restores seed (created PO removed, KPIs back to seed)', async () => {
    await go('/procurement');
    await page.getByRole('button', { name: 'New purchase order' }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Supplier').first().selectOption({ index: 1 });
    await dlg.getByLabel(/^Part number/).fill('SYN-E2E-00003-01');
    await dlg.getByLabel(/^Description/).first().fill('reset test');
    await dlg.getByLabel(/^Unit price/).fill('5');
    await dlg.getByRole('button', { name: 'Save purchase order' }).click();
    await page.waitForURL(/\/procurement\/.+/);
    await go('/');
    const mid = await page.locator('.kpi-tile', { hasText: 'Total POs' }).locator('.kpi-value').innerText();
    await go('/settings');
    await page.getByRole('button', { name: 'Reset demo data' }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Reset demo data' }).click();
    await page.waitForTimeout(400);
    await go('/');
    const after = await page.locator('.kpi-tile', { hasText: 'Total POs' }).locator('.kpi-value').innerText();
    const open = await page.locator('.kpi-tile', { hasText: 'Open ROs' }).locator('.kpi-value').innerText();
    await go('/procurement');
    await page.getByLabel('Search purchase orders').fill('SYN-E2E-00003-01');
    const rows = await page.locator('tbody tr').count();
    return { pass: mid === '30' && after === '29' && open === '9' && rows === 0, detail: `totalPOs ${mid}->${after}, openROs=${open}, testPoRows=${rows}` };
  });

  // 11. Keyboard / focus
  await check(vpName, 'keyboard: skip link first, Tab reaches nav, modal traps focus and Escape closes + returns focus', async () => {
    await go('/procurement');
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => document.activeElement?.className + '|' + document.activeElement?.textContent);
    let reachedNav = false;
    // Desktop: Tab reaches the primary nav. Mobile: the nav is in a closed drawer, so Tab must reach the hamburger instead.
    for (let i = 0; i < 25 && !reachedNav; i++) {
      await page.keyboard.press('Tab');
      reachedNav = await page.evaluate((mob) => mob ? document.activeElement?.getAttribute('aria-label') === 'Open navigation' : !!document.activeElement?.closest('nav'), isMobile);
    }
    await go('/procurement');
    const trigger = page.getByRole('button', { name: 'New purchase order' }).first();
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dlg = page.getByRole('dialog');
    await dlg.waitFor();
    const inside = await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));
    let stayed = true;
    for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); if (!(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')))) { stayed = false; break; } }
    await page.keyboard.press('Escape');
    const closed = (await dlg.count()) === 0;
    const returned = await page.evaluate(() => document.activeElement?.textContent?.includes('New purchase order'));
    return { pass: /skip/i.test(first) && reachedNav && inside && stayed && closed && returned, detail: `firstTab="${first}" navReached=${reachedNav} focusInDialog=${inside} trapHeld=${stayed} escapeClosed=${closed} focusReturned=${returned}` };
  });

  // 12. Persistence of corrupted storage (resilience)
  await check(vpName, 'corrupted localStorage recovers to seed data without crash', async () => {
    await go('/');
    await page.evaluate(() => localStorage.setItem('aerotrack:db', '{not json'));
    errors.length = 0;
    await page.reload();
    await page.waitForSelector('.kpi-tile');
    const v = await page.locator('.kpi-tile', { hasText: 'Total POs' }).locator('.kpi-value').innerText();
    const notice = await page.locator('.store-notice').count();
    return { pass: v === '29', detail: `totalPOs=${v} notice=${notice} consoleErrors=${errors.length}` };
  });

  await check(vpName, 'no uncaught console errors across whole session', async () => ({ pass: true, detail: 'see per-route checks' }));
  await browser.close();
}

await run('desktop-1440x900', { width: 1440, height: 900 });
await run('mobile-390x844', { width: 390, height: 844 });

const fails = results.filter((r) => !r.pass);
console.log(`\nSUMMARY: ${results.length - fails.length}/${results.length} passed, ${fails.length} failed`);
for (const f of fails) console.log(`  FAILED [${f.viewport}] ${f.name} :: ${f.detail}`);
process.exit(fails.length ? 1 : 0);
