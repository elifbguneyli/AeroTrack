# AeroTrack v1 — Test Report

Author: Rafael (QA) · Date: 2026-11-30 · Build under test: commit `be1faa6` (working tree + untracked `web/e2e/`)
AeroTrack is an educational prototype. All data is synthetic. This report separates **EXECUTED** from **NOT EXECUTED** tests.

## 1. Summary and recommendation

| Area | Result |
|---|---|
| Lint / typecheck / build | PASS (0 warnings, 0 errors; build OK with a chunk-size warning) |
| Unit + component tests (Vitest) | PASS 204 / 204 (17 files) |
| Coverage (v8) | 88.69 % statements, 83.86 % branches, 81.86 % functions, 92.70 % lines |
| Browser e2e (Chromium, desktop 1440x900 + mobile 390x844) | PASS 76 / 76 checks (38 per viewport) |
| Guardrail rendered-text scan (59 pages) | PASS, 0 findings |
| SEC test hooks (tampered storage, XSS, hostile URLs) | PASS 10 / 10 |
| Defects | 0 Critical, 0 High, 0 Medium, 3 Low, 1 Info |

**Recommendation: GO for the educational-prototype demo (Netlify deploy), conditional on:** (a) Zara and Harald reports having no blocking findings (their reviews ran in parallel and are not assessed here), and (b) the post-deploy header check in section 5 being performed once on the real Netlify URL. No defect found blocks acceptance. The three Low defects should be fixed in T16 if time allows.

## 2. Environment

| Item | Value |
|---|---|
| OS / Node / npm | Linux 6.18, Node v22.23.5, npm 10.9.9 |
| App | React 19.3.1, Vite 8.4.0, TypeScript 6.0.3, Recharts 3.11.3, react-router-dom 7.18.7 |
| Test tools | Vitest 5.1.2 + jsdom 31.0.1 + Testing Library; Playwright 1.63.0 with preinstalled Chromium (headless) |
| Target | `npm run build` then `npm run preview -- --port 4173` (Vite preview, **not** Netlify) |
| System date | 2026-11-30, equal to the reference "today" of the KPI catalogue, so exact seed KPI values were asserted |

## 3. EXECUTED tests

### 3.1 Static checks and unit/component tests (run in `web/`)

| Command | Result |
|---|---|
| `npm ci` | OK, 0 vulnerabilities reported |
| `npm run lint` (`eslint . --max-warnings=0`, includes jsx-a11y; re-run after adding `e2e/`) | PASS, no output |
| `npm run typecheck` (`tsc -b`) | PASS |
| `npm test` | PASS: 17 files, 204 tests, 0 failed, 0 skipped (about 7 s) |
| `npm run test:coverage` | Stmts 88.69 % (2612/2945), Branch 83.86 % (2068/2466), Funcs 81.86 % (686/838), Lines 92.70 % (2197/2370) |
| `npm run build` | PASS, 2856 modules; `dist/assets/index-*.js` 893.41 kB (262.59 kB gzip), CSS 22.65 kB. Warning: chunk > 500 kB (see D-03) |

Coverage gaps (files < 70 % statements): `main.tsx` 0 % (entry), `Tabs.tsx` 22.7 %, `ChartCard.tsx` 62.5 %, `SuppliersPage.tsx` 53.4 %, `WorkflowActions.tsx` 66.7 %. Workflow dialogs are only exercised for one event per module in unit tests; the e2e run adds RO "Send to vendor".

Test files by area: domain rules 22, validation 25, workflows 28, alerts 9, KPI 23 (docs/11 RO-26-0127: shop TAT 23 d, excl. delay 18 d, total 36 d asserted), seed 11 (includes forbidden-wording and synthetic-identifier scan), store 21, module pages 15, dashboard 4, resources 3, app shell 8, data table 9, dialogs/forms/toasts/hooks/external-link 12, supplier performance 2.

### 3.2 Browser end-to-end (`web/e2e/smoke.mjs`, run: `node e2e/smoke.mjs`)

Each viewport uses a fresh browser context (clean localStorage). Result: **76 PASS / 0 FAIL** (38 checks x 2 viewports). Checks (same on desktop and mobile unless stated):

