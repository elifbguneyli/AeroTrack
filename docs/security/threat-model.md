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

---

## 7. Assignment 2 revision (2026-12-13)

Owner: Zara (Security Engineer) · Task: WP1.5 · Date: 2026-12-13 · Status: **Proposed** (R1 review: Viktor)
Inputs: owner brief 2026-12-13 (OD-1..OD-15, filed by WP1.1 as `docs/interviews/2026-12-13-owner-decisions.md`),
the four owner-led interviews of 2026-12-12 (Zara, Viktor, Ines, Mateo; filed by WP1.1 under `docs/interviews/`),
[implementation plan](../plans/2026-12-13-a2-implementation.md) §0–§5, [a2-06 OWASP](../research/a2-06-owasp-security.md),
[a2-02 Supabase](../research/a2-02-supabase-auth-google-oauth.md), [a2-05 GitHub](../research/a2-05-github-rest-api.md),
[security-review.md](../security-review.md) §9 (S-10..S-17), [docs/10](../10-mvp-requirements.md) (NFR-04..07, BR-01, BR-09, BR-10),
[docs/08](../08-problems-risks.md) (R9, R10).
Companion files: [findings register](a2-findings-register.md) (A2-S-01..A2-S-20) and
[go/no-go gate](a2-go-no-go-gate.md) (13 items).

> Educational prototype, synthetic data only. Not a certified maintenance, airworthiness, customs or export-control
> system. This revision holds no secrets, no credential values and no exploit payloads; it stays at design level.
> Sections 1–6 above are the Assignment 1 baseline and are not rewritten; where A2 changes an A1 requirement,
> §7.7 records the amendment.

**Evidence tags used here:** `[DECIDED OD-n]` owner brief 2026-12-13; `[DECIDED D-n]` roadmap decision;
`[PLAN P-n]` Maya's planning decision (owner-authorised plan); `[PROPOSAL]` my recommendation still to be fixed in
an ADR; `[VERIFIED in a2-0x]` official source recorded in our research; `[NEEDS VERIFICATION]`; `[ASSUMPTION]`.
ADR numbers 0008–0014 refer to the ADRs being written in Wave 1 (WP1.2–WP1.4); until they are accepted, the plan
section that defines them is authoritative.

**Stable IDs.** TA-* and A2-S-* IDs are stable: never renumbered or reused; a withdrawn entry stays with status
Retired. ADRs may cite them.

### 7.1 What changed since Assignment 1

| Area | A1 (sections 1–6) | A2 | Source |
|---|---|---|---|
| Server side | None | Netlify Functions for every privileged action; secrets in Functions scope, production context only; fail closed (503) | `[DECIDED OD-9, OD-14]`, ADR-0009 |
| Identity | None (self-chosen display name) | Supabase Auth: email/password with confirmation, Google sign-in; roles `viewer` and `super_admin`; MFA (TOTP, `aal2`) for approve, commit and merge | `[DECIDED OD-8, OD-9]`, ADR-0008 |
| Server data | None | Supabase holds only `profiles`, `user_roles`, `agent_proposals`, `audit_events`, `app_settings`; RLS on every table. `agent_proposals` is created in migration `0002` (WP5.2), the others in `0001` (WP3.1) | `[DECIDED D-3, OD-8]`; `app_settings`: ADR-0008 (e), ADR-0009 D5 |
| Business data | `localStorage`, no import | Still `localStorage` (only copy); new schema v2 (multi-currency); forward-compatibility guard, multi-tab safety, pre-migration backups, validated JSON import | `[DECIDED OD-5, OD-7]`, ADR-0013 |
| Repository write path | None | Agent proposals (Gemma, Class A/A+ only) and Claude Code branches → PR → CI → `super_admin` approval → SHA-pinned merge → Netlify redeploy | `[DECIDED OD-12, OD-15]`, ADR-0012 |
| Network | None from the app (SEC-12) | Frankfurter and Nager.Date from the browser; Supabase; same-origin functions; Hugging Face model download (A1 §9 addendum) | `[DECIDED OD-3]`, ADR-0011 |
| Offline/PWA | No service worker | vite-plugin-pwa service worker, precached shell, `version.json` update channel, kill switch | `[DECIDED OD-10, OD-11]`, ADR-0010 |
| Local AI runtime | LiteRT runtime from jsDelivr, model hash unchecked (S-10, S-12) | Self-hosted LiteRT where feasible; streaming model SHA-256; no forced re-download | `[DECIDED OD-13]`, ADR-0014 |

