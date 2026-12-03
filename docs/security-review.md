# AeroTrack v1 — Final Security Review (T14)

Owner: Zara (Security Reviewer) · Task: T14 · Date: 2026-11-30 · Commit reviewed: `be1faa6` · Status: **Approved for v1 release (no Critical/High)**
Baseline: [threat model](security/threat-model.md) (SEC-01..SEC-20, design findings F-01..F-07).

> Educational prototype, synthetic data only. Not a certified maintenance, airworthiness, customs or export-control
> system. This report contains no secrets; pattern strings quoted below describe secret shapes only.

## 1. Scope

| In scope | Out of scope |
|---|---|
| `web/src/**` (pages, components, domain, data, theme), `web/public/theme-init.js`, `web/index.html` and the built `web/dist/` | Live Netlify site (not deployed yet; headers verifiable only after the user deploys) |
| `netlify.toml`, `.github/workflows/ci.yml`, `scripts/secret-scan.sh`, `web/package.json`, `web/package-lock.json`, `web/eslint.config.js`, `web/vite.config.ts` | v2 backend (Supabase), authentication, RLS — not built |
| Git history of all branches (22 commits) for secrets | Penetration testing of third-party sites linked from Resources |
| `README.md`, `docs/software-architecture.md`, `docs/handoffs/T10`, `T11a`, `T11b` | |

## 2. Method

1. Re-ran every SEC verification from threat model §3 (greps from repo root, file:line evidence).
2. `npm run build`, `npm run lint`, `npx vitest run` (17 files, **204 tests passed**) in `web/`.
3. Ad-hoc adversarial tests (not committed; run from a scratch Vitest config importing `web/src` by absolute path):
   - **Loader (24 cases, all pass):** top-level, record-level and nested `lines[]` `{"__proto__":{"polluted":1}}` and
     `{"constructor":{"prototype":{"polluted":1}}}`; unknown keys; non-JSON, `null`, `[]`, `"s"`, `schemaVersion` 999 and 0,
     missing collection, collection as object → reset + backup; record with `status:"HACKED"`, `shippingCost:"abc"`,
     `notes:{}`, `number:{}`, `lines` as object/string, 5,000-char notes, `1e309` (Infinity), bad `createdAt`, `id:{}`,
     negative line price → record dropped with `RECORDS_DROPPED` notice. After every case `({}).polluted` and
     `Object.prototype.polluted` are `undefined`, and rebuilt records have `Object.prototype` as prototype.
     `setItem` throwing `QuotaExceededError` for data and backup → `createStore` does not throw.
   - **Rendering (pass):** PO and supplier notes set to `<img src=x onerror=...><script>...</script>`, supplier email
     `javascript:alert(1)//@example.com`, and the same payload in `/procurement?q=`; full `App` rendered in jsdom on the
     PO detail, supplier detail, filtered list and dashboard routes → payload shown as literal text, no `img`/`script`
     element, no `javascript:`/`data:`/`vbscript:` href, every `target=_blank` link has `noopener noreferrer`.
4. Secrets: `scripts/secret-scan.sh`, extra patterns (bearer tokens, URL credentials, `?token=`, `npm_`, `glpat-`,
   SendGrid), `.env*`/`.npmrc` search, `git log --all -p` with the SEC-14 pattern list.
5. Dependencies: `npm audit --omit=dev`, full `npm audit`, lockfile `resolved` check, exact-pin check, licence listing.

## 3. Results — SEC-01..SEC-20