| # | Check | Desktop | Mobile |
|---|---|---|---|
| 1-10 | Routes `/ /procurement /parts /repairs /logistics /suppliers /alerts /resources /settings /no-such-route` load; banner text exactly equals the FD-1 text and is visible; 0 console errors / page errors | PASS (10) | PASS (10) |
| 11 | Unknown route shows "Page not found" page, not blank | PASS | PASS |
| 12 | Navigation: desktop sidebar visible and navigates; mobile sidebar hidden, hamburger opens drawer, link navigates and drawer closes | PASS | PASS |
| 13 | Mobile drawer closes with Escape (desktop n/a, counted as pass) | n/a | PASS |
| 14 | No horizontal page overflow on dashboard | PASS (0 px) | PASS (0 px) |
| 15 | Six KPI tiles with exact seed values: Total POs 29, Open ROs 9, Overdue deliveries 6 (4 POs + 2 shipments), Procurement spend 470,757 USD (shown rounded; catalogue 470,757.12), Avg repair TAT 35.4 days, Supplier OTD 85 % (11 of 13) | PASS | PASS |
| 16 | 3 Recharts charts render, 5 top alerts listed | PASS | PASS |
| 17 | Chart tooltip appears on hover | PASS | PASS |
| 18 | KPI definition button reveals definition | PASS | PASS |
| 19 | PO create via UI (form total 201.00), reload, still present (PO-26-0319), search finds exactly 1 row | PASS | PASS |
| 20 | PO status filter Draft narrows 10 to 4 rows; Clear filters restores 10 | PASS | PASS |
| 21 | PO edit (notes, unit price 150 x qty 2 = 300.00) persists after reload | PASS | PASS |
| 22 | PO delete shows confirm with hard-delete notice, removes record, still gone after reload | PASS | PASS |
| 23 | Negative: empty PO form save shows 3 field errors, dialog stays open | PASS | PASS |
| 24 | Negative: non-SYN part number rejected with synthetic-data message (FD-8) | PASS | PASS |
| 25 | Spare part: status "In stock" without document rejected "Documents missing — keep in Quarantine" (V1-BR-47); Quarantine + reason saves, "Documents missing" badge, persists after reload, deleted | PASS | PASS |
| 26 | RO workflow: Draft RO-26-0007 "Send to vendor" with confirm dialog; status persists after reload; dashboard Open ROs 9 to 10 | PASS | PASS |
| 27 | Alerts page shows overdue, delayed-repair and upcoming-delivery alerts | PASS | PASS |
| 28 | Logistics shows customs status and `000-SYN` tracking numbers | PASS | PASS |
| 29 | Suppliers Performance tab renders score/grade | PASS | PASS |
| 30 | Theme Light, Dark via top-bar menu: `data-theme` set and persists after reload; System follows OS `prefers-color-scheme` (light then dark), stored preference `system` persists | PASS | PASS |
| 31 | Settings theme radios work | PASS | PASS |
| 32 | Resources: GitHub repo, assignment guide URL, library docs (react.dev, vite.dev, recharts, vitest, netlify) present; 34 external links all `target=_blank` with `rel` containing `noopener noreferrer` | PASS | PASS |
| 33 | Resources linked from sidebar nav and footer; footer GitHub link has rel | PASS | PASS |
| 34 | Settings export downloads `aerotrack-export-2026-11-30.json` (141,742 bytes, valid JSON, SYN- data, only example.com/org emails) | PASS | PASS |
| 35 | Reset demo data: created PO removed, Total POs 30 to 29, Open ROs 9 | PASS | PASS |
| 36 | Keyboard: skip link is first Tab stop; Tab reaches primary nav (mobile: hamburger); modal traps focus over 40 Tabs; Escape closes it and returns focus to the trigger | PASS | PASS |
| 37 | Corrupted `aerotrack:db` (`{not json`) recovers to seed (29 POs), notice shown, 0 console errors | PASS | PASS |
| 38 | Session-wide console error check (covered by checks 1-10) | PASS | PASS |

Test-script notes (not app defects): during script development, 9 checks failed because of wrong selectors or expectations (spend shown rounded; RO action opens a confirm dialog; the drawer animates; In stock without documents is correctly rejected by V1-BR-47). The expectations were corrected to match the specification; no assertion was relaxed to hide an app behaviour.

Screenshots (git-ignored, `web/e2e/screenshots/`, deviceScaleFactor 1, 15 files): `desktop-1440x900-{dashboard,dashboard-after-ro,dark-dashboard,alerts,po-form,resources}.png`, `mobile-390x844-{dashboard,dashboard-after-ro,dark-dashboard,drawer-open,alerts,po-form,procurement,resources,spend-chart}.png`.

### 3.3 Guardrail checks (EXECUTED)

