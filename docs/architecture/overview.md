# AeroTrack V2 (Assignment 2): architecture overview

Status: Proposed (WP1.2) · Date: 2026-12-13 · Author: Viktor (Software Architect) · Reviewers (R1): Zara, Mateo, Ines,
Tomasz · Supersedes nothing; extends [`docs/software-architecture.md`](../software-architecture.md) (v1, still valid for
the SPA, data seam, routing, theming and tests).

Evidence tags as in `docs/README.md`. `[DECIDED OD-n]` = owner brief of 2026-12-13
([`docs/interviews/2026-12-13-owner-decisions.md`](../interviews/2026-12-13-owner-decisions.md)); `[DECIDED addendum n]` =
owner decisions addendum of 2026-12-13 (ADR-0013/0014 added to the ADR set; data-loss protection released before the
new schema, merge only after checks and owner approval; previews stay in demo mode; Step 15 demo accepted). Interview inputs:
`docs/interviews/2026-12-12-{software-architect,api-integration-engineer,security-reviewer,pwa-mobile-engineer}.md`.
Plan: [`docs/plans/2026-12-13-a2-implementation.md`](../plans/2026-12-13-a2-implementation.md).

AeroTrack is an **educational prototype** with synthetic data only. It is not a certified maintenance,
airworthiness, customs or export-control system.

## 1. Principles
1. **Extend, do not rebuild** (OD-1). The v1 SPA, all business modules, the data-query layer and the local Gemma 4
   architecture stay; A2 adds auth, functions, external data, PWA and the change pipeline around them.
2. **No paid AI API** (OD-2, ADR-0006). The model never holds a credential and never decides; code validates and a
   human approves.
3. **Business data stays in the browser** (D-3, ADR-0002); Supabase holds only identity, roles, proposals, audit and
   the kill-switch setting.
4. **The server decides** (OD-8, D-10): UI hiding is convenience; every privileged action is authorised in a Netlify
   Function against the database.
5. **Secrets are production-only and server-only; fail closed** (OD-9, OD-14).
6. **Demo mode**: without the public Supabase config the app behaves exactly like Assignment 1 (all Deploy Previews,
   local development, tests). Deploy Previews stay in demo mode, without authentication or privileged operations
   `[DECIDED addendum 3]`.
7. **Boring and lean**: no new dependency beyond `@supabase/supabase-js` and `vite-plugin-pwa` (plan P-7); no
   features beyond the owner brief (§9).

## 2. System context (C4 level 1)
```mermaid
flowchart LR
  subgraph DEV["User's device (trust boundary 1)"]
    U[User: viewer or super_admin<br/>browser or installed PWA]
    subgraph ORIGIN["Origin https://aerotrack-v2.netlify.app"]
      APP[AeroTrack SPA<br/>React + Vite]
      SW[Service worker<br/>shell precache only]
      LS[(localStorage<br/>aerotrack:db, chats, agents,<br/>external-data cache, session)]
      MC[(Cache API<br/>aerotrack-local-models-v1)]
      AI[Local AI<br/>Gemma 4 E2B: chat + Class A/A+ proposals<br/>Qwen 0.5B: chat only]
    end
  end
  subgraph NET["Netlify A2 project (trust boundary 2)"]
    CDN[Static hosting<br/>dist/, /version.json, /litert/]
    FN[Netlify Functions<br/>me, proposals, proposal-commit,<br/>proposal-merge, agent-prs]
  end
  SB[(Supabase<br/>Auth + Postgres with RLS<br/>trust boundary 3)]
  GH[GitHub repo<br/>branches, PRs, Actions CI<br/>trust boundary 4]
  EXT[Frankfurter · Nager.Date<br/>public, no key]
  HF[Hugging Face<br/>model weights]
  A1[aerotrack-mro.netlify.app<br/>A1, locked deploy 2eecc76]

  U --> APP
  APP --- SW
  APP --> LS
  AI --> MC
  APP --> CDN
  APP -->|publishable key: sign-in, session| SB
  APP -->|Bearer JWT, same origin| FN
  FN -->|secret key: verify, role, proposals, audit, kill switch| SB
  FN -->|fine-grained token, no Workflows| GH
  GH -->|merge to main triggers build| NET
  APP -->|GET rates, holidays| EXT
  AI -->|download after consent| HF
  A1 -. separate project, never receives A2 config .- NET
```