| ID | Result | Evidence |
|---|---|---|
| SEC-01 No raw-HTML / eval sinks | **PARTIAL** | `grep -rnE "dangerouslySetInnerHTML\|innerHTML\|outerHTML\|insertAdjacentHTML\|document\.write\|\beval\(\|new Function\(" web/src` = 0 hits; no Markdown/HTML library in deps; built bundle has no `eval(`/`new Function` (the `innerHTML` hits in `dist/assets/index-*.js` are React DOM internals). Ad-hoc XSS render test passes. **Gap:** ESLint `no-eval`, `no-implied-eval`, `no-new-func`, `no-restricted-syntax` (dangerouslySetInnerHTML) are not enabled (`eslint --print-config` shows all undefined); no XSS component test in the suite → S-02 |
| SEC-02 `safeHref` allow-list | PASS | `web/src/domain/safeHref.ts:5-25` (rejects control chars/whitespace, `new URL()` without base, only `https:`/`http:` with host, `mailto:`); `components/safeUrl.ts:2` re-exports it (duplicate consolidated); only consumer of data-derived hrefs is `ExternalLink.tsx:15`. Tests `domain/rules.test.ts:189-192` cover `javascript:`, mixed case, `java\nscript:`, `data:`, `file:`, `vbscript:`, `//evil.example`. Document refs, tracking numbers and supplier emails render as plain text (no `mailto:` link anywhere) |
| SEC-03 External links | PASS | Only `<a target=_blank>` source is `components/ExternalLink.tsx:19-28` (`rel="noopener noreferrer"`, SR text "(opens in new tab)"); all `href=` in pages use static `https://` constants (`ResourcesPage.tsx:11-61`, `AppShell.tsx:11`, `PartsPage.tsx:25`) or `#main` skip link |
| SEC-04 Untrusted load, per-record guards | PASS | `data/persistence.ts:44-106`: try/catch parse, envelope check (lines 52-56), version bounds, migrations in try/catch, per-record `normalizeRecord` + `validateRecord` + id uniqueness (72-84), activity entries validated (86-90), raw value kept as backup. Ad-hoc 24-case test passes. Closes F-01 (loader part) |
| SEC-05 No prototype pollution | PASS | `domain/validation.ts:506-513` `pick()` copies only `KNOWN_KEYS` via `hasOwnProperty` into `Object.create(null)` then spreads; nested `lines`/`documents` rebuilt with `LINE_KEYS`/`DOC_KEYS` (515-538); `ids` is a `Set`. Pollution payloads at three levels verified negative |
| SEC-06 Error boundaries | **FAIL** | No `ErrorBoundary`, `componentDidCatch`, `getDerivedStateFromError` or `errorElement` in `web/src` (`main.tsx:13-19`, `App.tsx:24-37`, `BrowserRouter` + `Routes`, no data router). A render-time exception unmounts the whole tree (blank page) → S-01 |
| SEC-07 Theme allow-list | PASS | `public/theme-init.js:4-9` uses the value only if `light`/`dark`, else media query; `setAttribute('data-theme', …)` only; `theme/theme.ts:6-17` `isThemePreference` allow-list; `storeTheme` in try/catch (19-25) |
| SEC-08 Input limits | **PARTIAL** | Domain limits enforced on create/update and on load: notes 2,000, descriptions 200, refs 60, actor 120, money ≤ 99,999,999.99 (`validation.ts:60,109,157-472`). **Gap:** no `maxLength` attribute on any input (`grep -rn maxLength web/src` = 0) → S-03 (UX only; server-equivalent check exists) |
| SEC-09 `setItem` in try/catch | PASS | `data/store.ts:84-90` (commit throws `StorageError` before state change), backup and re-save best effort (97-109), theme (`theme.ts:20-24`); tests `store.test.ts:95,109`; ad-hoc quota test passes. Closes F-07 |
| SEC-10 Export | PASS | `store.ts:347` `JSON.stringify({ notice: 'Educational prototype - synthetic data', exportedAt, ...state }, null, 2)`; `SettingsPage.tsx:31-42` Blob `application/json`, filename `aerotrack-export-${store.today()}.json` (code-generated date, no user text), `revokeObjectURL` after click, no network |
| SEC-11 No import | PASS | `grep -rnE 'type="file"\|FileReader' web/src` = 0; Settings states "this prototype has no import" (`SettingsPage.tsx:66`) |
| SEC-12 No network | PASS | `grep -rnE "fetch\(\|XMLHttpRequest\|WebSocket\|EventSource\|sendBeacon\|document\.cookie\|serviceWorker" web/src` = 0. Bundle: one `fetch(` = Vite modulepreload polyfill (same-origin assets); `http://localhost` = React Router internal URL base; no third-party fonts/scripts in `dist/index.html` |
| SEC-13 Headers / no inline script | PASS (config) | `netlify.toml:14-29` matches threat model §4 value for value (CSP incl. `script-src 'self'`, `base-uri 'none'`, `frame-ancestors 'none'`, nosniff, DENY, Referrer-Policy, Permissions-Policy, COOP, CORP, HSTS, immutable assets). `dist/index.html:12-13` has only `<script src=…>` tags; no inline script. Live headers **not verifiable until deployed** (residual R-4). Closes F-03 |
| SEC-14 No secrets | PASS | See §5. `.gitignore` has `.env`, `.env.*`, `!.env.example`; no `.env*` on disk or tracked; no `VITE_`/`import.meta.env` in `web/src` or bundle; CI runs `scripts/secret-scan.sh` (`ci.yml:36-38`). Closes F-02 |
| SEC-15 Supply chain | PASS | Lockfile tracked; `npm ci` in CI (`ci.yml:25`); `grep -E '"[~^]' web/package.json` = 0 (all exact pins); 423/423 `resolved` URLs on `https://registry.npmjs.org/`; CI gate `npm audit --omit=dev --audit-level=high` (`ci.yml:30-31`); audit results §6 |
| SEC-16 CI least privilege | PASS | `ci.yml:9-10` `permissions: contents: read`; only `actions/checkout@v4`, `actions/setup-node@v4` (major-tag pins, allowed; SHA preferred → S-07); triggers `push`/`pull_request` only; no secrets referenced. Closes F-04 |
| SEC-17 Dev server local | PASS | `package.json` `"dev": "vite"` (no `--host`); `vite.config.ts` has no `server.host`; Vite 8.4.0 with 0 audit findings |
| SEC-18 Synthetic data / privacy | PASS | `seed.test.ts:79-81` asserts `(fictional)` names, `@example\.(com\|org)$` emails, `SYN-` part numbers; `validation.ts:164-165` rejects non-example emails on entry; default actor `'Demo user'` (`types.ts:346`); only non-example address in `src` is a negative test fixture (`validation.test.ts:23`) |
| SEC-19 No console dumps | **PARTIAL** | `grep -rn "console\." web/src` (non-test) = 0. **Gap:** ESLint `no-console` not enabled, so not enforced in CI → S-02 |
| SEC-20 Honest labelling | **PARTIAL** | `SettingsPage.tsx:61,70-71` say data is synthetic, stored only in this browser, nothing sent to a server; banner `DISCLAIMER_TEXT`. Missing the agreed sentence that data is unencrypted and **can be changed by anyone using the browser, and there are no user accounts or approvals**. "Approve quote" (`workflows.ts:136`) is a single-user workflow step, not presented as a role check → S-04 |

