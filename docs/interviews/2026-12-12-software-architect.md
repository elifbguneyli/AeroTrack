**Interview transcript: Viktor (Software Architect)**

- Expert: Viktor (Software Architect)
- Agent id: `software-architect`
- Conducted by: owner
- Date: 2026-12-12 (from the transcript content)
- Source: owner-supplied transcript
- Decisions: see docs/interviews/2026-12-13-owner-decisions.md and ADR-0008..0014
- Filing: WP1.1, Pip, 2026-12-13. Body copied verbatim from the source transcript; only this header was added.

---

# Technical interview: Viktor (Software Architect), AeroTrack Assignment 2 architecture

*Read-only session. I did not create, modify or delete any file, did not commit or push, and did not write to agent memory.*

I prepared from the following:
- My knowledge folder: `knowledge/software-architect/README.md`, `reference-notes.md`, `examples/01-config-classification.example.mjs`, `examples/02-a2-context-diagram.md`.
- The A1 architecture docs: `docs/software-architecture.md`, `docs/data-model.md` §8, `docs/security-review.md` (outline), `docs/security/threat-model.md` §6, `docs/local-ai-architecture.md` §3–5.
- All A2 research notes `docs/research/a2-01` to `a2-07`.
- Decision and planning records: `docs/assignment-2-gap-analysis.md`, `docs/assignment-2-roadmap.md` (D-1…D-12, Q-1…Q-5), ADR-0002, ADR-0006, ADR-0007 (incl. Amendment A), `docs/devops/netlify-two-site-setup.md`, `docs/devops/environments.md`.
- The interview files and the skills you named.
- The real code: `web/src/**` tree, `web/package.json`, `web/vite.config.ts`, `netlify.toml`, `.github/workflows/ci.yml`, `scripts/secret-scan.sh`, plus my peers' tested examples (Arjun, Sienna, Mateo).

**Labels used in this document**
- **[DECIDED]**: already approved in the repo. I cite the record.
- **[PROPOSAL — Viktor]**: my new recommendation. It is not approved.
- Evidence tags follow the project convention.

**Four things you should know before the answers**

1. **There is no `docs/architecture/` folder and no `openapi.yaml` yet.** These are my deliverables. They are not written, because this is an interview.
2. **My own notes disagree with your approved ADR numbering.** `knowledge/software-architect/reference-notes.md` says ADR-0008 auth, 0009 external data, 0010 agent pipeline, 0011 PWA. My agent prompt says "ADR-0008..0011". You approved a different set in **Q-5** (`docs/assignment-2-roadmap.md` §0):
   - ADR-0008: auth and roles
   - ADR-0009: functions and secrets
   - ADR-0010: PWA caching
   - ADR-0011: external data
   - ADR-0012: agent change pipeline

   Q-5 wins, and I use it below. My notes and prompt should be corrected later.
3. **Nothing for A2 exists in `web/` yet.** There is no `web/netlify/`, and `@supabase/supabase-js`, `vite-plugin-pwa` and a diff library are not installed (`web/package.json` version `0.1.0`). There is also no `.env.example`.
4. **The A1 site is still linked to `main`.** Its production branch could not be changed in the current Netlify UI. The protection rests on two switches: builds stopped and the published deploy locked (ADR-0007 "Implementation status", owner-reported `[REPORTED]`). This shapes my answer to Q6.

---

## Q1. Proposed AeroTrack V2 system architecture