## 3. Containers and responsibilities

| Container | Runs / holds | Decided in |
|---|---|---|
| SPA (`web/src`) | Pages, domain rules, KPIs, store; new `config/` (demo-mode switch), `auth/`, `integrations/`, `agentChanges/`, `pwa/`, How It Works | ADR-0001, ADR-0008, ADR-0011, ADR-0012, ADR-0010 |
| Local AI (`web/src/ai`, Arjun) | Gemma 4 E2B (LiteRT-LM, WebGPU) and Qwen fallback; retrieval; deterministic data-queries; number check | ADR-0006, ADR-0014 |
| Shared policy (`web/shared/`) | One path/class/content policy module for browser, functions and CI | ADR-0012 (OD-15) |
| Service worker | Precache of the shell; no routes for functions, Supabase, GitHub, APIs, models | ADR-0010 |
| Netlify Functions (`web/netlify/functions`) | All privileged actions, both secrets, audit writes, GitHub calls | ADR-0009 |
| Supabase | Auth (email/password, Google, TOTP MFA), `profiles`, `user_roles`, `agent_proposals`, `audit_events`, `app_settings` with RLS | ADR-0008 |
| GitHub + Actions | `agent/*` branches, PRs, required `build` check, optional `path-policy` check, squash merge | ADR-0012, ADR-0007 |
| Netlify A2 project | Builds `main`, publishes, writes `/version.json`, Deploy Previews (demo mode, no secrets) | ADR-0007, ADR-0009, `version-json-contract.md` |
| Netlify A1 project | Locked deploy of `2eecc76`; builds stopped; no env vars | ADR-0007 |

## 4. Trust boundaries
Threat IDs (`TA-*`) and the A1 requirement amendments are in [`docs/security/threat-model.md`](../security/threat-model.md)
§7.5 and §7.7; each A2 ADR lists the TA rows it covers in its compliance notes.

| # | Boundary | What crosses it | Controls |
|---|---|---|---|
| 1 | User's device / browser origin | User input, model output, external API data, PR text shown in the console | Strict parsers; React text rendering (no HTML); model output parsed strictly and never executed (LLM05); repository and external text quoted as data (LLM01); strict CSP with exact `connect-src` origins; no secret in the bundle |
| 2 | Browser → Netlify Functions | Bearer access token, proposal JSON, action requests | Fail closed without config; exact Origin on non-GET, `Sec-Fetch-Site: same-origin` fallback for GET/HEAD only; token verified server-side; role re-read; `aal2` (`403 aal2_required`) for approve/commit/merge; schema validation; rate limit incl. a denial cap; audit (ADR-0009; TA-FN-01..08) |
| 3 | Functions/browser → Supabase | Publishable key (browser), secret key (functions only) | RLS on every table, deny by default; no self-role change; append-only audit with revokes + trigger (ADR-0008) |
| 4 | Functions → GitHub → CI → Netlify | Fine-grained token; file contents; merges | Method/path allowlist; Class C never written or merged by the app; token without Workflows; approval bound to {proposal id, content hash, base SHA}; SHA-pinned squash merge; required checks from GitHub Actions (ADR-0012) |
| 5 | Browser → third parties (Frankfurter, Nager, Hugging Face, LiteRT runtime) | Public data, model weights, runtime code | No credentials sent; validated app cache; model SHA-256 verification; LiteRT self-hosted with a hash lock where feasible (ADR-0011, ADR-0014) |

## 5. Data placement