Summary: **14 PASS, 4 PARTIAL, 1 FAIL, 0 N/A** (SEC-13 PASS for configuration; runtime part pending deploy).

### Design-time findings (threat model §5) — status

| ID | Status | Evidence |
|---|---|---|
| F-01 per-record guards + error boundary | Closed (guards) / superseded by **S-01** (boundary) | SEC-04 PASS, SEC-06 FAIL |
| F-02 secret scan in v1 CI | Closed | `ci.yml:36-38`, `scripts/secret-scan.sh` |
| F-03 COOP/CORP/HSTS, `base-uri 'none'` | Closed | `netlify.toml:17-24` |
| F-04 CI permissions and pinning | Closed | `ci.yml:9-10,19-20` |
| F-05 activity log on delete | Closed | `store.ts:282` logs `DELETE` with record number and actor (hard delete per ADR-0004 D2 remains, see R-2) |
| F-06 free text as links | Closed | References, AWBs and emails render as text |
| F-07 backup write can throw | Closed | `store.ts:97-103` |

## 4. Findings (T14)

| ID | Severity | Location | Scenario | Recommendation | Status |
|---|---|---|---|---|---|
| S-01 | Medium | `web/src/main.tsx:13-19`, `web/src/App.tsx:24-37` (SEC-06) | Any render-time exception (a future bug, or a stored value that passes validation but trips a component) unmounts the whole app: blank page, banner gone, and the only way back is clearing storage in DevTools because "Reset demo data" is unreachable | Add a top-level `ErrorBoundary` around `<App/>` and one around the `<Outlet/>` in `AppShell`, with generic text, the disclaimer, and a "Reset demo data" button (writes seed via the store); no stack traces in production; component test where a child throws | Open — owner Nina; does not block v1 |
| S-02 | Low | `web/eslint.config.js:18-28` (SEC-01, SEC-19) | Sinks and console dumps are absent today, but nothing stops a later commit adding `dangerouslySetInnerHTML`, `eval` or `console.log(record)`; the suite has no XSS regression test | Add rules `no-eval`, `no-implied-eval`, `no-new-func`, `no-console: error`, `no-restricted-syntax` on `JSXAttribute[name.name='dangerouslySetInnerHTML']`; add the hostile-notes component test from §2 to `ModulePages.test.tsx` | Open — owner Nina/Owen |
| S-03 | Low | Form fields in `web/src/pages/shared/form.tsx` (SEC-08) | User can type past the limit and only learns on submit; no security impact because validation runs on save and load | Pass the domain limit to `maxLength` on inputs/textareas | Open — owner Nina |
| S-04 | Low | `web/src/pages/SettingsPage.tsx:61,70-71` (SEC-20) | A demo viewer could assume the activity log and approvals are trustworthy or role-checked | Add: "Data is stored unencrypted in this browser and can be changed by anyone using it; there are no user accounts or approvals in this prototype." | Open — owner Nina, wording check Leila |
| S-05 | Low | `.github/workflows/ci.yml:32-33` | The check `! grep -n '<script>'` only matches a bare `<script>`; an inline `<script type="module">…</script>` added later would pass while the CSP blocks it in production (broken app, not an exploit) | Use `! grep -nE '<script(\s[^>]*)?>' dist/index.html \| grep -v 'src='` or parse the HTML | Open — owner Owen |
| S-06 | Low | `scripts/secret-scan.sh:18` | Scan covers the current tree and `dist`, not git history, and excludes `web/package-lock.json`; a secret committed then removed would stay public in history | Keep for v1 (history checked clean in this review); move to gitleaks with full-history scan in v2 | Accepted for v1 |
| S-07 | Info | `.github/workflows/ci.yml:19-20` | A moved major tag of an official action could change CI behaviour (no secrets exposed; read-only token) | Pin `actions/*` to commit SHAs with a comment naming the version (Dependabot can update) | Open (optional) |
| S-08 | Info | `netlify.toml:17` `style-src 'unsafe-inline'` | Only relevant if markup injection exists (none found) | After first deploy, test `style-src 'self'` in a deploy preview; tighten if the console shows no violations on every route | Open — after deploy |
| S-09 | Info | `web/src/pages/ResourcesPage.tsx:61` | Resources links a share URL for the assignment guide; anyone with the public site can open it | Confirm with the user that this link is meant to be public (not a secret; no token pattern) | Open question → user |

