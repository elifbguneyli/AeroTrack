# AeroTrack v1 — Threat Model and Security Requirements

Owner: Zara (Security Reviewer) · Task: T8 (design-time) · Date: 2026-11-30 · Status: Proposed
Inputs: [software-architecture.md](../software-architecture.md) §5–§17, [ADR-0001](../decisions/ADR-0001-frontend-stack.md)..[ADR-0004](../decisions/ADR-0004-v1-wave1-conflict-resolutions.md),
[product-requirements.md](../product-requirements.md) (NFR rows "Security", "Privacy"), [workflows-and-business-rules.md](../requirements/workflows-and-business-rules.md),
[v1 plan](../plans/2026-11-30-v1-build.md), [docs/10](../10-mvp-requirements.md) (BR-01, BR-09, NFR-04..07), [docs/08](../08-problems-risks.md) (R9, R10).

> Educational prototype, synthetic data only. Not a certified maintenance, airworthiness, customs or export-control
> system. This document holds no secrets; the patterns in §3 describe secret shapes and are not secrets.

## 1. Scope, assets and trust boundaries

v1 is a static React SPA on Netlify. It has no server, no login, no secrets and no network calls of its own. Data is
kept in `localStorage` (`aerotrack:db`, `aerotrack:db:backup`, `aerotrack:theme`). Because there is no server, the
**attacker model** is limited to: (a) script injected into the origin (XSS, compromised dependency, malicious build),
(b) a hostile page that frames or is opened by AeroTrack, (c) whoever can use the browser profile (who can already
edit storage), and (d) leaks from the public repository or bundle.

| Asset | Why it matters | Sensitivity |
|---|---|---|
| A1 Origin integrity (JS bundle, `index.html`, `theme-init.js`) | Any script on the origin reads and writes all data | High |
| A2 Stored dataset `aerotrack:db` (POs, ROs, parts, shipments, suppliers, audit/activity log, settings) | Demo correctness, KPIs | Low (synthetic) |
| A3 Repository and build pipeline (GitHub, CI, Netlify build) | Supply chain; a public repo exposes anything committed | Medium |
| A4 User's browser session on other sites | Tabnabbing, clickjacking, referrer leaks | Medium |
| A5 Display name ("actor") and any text a user types | Only personal data in v1 | Low |
| A6 Trust in the prototype's outputs | Over-reliance on demo data (docs/08 R10) | Medium (handled by guardrails) |

```mermaid
flowchart LR
  subgraph TB1[TB1 Developer and CI - public GitHub repo]
    dev[Developer] --> repo[(Git repo + package-lock.json)]
    npm[(npm registry)] -->|npm ci| ci[GitHub Actions: lint, test, build, audit, secret scan]
    repo --> ci
  end
  subgraph TB2[TB2 Netlify CDN - static hosting]
    nb[Netlify build: npm ci + vite build] --> cdn[dist/ + netlify.toml headers]
  end
  repo --> nb
  npm --> nb
  subgraph TB3[TB3 User's browser - origin of the app]
    spa[SPA: pages/components] --> dom[domain: validation, rules]
    spa --> store[data: store + repository]
    store <-->|JSON.parse / stringify, untrusted on load| ls[(localStorage)]
    store -->|Blob download| file[aerotrack-demo-export.json]
    user([User: typed text, URL query params]) --> spa
  end
  cdn -->|HTTPS + CSP| spa
  spa -->|target=_blank rel=noopener noreferrer| ext[External sites: library docs, research sources, repo, assignment guide]
  hostile[Hostile page] -.->|framing blocked: frame-ancestors none| spa
```

Trust boundaries crossed: TB1→TB2 (code and dependencies become the shipped bundle), TB2→TB3 (headers and bundle
reach the browser), storage→app (data at rest re-enters as **untrusted input**), user→app (typed text, URL query
params), app→external sites (navigation only; no data sent).

## 2. STRIDE analysis