| Data | Location | Owner / authority | Notes |
|---|---|---|---|
| Business records (POs, ROs, parts, shipments, suppliers, activity) | `localStorage` `aerotrack:db` | The user's browser (per device) | Schema v2 adds FX fields (ADR-0011); safety rules ADR-0013 |
| Pre-migration, safety and corruption backups | `localStorage` `aerotrack:db:backup*` | Browser | Two segregated pools of 3 (pre-migration; pre-import/pre-reset) + 1 legacy copy (ADR-0013 D4) |
| Chats, generated agents | `localStorage` `aerotrack:ai-chats`, `aerotrack:custom-agents` | Browser | Never touched by SW or resets (OD-11) |
| External-data cache | `localStorage`, own key | Browser | Validated on read; not part of `DbState` (ADR-0011) |
| FX snapshots | Inside the transaction record | Browser | Authoritative history; never re-converted |
| Model weights | Cache API `aerotrack-local-models-v1` | Browser | Hash-verified (ADR-0014); never deleted by the SW |
| App shell | SW precache `aerotrack-sw*` | Browser | Only cache the kill switch may delete (ADR-0010) |
| Session (access + refresh token) | supabase-js storage in the browser | Supabase Auth | Production builds only; strict CSP is the main XSS defence `[ASSUMPTION]` |
| Users, profiles, roles | Supabase `auth.users`, `profiles`, `user_roles` | Supabase | RLS; role changes audited; `super_admin` set by owner SQL (D-9) |
| Proposals, audit, kill switch | Supabase `agent_proposals` (migration `0002`, WP5.2), `audit_events`, `app_settings` (migration `0001`, WP3.1) | Functions (secret key) | Append-only audit; no email in rows; kill switch on only for jsonb `true` |
| `SUPABASE_SECRET_KEY`, `GITHUB_TOKEN` | Netlify Functions scope, production context | Owner | Never in browser, repo, previews, models or CI (ADR-0009) |
| Google OAuth client secret | Supabase dashboard only | Owner | |
| Deployed commit | `/version.json` (static, `no-cache`) | Netlify build | Contract: `version-json-contract.md` |

Business data is per browser even when a user is signed in; How It Works states this explicitly.

**Rollback floors on aerotrack-v2:** the data floor (first build with the ADR-0013 guard) and the SW floor (first
build that ships `sw.js`, ADR-0010 D5a). Netlify rollbacks must stay at or above both once clients have migrated or
installed the SW; a rollback below the SW floor needs the kill switch first. Owen records both in the runbook.

## 6. Key flows

### 6.1 Sign-in and a privileged call
```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (SPA)
  participant SA as Supabase Auth
  participant F as Netlify Function
  participant DB as Supabase Postgres
  B->>SA: signInWithPassword / signInWithOAuth (Google, PKCE)
  SA-->>B: session (aal1); MFA challenge + verify gives aal2 (ADR-0008)
  B->>F: POST /.netlify/functions/<fn> with Authorization: Bearer
  F->>F: config present? Origin rules (ADR-0009 D3)? (else 503 / 403 origin_rejected)
  F->>SA: verify token (method per ADR-0008)
  F->>DB: read role from user_roles (secret key)
  F->>DB: read app_settings kill switch (pipeline functions)
  F->>DB: insert audit intent
  F-->>B: 2xx derived fields, or problem+json 401/403 (aal2_required + mfa)/409/422/429/503
```
Previews: built without `VITE_SUPABASE_*`, so they run in demo mode; their functions have no secrets and return
`503` (OD-14). Redirect URLs and the no-`super_admin`-on-previews rule: ADR-0008.

### 6.2 External data (rates and holidays)
```mermaid
sequenceDiagram
  autonumber
  participant UI as Form / view
  participant I as integrations/ (client + cache)
  participant C as App cache (localStorage)
  participant X as Frankfurter / Nager
  UI->>I: need rate (EUR→USD, date) or holidays (TR, 2027)
  I->>C: read + re-validate entry
  alt fresh entry
    C-->>I: value + fetchedAt
  else missing or stale
    I->>X: GET (no credentials, no-referrer, no-store, 8 s, 1 retry)
    X-->>I: JSON
    I->>I: strict parse, sanity bands, sanitise names
    I->>C: store parsed value + fetchedAt
  end
  I-->>UI: value + source + retrieval time, or Unavailable
  Note over UI: Commitment of a non-USD transaction writes an FxSnapshot:<br/>rate age ≤ 5 days, else manual rate with reason (flagged), else blocked. Never 1:1.
```

Live use depends on the browser CORS probe (ADR-0011 D1); the service worker has no route for these hosts (ADR-0010
D1); failures show the last validated value with its date, otherwise "Unavailable".