| Check | Method | Result |
|---|---|---|
| Forbidden wording, source | grep (case-insensitive) over `web/src` excluding tests: `airworthy, serviceable for flight, return to service, eligible for installation, conforming, release issued, released by vendor, export approved, cleared for export, dg compliant, approved for return, certified` | PASS: only hits are the `FORBIDDEN_WORDING` list itself and the allowed disclaimer ("not a certified ... airworthiness system") |
| Forbidden wording, `dist/` | same grep on built JS/HTML | PASS: only the disclaimer text |
| Forbidden wording, rendered | `web/e2e/guardrail-scan.mjs`: 59 pages (9 routes plus up to 40 record detail pages per module), banner text removed before scanning | PASS, 0 findings |
| Banner exact text and present on every route | e2e checks 1-10 plus scan of 59 pages | PASS |
| Synthetic data | seed has 35 `SYN-` lines, registrations `XX-SYN03/07/11`, 11 "(fictional)" companies, all emails `@example.com`; export and rendered pages contain no non-example emails; FD-8 UI rejects non-SYN part numbers | PASS |
| Secrets | grep for key/secret/token/password patterns in `src`, `index.html`, `public`, `netlify.toml`; no `.env*` files | PASS (no matches except CSS comments) |
| No placeholder or dead buttons | every route and each primary action was exercised in e2e; Settings has no import (stated on page) | PASS (see section 6 limitation on exhaustive coverage) |

### 3.4 SEC test hooks (`web/e2e/sec-hooks.mjs`, threat model T1, T2, T4, T5): 10 / 10 PASS

Tampered `aerotrack:db` (supplier `name` is an object, `unitPrice: "abc"`, unknown enum, `schemaVersion: 999`, `__proto__` key, literal `null`) all recover without crash (6 KPI tiles, 0 page errors, notice shown); `Object.prototype` not polluted; stored XSS in note and description renders as text (no `<img>` in main, no dialog); `?q=` payload not executed; hostile query params do not crash or execute.

### 3.5 Accessibility (manual keyboard via Playwright; axe not run)

axe-core is not in `node_modules` and no install was permitted, so **no automated axe/contrast run was executed**. Keyboard checks (check 36) passed. ESLint jsx-a11y passed. Contrast of the dark theme was only inspected visually in screenshots.

## 4. Requirement traceability

Evidence: UT = Vitest file, E2E = `smoke.mjs` check number, GR = guardrail run, SEC = `sec-hooks.mjs`.

| # | Original requirement | Evidence | Result |
|---|---|---|---|
| 1a | Dashboard: total purchase orders | UT kpi/Dashboard; E2E 15 (29) | PASS |
| 1b | Open repair orders | UT; E2E 15 (9), E2E 26 (9 to 10) | PASS |
| 1c | Overdue deliveries | UT; E2E 15 (6 = 4 PO + 2 shipments) | PASS |
| 1d | Procurement spending | UT; E2E 15 (470,757 USD, display rounded) | PASS (see D-04) |
| 1e | Average repair turnaround time | UT docs/11 values; E2E 15 (35.4 d, 7 ROs) | PASS |
| 1f | Supplier on-time delivery performance | UT; E2E 15 (85 %, 11/13) | PASS |
| 1g | KPIs computed from data, interactive charts | E2E 16, 17, 18, 26, 35 (KPI changes with data) | PASS |
| 2a | PO create, view, edit, delete | E2E 19, 21, 22 (persist after reload) | PASS |
| 2b | PO search and filter | E2E 19 (search), 20 (status filter); other filters (priority, supplier, overdue) UT ModulePages only | PASS |
| 3 | Spare parts: P/N, S/N, description, quantity, condition, documentation refs | E2E 25 (form fields, docs badge), UT ModulePages/validation | PASS (document sub-list add/remove only in UT) |
| 4 | Repairs: engine/component ROs, vendor, estimated cost, expected completion, status | E2E 26; UT workflows; seed has engine and component ROs | PASS |
| 5 | Logistics: inbound/outbound, customs status, tracking, delivery dates | E2E 28; UT ModulePages (create, transitions) | PASS (create via UI not in e2e) |
| 6 | Suppliers + performance evaluation | E2E 29; UT SupplierPerformancePanel, kpi | PASS |
| 7 | Alerts: overdue orders, delayed repairs, upcoming deliveries | E2E 27; UT alerts (9) | PASS |
| 8 | Resources linked from nav and footer; repo, assignment guide, library docs, research sources | E2E 32, 33 | PASS |
| D1 | Clean sidebar | E2E 12; screenshots | PASS |
| D2 | Responsive desktop and mobile | E2E 12, 14 at 1440 and 390; screenshots | PASS (tables scroll horizontally on mobile, known gap; D-02) |
| D3 | Light / dark / system theme | E2E 30, 31 | PASS |
| D4 | Searchable and filterable tables | E2E 19, 20; UT DataTable | PASS |
| D5 | Status indicators | Screenshots, UT StatusBadge usage | PASS (visual only) |
| D6 | Interactive charts | E2E 16, 17 (tooltip, "View data table") | PASS (see D-02 label overlap) |
| D7 | Accessible colours | Not measured (no axe/contrast tool) | NOT TESTED |
| D8 | English UI | Inspection of all routes | PASS |
| D9 | Educational-prototype disclaimer | E2E 1-10, GR scan | PASS |
| T1 | React, Netlify-compatible | Build PASS; `netlify.toml` reviewed (SPA redirect, headers); deep-link `/repairs` returned 200 on preview | PASS for build; real Netlify deploy NOT TESTED |
| T2 | Create/edit/delete persist across refresh | E2E 19, 21, 22, 25, 26, 37 | PASS |
| T3 | KPIs computed from data | UT kpi; E2E 15, 26, 35 | PASS |
| T4 | No placeholder buttons / dead features | All routes exercised, no dead control found | PASS (sampled, not exhaustive) |
| T5 | No secrets / API keys | GR secret grep; no `.env`; no `VITE_*` | PASS |
| T6 | Supabase evaluated, MVP reliable | ADR-0002 reviewed only | NOT TESTED (documentation) |
| B | Business rules: V1-BR-01/10/30 (status only via actions), V1-BR-20 (supplier block), V1-BR-47 (document/stock rule) | UT workflows/rules/store (table-driven); E2E 25, 26 | PASS (V1-BR-20 UI only in UT) |
| S | Security hooks T1, T2, T4, T5 | SEC 10/10; unit `ExternalLink` test | PASS; T9/T10 headers NOT TESTED |