| # | Area | STRIDE | Threat scenario (plain words) | Mitigation (SEC ref) | Residual |
|---|---|---|---|---|---|
| T1 | localStorage load | T, D | Someone edits `aerotrack:db` in DevTools (or another origin script writes it): invalid JSON, `null`, wrong types (`name: {}` crashes React: "Objects are not valid as a React child"), unknown enum, `amount: "abc"` → NaN KPIs, `schemaVersion: 999` | Parse in try/catch, envelope **and per-record** validation, backup + reseed + toast, error boundary (SEC-04, 06) | Low |
| T2 | localStorage load | T, E | Crafted `__proto__`/`constructor` keys merged into objects (prototype pollution) alter app logic | Pick known keys only, no deep-merge of parsed data (SEC-05) | Low |
| T3 | localStorage write | D | Huge text or many records hit the ~5 MB quota; backup copy of a large corrupt value also fails | Field length limits; every `setItem` (incl. backup) in try/catch (SEC-08, 09) | Low (self-only) |
| T4 | Rendering user text | T, I, E | Stored XSS: a PO note `<img src=x onerror=...>` executes if rendered as HTML; same for search term echoed from `?q=` | React auto-escaping only; ban raw-HTML sinks and eval (SEC-01); CSP `script-src 'self'` as second layer (SEC-13) | Low |
| T5 | URL fields / links | T, E | A user-entered value used as `href` (`javascript:...`, `data:text/html,...`, ` JaVaScRiPt:`) runs script on click | Protocol allow-list http/https/mailto via `new URL()`; v1 renders document refs and tracking numbers as plain text (SEC-02) | Low |
| T6 | External links | S, I | Reverse tabnabbing via `window.opener`; referrer leaks URL query (search terms) to third parties | Single `ExternalLink` component with `rel="noopener noreferrer"`; static https-only list; COOP (SEC-03, 13) | Low |
| T7 | JSON export | I, T | Filename or content influenced by user input; export sent anywhere | Fixed filename, `application/json` Blob, local download only, object URL revoked (SEC-10) | Low |
| T8 | Import | T, E | Import of a crafted file = T1/T2 with an easier delivery path (social engineering "load this dataset") | **No import in v1** (SEC-11); v2 conditions listed there | None in v1 |
| T9 | Headers / CSP | T, I | Missing CSP lets an injection load remote script or exfiltrate via `fetch`; MIME sniffing | Exact header set §4 (SEC-13) | Low |
| T10 | Clickjacking | S, T | Hostile page frames AeroTrack and tricks clicks on "Reset demo data" / Delete | `frame-ancestors 'none'` + `X-Frame-Options: DENY` (SEC-13) | Low |
| T11 | Dependency supply chain | T, E | Compromised or typosquatted npm package (incl. build-time plugin) ships malicious code into the bundle | Lockfile + `npm ci`, exact pins, minimal deps, audit gate, registry check, CI least privilege (SEC-15, 16) | Medium (inherent) |
| T12 | Secrets exposure | I | A key committed to the public repo or put in a `VITE_*` variable (Vite inlines these into the public bundle) | No env vars in v1, `.gitignore`, secret scan of repo and `dist/` (SEC-14) | Low |
| T13 | Dev tooling | I | `vite --host` exposes the dev server (file-serving bugs) to the local network | Localhost only, patched Vite (SEC-17) | Low |
| T14 | Privacy | I | Real personal data in seed or typed by users; third-party requests (fonts, analytics) reveal visitors | Synthetic seed, example.com emails, no network (SEC-12, 18) | Low |
| T15 | Audit / approvals | R, E | Actor is a self-chosen display name; log and data are user-editable; hard delete (ADR-0004 D2); anyone can act as any role, so BR-01 (requester ≠ approver) and BR-09 (Quality-only release) are not enforceable | Accepted for v1 (§6); honest UI labelling (SEC-20) | Accepted |
| T16 | Over-reliance | — | Demo outputs taken as operational/airworthiness truth (docs/08 R10) | Guardrails: banner, neutral wording (aviation-compliance-guardrails) | Low |

## 3. Security requirements (testable)

Owners: **frontend** = Nina (pages/components), **backend** = Diego (client domain/data layer `web/src/domain`,
`web/src/data`), **devops** = Owen. Verifier: QA (Rafael) in T13, Zara in T14. All greps run from repo root.