### 6.3 Change proposal → merge → redeploy confirmation
```mermaid
sequenceDiagram
  autonumber
  participant SA as super_admin (browser)
  participant G as Gemma 4 E2B (local)
  participant P as Shared policy (browser)
  participant F as Functions
  participant GH as GitHub + Actions
  participant N as Netlify A2
  SA->>G: request a small change (Class A / A+ target)
  G-->>SA: proposal JSON {summary, rationale, risk, edits ≤ 3}
  SA->>P: strict parse, canonical paths, class, exact-once search, scans, diff
  SA->>F: proposals (create) – server re-validates at base SHA, stores content hash
  SA->>F: proposals (approve, aal2) – bound to {id, content hash, base SHA}
  SA->>F: proposal-commit (aal2) – branch agent/app-<uuid>, serial writes, PR
  GH->>GH: CI build (+ path-policy) on the exact head SHA; Deploy Preview (demo mode)
  SA->>F: proposal-merge (aal2) – class from real PR files, checks green from Actions, merge sha= pinned, squash
  GH->>N: main updated → build → publish, writes /version.json {commit}
  SA->>N: poll /version.json (no-cache) until commit = merged SHA → "Deployed <sha7>"
```
Claude Code branches (`agent/cc-<slug>`) enter at the PR step through `agent-prs` and the same merge checks; Class C
changes are refused by the app and merged only by the owner on GitHub. Details, state machine and STALE handling:
ADR-0012; deployment identifier: [`version-json-contract.md`](version-json-contract.md).

## 7. Change risk classes (summary; authoritative definition in ADR-0012, Arjun)

| Class | Scope (examples) | Proposed by | Merged by |
|---|---|---|---|
| A: content | Allowed `docs/**/*.md`, `web/src/content/*.json` (e.g. How It Works, Step 15 demo), restricted design tokens | Gemma (≤ 3 edits) or Claude Code | `super_admin` in the app |
| A+: agent-read text | `knowledge/<agent>/*.md` (not README indexes or examples), selected docs folders | Gemma or Claude Code; injection-heuristic scan, whole-file diff, typed confirmation | `super_admin` in the app |
| B: application code | `web/src/{pages,components,domain,lib,hooks,data}/**` excluding auth, config, ai, tests | **Claude Code branches only** | `super_admin` in the app after CI and preview review |
| C: security-sensitive | CI, `netlify.toml`, packages, scripts, functions, Supabase SQL, auth/config/ai code, shared policy, public/SW files, build config, existing tests, `.claude/**`, `CLAUDE.md`, decisions, security, devops, research, architecture, interviews | Claude Code only | **Owner by hand on GitHub**; the app refuses |

Qwen never proposes. Agents cannot change their own restrictions, auth rules, CI gates or privileged functions,
because all of those are Class C (owner brief, Agent Console section).

## 8. Assignment 1 / Assignment 2 separation
- Two Netlify projects (D-12, ADR-0007 Amendment A): `aerotrack-mro` serves the locked `2eecc76` deploy with builds
  stopped and no env vars `[REPORTED]`; `aerotrack-v2` builds `main` with Deploy Previews.
- Different origins, so `localStorage`, service workers and caches never mix; an A2 SW cannot control the A1 URL
  `[VERIFIED]` (same-origin model).
- Supabase and Google redirect URLs list only the A2 production origin and localhost (ADR-0008); A1 receives no
  credentials.
- Residual risk A2-S-18: the A1 project is still linked to `main`; the two switches compensate. Re-check before every
  A2 release (Owen, WP6.6).
- Git: work on the A2 working branch, PRs into `main`, owner merges; `release/assignment-1` and tag
  `v1.0-assignment-1` are protected `[VERIFIED]` (ADR-0007).

## 9. Traceability: owner decisions → ADRs