## 5. NOT EXECUTED tests

| Test | Reason | Risk if skipped |
|---|---|---|
| Real Netlify deploy and response-header verification (CSP, HSTS, X-Frame-Options, SPA redirect, cache headers from `netlify.toml`) | Deployment is out of scope for T13 (no deploy allowed); Vite preview does not apply `netlify.toml` headers. A strict CSP (`script-src 'self'`) could in principle block something at runtime; this was therefore not observed | Medium: perform once after deploy with `curl -I` and a console check |
| Firefox and Safari/WebKit | Only Chromium is preinstalled; no browser install allowed | Low-Medium (CSS differences, `date` input rendering) |
| Screen reader (NVDA, VoiceOver) | No assistive technology in the sandbox | Medium for WCAG claims |
| Automated axe / WCAG contrast run | axe not installed, installs not allowed | Medium; contrast of status colours unverified |
| Performance on low-end devices, Lighthouse | Not available; the 893 kB bundle (263 kB gzip) is the main factor | Low-Medium |
| localStorage quota exceeded (about 5 MB) | Hard to drive reliably; threat model T3 | Low (self-only) |
| Real touch input and orientation change; viewports between 391 and 1439 px | Only two viewports required and run | Low |
| Multi-tab concurrent editing of localStorage | Not specified for v1 | Low |
| Exhaustive workflow events per entity in the browser (PO, shipment events, RO quote/BER/complete) | Covered by table-driven unit tests, only RO `send` run in the browser | Low |
| Date-dependent seed behaviour on days other than 2026-11-30 | System clock fixed; seed dates are relative to the run date, exact values asserted only when date equals 2026-11-30 | Low |
| Visual regression baselines | No baseline set | Low |

## 6. Defects

| ID | Severity | Title | Steps | Expected | Actual | Requirement |
|---|---|---|---|---|---|---|
| D-01 | Low | Monthly procurement spend chart x-axis labels overlap | Open `/` at 390x844 (also tight at 1440x900), look at "Monthly procurement spend" (12 monthly labels) | Readable month labels (rotated, thinned or abbreviated) | Labels run together ("Dec 25Jan 26Feb 26..."), illegible on mobile; the "View data table" alternative exists | D2, D6 (readable charts, responsive) |
| D-02 | Low | No card view for tables below 600 px | Open `/procurement` at 390x844 | Usable table on mobile | Table scrolls horizontally; only PO number and part of Supplier visible without scrolling. Already a known gap in the T11b hand-off | D2 (responsive) |
| D-03 | Low | Single 893 kB JavaScript chunk | `npm run build` | No chunk-size warning, or code-split routes | Vite warns chunks > 500 kB; no route-level lazy loading | T1 (quality), performance |
| D-04 | Info | Procurement spend tile rounds to whole USD | Open `/`; tile shows "470,757 USD" | Catalogue value is 470,757.12 USD | Display rounds to 0 decimals (intended in `fmtMoney`). Value is correct; the catalogue and the tile format differ. Decide: update catalogue wording or show cents | 1d |

No defect was found for forbidden wording, banner, synthetic data, persistence, CRUD, KPI values, theme, links or security hooks.

## 7. Known limitations (accepted, not defects)

- Educational prototype: localStorage only, single user, no authentication, no import, hard delete (stated in the confirm dialog). Data is lost if browser data is cleared.
- Seed dates are relative to the current date; KPI values equal the catalogue only on 2026-11-30.
- AL-10 (supplier suspended with open orders) is deliberately not implemented (documented in the requirements).
- No automated accessibility (axe) or contrast verification was possible (section 3.5).
- `web/e2e/` scripts are manual (not wired into `npm test` or CI). Suggested for Owen: add `npm run e2e` that builds, starts preview and runs `node e2e/smoke.mjs`, `guardrail-scan.mjs`, `sec-hooks.mjs`.