No Critical or High findings.

## 5. Secrets and credentials

| Check | Result |
|---|---|
| `./scripts/secret-scan.sh` (tracked files + `web/dist`) | `Secret scan passed`, exit 0 |
| Extra patterns over tracked files + `web/dist`: bearer tokens, `user:pass@` URLs, `?token=`/`?key=`/`?sig=`, `npm_…`, `glpat-`, `SG.…`, PEM headers | 0 real hits (only the pattern definitions in `scripts/secret-scan.sh:12` and `.claude/skills/validate-agent-team/scripts/validate_team.py:33`) |
| `web/package-lock.json` (excluded from the scan script) | Only `sha512` integrity hashes; no tokens, no `_authToken`, all registry URLs public |
| `.env*` / `.npmrc` on disk or tracked | None |
| `VITE_` / `import.meta.env` in `web/src` and bundle | 0 |
| Git history (`git log --all -p`, 22 commits, SEC-14 patterns + `npm_` + `supabase.co`) | 0 hits other than pattern definitions; no added `.env`, `.pem`, `.key`, `id_rsa` or credentials files |
| Hard-coded hostnames | Only public documentation sites, the public project repository and one share link (S-09); no internal or real company hostnames |

## 6. Dependencies

| Audit | Critical | High | Moderate | Low | Info | Total |
|---|---|---|---|---|---|---|
| `npm audit --omit=dev` (48 prod packages) | 0 | 0 | 0 | 0 | 0 | 0 |
| `npm audit` full (423 packages: 48 prod, 375 dev, 29 optional) | 0 | 0 | 0 | 0 | 0 | 0 |