| ID | Requirement | Owner | Verification |
|---|---|---|---|
| SEC-01 | No raw-HTML or code-evaluation sinks in `web/src`: no `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`, string `setTimeout`; no Markdown/HTML rendering library. ESLint enables `no-eval`, `no-implied-eval`, `no-new-func` and `no-restricted-syntax` on `JSXAttribute[name.name='dangerouslySetInnerHTML']` | frontend | `grep -rnE "dangerouslySetInnerHTML\|innerHTML\|outerHTML\|insertAdjacentHTML\|document\.write\|\beval\(\|new Function\(" web/src` = 0 hits; component test: save PO notes `<img src=x onerror=alert(1)>`, assert text shown literally and no `img` element |
| SEC-02 | Any `href` built from data passes `safeHref(value)` in `web/src/lib`: parse with `new URL(value)` (no base), allow only `https:`, `http:`, `mailto:`, else render plain text. In v1, document references, tracking numbers and AWBs are plain text (not links); supplier email becomes `mailto:` only if it passes email validation | frontend | Unit tests: `javascript:alert(1)`, `  JaVaScRiPt:alert(1)`, `java\tscript:x`, `data:text/html,x`, `vbscript:x`, `//evil.example` → rejected; `https://example.com`, `mailto:a@example.com` → accepted. Grep: every `href={` uses a constant or `safeHref` |
| SEC-03 | All external links go through one `ExternalLink` component: `target="_blank" rel="noopener noreferrer"`, external icon, "opens in new tab" SR text. Resources/footer URLs are static constants and all start with `https://` | frontend | `grep -rn 'target="_blank"' web/src` only in `ExternalLink.tsx`; test renders Resources page + footer, asserts every `a[target=_blank]` rel contains `noopener` and `noreferrer` and href starts `https://` |
| SEC-04 | Storage load treats data as untrusted: `JSON.parse` in try/catch; envelope check (object, integer `schemaVersion`, every collection an array); **per-record type guards** (ids/strings are strings, numbers finite, money ≥ 0, dates ISO-parsable, enums in the BA set); any failure or `schemaVersion > CURRENT` → raw value to `aerotrack:db:backup`, reseed, toast (architecture §6). Never a white screen | backend | Unit tests with fixtures: non-JSON, `null`, `[]`, `"str"`, missing collection, record with `status:"HACKED"`, `amount:"abc"`, `name:{}`, `schemaVersion:999` → store loads seed, toast flag set, no throw |
| SEC-05 | No prototype pollution: records and settings are built by copying known keys; no recursive deep-merge or `Object.assign` of parsed data onto shared objects; id lookups use `Map` or `Array.find`, not `obj[id]` on plain objects | backend | Unit test: load settings `{"__proto__":{"polluted":true}}` and record key `constructor` → `({}).polluted === undefined`; code review |
| SEC-06 | Top-level and route-level `ErrorBoundary` with a generic message and a "Reset demo data" action; no stack traces in production UI | frontend | Component test: child throws → fallback text and reset button visible |
| SEC-07 | Theme value read from `aerotrack:theme` (in `public/theme-init.js` and `lib/theme.ts`) is allow-listed to `light\|dark\|system`, else `system`; set only via `setAttribute('data-theme', ...)` | frontend | Unit test with `"<script>"` and `"x"` → `system` |
| SEC-08 | Input limits in `domain/validation.ts`: single-line text ≤ 200 chars, notes ≤ 2,000, display name ≤ 60, numbers finite, 0 ≤ value ≤ 1e9, matching `maxLength` on inputs | backend + frontend | Validation unit tests at limit and limit+1 |
| SEC-09 | Every `localStorage.setItem` (data, backup, theme) is in try/catch; on failure the mutation rejects, in-memory state is kept, an error toast shows | backend | Unit test mocking `setItem` to throw `QuotaExceededError` for data and for backup |
| SEC-10 | Export: `JSON.stringify(envelope, null, 2)` with a `notice: "Educational prototype - synthetic data"` field; `Blob` type `application/json`; fixed filename `aerotrack-demo-export.json` (optional date suffix from code, never user text); `URL.revokeObjectURL` after click; nothing sent over the network | backend + frontend | Unit test of `export()` output parses and round-trips; component test spies `createObjectURL`/`revokeObjectURL` and checks `download` attribute |
| SEC-11 | **No data import in v1** (no file input, no paste-JSON). If v2 adds it: ≤ 1 MB, JSON only, same validators as SEC-04/05, preview + confirm, replace not merge | frontend | `grep -rnE 'type="file"\|FileReader' web/src` = 0 hits |
| SEC-12 | No network from the app: no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`; no third-party scripts, fonts, analytics, CDNs; no cookies; no service worker | frontend | `grep -rnE "fetch\(\|XMLHttpRequest\|WebSocket\|EventSource\|sendBeacon\|document\.cookie\|serviceWorker" web/src` = 0; DevTools Network on smoke test shows only same-origin requests |
| SEC-13 | `netlify.toml` `[[headers]] for = "/*"` contains exactly the values in §4; `dist/index.html` has no inline `<script>` without `src` | devops | Grep `netlify.toml`; `grep -n "<script>" web/dist/index.html` = 0; after first deploy (by the user) `curl -sI <site>` shows all headers and browser console shows no CSP violations on every route |
| SEC-14 | No secrets: no `.env*` committed (`.gitignore` has `.env*`, `!.env.example`); no `VITE_*` variables in v1 (`import.meta.env` only `MODE`/`DEV`/`PROD`/`BASE_URL`); CI step scans repo and `web/dist` with the pattern list below and fails on a hit | devops | CI log; `grep -rn "VITE_" web/src` = 0; `git ls-files \| grep -E '(^\|/)\.env'` = 0 |
| SEC-15 | Supply chain: `web/package-lock.json` committed; `npm ci` everywhere; exact versions in `package.json` (no `^`/`~`); CI gate `npm audit --omit=dev --audit-level=high` (0 high/critical in production deps); full `npm audit` reported in test report; every lockfile `resolved` URL is `https://registry.npmjs.org/`; new dependency needs architect approval and a Resources row | devops | CI log; `grep -E '"[~^]' web/package.json` = 0; `grep '"resolved"' web/package-lock.json \| grep -v registry.npmjs.org` = 0 |
| SEC-16 | CI least privilege: `permissions: contents: read`; only official `actions/*` pinned to a major tag (commit SHA preferred); no `pull_request_target`; no secrets referenced | devops | Review of `.github/workflows/ci.yml` |
| SEC-17 | Dev server stays on localhost (no `--host`, no `server.host: true`); Vite on a patched release | devops | Review `package.json` scripts and `vite.config.ts` |
| SEC-18 | Synthetic data and privacy: seed emails match `@example\.(com\|org)$`, fictional names, placeholder phones; no real people, companies or hostnames; default actor "Demo User" | backend | Guardrail test iterates seed and asserts the email regex and `SYN-` prefixes |
| SEC-19 | Error and console output contain no dataset dumps; no `console.log` of records in production code | frontend + backend | ESLint `no-console` (warn → error in CI) |
| SEC-20 | Honest labelling: Settings/About states "Data is stored unencrypted in this browser and can be changed by anyone using it; there are no user accounts or approvals in this prototype." No UI wording implies enforced approvals or role checks | frontend | UX/QA review of Settings and order pages |