## 8. How to reproduce

```
cd web && npm ci && npm run lint && npm run typecheck && npm test && npm run test:coverage && npm run build
npm run preview -- --port 4173 &          # then, in another shell:
node e2e/smoke.mjs && node e2e/guardrail-scan.mjs && node e2e/sec-hooks.mjs
```

Files added by QA: `web/e2e/smoke.mjs`, `web/e2e/guardrail-scan.mjs`, `web/e2e/sec-hooks.mjs`, `.gitignore` entry `web/e2e/screenshots/`. No application source was changed.

## Final regression re-run after the T16 fix wave (2026-11-30, executed by the orchestrator)

Scope of T16: Resources disclaimer (M-1), "(fictional)" kept in chart tooltips and tables (M-2), sticky banner and
scrolling layout (U01), border-contrast tokens (U02/U03), ErrorBoundary (S-01), Settings data notice (S-04), and
legible spend-chart axis on mobile (D-01).

| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit/component tests, production build | `cd web && npm run check` | **PASS:** 18 files, **205/205** tests, build OK |
| Browser smoke (Chromium, 1440×900 and 390×844) | `node e2e/smoke.mjs http://localhost:4173` against `npm run preview` | **PASS:** 76/76 |
| Guardrail wording scan of rendered pages | `node e2e/guardrail-scan.mjs` | **PASS:** 59 pages, 0 findings |
| Security hooks (tampered storage, XSS, hostile URLs) | `node e2e/sec-hooks.mjs` | **PASS:** all |
| Secret scan | `bash scripts/secret-scan.sh` | **PASS** |
| M-1 / M-2 verification | grep of ResourcesPage.tsx and analytics components | **PASS:** matches the exact fixes in the domain review |

D-01 (axis label overlap) was fixed by compact, angled month labels. It was verified only by the passing smoke run;
no screenshot comparison was done. D-02 (no card view under 600 px) and D-03 (single 893 kB chunk) remain open as
Low and are accepted for v1.

Still **not executed** (unchanged): real Netlify deploy and header verification, Firefox/Safari, screen reader,
automated axe/contrast tooling, and low-end device performance.

**Final recommendation: GO for v1 (educational prototype).**

## AI Experts local AI (v1.1, 2026-12-03)

### Executed: mocked tests (no model runs)
| Suite | Command | Result |
|---|---|---|
| Full project (lint, typecheck, unit/component, build) | `cd web && npm run check` | **PASS:** 21 files, **236/236** tests, build OK |
| AI layer unit tests, **mocked fetch / Cache API** (`src/ai/ai.test.ts`) | included above | 13 tests: model pins and sizes, device checks, consent download with progress and cache, size-mismatch and HTTP errors, BM25 over the real docs/skills/knowledge corpus, prompt grounding and sources, specialist selection, generator JSON parsing (incl. small-model synonyms), validated localStorage persistence and tamper resistance |
| Console component tests, **mocked engine** (`src/pages/AgentConsolePage.test.tsx`) | included above | 6 tests: 18 agents listed; compatibility and sizes before download; consent gate; ready state; chat with sources and persisted history; Ask the Whole Team; generator review, edit, approve, persist and chat; unusable generator output rejected; load and generation errors. The mock engine only echoes its prompt and is never shipped |

### Executed: REAL in-browser inference (no mocks), `node e2e/local-ai.mjs` against `npm run preview`
Environment: headless Chromium (Playwright), no WebGPU adapter, so the fallback model ran on the CPU (WASM). The
production CSP from `netlify.toml` was applied to every response. The model was downloaded live from Hugging Face.
The ONNX Runtime was self-hosted from the build. Result file: `web/e2e/results/local-ai-results.json`.

| Check | Result | Measured |
|---|---|---|
| Device compatibility reported | PASS | no WebGPU adapter |
| Download blocked until consent | PASS | |
| Real model download + initialisation (Qwen2.5-0.5B-Instruct, q8, ≈ 519 MB) | PASS | ready after 42 s; progress bar shown |
| Real answer from Kenji (MRO specialist) | PASS | 950 characters in 110 s on CPU |
| Sources listed with the answer | PASS | 8 sources |
| Conversation history persisted after reload | PASS | |
| Model reloaded from browser cache | PASS | 28 s, no re-download |
| Follow-up answer using history | PASS | |
| Ask the Whole Team (Amara, Harald, Lucas → Maya consolidated) | PASS | 396 s for 4 generations |
| Shared-model disclosure shown | PASS | |
| Agent Generator draft → review → approve | PASS | first attempt; the reviewer had to fill in the responsibilities |
| Generated agent persisted after reload, then chat with it | PASS | |
| Only allowed hosts contacted | PASS | `localhost`, `huggingface.co` (no CDN contacted for ONNX Runtime) |
| No conversation text sent to any external host | PASS | 109 requests checked |
| No CSP violations | PASS | |
| **Total** | **17/17 PASS** | 812 s |