Runtime dependencies (exact pins): `react` 19.3.1 (MIT), `react-dom` 19.3.1 (MIT), `react-router-dom` 7.18.7 (MIT),
`recharts` 3.11.3 (MIT), `lucide-react` 1.84.0 (ISC). Transitive production tree: 34 MIT, 12 ISC, 1 BSD-3-Clause,
1 MIT AND ISC AND BSD-3-Clause — all permissive, no copyleft. Audit results are point-in-time (2026-11-30); the CI gate
re-checks on every push.

## 7. Residual risks accepted for v1

| ID | Risk | Why accepted | v2 control |
|---|---|---|---|
| R-1 | **No authentication**: anyone with the browser or the public URL uses the app; anyone with the browser profile reads all data | Single-user educational demo, synthetic data only (NFR-05 deferred) | Supabase Auth (OIDC or hashed passwords) |
| R-2 | **User-editable localStorage**: data and activity log can be edited in DevTools; actor is a fixed name; hard delete (ADR-0004 D2) — the log is advisory, not evidence (NFR-04 not met) | No real money, parts or records; loader rejects malformed data (SEC-04/05) | Append-only audit table written by trigger; soft delete (NFR-04, BR-10) |
| R-3 | **BR-01 (requester ≠ approver) and BR-09 (Quality-only release of suspect units) not enforceable**: one user acts as every role; client-side rules such as the suspended-supplier block and shipment checklist can be bypassed by editing storage (docs/08 R9) | Nothing operational depends on them; UI does not claim role checks (S-04 strengthens the wording) | RLS default-deny, RBAC per docs/10 §2, BR-01/BR-09 enforced server-side |
| R-4 | **Headers only verifiable after deploy**: `netlify.toml` is correct, but CSP/COOP/HSTS delivery and the absence of CSP violations need `curl -sI <site>` and a console check on every route | Deploy is the user's action (README "Post-deploy checks") | Same check in the release runbook |
| R-5 | Supply-chain risk (compromised npm package) reduced, not removed | Lockfile, exact pins, `npm ci`, audit gate, small dependency set | Dependabot, SHA-pinned actions, provenance checks |
| R-6 | Data unencrypted at rest in the browser profile | Synthetic only | Server storage with access control |

## 8. Release sign-off

**Decision: APPROVED for v1 release (educational demo).** No Critical or High findings; all design-time findings
F-01..F-07 closed or superseded. Conditions and recommendations:
1. After the user deploys, run the README post-deploy header check (R-4) and record the result; a missing CSP or
   `frame-ancestors`/`X-Frame-Options` would be a High finding and pull the sign-off.
2. Fix S-01 (error boundary) before the demo is shown to others; it is the only Medium and the only SEC FAIL.
3. S-02..S-05 in the next small change set; S-06..S-09 optional or post-deploy.

Re-review trigger: any new dependency, any network call, an import feature (SEC-11 v2 conditions), or the v2 backend.

## 9. Re-review: local in-browser AI (2026-12-03)