**Secret-scan pattern list (SEC-14)**, applied with `grep -rnE` over tracked files and `web/dist`, excluding
`node_modules` and this document: `AKIA[0-9A-Z]{16}` · `gh[pousr]_[A-Za-z0-9]{36}` · `github_pat_[A-Za-z0-9_]{22,}` ·
`sk-[A-Za-z0-9_-]{20,}` · `xox[abprs]-[A-Za-z0-9-]{10,}` · `AIza[0-9A-Za-z_-]{35}` · `-----BEGIN [A-Z ]*PRIVATE KEY-----` ·
`eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}` (JWT, incl. Supabase keys) · `[a-z0-9]{20}\.supabase\.co` ·
`(api[_-]?key|secret|token|passw(or)?d)["']?\s*[:=]\s*["'][^"']{8,}` (case-insensitive). gitleaks in CI is an
acceptable replacement.

## 4. CSP and headers — answer to Viktor's open question

**Verdict: the proposal in architecture §13 / ADR-0003 is acceptable for v1** (no High/Medium issue). Strict
`script-src 'self'` with the external `theme-init.js` is the key control and is correct. `style-src 'unsafe-inline'`
is **accepted (Low)**: it only matters if an attacker can inject markup, which SEC-01 prevents. Note that React sets
`style` props through the CSSOM, which CSP does not block, so production may work with `style-src 'self'`;
T14 will test that in preview and tighten if the console shows no violations. Proposed final values, with small
additions (COOP, CORP, `base-uri 'none'`, explicit `frame-src`/`worker-src`, HSTS):