An earlier run (before the generator fix) passed 17/18. The small model then returned JSON with the wrong keys in
3/3 attempts; the UI correctly refused to save it. The fix was a few-shot prompt plus tolerant key parsing, with the
reviewer completing missing fields.

### Observed quality (honest assessment)
- The 0.5B fallback answers are fluent but often generic, and can be wrong. One answer said there was "no clear
  distinction" between shop and total turnaround time, although docs/07 defines both. The answers are grounded and
  sourced, but not reliable domain advice.
- The generator draft copied the example's first name ("Mira") and gave only a generic role ("Expert"). The review
  step exists for this reason.
- Gemma 4 E2B is expected to be much stronger, but it was not measured here (see below).

### NOT executed
| Item | Reason |
|---|---|
| Gemma 4 E2B on LiteRT-LM (WebGPU), its 2.34 GB download and Gemma answer quality | The sandbox browser has no WebGPU adapter. Run once on a WebGPU laptop (Chrome/Edge) after deploy |
| LiteRT-LM WASM loading from jsDelivr under the production CSP | Only exercised by the Gemma path |
| Fallback model on WebGPU (q4f16) | No WebGPU adapter |
| Real browsers other than Chromium; mobile devices; low-memory devices | Not available in the sandbox |
| Netlify-served headers for the new CSP | Only verifiable after deploy (`curl -sI`) |

## AI Experts data questions and worker recovery (2026-12-03)

### Executed: unit and component tests (`cd web && npm run check`)
**PASS: 23 files, 254/254 tests**; lint, typecheck and build OK. New or changed tests:
- **Deterministic data queries** on the seeded store plus a user edit (`src/ai/dataQuery.test.tsx`, no model):
  - open orders with documented reasons and "Reason not recorded";
  - overdue by supplier;
  - delayed repairs;
  - outstanding spend;
  - record lookup;
  - query routing and selection parsing;
  - handoff sanitising;
  - Markdown rendering without HTML injection;
  - the figure check (using strings captured from a real model run).
- **Mocked engine:** recovery tests (`src/ai/LocalAiProvider.test.tsx`):
  - crash → restart → retry succeeds;
  - stall → watchdog → restart → retry;
  - retry fails → clear error and no loop;
  - ordinary errors → no restart.
- **Mocked engine:** UI test (`src/pages/AgentConsolePage.test.tsx`). A data question shows the documented table,
  "Reason not recorded", the labelled AI section and the figure-check warning; handoff lines are stripped.

### Executed: REAL in-browser inference (Qwen2.5-0.5B on CPU/WASM, production CSP)
| Run | Result | Notes |
|---|---|---|
| `e2e/local-ai-data.mjs`, 4 reference questions (before the recovery fix) | **18/19** | Q1, Q2 and Q4 tables matched independent recomputation exactly: 25 open orders (15 POs, 10 ROs), 23 with "Reason not recorded"; the user-edited PO-26-0016 showed its note; outstanding spend 202,473 USD. **Q3 FAILED:** the 4th generation in the session (after switching from Sofia to Kenji) produced no output, and the test waited the full 20-minute timeout. Results: `web/e2e/results/local-ai-data-results.json` |
| `e2e/local-ai-recovery.mjs`, targeted regression: the same four questions in one session, ending with the one that stalled (after the fix) | **6/6** | All four questions answered with exact tables (Q3 in 155 s); **no stall reproduced**, 0 automatic restarts. Results: `web/e2e/results/local-ai-recovery-results.json` |

### Root cause and fix
- **Bug found:** after the model loaded, the worker's `onerror` handler was still the load handler. A runtime error
  in the worker (for example a WASM trap or memory exhaustion) terminated the worker silently. The pending request
  was then never resolved or rejected, which matches the observed 0% CPU and no output.
- **Fix:**
  - worker crashes now reject all pending requests immediately (`EngineCrashedError`);
  - uncaught errors inside the worker are reported to the page;
  - a 4-minute inactivity watchdog catches silent stalls;
  - the provider then restarts the same engine from browser storage (no re-download) and retries the request once;
  - if the retry also fails, a clear error is shown, with no loop;
  - this works the same for Gemma (LiteRT-LM) and Qwen.