Owner: Zara · Task: T19 · Scope: uncommitted working tree — `web/src/ai/*`, `web/src/pages/agentConsole/*`,
`web/src/pages/AgentConsolePage.tsx`, `netlify.toml` (CSP), `web/package.json` (+`@litert-lm/core` 0.20.0,
`@huggingface/transformers` 4.3.2), `docs/local-ai-architecture.md`. Trigger: §8 re-review rule (new deps + network calls).

| Check | Evidence | Result |
|---|---|---|
| CSP `script-src` jsDelivr paths | LiteRT injects a classic `<script crossorigin=anonymous>` from `LITERT_WASM_BASE` (`@litertjs/wasm-utils/dist/index.js:6`, `litertEngine.ts:29`); ORT `.mjs` imported in the worker (`transformers.worker.ts:24`) | Needed; scoped to 2 exact-version dirs |
| `'wasm-unsafe-eval'` | Required for `WebAssembly.instantiate*`; does not allow JS `eval` | Needed, minimal |
| `connect-src` HF + `*.hf.co` + 2 paths | `GEMMA_URL` (`models.ts:28`) and Transformers.js `resolve/<rev>` redirect to `*.hf.co` CDNs; `.wasm` fetched from the pinned dirs | Needed; `*.hf.co` is the narrowest wildcard that survives HF's CDN redirects |
| `worker-src 'self'` | Only `new Worker(new URL('./transformers.worker.ts'…))` (`transformersEngine.ts:20`); ORT `numThreads=1`, `proxy=false` (`transformers.worker.ts:25-26`) | Needed, minimal |
| Network sinks in `web/src` | grep `fetch(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|importScripts` → only `download.ts:42` (model GET, `credentials:'omit'`, `mode:'cors'`); worker sends questions only via `postMessage` to the main thread | PASS — no question, history or business data leaves the browser |
| Library fetches | Transformers.js uses default fetch (`same-origin` credentials → none cross-origin); LiteRT receives a stream, its HF cache fetch (`model-cache/hugging_face.js:173`) is not used | PASS |
| `npm audit --omit=dev` / full `npm audit` | `found 0 vulnerabilities` (both) | PASS (point-in-time) |
| Licences / size | `@litert-lm/core` Apache-2.0, 117 MB on disk (4 WASM variants 24–36 MB); `@huggingface/transformers` Apache-2.0, 16 MB; `onnxruntime-web` MIT 141 MB; transitive `onnxruntime-node` MIT (548 MB, `postinstall`), `sharp` Apache-2.0 | Permissive; heavy install tree |
| HTML sinks | grep `dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML|document.write|eval(` → 0 in `web/src`; output rendered as `{m.content}` (`ChatThread.tsx:15`) | PASS |
| Storage parsing / prototype pollution | `localStore.ts:76-131` rebuilds objects field by field, key regex `^[a-z0-9-]{1,60}$`; scratchpad adversarial Vitest (`__proto__`, `constructor`, extra keys, XSS strings) 3/3 pass; `src/ai` tests 13/13 pass | PASS (see S-15) |
| Download integrity / quota | Size enforced in `flush()` (`download.ts:52-55`), failed streams are not cached; quota pre-check `compat.ts:69`; SHA-256 constant `models.ts:30` is never used | Partial (S-12) |
| Browser e2e evidence | `web/e2e/results/local-ai-results.json`: "unexpected error" timeout, "1 requests checked", 403 console error | Not valid evidence (S-14) |