```
                                   TRUST BOUNDARY: user's device
+--------------------------------------------------------------------------------------------------+
|  Browser / installed PWA  (origin: https://aerotrack-v2.netlify.app)                             |
|                                                                                                  |
|  +--------------------------- AeroTrack SPA (React 19 + Vite, web/src) -----------------------+  |
|  |  Pages: Dashboard, Procurement, Parts, Repairs, Logistics, Suppliers, Alerts, Resources,   |  |
|  |         AI Experts (/ai-experts), Settings  + NEW: Login, Auth callback, How It Works,      |  |
|  |         Agent Proposals review (super_admin only)                                           |  |
|  |                                                                                            |  |
|  |  data/ + domain/ (repository seam, ADR-0002)  ---->  [ localStorage "aerotrack:db" ]       |  |
|  |      business data stays HERE (D-3)                     (schema v2 adds FX fields)          |  |
|  |                                                                                            |  |
|  |  NEW config/  -> demo mode if VITE_SUPABASE_* absent (= behaves like A1)                   |  |
|  |  NEW auth/    -> supabase-js (publishable key only), session, route guards                  |  |
|  |  NEW externalData/ -> Frankfurter + Nager clients, app-level cache with "retrieved at"     |  |
|  |  NEW agentChanges/ -> strict proposal parser, allow/denylist, apply, deterministic diff    |  |
|  |                                                                                            |  |
|  |  ai/ (owned by Arjun, unchanged architecture, ADR-0006)                                    |  |
|  |   +---------------------------------------------+   +-------------------------------+      |  |
|  |   | Gemma 4 E2B  (LiteRT-LM, WebGPU, main thrd) |   | Qwen2.5-0.5B (Transformers.js |      |  |
|  |   | chat + small code-change PROPOSALS (JSON)   |   | Web Worker) chat ONLY         |      |  |
|  |   +---------------------------------------------+   +-------------------------------+      |  |
|  |        prompts.ts / retrieval.ts / dataQuery.ts (deterministic numbers) / sanitize.ts      |  |
|  +-----------------------------------------------------+--------------------------------------+  |
|                                                         |                                         |
|  +---------------------- Service Worker (NEW, vite-plugin-pwa, generateSW) ------------------+   |
|  | precache: app shell (HTML/JS/CSS/icons) + offline page                                     |   |
|  | NEVER: /.netlify/functions/*, *.supabase.co, api.github.com, HF models, jsDelivr runtime,  |   |
|  |        self-hosted ort-wasm (~27 MB), /version.json                                         |   |
|  +--------------------------------------------------------------------------------------------+   |
|  Cache API "aerotrack-local-models-v1" (model weights, managed by ai/download.ts, not by SW)    |
+----+-------------------+--------------------+----------------------+-----------------+----------+
     | HTTPS (static)    | HTTPS + Bearer JWT | supabase-js          | HTTPS GET       | HTTPS GET (after consent)
     v                   v                    v                      v                 v
+-----------+  +----------------------------+ +--------------------+ +---------------+ +-------------------+
| Netlify   |  | Netlify Functions (NEW,    | | Supabase           | | Frankfurter   | | huggingface.co /  |
| CDN       |  | web/netlify/functions)     | |  Auth (email/pw,   | | api.frankfurter| | *.hf.co (models)  |
| (static   |  |  requireRole('super_admin')| |   Google via PKCE) | |  .dev (ECB)   | | cdn.jsdelivr.net  |
|  dist/,   |  |  - proposals (create/      | |  Postgres + RLS:   | +---------------+ |  (LiteRT-LM WASM, |
|  CSP from |  |    approve/reject)         | |  profiles,         | +---------------+ |   pinned 0.20.0)  |
|  netlify. |  |  - proposal-commit         | |  user_roles,       | | Nager.Date v4 | +-------------------+
|  toml)    |  |  - proposal-merge          | |  agent_proposals,  | | nagerholidays |
+-----^-----+  |  - agent-prs (list/diff)   | |  audit_events      | |  .com         |
      |        |  env (Functions scope,     | |  (append-only)     | +---------------+
      |        |   production only):        | +---------^----------+
      |        |   SUPABASE_SECRET_KEY ------+-----------+  getUser(); role read; audit insert
      |        |   GITHUB_TOKEN (fine-grained, single repo, no Workflows perm) --+
      |        +----------------------------+                                     |
      |                                                                           v
      |        +------------------------------------------------------------------------------------+
      |        | GitHub: elifbguneyli/AeroTrack                                                      |
      |        |  branches: main (ruleset "Protect Main": PR + check `build`), release/assignment-1 |
      |        |  (locked ruleset), agent/<proposal-id> (from function), agent/* or claude/*         |
      |        |  (pushed by Claude Code subagents on the developer machine, no API key)            |
      |        |  Pull request --> GitHub Actions CI `build`: lint, typecheck, tests, build,        |
      |        |                   knowledge examples, npm audit, secret scan (+ NEW policy check)   |
      |        +---------------------+--------------------------------------+-------------------------+
      |                              | PR opened                            | squash merge to main
      |                              v                                      v
      |        +-------------------------------+        +-------------------------------------------+
      |        | Netlify Deploy Preview (A2)   |        | Netlify build of main on aerotrack-v2     |
      |        | deploy-preview-N--aerotrack-v2| -----> | auto-publish -> https://aerotrack-v2...   |
      |        | (no secrets: production-only) |        | writes /version.json {commit} (PROPOSAL)  |
      |        +-------------------------------+        +---------------------+---------------------+
      +--------------------------------------------------------------------------+   redeployed SPA + functions

   Separate and frozen:  aerotrack-mro.netlify.app (A1) = locked deploy of 2eecc76; builds stopped; no env vars.
```

The browser, Netlify Functions and Supabase each hold a fixed share of the system:

| Where | Runs / holds | Source |
|---|---|---|
| Browser | SPA, business data (localStorage), local AI (Gemma primary, Qwen chat-only), proposal validation and diff (first pass), external API calls, session token | D-3, D-4, ADR-0006, `local-ai-runtime` skill `[DECIDED]` |
| Netlify Functions | Every privileged action, both secrets, server-side re-validation, GitHub writes, audit inserts | D-5, D-7, D-8, `server-side-authorization-secrets` skill `[DECIDED]` |
| Supabase | Identity, roles, proposals, append-only audit. No business data. | D-3, a2-02 §6 `[DECIDED]` |
| GitHub + Actions | Branch, PR, CI gate, merge | D-5, ruleset "Protect Main" `[VERIFIED]` via `gh api` (ADR-0007) |
| Netlify (A2) | Build/publish of `main`, Deploy Previews for PRs | D-12 `[REPORTED]` owner config |

I add three new pieces: **`/version.json`**, the **`agent-prs` function** and the **CI policy check**. They are explained below.

---

## Q2. Communication and data flows

### 2.1 Configuration and demo mode
**Decided** (`supabase-auth-rls` rule 8; gap analysis §7.6):
- At build time only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are inlined. They live in the Netlify **Builds** scope (D-8; `docs/devops/netlify-two-site-setup.md` §3.5).
- If either is absent, the app runs in **demo mode**: no auth UI, exactly the A1 behaviour.
- This keeps the 254 existing tests deterministic and lets local development work without Supabase.

### 2.2 Auth and token flow
**Decided** in a2-02 §2–5 and the `server-side-authorization-secrets` skill. The function-side ordering is my proposal.