### 7.2 Assets added in A2

| ID | Asset | Why it matters | Sensitivity |
|---|---|---|---|
| B1 | `super_admin` session (Supabase access and refresh tokens, held in `localStorage` by supabase-js) | Holder can call approve/commit/merge functions | High |
| B2 | Supabase secret key (`sb_secret_…`) | Bypasses RLS on the project `[VERIFIED in a2-02]`. It cannot write `user_roles`, `app_settings` or audit history directly (revokes and triggers, ADR-0008), so the kill switch stays effective. It **can** take over accounts through the Supabase Auth admin API (set password or email, generate sign-in links, delete and re-enrol MFA factors to reach `aal2`) `[INDUSTRY PRACTICE]`: a leaked secret key is a full compromise of the `super_admin` account. Incident order: kill switch off, rotate the key, global sign-out, check the owner account's email and MFA factors, review the Auth log and role-change rows (ADR-0008, owner guide §15.5) | Critical |
| B3 | GitHub fine-grained token (Contents RW, Pull requests RW, Metadata R, Checks R) | Writes branches and merges into `main`, which Netlify then deploys | Critical |
| B4 | Integrity of `main` and of the CI gate (`build` check, rulesets) | Everything merged ships to aerotrack-v2 | High |
| B5 | `user_roles` | One row decides who is `super_admin` | High |
| B6 | `audit_events` | Evidence of who proposed, approved, committed and merged (NFR-04, BR-10) | Medium |
| B7 | Agent-read text: `knowledge/**`, `docs/**`, `.claude/**` | Read as trusted context by Claude Code agents with shell tools, and fed to public retrieval | High |
| B8 | Service-worker caches and the update channel (`sw.js`, `index.html`, `version.json`) | Decide which code every installed client runs | Medium |
| B9 | LiteRT runtime and the cached Gemma model (`aerotrack-local-models-v1`) | Runtime code executes on the authenticated origin; the model produces proposals | High |
| B10 | Local business data (`aerotrack:db`, backups) | Only copy of the user's data; loss is an availability incident even with synthetic data | Medium |
| B11 | External reference data (FX rates, holiday names) and its cache | Feeds stored FX snapshots and AI explanations | Low–Medium |
| B12 | Assignment 1 site (aerotrack-mro.netlify.app) | Graded A1 artefact; must keep serving `2eecc76` | Medium |
| B13 | The owner's own GitHub and shell credentials on the machine where Claude Code runs | Broader than B3; not bound by the app's policy | High |

### 7.3 Attacker and failure model added in A2

1. **Anonymous internet user** calling functions or PostgREST directly with the public URL and publishable key.
2. **Signed-up viewer** (open sign-up, `[DECIDED D-10, OD-8]`) trying to raise their role or reach privileged data.
3. **Stolen or replayed `super_admin` token** (XSS, compromised third-party script, shared device, preview build).
4. **Malicious or careless change author**: a PR (human or Claude Code) that weakens CI, edits security files or
   plants instructions in agent-read text.
5. **Prompt-injected Claude Code session** using the owner's local credentials (B13).
6. **Untrusted model output**: Gemma or Qwen produces wrong, oversized or hostile proposal text (LLM01/05/06).
7. **Compromised or faulty third party**: npm package, CDN, Hugging Face file, Frankfurter or Nager response.
8. **Non-malicious failure with security impact**: an older tab or rolled-back build meeting newer data; a stale
   service worker holding back a security fix; a caching rule storing an authenticated response.

### 7.4 Trust boundaries (A2)