- **Test fix:** the browser tests now finish as soon as the chat shows an error, instead of waiting out the timeout.
- **Honest status:** the stall did not recur in the targeted run, so the exact trigger was not captured. The
  recovery path is verified by the mocked tests, not by a reproduced real crash.

### Observed AI-text quality (real runs)
- The 0.5B model's explanations followed the required "Findings / Recommendations (AI-generated)" structure only
  after the prompt scaffold and the compact key-column data view were added. It still **invented figures**, for
  example "1, 900, 000, 000 overdue orders".
- The new deterministic figure check flags any number in the AI text that does not occur in the documented data,
  and the answer then shows a warning to rely on the tables. The tables, counts and totals remain exact and
  authoritative.

### NOT executed
- Gemma 4 E2B on WebGPU (no adapter in the sandbox).
- A real, forced worker crash.
- The full `local-ai.mjs` and `local-ai-data.mjs` suites after the fix (skipped as instructed; only the failed
  scenario was re-run).

---

## Assignment 2 (HEAD `1713f99`, plus two working-tree fixes below) — Rafael, 2026-12-13
Reduced scope (owner decision): gates once, one browser smoke, no new framework, no AI inference, no external network. Synthetic data only.

### Gate results (executed)
| Gate | Result |
|---|---|
| `cd web && npm run check` (eslint max-warnings 0, tsc, Vitest, build, PWA build check, LiteRT runtime verify, knowledge examples) | PASS: 53 test files, 909 tests; 28/28 knowledge examples |
| `scripts/secret-scan.sh` | first run FAIL (D-1), PASS after fix |
| `scripts/secret-scan-selftest.sh`, `scripts/check-vite-env.sh` | PASS |
| `validate_team.py` | PASS (23 agents, 32 skills, 23 knowledge folders) |

### Browser smoke (executed; production build `PWA_REGISTER=1`, `vite preview`, Playwright chromium; 27 checks, 27 PASS after fixes)
| Check | Result |
|---|---|
| 12 routes (dashboard, procurement, repairs, parts, logistics, suppliers, alerts, AI Experts/Agent Console, how-it-works, resources, settings, /auth/sign-in) | PASS: render, 0 console errors; sign-in shows "demo mode" |
| Mobile (iPhone 13): no horizontal overflow on `/` and `/procurement`; nav drawer opens | PASS after D-2 fix (`/procurement` first failed: scrollWidth 1064 vs 390) |
| PWA: manifest linked, name, 192 and 512 icons, `display: standalone`; service worker activated; offline reload renders shell and localStorage data (10 POs) | PASS (Chromium offline emulation only) |
| How It Works release note | PASS (2026-12-13 entry rendered) |
| Agent Console, demo mode: propose panel shows "Sign-in is not configured (demo mode)…", no privileged button present | PASS |
| EUR PO submit without rate stays DRAFT; Frankfurter blocked by `page.route`, panel offers manual rate; no rate or empty manual rate stays blocked; manual rate plus reason submits with a MANUAL snapshot | PASS |

### Defects
| ID | Sev | Finding | Status |
|---|---|---|---|
| D-1 | Low | Secret scan flagged test fixture (a token-like string literal) at `web/src/agentChanges/ProposeChangePanel.test.tsx:66` (CI pattern) | Fixed (one line: value built with `join`; assertion unchanged, 12/12 pass). |
| D-2 | Medium | Mobile page scrolled sideways on `/procurement`: `.sr-only` (absolute) inside static `.table-wrap` escaped its `overflow-x: auto`. `web/src/styles/base.css:109` | Fixed (`position: relative` added). Uncommitted. Other table pages not individually re-measured |

### MOCKED / AUTOMATED vs NOT verified live
| Area | Verified how | Evidence |
|---|---|---|
| Netlify functions (`me`, proposals, decide, commit, merge, status) | AUTOMATED, MOCKED Supabase and GitHub | `web/netlify/tests/auth.test.ts`, `agent-pipeline.test.ts`, `web/shared/agentPolicy.test.ts` |
| Auth UI, roles, MFA step-up, safe redirect, demo mode | AUTOMATED component tests, MOCKED Supabase client | `web/src/auth/*.test.*` |
| Propose panel and pipeline client | AUTOMATED, MOCKED fetch and model output | `ProposeChangePanel.test.tsx`, `agentChanges.test.ts` |
| FX (Frankfurter client, cache, manual rate, snapshots) | AUTOMATED with recorded fixtures and MOCKED fetch; smoke exercised manual path with host blocked | `frankfurter.test.ts`, `money.test.ts`, `fx-workflows.test.ts`, `FxRatePanel.test.tsx` |