| OD | Decision (short) | Where it is decided |
|---|---|---|
| OD-1 | Preserve the app, business modules, data-queries and Gemma 4 | This overview §1; ADR-0006; ADR-0013 (records preserved); ADR-0014 |
| OD-2 | No paid AI API | ADR-0006; this overview §1 |
| OD-3 | Browser-direct APIs after CORS check; proxy only if needed | ADR-0011 D1 |
| OD-4 | One validated app cache; not in the SW | ADR-0011 D3; ADR-0010 D1 |
| OD-5 | Multi-currency, FX snapshots, never 1:1 | ADR-0011 D4, D5, D8 |
| OD-6 | Holidays are risks, never delay reasons | ADR-0011 D6 |
| OD-7 | Data-loss protection before the new schema; backup/restore | ADR-0013 (implemented in WP1.6; release order per addendum 2) |
| OD-8 | Supabase auth, Google, roles, confirmation, RLS, server-side authz | ADR-0008; ADR-0009 D3 |
| OD-9 | MFA for approve/commit/merge; credentials never exposed | ADR-0008 (MFA); ADR-0009 D2, D3 |
| OD-10 | Installable mobile PWA, offline data, icons, safe areas, controlled updates | ADR-0010; ADR-0013 (offline data safety) |
| OD-11 | Never cache authenticated/privileged/credentials; recovery keeps data and models | ADR-0010 D1, D5; ADR-0013 D6 |
| OD-12 | Address Zara's six Highs | ADR-0012 (A2-S-01, -04, -05, -06), ADR-0014 (A2-S-03), Quinn's settings proposal WP1.11 + owner P-0 (A2-S-02); register `docs/security/a2-findings-register.md` |
| OD-13 | Self-host LiteRT where feasible; verify model integrity without forced re-download | ADR-0014 |
| OD-14 | Production-only secrets; fail closed; no `super_admin` on previews | ADR-0009 D2, D3; ADR-0008 (previews, redirects) |
| OD-15 | One shared agent-change policy for browser, server and CI | ADR-0012; ADR-0009 D1 |
| Agent Console section | Propose, diff, approve, PR, checks, merge, deploy confirmation; Gemma only; classes | ADR-0012; `version-json-contract.md`; this overview §6.3, §7 |
| Addendum 1 | ADR-0013 and ADR-0014 join the Q-5 set | §13 below |
| Addendum 3 | Previews in demo mode, no auth or privileged operations | ADR-0009 D2, D3; ADR-0008 |
| Addendum 5 | Step 15 demo: Gemma adds a release note to `web/src/content/how-it-works.json` from the live console, full chain shown | ADR-0012 (Class A content JSON); §6.3; plan §4 |

Gap-analysis requirements: R2 → ADR-0011; R10 → ADR-0008; R11 → ADR-0010, ADR-0013; R12 → ADR-0012; R13 →
`version-json-contract.md`; R14 → ADR-0009; R15 → How It Works (WP4.2).

## 10. Interview disagreements resolved (in favour of the owner brief)

| # | Disagreement | Resolution | Basis |
|---|---|---|---|
| 1 | Mateo (original example 02, a2-03 §3): SW stale-while-revalidate for the API hosts vs Ines/Zara/Viktor: network-only | **Network-only in the SW**; app cache only | OD-4; ADR-0010 D1, ADR-0011 D3 |
| 2 | Zara §3: `VITE_SUPABASE_*` in all contexts vs plan P-5: production only | **Production context only**; previews = demo mode | OD-14, addendum 3; ADR-0009 D2 (ADR-0008 confirms) |
| 3 | Viktor decision 11: preview redirect wildcard for sign-in testing vs Zara SD-7 | **No preview redirect URLs** (previews have no auth config anyway) | OD-14; ADR-0008 |
| 4 | Viktor decision 12: pinned diff library vs port of Arjun's tested line-diff | **Port the tested line-diff**; no new dependency | Plan P-7 |
| 5 | Viktor's narrow allowlist vs Zara's A/A+/B/C classes | **Zara's classes**, Gemma limited to A/A+ | Owner brief Agent Console section; ADR-0012 |
| 6 | Viktor: `web/shared/agentPolicy.ts` vs plain ESM + `.d.ts` | **Plain ESM + `.d.ts`** importable by browser, functions and Node CI | Plan P-6; ADR-0012 |
| 7 | Viktor: `web/src/externalData/` vs Ines: `web/src/integrations/` | **`web/src/integrations/`** | Plan WP2.1 |
| 8 | Viktor: rate-limit all callers via audit rows vs Zara: authenticated only, no DB writes for 401 | **Authenticated only**; 401 to logs | ADR-0009 D6, D7 |
| 9 | Mateo decision 4: opt-in AI runtime cache | **Deferred** (lean) | Plan WP1.2 brief; ADR-0010 D7 |
| 10 | Zara §8 "delete caches" in the kill switch vs Mateo: prefix-only | **Prefix-only** (`aerotrack-sw`); models and storage never deleted | OD-11; ADR-0010 D5 |
| 11 | Viktor decision 13 (A1: try CLI/API branch change or unlink) | Not adopted in A2 scope; two switches + periodic check remain (A2-S-18 compensated) | OD and D-12 do not require it; owner may revisit |