```mermaid
flowchart LR
  subgraph TB3[TB3 Browser on aerotrack-v2 origin]
    spa[SPA + local business data]
    ai[Local AI: Gemma proposals, Qwen chat only]
    sw[Service worker: shell precache only]
    sess[(Supabase session in localStorage)]
  end
  subgraph TB4[TB4 Netlify Functions - production context]
    fn[requireRole, origin check, aal2, kill switch, policy re-validation, audit]
  end
  subgraph TB5[TB5 Supabase project]
    auth[Auth: email, Google, TOTP]
    db[(profiles, user_roles, agent_proposals, audit_events, app_settings - RLS)]
  end
  subgraph TB6[TB6 GitHub]
    br[agent/app-* and agent/cc-* branches]
    ci[Actions: build, path-policy]
    main[(main - ruleset)]
  end
  subgraph TB7[TB7 Owner machine]
    cc[Claude Code agents]
    cred[(owner gh/git credential)]
  end
  ext[Frankfurter, Nager.Date] -->|JSON, validated| spa
  hf[Hugging Face model files] -->|SHA-256 verified| ai
  spa -->|Bearer token, exact Origin| fn
  spa -->|publishable key| auth
  fn -->|secret key| db
  fn -->|fine-grained token, allowlisted calls| br
  br --> ci --> main
  main -->|Netlify build| spa
  cc -->|branches, PRs| br
  cred -.->|must not merge, deny rules| main
  prev[Deploy Preview: demo mode, no secrets] -.->|503, wrong Origin| fn
```

New boundaries crossed: browser → functions (token, body, Origin are untrusted); functions → Supabase and GitHub
(secrets used, responses reduced to derived fields); model → browser validator (output is untrusted data);
repository text → model and → Claude Code (stored text is untrusted data); GitHub → Netlify → every client (merged
code becomes the shipped origin); old client ↔ new data (schema and update skew).

### 7.5 STRIDE by area

Columns: **Controls** cite the deciding source and the WP that builds it; **Finding** links to the
[register](a2-findings-register.md); **Residual** is my rating after the planned controls.

#### 7.5.1 Authentication, roles and RLS (Supabase)

| ID | STRIDE | Threat (plain words) | Controls | Finding | Residual |
|---|---|---|---|---|---|
| TA-AUTH-01 | E | A viewer inserts or updates their own `user_roles` row through PostgREST | No insert/update/delete policy plus revoked table privileges for `anon`/`authenticated`; new users get `viewer` by trigger; role appointed only by owner SQL in the dashboard `[DECIDED D-9]`; SQL self-escalation tests (WP3.1) | — | Low |
| TA-AUTH-02 | E | A viewer edits a role-like column in `profiles` | No role column in `profiles`; column-level grant on `display_name` only (ADR-0008, WP3.1) | — | Low |
| TA-AUTH-03 | S | Open redirect after sign-in via a crafted `next` value, used for phishing or token capture | Same-host, http(s)-only `next`, reject `//`-prefixed values; exact redirect allow-list with production callback and localhost only, no A1 URL, no preview wildcard (ADR-0008 (d), WP3.1, WP3.3) | — | Low |
| TA-AUTH-04 | S, E | A stolen `super_admin` token (XSS, third-party script, shared device) is used to approve and merge | MFA: approve/commit/merge need `aal2` read from a verified token `[DECIDED OD-9]`; CSP `script-src 'self'` once jsDelivr is gone `[DECIDED OD-13]`; visible sign-out, shared-device hint; access-token expiry 900 s (ADR-0008 (a); owner guide §3; verified at P-A). Covers server-side replay of a stolen token (see TA-FN-03). The 900 s expiry bounds only a leaked access token on its own; a captured session (access **and** refresh token) stays valid until sign-out or session revocation | A2-S-03, A2-S-10 | Medium: a captured `aal2` session from the live origin works until global sign-out or revocation; see §7.8 (RR-6) |
| TA-AUTH-05 | S | The owner signs in as `super_admin` on a Deploy Preview built from an unreviewed PR, and that code replays the token | Previews run in demo mode (`VITE_SUPABASE_*` set for the production context only) `[PLAN P-5]`; functions return 503 off production and reject any Origin but the production one `[DECIDED OD-14]`; rule "no `super_admin` sign-in on previews"; Deploy Previews from forked repositories set to **Require approval**, and no fork preview approved before reading the PR (ADR-0008 (c)) | A2-S-10 | Low, conditional (RR-10): a preview page from a PR that hard-codes the public values can phish the owner's password and a TOTP code, which yields a full `aal2` session; `aal2` and 900 s do not stop this. Likelihood low (demo mode makes any sign-in form on a preview abnormal), impact High |
| TA-AUTH-06 | D | Bots create many viewer accounts | Email confirmation `[DECIDED OD-8]`; no audit rows for 401s; rate limit only for authenticated callers (ADR-0009) | A2-S-19 | Low |
| TA-AUTH-07 | R | A demoted admin keeps acting with a still-valid token that carries an old role claim | Functions re-read the role from `user_roles` on every call; demotion is immediate (skill `supabase-auth-rls` rule 5) | — | Low |
| TA-AUTH-08 | I | The Google client secret or the owner's email ends up in the repo or the bundle | Client secret only in the Supabase dashboard; bootstrap SQL email typed only in the dashboard `[DECIDED D-9]`; secret scan | A2-S-07 | Low |