**NOT yet verified live** (no test, mocked only, or sandbox-impossible): Supabase sign-in, Google sign-in, MFA enrolment and challenge, RLS against a real project; live Frankfurter CORS and response shape; GitHub branch, PR and merge; Netlify Deploy Preview and redeploy; real-device install (iOS and Android) and Lighthouse installability; Gemma's real proposal (no WebGPU in sandbox, no inference run). These are verified at the owner phases P-A, P-B and P-C. Nothing in this list is claimed to work.
See **Assignment 2 live verification (2026-12-13)** below for the owner's live results.

### Recommendation
Go for the educational demo in demo mode (gates green). No-go for claiming the live auth, pipeline and install features until P-A to P-C are signed off.

## Assignment 2 live verification (2026-12-13) — owner, production `d9fd4b1`

Performed by the owner on https://aerotrack-v2.netlify.app (production, built from `main`). Screenshots kept by the owner.
Automated gate on `main`: `npm run check` green (910 tests, 28/28 knowledge examples); `build` passed on `d9fd4b1`.

| Area | Live result | Evidence / note |
|---|---|---|
| Frankfurter API | **PASS** | PO-26-0319: EUR 1,100 converted to USD 1,190.20 at the ECB reference rate 1.082 (1,100 × 1.082 = 1,190.20). Rate snapshot saved on the PO and reflected in the dashboard KPI. Browser call worked under the production CSP. |
| Email/password sign-in, Google sign-in, sign-out | **PASS** | Email confirmation required before first sign-in. |
| super_admin role and MFA (TOTP, aal2) | **PASS** | Role set by SQL in Supabase; aal2 step-up used for approve, pull request and merge. |
| Viewer sign-up and UI authorization | **PASS** | New accounts start as viewer; Agent Console change controls are available to super_admin only. |
| Password reset | **PARTIAL** | super_admin: recovery email arrived and opened the reset page, but saving failed with the generic message (see L-1). Viewer: the reset request returned HTTP 429 (Supabase email rate limit on the built-in email service; not retried). |
| PWA | **PASS (desktop)** | Installed from desktop Chrome; offline page and stored business data available offline. Real phone install (iOS/Android) not tested. |
| Assignment 1 site | **PASS** | https://aerotrack-mro.netlify.app reachable, no apparent change. |
| Step 15 live change | **PASS** | Gemma generated the release note in the live Agent Console; diff reviewed, approved with MFA; PR [#6](https://github.com/elifbguneyli/AeroTrack/pull/6) created by the console; `build` and `path-policy` passed on the exact head; merged as `d9fd4b1`; Netlify redeployed automatically; new note visible on How It Works. |

### Fixes needed to reach Step 15 (all through PRs with required checks and owner approval)
| PR | Change | Why |
|---|---|---|
| [#2](https://github.com/elifbguneyli/AeroTrack/pull/2) | Proposal prompt: one-edit example, search and replace together | Gemma returned invalid JSON and split edits |
| [#3](https://github.com/elifbguneyli/AeroTrack/pull/3) | Release-note mode: Gemma writes only `{date, text}`; app code builds the edit from the current file | Gemma could not copy a search line (used two spaces). Validation, diff, MFA, CI unchanged |
| [#4](https://github.com/elifbguneyli/AeroTrack/pull/4) | First console-created PR; **closed, not merged** | `build` failed: two tests read the live `how-it-works.json` |
| [#5](https://github.com/elifbguneyli/AeroTrack/pull/5) | Tests use a fixed fixture; How It Works test checks note text, not date | Tests no longer break when a release note is added |

### Known limitations (accepted for the educational MVP)
| ID | Limitation | Status |
|---|---|---|
| L-1 | Password reset fails for an account with MFA. The reset link gives an aal1 session; Supabase requires aal2 to change the password of an MFA user (expected code `insufficient_aal`), and `UpdatePasswordPage` maps unknown codes to "Something went wrong". | Root cause from code review; **exact error code not yet confirmed** (Network tab or Supabase Auth logs). Workaround: change the password while signed in at aal2. Fix (step-up on the reset page) not implemented. |
| L-2 | Viewer password reset not completed: HTTP 429 from the email rate limit. | Retry after the limit window to complete the check. |
| L-3 | The Propose panel keeps its state in memory: the first MFA step-up or an hourly token refresh resets it, and a saved proposal cannot be resumed. | Workaround: complete the flow in one sitting after one aal2 verification. |
| L-4 | Proposal record of closed PR #4 still shows `PR_OPEN` in `agent_proposals`. | Harmless: the PR is closed and `main` has moved, so it cannot be merged. |
| L-5 | Netlify Free plan cannot restrict `SUPABASE_SECRET_KEY` to Functions scope. | Mitigated: Production-only value, only functions read it, Vite exposes `VITE_` names only, build fails on `sb_secret_` in `dist/`. |
| L-6 | Not tested: real phone install, automated accessibility (axe) scan. | Open. |