1. **Email/password sign-in.** The browser calls `supabase.auth.signInWithPassword()` or `signUp()`.
2. **Google sign-in.** The browser calls `signInWithOAuth({provider:'google', redirectTo})`. Supabase redirects to Google. Google redirects back to the Supabase callback, then to our allow-listed redirect URL with `?code=`. The SPA calls `exchangeCodeForSession(code)` (PKCE) `[VERIFIED]` a2-02 §3.
   - Any `next` parameter is accepted only if it is same-host, http(s), and does not start with `//` `[VERIFIED]` (official sample, Sienna's `examples/01-safe-redirect.example.mjs`).
   - The Google client secret lives only in the Supabase dashboard.
3. **Session.** supabase-js stores the session (access JWT + refresh token) in the browser. This makes the strict CSP our main defence against token theft through XSS `[ASSUMPTION]`.
4. **New users.** They get `viewer`. You appoint `super_admin` by SQL in the dashboard (D-9). No RLS policy lets any user write `user_roles`.
5. **Privileged call.** The browser sends `fetch('/.netlify/functions/<fn>', {headers:{Authorization:'Bearer <access_token>'}})`.
6. **Inside every privileged function** (`requireRole`, Sienna's `examples/02-require-role.example.mjs`):
   - Parse the Bearer token.
   - Call `supabase.auth.getUser(token)` on the server. It hits the Auth server, so revoked sessions fail `[VERIFIED]` a2-02 §5.
   - Read the role from `user_roles` with `SUPABASE_SECRET_KEY`.
   - Return 401 or 403 JSON on failure. Client-sent role, user id, path or status is ignored.
   - Then validate the body schema (unknown fields rejected, size-capped).
   - Then rate-limit per user. My proposal: count recent `audit_events` rows, because Netlify gives us no built-in per-user limiter I could cite.
   - Then act, and append to `audit_events`.
7. **UI hiding is convenience only** (OWASP A01:2025, a2-06 §1). Even if a `viewer` forges UI state, the server refuses (D-10).
8. **Optional role claim.** A custom-access-token hook adding `user_role` is allowed. Privileged functions still re-read the role from the database, so a demotion takes effect immediately (`supabase-auth-rls` rule 5).

### 2.3 Agent proposal flow (Gemma path)
**Decided:** the `agent-change-pipeline` skill and roadmap Phase 7. Steps marked *PROPOSAL* are mine.

1. **Propose.** A `super_admin` asks an agent in `/ai-experts` for a change.
   - Only small excerpts of the target file go into the prompt (E2B long-context MRCR 19.1 % `[VERIFIED]` a2-07 §2). The repository text is quoted data, and the guardrails are restated after it (LLM01).
   - Gemma returns `{summary, rationale, risk, edits:[{path, search, replace}]}` with at most 3 edits. It never returns a diff.
   - Qwen cannot propose code (a2-07 §3).
2. **Browser validation.**
   - Strict JSON parse. The tolerant parser in `web/src/lib/agentParser.ts` is for generated agents and must not be reused here.
   - Allowlist and denylist.
   - Each `search` must occur exactly once in the file content at a recorded base SHA, which comes from a function read.
   - Size limits, secret scan and guardrail-wording scan.
   - Then a deterministic apply and diff (Arjun's `examples/01-validate-and-apply-proposal.example.mjs`, `02-line-diff.example.mjs`). Failures are shown and never auto-repaired.
3. **Submit.** `POST proposals` (super_admin). The function **re-validates everything** against GitHub content at the base SHA (`GET /contents?ref=`). It stores the proposal in `agent_proposals` with status `PENDING_REVIEW` and audits the step.
4. **Approve.** `POST proposals/{id}/approve` (super_admin, server-checked). The function stores the reviewer id and time and audits it.
5. **Commit.** `POST proposal-commit` does the following:
   - Reads the `main` head.
   - If the head moved since the base SHA: **PROPOSAL** — re-apply; if every `search` still matches exactly once, show the new diff and require re-approval; otherwise mark the proposal `STALE`.
   - Creates `refs/heads/agent/<proposal-id>`. This makes the step idempotent: if the branch exists, resume.
   - Writes files **serially** (parallel writes conflict `[VERIFIED]` a2-05 §1).
   - Opens a PR whose body carries the proposal id and approver id, with no email.
   - Audits the step.
6. **Gate.**
   - GitHub Actions `build` runs on the PR. The "Protect Main" ruleset requires it `[VERIFIED]`.
   - Netlify builds a Deploy Preview, which has no secrets because they are production-only.
7. **Merge.** `POST proposal-merge` (super_admin) does the following, in order:
   - Reads check runs and requires green.
   - **PROPOSAL:** re-lists the PR's changed files (`GET /pulls/{n}/files`) and re-applies the denylist.
   - Squash-merges.
   - Audits the step.
8. **Redeploy.** Netlify continuous deployment on `aerotrack-v2` builds and publishes `main` automatically (D-5, D-12).
   - **PROPOSAL:** the build writes `/version.json` with the commit SHA (Netlify's `COMMIT_REF` build variable `[NEEDS VERIFICATION]`, not covered by our research notes).
   - The console polls this same-origin file (network-only in the service worker) until it shows the merged SHA, then reports "Deployed".
   - This needs no Netlify API token.

### 2.4 Claude Code proposal branches (complement, D-4 / ADR-0006 option 3)
- A Claude Code subagent on your machine pushes an `agent/*` branch and opens a PR using your normal Git login. No API key is involved.
- **PROPOSAL:** a read-only `agent-prs` function (super_admin) lists open PRs from `agent/*` and returns `GET /pulls/{n}/files` patches. The console renders them as text.
- Approve and merge use the same `proposal-merge` path, so the denylist is re-applied at merge time.

### 2.5 External API flow with caching and offline fallback
Decided in a2-01 and the `external-api-integration` skill. The cache ownership is my proposal.

- **Direct calls from the browser.** There is no secret and nothing to hide. CSP `connect-src` gains exactly `https://api.frankfurter.dev` and `https://nagerholidays.com` (D-8 / skill).
  - Nager states "CORS Enabled" `[VERIFIED]` (provider claim).
  - Frankfurter CORS is `[NEEDS VERIFICATION]`. If it fails, I would add a thin, secret-free proxy function, not a different architecture.
- **Client behaviour.** 8 s timeout, one retry, typed parse that rejects unexpected shapes.
- **Requests.**
  - Frankfurter: `/v2/rates?base=…&quotes=…&providers=ecb`. ECB-only gives reproducibility.
  - Nager: `/api/v4/Holidays/{CC}/{YYYY}`, using the existing `Supplier.country` (`web/src/domain/types.ts`).
- **Caching** (PROPOSAL; Mateo and Ines to agree):
  - **One authoritative cache owned by the app** (localStorage or IndexedDB), keyed by request and stored with `retrievedAt`.
    - Historic rates per date and holidays per country-year never change, so they are cached indefinitely.
    - "Latest" rates get a short TTL.
  - The service worker uses **network-only** for these two hosts, so there are not two caches that can disagree about "retrieved at".
  - This deviates from the `pwa-offline` skill line "stale-while-revalidate" and needs alignment. See decision 7.
- **Offline or failure.** Show the last cached value with its date and source label. Otherwise show "Unavailable". Never fabricate a value.
- **Reproducibility.** When a PO is approved, store `quoteCurrency`, `amountOriginal`, `fxRate`, `fxRateDate`, `fxSource`. History is never re-converted (a2-01 §1).
  - This requires a localStorage schema v1→v2 migration in `MIGRATIONS` (`web/src/data/persistence.ts`).
  - PO currency is fixed to `'USD'` today (gap analysis R2).
- **AI use.** AI Experts see external values only through new deterministic `dataQuery.ts` queries (e.g. `fx_normalised_spend`). The model explains; it never computes.

### 2.6 What the service worker must never cache
Decided in a2-03 §3, the `pwa-offline` skill and Mateo's `examples/02-cache-rules.example.mjs`.

| Must never cache | Why |
|---|---|
| `/.netlify/functions/*` | Authenticated, per-user, privileged responses (a2-06 / security checklist) |
| `*.supabase.co` (Auth, REST) | Tokens, roles, proposals |
| `api.github.com` | Never called from the browser anyway (PROPOSAL: GitHub is reached only via functions) |
| Hugging Face / `*.hf.co`, `cdn.jsdelivr.net` LiteRT-LM | Already handled by `ai/download.ts` Cache API and the pinned runtime |
| Self-hosted `ort-wasm*.wasm` (~27 MB) | Would bloat every install |
| `/version.json` (PROPOSAL) | Must reflect the live deploy |
| Navigations to `/.netlify/functions/` | Use `navigateFallbackDenylist` |

The update flow is `registerType: 'prompt'`, so a new deploy does not silently swap code under an unsaved form (a2-03 §2 `[ASSUMPTION]`).

---

## Q3. What we reuse and what we build

### Reuse (exists in `web/` today, verified by listing)
| Area | Files | How it is reused |
|---|---|---|
| Data seam | `web/src/data/repository.ts` (`Store`, `Repository<K>`), `persistence.ts` (`MIGRATIONS`, load validation), `storage.ts`, `store.ts`, `seed.ts` | Business data stays local (D-3). Add schema v2 FX fields through the existing forward-only migration hook. |
| Domain | `web/src/domain/types.ts` (PO `currency`, `Supplier.country`), `rules.ts`, `workflows.ts`, `validation.ts`, `dates.ts`, `safeHref.ts` | Extend PO/quote currency. Holiday warnings plug into existing rules and alerts (`alerts.ts`). |
| KPIs | `web/src/lib/kpi.ts` | Spend KPI in USD using stored rates |
| Local AI (Arjun owns) | `web/src/ai/*`: `LocalAiProvider.tsx`, `litertEngine.ts`, `transformersEngine.ts` + worker, `download.ts`, `compat.ts`, `models.ts`, `prompts.ts`, `retrieval.ts`, `dataQuery.ts`, `numberCheck.ts`, `sanitize.ts`, `localStore.ts` | Unchanged architecture. Add a proposal prompt and new data-queries. |
| Agent Console UI | `web/src/pages/AgentConsolePage.tsx`, `pages/agentConsole/{AgentChat, AgentGenerator, TeamChat, ChatThread, LocalAiPanel, useAgentAnswer}` | Add a "Proposals" tab. Replace the "Copy meta-agent command" hand-off (`AgentGenerator.tsx`, `AgentChat.tsx`) with real proposals for `super_admin`. |
| Agent registry | `web/src/agents/registry.ts` (bundles `.claude/agents`, skills, `knowledge/*/README.md`) | Unchanged. Its public bundling is why `knowledge/` must stay public. |
| Components | `components/Markdown.tsx` (safe renderer, no HTML), `ConfirmDialog`, `Modal`, `DataTable`, `StatusBadge`, `Tabs`, `DisclaimerBanner`, `ToastProvider`, `ExternalLink`, `safeUrl.ts`, `AppShell`, `navigation.ts` | Diff and proposal review, login, How It Works. The banner stays on every page. |
| Pages | `ResourcesPage.tsx`, `SettingsPage.tsx`, module pages | Resources gets the A2 sources. Settings may show session and role. |
| Hosting and gates | `netlify.toml` (CSP, headers, SPA redirect), `.github/workflows/ci.yml`, `scripts/secret-scan.sh`, `scripts/run-knowledge-examples.mjs` | Extended, not replaced (see "Changes to existing gates" below) |
| E2E harness | `web/e2e/smoke.mjs`, `guardrail-scan.mjs`, `sec-hooks.mjs`, `local-ai*.mjs` | Add offline, login and proposal scenarios |
| Tested reference logic | `knowledge/agent-console-engineer/examples/01,02`, `knowledge/supabase-auth-engineer/examples/01,02,03-rls-policies.md`, `knowledge/pwa-mobile-engineer/examples/01,02`, `knowledge/api-integration-engineer/examples/01–03 + fixtures`, `knowledge/devops-engineer/examples/01` | Port into production modules with their asserts turned into Vitest cases |

### New (proposed paths; final names go in ADRs 0008–0012)
| Component | Proposed location |
|---|---|
| Public config + demo-mode switch | `web/src/config/publicConfig.ts` |
| Auth client, provider, hooks, guards, safe redirect | `web/src/auth/` (`supabaseClient.ts`, `AuthProvider.tsx`, `useSession.ts`, `RequireRole.tsx`, `safeRedirect.ts`) |
| Login, sign-up, reset, OAuth callback pages | `web/src/pages/LoginPage.tsx`, `AuthCallbackPage.tsx`, `ResetPasswordPage.tsx` + routes in `web/src/App.tsx` |
| External data module | `web/src/externalData/` (`frankfurter.ts`, `nager.ts`, `cache.ts`, `types.ts`) + new `dataQuery.ts` queries |
| Proposal pipeline (browser side) | `web/src/agentChanges/` (strict schema, apply, diff, `ProposalReview.tsx`, `DiffView.tsx`) |
| **Shared policy module** (one allow/denylist and validator used by browser, functions and CI) | `web/shared/agentPolicy.ts` (PROPOSAL) |
| Netlify Functions | `web/netlify/functions/` (default directory relative to base `web` `[VERIFIED]` a2-04 §1): `_lib/requireRole.ts`, `_lib/supabaseAdmin.ts`, `_lib/github.ts`, `_lib/audit.ts`, `_lib/validate.ts`, `proposals.ts`, `proposal-commit.ts`, `proposal-merge.ts`, `agent-prs.ts` |
| Supabase schema + RLS (no data, no emails) | `supabase/migrations/*.sql`: `profiles`, `user_roles`, `agent_proposals`, `audit_events` |
| PWA | `vite-plugin-pwa` in `web/vite.config.ts`; `web/public/icons/*` (192, 512, maskable, apple-touch); offline fallback page; `UpdatePrompt` component; manifest link in `web/index.html` |
| How It Works page | `web/src/pages/HowItWorksPage.tsx` + nav entry |
| Deploy confirmation | build step writing `version.json` (PROPOSAL) |
| Config hygiene | `.env.example` (dummy values only) |
| Dependencies | `@supabase/supabase-js`, `vite-plugin-pwa`, a diff implementation (decision 12) |
| Docs | `docs/architecture/overview.md`, `docs/architecture/openapi.yaml` (functions contract, problem+json errors), ADR-0008…0012; updates to `README.md` and `docs/devops/environments.md` (both still say "no backend, no env vars") |

**Changes to existing gates (D-8, Zara reviews them in the same PR):**
- `ci.yml` step `! grep -rn 'VITE_' src` becomes an allowlist of exactly the two public names.
- `secret-scan.sh` pattern `[a-z0-9]{20}\.supabase\.co` must stop failing on the bundled project URL. It must still fail on `sb_secret_`, legacy JWTs, `ghp_`/`github_pat_` and private keys.
- Add a **PR policy check**: the changed-files list of `agent/*` PRs is checked against `web/shared/agentPolicy.ts`.

---

## Q4. The three biggest architectural risks

### Risk 1: The agent write path is a supply-chain and privilege channel (OWASP A01, A03, LLM01, LLM05, LLM06)
Anything merged to `main` is built and executed by CI and Netlify, then served to every user.

I see four specific weaknesses in the current design:
- **(a) The skill's denylist misses `.claude/**`.** That folder includes `settings.json` hooks, which execute commands on *your* machine. It also misses `CLAUDE.md`, `supabase/**`, `web/vite.config.ts`, `web/index.html`, `web/public/**` (where the service worker and manifest live), `web/e2e/**`, `docs/decisions/**` (accepted ADRs are immutable) and `docs/01–13` (changes only via Maya and Harald per CLAUDE.md).
- **(b) Claude Code branches bypass the in-app allowlist entirely.** They are pushed with your Git credentials, which may include workflow rights.
- **(c) The required check is only named `build`.** A PR that edits `.github/workflows/ci.yml` can still produce a green `build` from the weakened workflow `[ASSUMPTION]`, based on how `pull_request` workflows run the PR's version.
- **(d) Stored prompt injection.** Allowlisting `knowledge/**` means an approved edit later feeds `retrieval.ts` prompts for every agent.

**Mitigation:**
- Deny-by-default allowlist that is narrow: `docs/**/*.md` except decisions and research 01–13, `knowledge/**/*.md`, `web/src/styles/tokens.css`. The extended denylist always wins.
- One shared policy module enforced in the browser, the function and CI.
- **Merge-time re-validation of the PR's real file list.** A console merge is refused for any denied path, whatever its origin. Such PRs can only be merged by you on GitHub as a deliberate human act.
- Token without Workflows permission. GitHub then enforces `.github/workflows/**` as a second line `[VERIFIED]` a2-05 §2.
- Squash merge only after green checks.
- Append-only audit.
- Retrieval keeps treating repository text as quoted data.

### Risk 2: The identity and secret boundary, with gates that must be loosened carefully
Several things could go wrong here:
- The publishable key is safe **only** if every table has RLS `[VERIFIED]` a2-02 §1. One table without RLS, or a policy that lets users update `user_roles`, gives full escalation (CWE-862/863).
- At the same time we must deliberately weaken two existing CI gates (D-8). Pressure to "just make CI pass" is the classic way scanners get gutted.
- **A subtle one:** a2-04 §3 and the runbook scope `SUPABASE_SECRET_KEY` and `GITHUB_TOKEN` to **production only**. That is right, because Deploy Previews build untrusted PR code. The consequence is that `requireRole` cannot read roles on previews.
  - If someone "fixes" that by giving previews the secret, any PR (including a Claude Code branch) could ship a function that exfiltrates it.

**Mitigation:**
- RLS on every table, deny by default.
- SQL policy tests that attempt self-escalation.
- `audit_events` gets insert-by-server only and no update or delete policy.
- `getUser()` plus a database role read in every privileged function.
- Exact two-name `VITE_` allowlist.
- Secret patterns kept failing.
- CSP `connect-src` extended only by exact origins.
- **Privileged functions fail closed on previews.** They return 503 "not available on preview deploys". This is a decision for you (decision 2).
- Zara's review before merge. Her High/Critical findings override convenience.

### Risk 3: Deployment and runtime coupling at grading time
Five separate things can break when a grader opens the site:
- **The A1 site is linked to `main`.** Two switches (builds stopped, deploy locked) are all that keep A2 code off the A1 URL `[REPORTED]` ADR-0007.
- **Every approved merge auto-publishes on `aerotrack-v2`** with no staging step.
- **A service worker that caches a stale shell** can pin users to an old UI. That UI may then call function contracts that no longer exist.
- **External availability:**
  - Supabase free projects pause when idle `[REPORTED]` (ADR-0002, a2-02 §7).
  - Google consent screen in Testing mode allows only test users, and refresh tokens expire after 7 days `[VERIFIED]` a2-02 §3.
  - Gemma needs WebGPU and a 2.34 GB download (ADR-0006).

**Mitigation:**
- Keep the A1 switches off. Record the locked deploy ID and permanent deploy URL; runbook step 2.1 asks for them, but ADR-0007's status table does not show them yet.
- Try setting the A1 production branch via Netlify CLI or API as defence in depth `[NEEDS VERIFICATION]`.
- Rollback on A2 means publishing the previous deploy (one click), or reverting the squash commit.
- Service worker uses `registerType:'prompt'` and functions return versioned problem+json. The client shows "please reload" on contract mismatch.
- Demo mode keeps the app usable if Supabase is down.
- A pre-grading checklist (Supabase awake, consent mode or test users, live URL header check) as a Phase 9 gate.
- Gemma proposals degrade gracefully to "Gemma 4 (WebGPU) required" while review, approve and merge still work.

Also on my watch list, outside the top three:
- Small-model proposal quality (T2). Mitigated by the pipeline, not the model.
- Business data remains per-browser while users are "logged in" (T9). We must say this explicitly on How It Works.

---

## Q5. Letting agents propose and implement changes without a paid AI API

**Already decided:**
- Gemma 4 E2B in the browser is the primary engine. Claude Code proposal branches are the complement. No Anthropic API, and no AI secret anywhere (ADR-0006 option 3; D-4).
- The skill `agent-change-pipeline` defines the eight steps.

The principle is that **the model never holds a credential and never decides; code validates and a human approves** (LLM06). The controls stack like this:

| Layer | Control | Status |
|---|---|---|
| Generation | Gemma: JSON search/replace, at most 3 edits, small excerpts, repository text quoted. Qwen: no proposals. Claude Code: `agent/*` branches from your machine using your existing Claude Code login. | `[DECIDED]` |
| Parsing | Strict parse, rejected on any deviation. Never the tolerant `agentParser.ts`. Rendered as text (LLM05). | Strict parse `[DECIDED]`; the "not agentParser" point is PROPOSAL |
| Path policy | Narrow allowlist; denylist always wins. Skill list plus my additions: `.claude/**`, `CLAUDE.md`, `supabase/**`, `web/vite.config.ts`, `web/index.html`, `web/public/**`, `web/src/auth/**`, `web/src/config/**`, `web/shared/**`, `web/e2e/**`, `docs/decisions/**`, `docs/0*-*.md`/`docs/1[0-3]-*.md` | Skill list `[DECIDED]`; additions PROPOSAL |
| Content checks | Each `search` matches exactly once at base SHA; resulting file ≤ 200 KB; secret-pattern and guardrail-wording scan (no "airworthy", etc.) | `[DECIDED]` (a2-07 §4) |
| Diff | Computed by code, shown as text, failures visible | `[DECIDED]` |
| Authorization | `super_admin` only, server-side `requireRole` on propose, approve, commit, merge and list. Viewers never see controls (D-10). | `[DECIDED]` |
| Credential | Fine-grained PAT: single repo, Contents and Pull requests read/write (Checks read if used), **no Workflows**, expiry ≤ 90 days. Netlify Functions scope, production context only. You create it; the AI team never handles it. | `[DECIDED]` D-7 (in principle; not created yet) |
| Commit | Function creates `agent/<id>`, serial writes, opens a PR; never pushes to `main` | `[DECIDED]` D-5 |
| CI gate | `build` (lint, typecheck, tests, build, knowledge examples, audit, secret scan) required by the ruleset; Deploy Preview for visual check | `[DECIDED]` / `[VERIFIED]` ruleset |
| Merge | Explicit `super_admin` action after green checks. **Re-validate the PR's actual changed files**, for Gemma and Claude Code PRs alike. Squash. | Merge `[DECIDED]`; file re-validation PROPOSAL |
| Redeploy | Netlify auto-builds `main` on `aerotrack-v2`; console confirms through `/version.json` | Auto-deploy `[DECIDED]`; confirmation PROPOSAL |
| Audit | `audit_events` row per step: actor id, proposal id, action, base and head SHA, PR number, result. No emails, no secrets. Append-only. | `[DECIDED]` |
| Stale base | Re-apply at new head, re-show diff, re-approve; otherwise `STALE` | PROPOSAL |

**The trade-off, stated honestly (ADR-0006).** This is a documented **deviation from the instructor's guide**, not an approved change. We gain:
- zero AI cost
- no AI secret
- prompts that stay on the device.

We pay with:
- a WebGPU requirement
- a 2.34 GB download
- limited E2B coding strength (LiveCodeBench v6 44 % `[VERIFIED]` a2-07 §2).

That is why non-trivial changes go through Claude Code branches. If the instructor insists, an off-by-default server adapter can sit behind the same proposal interface. That would need a new ADR, a new secret and Zara's review.

---

## Q6. Preserving Assignment 1 while developing Assignment 2

**Already decided and in place** (ADR-0007 + Amendment A, D-1, D-12, Q-4):

| Control | State |
|---|---|
| Tag `v1.0-assignment-1` → `2eecc76`; GitHub release published | `[VERIFIED]` via `gh api` |
| Branch `release/assignment-1` with ruleset "Protect Assignment 1" (no deletion, no force push, no updates) | `[VERIFIED]` |
| `main` ruleset "Protect Main": PR required, check `build` required, no force push | `[VERIFIED]` |
| Two Netlify projects. `aerotrack-mro` (A1): published deploy locked, builds stopped. `aerotrack-v2` (A2): production branch `main`, Deploy Previews on. | `[REPORTED]` owner configuration |
| A1 project never receives any env var; Supabase and Google redirect URLs exclude the A1 domain | `[DECIDED]` runbook §2.4, §3.5 |
| A1 rollback = publish the recorded locked deploy | `[DECIDED]` |

**Known deviation:** the A1 production branch still points to `main`, so the protection depends on the two switches staying off.

**My additional proposals:**
1. **Record the A1 locked deploy ID and its permanent `https://<deploy-id>--aerotrack-mro.netlify.app` URL** in ADR-0007's status table. The runbook asks for it in step 2.1, but I did not find it recorded.
2. **Defence in depth on A1:** check whether the Netlify CLI or API can set the production branch to `release/assignment-1` `[NEEDS VERIFICATION]`. If not, consider unlinking the A1 project from the repository entirely, so a re-enabled build has nothing to build. This is your decision (decision 13).
3. **Origin isolation is a feature.** A1 and A2 are different origins, so their localStorage, service workers and Cache API are separate.
   - An A2 service worker can never take over the A1 URL.
   - A1 visitors never see A2 data.
4. **Demo mode** keeps A2 code behaving like A1 when the public config is absent. That protects tests and local development. It does **not** replace the frozen A1 deploy as the graded artefact.
5. **A2 release discipline:**
   - PR-only.
   - The first A2 merge only after the A1 switches are confirmed.
   - `v2.0-assignment-2` tag at the Phase 9 gate.
   - A periodic check (owner, read-only) that aerotrack-mro still serves `2eecc76` with the v1 CSP header.
6. **Reproducing A1 locally** is `git checkout v1.0-assignment-1 && cd web && npm ci && npm run check`. No external services are needed.

---

## Architectural decisions requiring owner approval

1. **ADR numbering.**
   - **Recommendation:** confirm the Q-5 set: 0008 auth and roles (supersedes ADR-0002 for auth only), 0009 functions and secrets, 0010 PWA caching, 0011 external data, 0012 agent pipeline. Have Pip or Quinn correct my reference notes and agent prompt.
   - **Alternative:** my notes' four-ADR set.
   - **Consequence:** one numbering everywhere; interview outcomes map one-to-one to ADRs.

2. **Privileged functions on Deploy Previews.**
   - **Recommendation:** secrets stay production-only. Privileged functions fail closed (503, clear message) on previews; non-privileged pages and login work there.
   - **Alternatives:** (a) give previews the secret key: rejected, because PR code runs there. (b) Read the role with the user's own JWT plus an RLS "read own role" policy and the publishable key. That works on previews, but audit inserts still need a server path.
   - **Consequence:** the end-to-end commit/merge flow can only be exercised on production or locally. Phase 7 tests mock GitHub and Supabase.

3. **Extended denylist and narrow allowlist** (Q5 table).
   - **Recommendation:** approve the additions (`.claude/**`, `CLAUDE.md`, `supabase/**`, `web/vite.config.ts`, `web/index.html`, `web/public/**`, auth/config/shared policy code, `web/e2e/**`, `docs/decisions/**`, research `docs/01–13`). Allowlist: `docs/**/*.md` (minus those), `knowledge/**/*.md`, `web/src/styles/tokens.css`.
   - **Alternative:** the skill's current list.
   - **Consequence:** fewer things the console can change. It closes hook execution on your machine and edits to immutable records. The skill and Arjun's example need updating.

4. **Merge-time re-validation of the PR's real changed files, for every PR including Claude Code branches.**
   - **Recommendation:** approve. Denied-path PRs can only be merged by you on GitHub.
   - **Alternative:** trust the ruleset and CI alone.
   - **Consequence:** closes the "workflow edited in the same PR" gap. Claude Code PRs touching config need a manual GitHub merge.

5. **Single shared policy module (`web/shared/agentPolicy.ts`) used by browser, functions and a new CI PR-policy step.**
   - **Recommendation:** approve.
   - **Alternative:** three separate copies.
   - **Consequence:** one source of truth and one set of tests. The module itself is denylisted.

6. **Deploy confirmation.**
   - **Recommendation:** a build-time `/version.json` with the commit SHA, polled same-origin.
   - **Alternatives:** a Netlify API token (a new secret), or enabling Netlify GitHub deployment statuses (research 04 found none today).
   - **Consequence:** no new credential. Depends on `COMMIT_REF` being available at build `[NEEDS VERIFICATION]`.

7. **External-data cache ownership.**
   - **Recommendation:** the app-level cache is authoritative, with `retrievedAt`. The service worker is network-only for the two API hosts.
   - **Alternative:** service-worker stale-while-revalidate, as the `pwa-offline` skill currently says.
   - **Consequence:** one cache, testable labels, deterministic offline behaviour. Mateo and Ines must align and the skill must be amended.

8. **Browser calls the external APIs directly.**
   - **Recommendation:** direct, with exact CSP origins.
   - **Alternative:** a proxy through Netlify Functions.
   - **Consequence:** no function cost or latency. If Frankfurter CORS fails, add a secret-free proxy for that host only.

9. **Stale proposals.**
   - **Recommendation:** re-apply at the new head; if all searches still match exactly once, show the new diff and require re-approval; otherwise `STALE`.
   - **Alternative:** always reject when `main` has moved.
   - **Consequence:** fewer dead proposals without auto-repair.

10. **Function shape.**
    - **Recommendation:** one function per privileged action (`proposals`, `proposal-commit`, `proposal-merge`, `agent-prs`) plus shared `_lib/`, contract in `docs/architecture/openapi.yaml`, problem+json errors.
    - **Alternative:** a single router function.
    - **Consequence:** clearer audit, least code per endpoint, simple per-function tests.

11. **Supabase redirect URLs for Deploy Previews.**
    - **Recommendation:** allow the `deploy-preview-*--aerotrack-v2.netlify.app` wildcard for sign-in testing only (privileged actions fail closed per decision 2).
    - **Alternative:** production and localhost only, as the runbook currently says.
    - **Consequence:** login is testable on previews. The redirect allowlist grows, but only within the A2 domain.

12. **Diff implementation.**
    - **Recommendation:** a pinned, widely used diff library (`diff`/jsdiff).
    - **Alternative:** port Arjun's tested line-diff example (no new dependency).
    - **Consequence:** less custom code versus one more supply-chain item. Either way the diff is deterministic and rendered as text.

13. **A1 defence in depth.**
    - **Recommendation:** record the locked deploy ID and URL now. Try to set the A1 production branch via CLI or API. If that is impossible, consider unlinking the A1 project from the repository.
    - **Alternative:** rely on the two switches only.
    - **Consequence:** removes the "one click re-enables A2 on the A1 URL" residual risk. Unlinking means A1 can never be rebuilt from Git; the locked deploy remains.

14. **Grading-time operations.**
    - **Recommendation:** publish the Google consent screen with basic scopes (or add graders as test users), check that Supabase is awake before grading, and keep demo mode as the fallback.
    - **Alternative:** Testing mode only.
    - **Consequence:** Google sign-in works for graders. Testing mode limits users and expires refresh tokens after 7 days.

---

```
REPORT INTERVIEW-VIKTOR — DONE
Summary: Answered Q1–Q6 of the owner's architect interview from the repo as it is (2026-12-12): A2 context diagram,
flows (auth, proposal, external data, SW rules), reuse vs new per web/ path, top-3 risks, no-paid-API change pipeline,
A1 preservation. 14 decisions listed for owner approval.
Files created/changed: none (read-only interview).
Decisions made: none; all new items are proposals pending owner approval.
Assumptions: Frankfurter CORS, Netlify COMMIT_REF at build, workflow-tampering behaviour of `pull_request` checks,
Netlify CLI/API production-branch setting — all tagged [ASSUMPTION]/[NEEDS VERIFICATION].
Open questions (for whom):
 - ADR numbering mismatch (my notes/prompt vs Q-5) → Pip/Quinn to correct after owner confirms.
 - Extended denylist + merge-time file re-validation → Arjun (skill/example update), Zara (review).
 - App-level vs SW caching of external data → Mateo + Ines.
 - Preview behaviour of privileged functions and preview redirect URLs → Sienna, Owen, Zara.
 - README.md and docs/devops/environments.md still state "no backend/no env vars" → Owen/Pip (Phase 4).
Risks / guardrail notes: no forbidden wording used; no secrets; synthetic-data rules unaffected.
Suggested next steps: owner confirms decisions → I draft docs/architecture/overview.md, openapi.yaml and ADR-0008..0012.
Knowledge to file: none written; transcript to docs/interviews/YYYY-MM-DD-software-architect.md by the owner/Pip.
```