#### 7.5.2 Netlify Functions (privileged API)

| ID | STRIDE | Threat | Controls | Finding | Residual |
|---|---|---|---|---|---|
| TA-FN-01 | E | A function trusts a role, user id, path, status or class sent by the browser | `requireRole` re-derives identity (`getUser`) and role (DB) on the server; strict body schemas reject unknown fields; deny by default (ADR-0009, WP3.2) | — | Low |
| TA-FN-02 | E | Missing secrets or a preview context make a function "skip auth" | Fail closed on absent production-only configuration (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ALLOWED_ORIGIN`) → `503 not_configured`, which is what Deploy Previews get; kill switch off or unreadable → `503 pipeline_disabled` `[DECIDED OD-14]` (ADR-0009 D3 step 2, WP3.2). No runtime context check | A2-S-10 | Low |
| TA-FN-03 | S | Browser-originated token replay from a hostile web page or a preview page | Exact `Origin` allow-list, no CORS headers, Bearer token only (no cookies, so no CSRF) (ADR-0009 D3 step 3). These stop browser-originated calls only; server-side replay of a stolen token is not stopped here: see TA-AUTH-04 / RR-6 | A2-S-10 | Low (browser-originated only) |
| TA-FN-04 | T | Double click, replay or race produces two commits or two merges | Server state machine with conditional updates (`WHERE status = expected`) (ADR-0012, WP5.2) | A2-S-05 | Low |
| TA-FN-05 | I | A function returns raw GitHub or Supabase responses, headers or errors containing secrets | Return derived fields only; problem+json errors; never log `Authorization` (ADR-0009) | — | Low |
| TA-FN-06 | D | Proposal or request spam exhausts the token's rate budget | Per-user rate limit for authenticated callers; ≤ 3 edits, ≤ 200 KB per proposal; kill switch | — | Low |
| TA-FN-07 | T | A stale client (older than a security release) keeps acting | `minClientCommit` in `version.json`; functions refuse privileged actions from older clients. This is a guard against honest stale clients only, because the client reports its own commit; it is not an authorization control | A2-S-11 | Low |
| TA-FN-08 | R | Privileged actions happen without evidence | Every propose/approve/reject/commit/merge and every denied authenticated call writes an audit row (uuid, action, proposal id, SHA, time; no email, token or secret) (ADR-0009, WP3.2) | A2-S-09 | Low |

#### 7.5.3 GitHub write path (agent change pipeline)

| ID | STRIDE | Threat | Controls | Finding | Residual |
|---|---|---|---|---|---|
| TA-GH-01 | T, E | A proposal path escapes its allow-listed folder through non-canonical forms (parent segments, encoding, separators, case, invisible characters) | Canonicalisation and per-class extension lists in one shared policy module used by browser, functions and CI `[DECIDED OD-12, OD-15]` (ADR-0012, WP1.4, WP1.8); GitHub `contents` must be `type: file` | A2-S-06 | Low |
| TA-GH-02 | T, E | A proposal or Claude Code PR edits CI, config, auth, functions, the policy module or agent configuration | Risk classes A/A+/B/C `[DECIDED, owner brief Agent Console section]`; class taken from the PR's real file list (paginated, renames, removals); app refuses to merge Class C; token has no Workflows permission `[VERIFIED in a2-05]` | A2-S-01, A2-S-04 | Low |
| TA-GH-03 | T | Content changes between approval and merge (new push to the branch) | Approval bound to {proposal id, content hash, base SHA}; merge with `sha=` pinned and squash, after re-checking files and checks for that exact SHA (ADR-0012, WP5.2) | A2-S-05 | Low |
| TA-GH-04 | T | A Claude Code branch poses as an approved app proposal | Different prefixes `agent/app-<uuid>` and `agent/cc-<slug>`; DB row ties proposal, branch and head SHA | A2-S-05 | Low |
| TA-GH-05 | T, E | Model output is executed or applied loosely (tolerant JSON parsing, auto-repair) | Strict parser (one object, exact keys, ≤ 3 edits, `risk` enum); the tolerant agent-draft parser is never reused; diff computed by code, rendered as text; failures shown, never repaired (LLM05) (WP5.1) | — | Low |
| TA-GH-06 | E | Stored prompt injection: an approved edit to agent-read Markdown instructs future Claude Code agents or the public retrieval | Class A+ for agent-read text: injection heuristics on the resulting file, whole-file diff, typed confirmation; `knowledge/*/README.md` and non-Markdown files under `knowledge/` are Class C; Claude Code deny rules (owner approval needed) | A2-S-04 | Medium: heuristics cannot catch every phrasing; human review of the whole diff stays the main control |
| TA-GH-07 | E | Gemma (weak at code) or Qwen proposes application code | Gemma limited to Class A/A+; Qwen never proposes `[DECIDED, owner brief]`; Class B only from Claude Code branches `[PLAN P-4]` | — | Low |
| TA-GH-08 | E | A Claude Code session uses the owner's own credential to merge outside the pipeline | `.claude/settings.json` deny rules (merge, push to `main`, force-push, token printing); `bypass_actors` empty; owner approval needed (P-0) | A2-S-02 | Medium until the owner applies the rules; deny rules are pattern-based and are one layer, not a boundary |
| TA-GH-09 | R | "I never approved that" | Audit rows for each step with proposer and approver uuid, content hash and SHA | A2-S-20 | Low (single person holds both roles; accepted residual) |
| TA-GH-10 | I | The token leaks to the browser, the model, Claude Code or logs | Token only in Functions env (production, secret); `github.ts` allow-lists method and path templates with fixed owner/repo; model has no tools or network; owner creates the token in the GitHub UI and pastes it straight into Netlify | A2-S-13 | Low |

#### 7.5.4 CI and repository settings

| ID | STRIDE | Threat | Controls | Finding | Residual |
|---|---|---|---|---|---|
| TA-CI-01 | T | A PR edits its own workflow so the required `build` check passes without testing (PR-event workflows run the PR's version) `[NEEDS VERIFICATION]` | App cannot write `.github/**`; merge function refuses Class C; `path-policy` required check on `pull_request_target` that never checks out PR code (documented SEC-16 exception) (WP5.3); `build` pinned to GitHub Actions as source (owner, P-B) | A2-S-01, A2-S-15 | Low after P-B |
| TA-CI-02 | S | A status from a non-Actions source satisfies the required check | Ruleset source pinning (owner, P-B); merge function accepts check runs from GitHub Actions only | A2-S-15 | Low |
| TA-CI-03 | T | A moved action tag runs different code in CI | Actions pinned to commit SHAs (WP1.7) | A2-S-16 | Low |
| TA-CI-04 | I | The D-8 loosening (two public `VITE_` names, Supabase host) lets a secret key through | Exact two-name allow-list; `sb_secret_` pattern; exact-host rule; negative self-test (WP1.7) | A2-S-07 | Low |
| TA-CI-05 | I | Same-repo PR workflows read repository secrets | CI keeps zero repository secrets (policy) | — | Low |

#### 7.5.5 PWA service worker and caches

| ID | STRIDE | Threat | Controls | Finding | Residual |
|---|---|---|---|---|---|
| TA-SW-01 | I | The SW caches an authenticated or function response, readable later on a shared device | Never cache functions, Supabase, GitHub, Hugging Face, jsDelivr, API hosts, `version.json`, `sw.js`; never store opaque or non-200 responses `[DECIDED OD-4, OD-11]` (ADR-0010, WP4.1) | A2-S-11 | Low |
| TA-SW-02 | T | A security fix is held back by an ignored update prompt | `registerType: 'prompt'` for ordinary releases; forced update when `version.json` says `security: true`; `no-cache` on `sw.js`, `index.html`, `version.json`, manifest, offline page (WP1.7, WP4.1) | A2-S-11 | Low |
| TA-SW-03 | D | Recovery wipes user data: a kill switch or `Clear-Site-Data` deletes business data, chats, generated agents or the 2.34 GB model | Kill switch deletes only caches with the `aerotrack-sw` prefix; never `Clear-Site-Data: "storage"` `[DECIDED OD-11]` (ADR-0010). This corrects my interview §8, where "delete caches" was too broad | A2-S-11 | Low |
| TA-SW-04 | T | A second, unvalidated SW cache for the API hosts is poisoned | One validated application cache; API hosts network-only in the SW `[DECIDED OD-4]` | — | Low |
| TA-SW-05 | E | A queued privileged action replays later from offline | Privileged actions disabled offline; nothing is queued | — | Low |

#### 7.5.6 Local AI runtime (Gemma, Qwen, LiteRT)

| ID | STRIDE | Threat | Controls | Finding | Residual |
|---|---|---|---|---|---|
| TA-AI-01 | T, E | A compromised CDN response for the LiteRT runtime runs on the origin that holds `super_admin` sessions | Self-host under `/litert/` with a committed per-file hash lock checked in the build; remove jsDelivr from the CSP `[DECIDED OD-13]` (ADR-0014, WP1.9, WP1.7). If self-hosting is infeasible: owner-accepted High residual plus `aal2` | A2-S-03 | Low if self-hosted; High if not |
| TA-AI-02 | T | A substituted or corrupted model file of the right size is cached and used for proposals | Streaming SHA-256 before the Cache API commit for new downloads; existing caches marked unverified and verified locally once, no forced re-download; proposals need a verified model `[DECIDED OD-13]` | A2-S-08 | Low |
| TA-AI-03 | T | Indirect prompt injection from repository text, business fields or external API text in prompts | Quoted data with guardrails restated after it; external API text never in code-proposal prompts; model has no tools; output validated server-side | A2-S-04 | Low |
| TA-AI-04 | T | The model invents FX rates or dates and the user trusts them | Numbers come from deterministic data queries; exact-match check for external figures and dates (WP2.3) | A2-S-12 | Low |
| TA-AI-05 | I | D-10 "viewers cannot chat with privileged agents" is bypassed in the browser | Accepted as UI-only (no secret or server power); D-10 enforced server-side for propose/approve/commit/merge | A2-S-17 | Accepted (proposed) |
| TA-AI-06 | D | Large model work hangs the tab or fills storage | User's own device; consent before download, abort, token caps; crash recovery (A1 §9) | — | Low |

#### 7.5.7 External APIs (Frankfurter, Nager.Date)

| ID | STRIDE | Threat | Controls | Finding | Residual |
|---|---|---|---|---|---|
| TA-EXT-01 | T | A hostile or broken response injects absurd rates, huge arrays or display-spoofing text (bidi, zero-width) | Strict parsers: array caps, no duplicates, finite rates within a sanity band, ISO dates not in the future, code regexes, names ≤ 120 characters with control/bidi/zero-width characters stripped, React text only (WP2.1) | — | Low |
| TA-EXT-02 | T | A missing rate is treated as 1:1 and corrupts committed values | Rate policy at the commitment point: cached ≤ 5 days, else manual with reason, else blocked; never 1:1 `[DECIDED OD-5]` (ADR-0011, WP2.2) | — | Low |
| TA-EXT-03 | E | A fallback proxy becomes SSRF or an open proxy | Built only if the live CORS probe fails (WP2.6): fixed host and path, regex-validated parameters, GET only, no redirects, size cap, client headers never forwarded | A2-S-14 | Low (conditional) |
| TA-EXT-04 | I | Requests leak referrer, cookies or user data to the API hosts | `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, only currency/country/date parameters; exact CSP `connect-src` origins (WP2.1, WP2.5) | — | Low |
| TA-EXT-05 | T | A holiday is presented as a confirmed delay reason | Advisory wording ("may"), never a delay reason `[DECIDED OD-6]` (compliance, Harald) | — | Low |

#### 7.5.8 Local business data (schema, tabs, rollback, import)

| ID | STRIDE | Threat | Controls | Finding | Residual |
|---|---|---|---|---|---|
| TA-LD-01 | D | An older tab or a rolled-back build meets newer-schema data, resets to seed and overwrites the real data (Mateo interview §2) | Forward guard: newer schema → read-only with "reload to update", never reset or write; storage events with a newer schema → read-only; compare-and-set before every write `[DECIDED OD-7]` (ADR-0013, WP1.6). Rollback floor = first build containing the guard | — | Low once the guard ships before schema v2 (plan §5 recommendation) |
| TA-LD-02 | D | A failed migration loses records | Versioned pre-migration backup (at most 3), quota errors handled without losing the primary value (WP1.6) | — | Low |
| TA-LD-03 | T, E | A crafted backup file (oversized, wrong kind, newer schema, prototype-pollution keys, hostile strings) is imported | 5,000,000-character cap (ADR-0013), envelope and kind check, same `loadState` validation as SEC-04/SEC-05, newer schema rejected, current state backed up first, atomic replace, confirm step (WP1.6, WP1.10). Replaces A1 SEC-11 "no import" | — | Low |
| TA-LD-04 | D | SW recovery or `Clear-Site-Data` deletes business data, chat history, generated agents or models | Never touched by SW or kill switch `[DECIDED OD-11]` | A2-S-11 | Low |
| TA-LD-05 | T, R | A user edits stored FX snapshots or local audit entries | Accepted: local business data is user-editable by design (ADR-0002, A1 §6); server-side audit covers only privileged pipeline actions | — | Accepted (proposed, SD-12) |

### 7.6 Owner decisions applied to security controls

| Owner decision | Security effect | Where enforced |
|---|---|---|
| OD-4 one validated cache; API hosts not cached by the SW | Removes a second, unvalidated cache (my SD-10) | ADR-0010, ADR-0011, WP2.1, WP4.1 |
| OD-7 data-loss protection before schema v2 | Availability of the only data copy; validated import | ADR-0013, WP1.6, WP1.10 |
| OD-8 email confirmation, RLS, server-side authorization | TA-AUTH-01/02/06, TA-FN-01 | ADR-0008, WP3.1, WP3.2 |
| OD-9 MFA for approve/commit/merge; no credentials in browser, models, repo or previews | TA-AUTH-04, TA-GH-10 (my SD-6) | ADR-0008, WP3.2, WP5.2 |
| OD-11 never cache authenticated responses; recovery keeps user data and models | TA-SW-01, TA-SW-03, TA-LD-04 | ADR-0010, WP4.1 |
| OD-12 address the six Highs | A2-S-01..A2-S-06 have a closing WP and a test each | [register](a2-findings-register.md) |
| OD-13 self-host LiteRT where feasible; model integrity without forced re-download | TA-AI-01/02 (my SD-5, SD-9) | ADR-0014, WP1.9 |
| OD-14 production-only secrets, fail closed, no `super_admin` on previews | TA-AUTH-05, TA-FN-02/03 (my SD-7; the plan goes further: previews in demo mode, P-5) | ADR-0008, ADR-0009, WP3.2 |
| OD-15 one shared policy for browser, server and CI | TA-GH-01/02 cannot drift between layers | ADR-0012, WP1.8 |
| Owner brief, Agent Console section | Classes A/A+/B/C (my SD-1); Gemma A/A+ only; Qwen never proposes; Class C never merged by the app | ADR-0012, WP1.8, WP5.1, WP5.2 |

Still open for the owner (not decided by the brief): SD-2 (PAT on the owner's account versus a GitHub App; the plan
proceeds with the PAT, P-B), SD-4 (Claude Code deny rules: needs the owner's own approval, P-0) and SD-12
(residual-risk acceptance, P-C). See the [register](a2-findings-register.md) §4–§5.

**Correction to my interview §3 environment table:** `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are now
set for the **production context only** (not "all contexts"), so that Deploy Previews run in demo mode `[PLAN P-5]`.
The final table belongs to ADR-0008 and `docs/devops/environments.md` (WP1.3, WP1.7).

### 7.7 Amendments to A1 security requirements

| A1 requirement | A2 amendment | Verified by |
|---|---|---|
| SEC-11 "no import" | **Superseded by ADR-0013**, including SEC-11's own "if v2 adds it" conditions (≤ 1 MB, preview + confirm, replace not merge), which no longer apply. Import is allowed only through the backup API under ADR-0013: 5,000,000-character cap (`MAX_IMPORT_CHARS`), envelope and kind check, newer schema rejected, same `loadState` validation and migrations, safety backup of the current state first, atomic replace, confirm step in the UI (WP1.10) `[DECIDED OD-7]`. The A1 grep check is retired | WP1.6/WP1.10 tests; gate item 13 |
| SEC-12 "no network, no service worker" | Network allowed only to: same-origin functions, the Supabase project origin, `api.frankfurter.dev`, `nagerholidays.com`, Hugging Face model hosts, and, only under RR-8, the pinned jsDelivr LiteRT path; service worker allowed under ADR-0010. No analytics, fonts or other third parties | CSP header test (WP2.5), live header check (gate item 9) |
| SEC-13 CSP | `connect-src` gains exact origins only; jsDelivr removed from `script-src` and `connect-src` if self-hosting is feasible; `no-cache` headers for the update channel | WP1.7, WP2.5, WP4.1 |
| SEC-14 "no `VITE_*`" | Exact two-name allow-list (D-8); secret scan adds `sb_secret_` and an exact-host rule; negative self-test | WP1.7; gate item 1 |
| SEC-16 "no `pull_request_target`" | One documented exception: the `path-policy` workflow, which reads the changed-file list through the API and never checks out or runs PR code; actions pinned to SHAs | WP5.3, WP1.7 |
| SEC-20 honest labelling | Still true for local business data. Privileged pipeline actions are now server-enforced and audited; UI text must not claim that business approvals (BR-01, BR-09) are enforced, because business data stays local | WP-UX, WP6.3 |
| A1 §6 v2 recommendation "BR-01/BR-09 server-side" | Not in A2 scope: business data stays in `localStorage` `[DECIDED D-3]`. BR-01-style separation for the pipeline is impossible with one `super_admin` (A2-S-20) | Register §5 |

### 7.8 Residual risks after the planned controls

Proposed for owner acceptance in the A2 security review (WP6.2): see the [register](a2-findings-register.md) §5. In
short: chat gating is UI-only (A2-S-17); one person holds proposer and approver roles (A2-S-20); local business
data and FX snapshots are user-editable (ADR-0002); A1 is still linked to `main` with two switches off (A2-S-18);
Supabase free-tier pausing `[REPORTED]`; a captured `aal2` session (access and refresh token) works until global sign-out or revocation; 900 s bounds
only a lone access token (TA-AUTH-04, ADR-0008 (a)); preview-hosted phishing of the owner's credentials (RR-10, Low, conditional); injection heuristics are best-effort (TA-GH-06); and, only if LiteRT self-hosting proves infeasible,
the third-party runtime on the authenticated origin (A2-S-03, High, needs formal acceptance).

### 7.9 Claims that still need verification

| Claim | Who verifies | When |
|---|---|---|
| PR-event workflows run the PR's own workflow definition (basis of A2-S-01) | Ines (a2-05 citation) or owner | Before WP5.3 review |
| Merging a PR that changes workflow files needs the Workflows permission | Owner, P-B step 6 (recorded refusal) | P-B |
| `revoke … from service_role` holds on Supabase; the trigger is the reliable layer either way | Owner SQL attempt | P-A |
| How supabase-js exposes a verified `aal` claim to the server | Decided in ADR-0008 (a): `getClaims` on the same token, with an in-house payload decode as fallback; method behaviour still `[NEEDS VERIFICATION]` | Live check at P-A |
| Netlify Functions see Builds-scoped variables; env changes need a redeploy; `COMMIT_REF`/`CONTEXT` available at build | Owen (WP1.7), owner | WP1.7, P-A |
| Default Supabase access-token lifetime | **Resolved** by ADR-0008 (a): expiry set to 900 s (owner guide §3) | Setting verified at P-A |
| Frankfurter CORS from the browser | Owner probe | P-C (WP2.6 if it fails) |
| `Clear-Site-Data: "cache"` leaves `aerotrack-local-models-v1` intact | Mateo, real Chrome | Before relying on it (not planned) |