| ID | Sev | Location | Scenario | Recommendation | Status |
|---|---|---|---|---|---|
| S-10 | Medium | `litertEngine.ts:29`, `transformers.worker.ts:24`, `netlify.toml` CSP | Runtime JS/WASM is fetched from jsDelivr at run time with no SRI (dynamic loads cannot carry `integrity`). A CDN or npm-mirror compromise runs code in the app origin: it can read `localStorage` (business data, chats) and send it out via `connect-src` (e.g. authenticated POST to an attacker's huggingface.co repo). npm versions are immutable, so the residual risk is the CDN itself | Self-host from `node_modules` (lockfile `sha512`-verified) and drop jsDelivr from the CSP. ORT costs ~0 extra: Vite already emits `ort-wasm-simd-threaded.asyncify-*.wasm` (27 MB) into `dist/assets`. LiteRT: copy only the variants actually selected (~24–36 MB each). Trade-off: larger deploy; Netlify large-file limits `[NEEDS VERIFICATION]` | Open |
| S-11 | Low | `netlify.toml` CSP | CSP3 ignores the path part of a source after a redirect, so the jsDelivr path pins only hold for the first hop; `https://huggingface.co` / `*.hf.co` are broad egress hosts | Accept (exploitation needs prior script injection, which React prevents); resolved by S-10 for jsDelivr | Accepted |
| S-12 | Low | `models.ts:30`, `download.ts:52` | Only byte length is checked; a substituted file of the same size would be cached. Mitigated by commit-pinned `resolve/<rev>` URLs and TLS | Verify `GEMMA_SHA256` with an incremental hash in the `TransformStream` before `cache.put`, or delete the unused constant | Open |
| S-13 | Low | `LocalAiPanel.tsx:31` | "Delete downloaded files" is shown only in the `ready` state; after an init failure (e.g. GPU memory) 2.34 GB remains with no in-app deletion | Show the delete action whenever `isCached()` is true, including `error`/`idle` | Open |
| S-14 | Low | `web/e2e/results/local-ai-results.json` | The privacy and CSP checks "passed" after the run aborted (1 request seen), so they prove nothing | Fix the device-report wait, re-run; do not cite this file as evidence until it checks a real download | Open (QA) |
| S-15 | Low | `localStore.ts:79,89-92` | Stored custom-agent `id` only needs the `custom-` prefix (no charset/length); `personality`/`communicationStyle`/`workingApproach`/`collaboration` are unbounded and flow into the system prompt and GitHub links | Apply `^custom-[a-z0-9-]{1,40}$` and 300-character caps on read, as `parseGeneratedAgent` does | Open |
| S-16 | Low | `prompts.ts:39-75`, `AgentGenerator.tsx:71-75` | Prompt injection: system prompt mixes repo docs (build-time, trusted), user-editable business fields and model-generated agent text. No tools or network, so impact is misleading answers or guardrail-breaking wording. The model-generated draft is pasted into a `claude --agent meta-agent` command (shell-quoted, `agentPrompts.ts:18`), which carries untrusted text to a tool-using agent | Show the full command before copying and label it "model-generated — review before running"; optionally flag forbidden guardrail phrases (`airworthy`, `return to service`) in model output | Open |
| S-17 | Low | `web/package-lock.json` | `@huggingface/transformers` pulls `onnxruntime-node` (postinstall downloads native binaries) and `sharp` into every `npm ci`, though neither ships to the browser; `onnxruntime-web` is a `-dev` prerelease | Keep exact pins; consider `overrides` or `--ignore-scripts` for unused native packages in CI; watch for a stable ORT release | Open |

Storage note: models stay in the Cache API (`aerotrack-local-models-v1`, 2,340,870,772 B; `transformers-cache`, ~0.5 GB);
`removeDownloaded` deletes both (`LocalAiProvider.tsx:81-89`). Not a security issue but found while reviewing: a second
Gemma load in the same tab calls `loadLiteRtLm()` again, which throws "already loading / loaded"
(`load_litertlm.js:38-40`), so unload-then-restart fails until the page is reloaded (→ QA/Diego).

**Sign-off (T19): APPROVED for the local AI feature — 0 Critical, 0 High.** Conditions: S-10 (Medium) is planned
before the next public demo, or explicitly accepted by the user as R-7 "runtime code from a pinned public CDN";
S-14 is re-run before this section is cited as runtime proof; S-12, S-13, S-15, S-16 and S-17 go into the next small
change set. R-4 still applies: confirm the new CSP on the deployed site with `curl -sI` and a console check on
`/ai-experts`.