## 11. Deferred (explicitly not in A2 scope)
- Configurable base currency (FR-X-05); zero-decimal currencies; realised FX gain/loss; customs valuation.
- Working-day KPIs or holiday-adjusted OTD/TAT.
- Opt-in AI runtime cache; background sync; push notifications.
- Business data in Supabase or multi-user shared data (ADR-0002 stays valid for business data).
- GitHub App or machine-user identity for GitHub-enforced second review (SD-2 option b/c); the PAT stays (D-7).
- A paid or server-side AI adapter (would need a new ADR, a secret and Zara's review; ADR-0006).
- Same-schema concurrent edits across tabs (compare-and-set checks `schemaVersion` only; deferred fix is a raw-value
  compare, no schema field, ADR-0013 D3); a UI to restore versioned backups; orphan-backup pruning.

## 12. Open verification items
`[NEEDS VERIFICATION]`, owned as listed; none blocks Phase 1 design.

| Item | Owner / when |
|---|---|
| Netlify `COMMIT_REF` and `CONTEXT` available to the build (safe fallback defined) | Owen WP1.7; contract by Arjun |
| Netlify Functions see Builds-scoped variables at runtime (hence separate `SUPABASE_URL`) | Owen WP1.7 / P-A |
| Env-var changes need a redeploy (hence the DB kill switch) | Owen / P-B |
| Frankfurter CORS, limits and terms; ECB currency coverage | Owner probe at P-C; Ines |
| Browser `Origin` / `Sec-Fetch-Site` behaviour on same-origin GET | Diego WP3.2 tests; owner real-browser check P-A |
| `revoke … from service_role` effectiveness (trigger is authoritative) | Sienna ADR-0008; owner P-A |
| Clear-Site-Data and Safari/iOS PWA behaviour; are real Android/iOS devices available? | Mateo; owner devices P-C |
| Netlify `CONTEXT` mapped to the SW-registration define (absent → no registration) | Owen WP1.7 |

## 13. A2 decision records

| ADR | Topic | Owner |
|---|---|---|
| [ADR-0006](../decisions/ADR-0006-local-ai-instead-of-claude-api.md) | Local AI instead of the Claude API (deviation) | owner, accepted |
| [ADR-0007](../decisions/ADR-0007-assignment-1-preservation-and-deployment.md) | A1 preservation, two Netlify sites | owner, accepted |
| [ADR-0008](../decisions/ADR-0008-auth-roles-mfa-and-previews.md) | Auth, roles, MFA, previews, redirects | Sienna |
| [ADR-0009](../decisions/ADR-0009-netlify-functions-secrets-and-fail-closed.md) | Functions, secrets, fail closed, origin, kill switch, audit | Viktor |
| [ADR-0010](../decisions/ADR-0010-pwa-caching-update-and-kill-switch.md) | PWA caching, updates, kill switch | Viktor |
| [ADR-0011](../decisions/ADR-0011-external-data-and-multi-currency.md) | External data and multi-currency | Viktor |
| [ADR-0012](../decisions/ADR-0012-agent-change-pipeline.md) | Agent change pipeline, risk classes, shared policy | Arjun |
| [ADR-0013](../decisions/ADR-0013-local-data-safety-schema-evolution.md) | Local data safety and schema evolution | Viktor |
| [ADR-0014](../decisions/ADR-0014-local-ai-runtime-integrity.md) | Local AI runtime integrity (LiteRT hosting, model hash) | Arjun |

The API contract `docs/architecture/openapi.yaml` follows in WP3.0.