```toml
[[headers]]
  for = "/*"
  [headers.values]
    Content-Security-Policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests"
    X-Content-Type-Options = "nosniff"
    X-Frame-Options = "DENY"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
    Cross-Origin-Opener-Policy = "same-origin"
    Cross-Origin-Resource-Policy = "same-origin"
    Strict-Transport-Security = "max-age=31536000"
[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"
```
Notes: HSTS without `includeSubDomains`/`preload` because the default Netlify subdomain is not ours to commit
`[ASSUMPTION: Netlify may already send HSTS; an explicit value is harmless]`. v2 with Supabase adds only the project
origin to `connect-src`, injected from configuration, never hard-coded. `Trusted Types` is deferred to v2 (test in
report-only mode first).

## 5. Design-time findings

| ID | Severity | Location | Scenario | Recommendation | Status |
|---|---|---|---|---|---|
| F-01 | Medium | architecture §6 "shape check (envelope + arrays present)" | Envelope-only check lets a record with `name: {}` or `amount: "abc"` through: page crash or wrong KPIs | Per-record type guards (SEC-04) + error boundary (SEC-06) | Open |
| F-02 | Medium | architecture §15 "Secret scanning ... follow-up for v2" | Repo is public; a key committed during v1 is exposed immediately | Add the grep-based secret scan to v1 CI (SEC-14) | Open |
| F-03 | Low | architecture §13 headers | No COOP/CORP/HSTS; `base-uri 'self'` looser than needed | Use §4 values (SEC-13) | Open |
| F-04 | Low | architecture §14 CI | Workflow token permissions and action pinning not specified | SEC-16 | Open |
| F-05 | Low | architecture §5 (`remove` = soft delete) vs ADR-0004 D2 (hard delete) | Unclear what the activity log keeps after delete; affects repudiation claims | Align docs; log entry keeps record number and actor on delete | Open |
| F-06 | Low | PRD V1-SP (documentation references), V1-SUP-01 (email) | Free-text values could become links | Plain text except validated `mailto:` (SEC-02) | Open |
| F-07 | Low | architecture §6 backup slot | Writing a large corrupt value to the backup key can itself throw | SEC-09 covers the backup write | Open |

No Critical or High findings at design time. T14 re-verifies all SEC items against the code before sign-off.

## 6. Residual risks accepted for v1 and v2 recommendations

Accepted for v1 (single-user, synthetic, educational): (1) **no authentication** — anyone with the browser can view
and change all data; (2) **data and audit log are user-editable**, actor is a self-chosen name, hard delete per
ADR-0004 D2, so the log is advisory, not evidence (NFR-04 not met); (3) **BR-01 and BR-09 are not enforceable** —
one user acts as every role (docs/08 R9 accepted because no real money or parts are involved); (4) business rules
such as V1-BR-20 (suspended supplier block) and V1-BR-34 (shipment checklist) are data-quality checks that a user can
bypass by editing storage; (5) supply-chain risk is reduced but not removed; (6) data is unencrypted at rest in the
browser profile (acceptable: synthetic only).

v2 recommendations: Supabase Auth (OIDC or hashed passwords, NFR-05); **RLS on every table**, default deny, tested
per role in docs/10 §2; anon key only via environment, never service-role in the client; BR-01 and BR-09 enforced
server-side (policies or RPC), not in the UI; append-only audit table written by trigger, soft delete only (NFR-04,
BR-10); `connect-src` limited to the project origin; secret scanning (gitleaks) and Dependabot; rate limits on auth;
import (if added) per SEC-11; a new threat model revision before any multi-user deployment.
