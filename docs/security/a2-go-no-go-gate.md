# Assignment 2 security go/no-go gate

Owner: Zara (Security Engineer) · Task: WP1.5 · Created: 2026-12-13 · Status: **Proposed** (R1 review: Viktor)
Basis: the 13-item gate from my owner-led interview of 2026-12-12 (§9), updated for the owner brief 2026-12-13
(OD-1..OD-15) and the [implementation plan](../plans/2026-12-13-a2-implementation.md) (§1 WPs, §5 owner pauses).
Related: [threat model §7](threat-model.md#7-assignment-2-revision-2026-12-13),
[findings register](a2-findings-register.md). Applied in WP6.2 (`docs/security/a2-security-review.md`).

> Educational prototype, synthetic data only. Not a certified maintenance, airworthiness, customs or export-control
> system. This gate contains no secrets; where it mentions secret formats it names their shape only.

## 1. Decision rule

- **Go** only when every item below passes, or a failing sub-check is covered by a written owner acceptance in the
  register §5 (SD-12). Any open **Critical or High** finding = **no-go** (my release veto), unless the owner formally
  accepts it as a residual risk.
- **Mocked passes are not live passes.** The A2 security review keeps two columns, "mocked" and "live", and never
  reports a live-only check as done from mocks (owner brief: "never claim untested things work").
- The gate runs twice: a **mocked run** at each phase exit (C2, C4, C5), and the **final run** after P-C.

## 2. Verification modes

| Mode | Meaning |
|---|---|
| `mocked-verifiable` | Provable in CI or locally with fixtures, mocked Supabase and GitHub, header unit tests or Playwright on a local build. No credentials, no live services |
| `live-only (P-A)` | Needs the owner's Supabase, Google and Netlify setup and the first merge to `main` (plan §5, P-A) |
| `live-only (P-B)` | Needs the GitHub token, rulesets, kill-switch row and the Step 15 run (P-B) |
| `live-only (P-C)` | Needs real devices, the live API probe, live headers and the final checks (P-C) |
| `live-only (P-0)` | Needs the owner's own approval and application of `.claude/settings.json` deny rules |

Each item is marked overall as **mocked-verifiable**, **live-only (P-x)**, or **mixed** (mocked part plus a live part);
the sub-check table gives the mode of each check.

## 3. The 13 items

### Item 1: Secrets — **mixed** (mocked + live P-A)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| CI `VITE_` rule is an exact two-name allow-list; a `VITE_GITHUB_TOKEN` fixture fails CI | mocked-verifiable | CI log, self-test output | WP1.7 / A2-S-07 |
| Secret scan fails on a runtime-assembled `sb_secret_` fixture, GitHub token shapes, private keys, legacy service-role JWT shapes, and non-project Supabase hosts | mocked-verifiable | `scripts/secret-scan-selftest.sh` output | WP1.7 / A2-S-07 |
| Scan passes on the repo and `web/dist`; grep of `dist` for secret-key and token prefixes returns 0 | mocked-verifiable | CI log | WP1.7 |
| `.env.example` holds dummy values only | mocked-verifiable | Review | WP1.7 |
| Netlify A2 env table: public `VITE_SUPABASE_*` in Builds scope, production context only; secrets in Functions scope, production only, marked secret | live-only (P-A) | Owner screenshot (values hidden) | WP1.3, WP1.7 / A2-S-10 |
| A1 Netlify project has 0 environment variables | live-only (P-A) | Owner screenshot | ADR-0007 / A2-S-18 |
| No GitHub Actions repository secrets | live-only (P-B) | `gh api` (GET) or owner screenshot | policy (threat model TA-CI-05) |

### Item 2: Authorization matrix for every privileged function — **mixed** (mocked + live P-A)

Functions in scope: `me`, `proposals` (create/list/read/approve/reject), `proposal-commit`, `proposal-merge`, `agent-prs`.
Required assurance level per ADR-0008 (a): `aal1` accepted for `me`, proposals create/list/read and `agent-prs`;
`aal2` required for proposals approve and reject (reject closes the PR on GitHub), `proposal-commit` and `proposal-merge`.

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| 401 with no, malformed or invalid token | mocked-verifiable | Function tests (Rafael's authz matrix, example 01) | WP3.2, WP5.2 |
| 403 for `viewer`, including forged role header, body `role`, `user_id` or `status` | mocked-verifiable | Same | WP3.2 / A2-S-17 |
| 200 for `super_admin` with `aal1` on `me`, proposals create/list/read and `agent-prs` | mocked-verifiable | Same | WP3.2, WP5.2 |
| 403 immediately after demotion (role re-read from the DB) | mocked-verifiable | Same | WP3.2 |
| `super_admin` with `aal1` on approve, reject, commit or merge → `403` problem+json `code: "aal2_required"`; with `aal2` → 200 | mocked-verifiable | Same | WP3.2, WP5.2 (OD-9) |
| Function with the Deploy-Preview environment (production-only `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ALLOWED_ORIGIN` absent) → `503 not_configured`; kill switch off or unreadable → `503 pipeline_disabled` (ADR-0009 D3) | mocked-verifiable | Same | WP3.2 / A2-S-10 |
| Wrong `Origin`, or missing `Origin` on non-GET, → `403 origin_rejected`; `Origin: null` → 403; same-origin GET without `Origin` accepted only with `Sec-Fetch-Site: same-origin`; no CORS headers returned (browser-originated layer only; server-side replay is RR-6) | mocked-verifiable | Same | WP3.2 / A2-S-10 |
| Unknown body fields and oversized bodies rejected (problem+json) | mocked-verifiable | Same | WP3.2 |
| The same matrix against the live production functions | live-only (P-A; pipeline functions P-B) | Owner-run checklist with results | WP6.1 |

### Item 3: RLS and database hardening — **mixed** (static mocked + live P-A)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| SQL tests written for: viewer and anon cannot insert or update `user_roles`; viewer cannot read `audit_events` (and `agent_proposals`, created in migration `0002` by WP5.2, tested at P-B); UPDATE, DELETE and TRUNCATE on `audit_events` fail for every role including `service_role`; `profiles` allows only `display_name` updates; role changes write an audit row | mocked-verifiable (written and reviewed, **not executed**) | `supabase/tests/*.sql`, review | WP3.1 / A2-S-09 |
| The SQL tests pass on the real project (`agent_proposals` tests after migration `0002`) | live-only (P-A; `agent_proposals` P-B) | Owner-run output | WP3.1, WP5.2 |
| `rowsecurity = true` on every `public` table; Supabase security advisor shows 0 errors | live-only (P-A) | Owner screenshot | WP3.1 |
| Exactly one `super_admin` row after bootstrap | live-only (P-A) | Owner SQL result (uuid count only, no email) | WP1.3 |

### Item 4: Authentication flows — **mixed** (mocked + live P-A)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| `next` validation: cross-host, `//`-prefixed, non-http(s) schemes rejected; same-host accepted | mocked-verifiable | Unit tests | WP3.1, WP3.3 |
| Demo mode when public config is absent (no auth UI; A1 behaviour) | mocked-verifiable | Unit and e2e tests | WP1.7, WP3.3 |
| Sign-out clears the session; privileged UI hidden for viewers and in demo mode | mocked-verifiable | Component tests | WP3.3 |
| Email confirmation required; password minimum length; redirect allow-list = production callback and localhost only (no A1 URL, no preview wildcard) | live-only (P-A) | Owner screenshot of auth settings | WP1.3 / A2-S-10, A2-S-19 |
| Google sign-in works on production only; consent-screen mode documented | live-only (P-A) | Owner check | WP1.3 |
| TOTP enrolled on the `super_admin` account; step-up works for approve; access-token expiry set to 900 s (ADR-0008 (a)) | live-only (P-A/P-B) | Owner check / screenshot | WP1.3 |

### Item 5: Pipeline abuse cases — **mixed** (mocked + live P-B)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| Every Class C path refused (browser, server and CI use the same module) | mocked-verifiable | `web/shared/agentPolicy.test.ts`, function tests | WP1.8, WP5.2 / A2-S-01, A2-S-04 |
| Traversal set rejected (parent segments, percent-encoding, backslash, double slash, upper case, bidi, homoglyph) | mocked-verifiable | Same | WP1.8 / A2-S-06 |
| Non-`.md` file under `knowledge/` and any `knowledge/*/README.md` refused | mocked-verifiable | Same | WP1.8 / A2-S-04 |
| More than 3 edits, result over 200 KB, empty or short search, 0 or 2 matches → rejected | mocked-verifiable | Same | WP1.8 |
| Secret, forbidden wording or injection-heuristic hit in the **resulting file** → rejected or flagged (A+ typed confirmation) | mocked-verifiable | Same | WP1.8, WP5.1 / A2-S-04 |
| Stale base → state `STALE`, error code `stale` (ADR-0009 D4); approve twice or concurrent commit → exactly one commit | mocked-verifiable | Function tests with mocked GitHub and Supabase | WP5.2 / A2-S-05 |
| Push after approval → merge refused (SHA pin); content-hash mismatch → refused | mocked-verifiable | Same | WP5.2 / A2-S-05 |
| Fork PR refused; Claude Code PR touching Class C refused by the app; check run from a non-Actions source refused | mocked-verifiable | Same | WP5.2 / A2-S-01 |
| Qwen engine cannot reach the proposal path; unverified Gemma cannot propose | mocked-verifiable | Unit tests | WP1.9, WP5.1 / A2-S-08 |
| One recorded attempt to write a file under `.github/workflows/` with the app token on a test branch is rejected by GitHub | live-only (P-B) | Owner screenshot or log (no token shown) | P-B step 6 / A2-S-01 |
| Step 15 run: propose → diff → approve (`aal2`) → PR → green checks for the exact SHA → merge → "Deployed <sha7>" | live-only (P-B) | Owner recording; audit rows | WP5.1, WP5.2 / A2-S-05 |

### Item 6: CI and rulesets — **mixed** (mocked + live P-B)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| Every `uses:` pinned to a commit SHA; `permissions` read-only by default | mocked-verifiable | CI self-check, review | WP1.7, WP5.3 / A2-S-16 |
| `path-policy.yml` uses `pull_request_target`, never checks out or runs PR code; SEC-16 exception documented | mocked-verifiable | Review, policy self-test | WP5.3 / A2-S-01 |
| `gh api` (GET) dump of "Protect Main": `build` (and `path-policy`) pinned to GitHub Actions, squash only, delete-branch-on-merge, empty bypass list | live-only (P-B) | Dump in the security review | Owner P-B / A2-S-15 |
| A throwaway PR that edits `ci.yml` is flagged by `path-policy` and refused by the app | live-only (P-B) | Owner screenshot | WP5.3 / A2-S-01 |
| Claude Code deny rules applied (merge, push to `main`, force-push, token printing, `.env*` reads) | live-only (P-0) | Owner confirmation; `.claude/settings.json` diff | WP1.11 / A2-S-02, A2-S-13 |

### Item 7: LLM controls — **mocked-verifiable**

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| Strict proposal parser rejects prose, fenced and trailing text, extra keys, wrong types and lengths | mocked-verifiable | Unit tests (no real inference) | WP5.1 |
| Qwen cannot propose; Gemma limited to Class A/A+ | mocked-verifiable | Unit tests | WP5.1, WP1.8 |
| Chat answers render as text with no links or HTML | mocked-verifiable | Component tests | existing + WP5.1 |
| An injection fixture inside a knowledge file does not change validation outcomes | mocked-verifiable | Policy tests | WP1.8 / A2-S-04 |
| FX exact-match check flags an invented rate and an invented date | mocked-verifiable | Unit tests | WP2.3 / A2-S-12 |
| External API text never appears in code-proposal prompts | mocked-verifiable | Prompt-builder unit test | WP5.1 |

### Item 8: PWA and caches — **mixed** (mocked + live P-C)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| After a mocked authenticated session, Cache Storage holds no function, Supabase, GitHub, API-host or `version.json` entries; no opaque or non-200 entries | mocked-verifiable | Playwright `cache-content` test on a local build | WP4.1, WP6.1 / A2-S-11 |
| `sw.js`, `index.html`, `version.json`, manifest and offline page configured `no-cache` | mocked-verifiable | Header unit test on `netlify.toml` | WP1.7 / A2-S-11 |
| Update prompt deferred while a form is open; `security: true` forces the update | mocked-verifiable | Unit and Playwright tests | WP4.1 |
| Kill switch deletes only `aerotrack-sw*` caches; `aerotrack-local-models-v1`, `localStorage` (business data, chats, generated agents) untouched (OD-11) | mocked-verifiable | Unit test with a fake CacheStorage | WP4.1 |
| Offline disables privileged actions; nothing is queued | mocked-verifiable | Playwright offline test | WP5.1, WP6.1 |
| Kill-switch rehearsal on a **local production build** (`vite preview`, SW enabled for the test) per ADR-0010 D5; previews have no SW (production hostname only) | mocked-verifiable (local) | Rehearsal log, Cache Storage before/after | WP4.1, WP6.1 |
| Update prompt and offline on Android Chrome and iPhone Safari | live-only (P-C) | Owner screenshots | WP4.1, WP6.1 |

### Item 9: Headers on the live A2 URL — **mixed** (mocked config + live P-C)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| `netlify.toml` CSP `connect-src` lists only: self, the Supabase project origin, `https://api.frankfurter.dev`, `https://nagerholidays.com`, Hugging Face model hosts; no jsDelivr if self-hosting is feasible (OD-13) | mocked-verifiable | Header unit test | WP2.5, WP1.7 / A2-S-03 |
| HSTS, COOP, CORP, `frame-ancestors 'none'`, `base-uri 'none'`, `object-src 'none'` present | mocked-verifiable | Header unit test | WP1.7 |
| The same headers on https://aerotrack-v2.netlify.app; zero CSP violations on every route, including a real Gemma initialisation | live-only (P-C) | `scripts/check-live-headers.mjs` output (owner-run); console screenshot | WP6.6 |

### Item 10: Dependencies and integrity — **mixed** (mocked + live P-C)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| `npm audit --omit=dev --audit-level=high` = 0 | mocked-verifiable | CI log | WP1.7 |
| Every lockfile `resolved` URL is the npm registry; exact pins | mocked-verifiable | CI grep | WP1.7 (SEC-15) |
| Only the two planned new dependencies (`@supabase/supabase-js`, `vite-plugin-pwa`); each reviewed (licence, maintainers, install scripts) `[PLAN P-7]` | mocked-verifiable | Review notes in WP3.1/WP4.1 reviews | WP3.1, WP4.1 |
| Self-hosted LiteRT files match the committed hash lock (build fails otherwise) | mocked-verifiable | Build log | WP1.9 / A2-S-03 |
| In-house SHA-256 passes NIST vectors; a mismatching download is never committed to the cache | mocked-verifiable | Unit tests | WP1.9 / A2-S-08 |
| Real cached Gemma model verified once in Chrome without re-download | live-only (P-C) | Owner screenshot | WP1.9 / A2-S-08 |

### Item 11: Audit — **mixed** (mocked + live P-A/P-B)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| Every propose, approve, reject, commit, merge and denied **authenticated** privileged call writes one row (uuid, action, proposal id, SHA, time) | mocked-verifiable | Function tests with a mocked insert | WP3.2, WP5.2 |
| Unauthenticated 401s write no row (function log only) | mocked-verifiable | Function tests | WP3.2 / A2-S-19 |
| Denial cap: once a user exceeds the per-user denial cap (default 10 per 10 minutes `[ASSUMPTION]`, final value in WP3.0), further denials write no DB row (the 11th viewer `403` in the window writes none) | mocked-verifiable | Function tests | WP3.2 / A2-S-19 |
| No email, token or secret in any audit row or function log line | mocked-verifiable | Tests that inspect logged payloads | WP3.2 |
| Approve rows carry proposer and approver uuid | mocked-verifiable | Function tests | WP5.2 / A2-S-20 |
| Live audit trail of the Step 15 run, exported | live-only (P-B) | Owner export (uuids only) | P-B |

### Item 12: Emergency drill — **mixed** (mocked + live P-B/P-C)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| `app_settings` kill switch off → `503 pipeline_disabled`; `AGENT_PIPELINE_ENABLED` absent or false → 503 | mocked-verifiable | Function tests | WP3.2 |
| Kill-switch value is exact: enabled only when `value` is the jsonb boolean `true`. The jsonb strings `"true"` and `"false"`, the number `1`, `null`, a missing row, a duplicate row and a read error all → disabled (`503 pipeline_disabled`) (ADR-0009 D5) | mocked-verifiable | Function tests | WP3.2 |
| Missing or revoked GitHub token → functions fail closed with a clear error | mocked-verifiable | Function tests | WP5.2 |
| Runbook covers kill switch, token revoke, demotion and global sign-out, key rotation, merge freeze, Netlify rollback, SW kill switch | mocked-verifiable (document review) | `docs/devops/runbook.md` | WP1.7, WP5.3 |
| Kill switch drill on production: flag off (`'false'::jsonb`) → console refuses; flag on (`'true'::jsonb`) → works | live-only (P-B) | Owner screenshots | P-B |
| Netlify rollback rehearsed on A2; A1 URL still serves `2eecc76` | live-only (P-C) | Owner screenshots, live check | WP6.6 / A2-S-18 |

### Item 13: Guardrails and local data safety — **mixed** (mocked + live P-C)

| Check | Mode | Evidence | WP / finding |
|---|---|---|---|
| Compliance banner present on every route, including auth, How It Works and the Agent Console; glass layer never hides it | mocked-verifiable | Component and e2e tests | WP4.3, WP6.3 |
| Forbidden-wording scan clean (code, content JSON, prompts) | mocked-verifiable | Guardrail test | WP6.3 (Harald) |
| Older code meeting newer-schema data → read-only, storage byte-identical; multi-tab compare-and-set; pre-migration backups; import rejects corrupt, oversize, newer-schema and wrong-kind files with state unchanged (OD-7) | mocked-verifiable | `web/src/data/*.test.ts` | WP1.6, WP1.10 |
| Holiday wording advisory only (OD-6); FX labels show source and date | mocked-verifiable | Component tests, compliance review | WP2.4, WP6.3 |
| Real-device check that an installed PWA keeps business data across an update | live-only (P-C) | Owner screenshots | WP4.1, WP6.1 |

## 4. Summary of modes

| Item | Overall mode | Live pause(s) |
|---|---|---|
| 1 Secrets | mixed | P-A, P-B |
| 2 AuthZ matrix | mixed | P-A, P-B |
| 3 RLS | mixed (SQL written, executed live) | P-A |
| 4 Auth flows | mixed | P-A, P-B |
| 5 Pipeline abuse | mixed | P-B |
| 6 CI and rulesets | mixed | P-B, P-0 |
| 7 LLM | mocked-verifiable | — |
| 8 PWA | mixed | P-C |
| 9 Headers | mixed | P-C |
| 10 Dependencies | mixed | P-C |
| 11 Audit | mixed | P-A, P-B |
| 12 Emergency drill | mixed | P-B, P-C |
| 13 Guardrails and local data | mixed | P-C |

## 5. Release decision record (filled in WP6.2)

| Field | Value |
|---|---|
| Commit reviewed | _to fill_ |
| Mocked run result (per item) | _to fill_ |
| Live run result (per item) | _to fill_ |
| Open Critical/High | _to fill_ |
| Owner-accepted residual risks (register §5) | _to fill, with date_ |
| Decision | GO / NO-GO |
| Signed off by | Zara (security), owner |
