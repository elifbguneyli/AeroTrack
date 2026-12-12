# Assignment 2 — Gap Analysis

Status: **Draft for owner review** · Date: 2026-12-12 · Baseline: `main` = `claude/laughing-ritchie-ji78ff` = commit `2eecc76`
Companion document: [assignment-2-roadmap.md](assignment-2-roadmap.md)

AeroTrack is an educational prototype that uses synthetic data only. It is not a certified maintenance,
airworthiness, customs or export-control system. Nothing in this document changes application code.

Evidence tags: `[VERIFIED]` = checked in this repository or in the official source on 2026-12-12;
`[REPORTED]` = stated by a third party; `[ASSUMPTION]` = our judgement; `[NEEDS VERIFICATION]` = confirm before relying on it.

---

## 0. Method and baseline evidence

| Check | Command or source | Result (2026-12-12) |
|---|---|---|
| Quality gate | `cd web && npm ci && npm run check` | **PASS**: lint 0 warnings, typecheck OK, **23 test files, 254/254 tests**, build OK `[VERIFIED]` |
| Agent team validation | `python3 .claude/skills/validate-agent-team/scripts/validate_team.py` | **PASS**: 18 agents, 25 skills, 18 knowledge folders (opus 6, sonnet 11, haiku 1) `[VERIFIED]` |
| Git state | `git log`, `git branch -a`, `git tag` | `main` and the working branch both at `2eecc76`; **no tags exist** `[VERIFIED]` |
| Source reviewed | `.claude/agents/*`, `.claude/skills/*`, `knowledge/*`, `web/src/**`, `netlify.toml`, `.github/workflows/ci.yml`, `scripts/secret-scan.sh`, `docs/**` | See per-requirement evidence below |
| Instructor's guide | Linked from `web/src/pages/ResourcesPage.tsx:74` (a claude.ai artifact) | **Could not be opened from this session** (not found). Requirements below are mapped to the 16 points in the owner's brief. `[NEEDS VERIFICATION]` |

---

## 1. Summary scorecard

| # | Requirement | Status |
|---|---|---|
| 1 | Application idea and business use case | **Completed** |
| 2 | Free external data API integration (preferably no key) | **Missing** |
| 3 | GitHub repository and project documentation | **Partially completed** |
| 4 | Research based on official technical documentation | **Partially completed** |
| 5 | Expert agent roster and orchestrator | **Completed** (extension needed for new roles) |
| 6 | Project subagents and shared skills | **Completed** (A2 skills missing) |
| 7 | Individual agent knowledge folders with official sources and tested examples | **Partially completed** |
| 8 | Agent models and personalities | **Completed** |
| 9 | Direct technical interviews with expert agents before implementation | **Missing** |
| 10 | Supabase auth (email/password, Google) and `super_admin` authorization | **Missing** |
| 11 | Mobile-friendly PWA (installable, offline fallback) | **Partially completed** |
| 12 | Agent Console: propose code changes, show diff, commit approved changes to GitHub | **Partially completed** |
| 13 | Automatic Netlify redeployment after approved changes | **Requires verification** |
| 14 | Secure credential management and server-side authorization | **Partially completed** |
| 15 | How It Works and Resources pages | **Partially completed** |
| 16 | Testing, deployment and submission evidence | **Partially completed** |

Totals: 3 Completed · 8 Partially completed · 4 Missing · 1 Requires verification.

---

## 2. Requirement-by-requirement analysis

### R1. Application idea and business use case — **Completed**
**Evidence**
- Research knowledge base `docs/01–13` (procurement, traceability, MRO, logistics/customs, suppliers, regulation,
  KPIs, risks, existing solutions, MVP requirements, end-to-end example, glossary, sources), index `docs/README.md`.
- `docs/product-requirements.md` (V1-* IDs, KPIs, Gherkin), `docs/10-mvp-requirements.md` (FR/BR/NFR), master
  scenario `docs/11-end-to-end-workflow-example.md`.
- Working modules in `web/src/pages/`: Dashboard, Procurement, Spare Parts, Repairs, Logistics, Suppliers, Alerts.

**Gap for A2:** none for the idea itself. The A2 features (auth, external data, agent code changes) need a short
"why it matters to a materials team" statement in the product requirements (roadmap Phase 1).

### R2. Free external data API integration — **Missing**
**Evidence**
- All operational data is synthetic and local: `web/src/data/seed.ts`, `web/src/data/storage.ts` (localStorage).
- The CSP in `netlify.toml` allows `connect-src` only to `'self'`, `huggingface.co`, `*.hf.co` and the pinned
  LiteRT-LM jsDelivr path. Those are model and runtime downloads, not business data APIs.
- No `fetch` to a data API exists in `web/src` (only model downloads in `web/src/ai/download.ts`).

**Gap:** choose 1–2 no-key APIs (section 3), add a typed client with caching, timeouts and an offline fallback,
extend the CSP, label external data clearly and add tests with recorded fixtures.

**Constraints found**
- The data model fixes PO currency to `'USD'` (`web/src/domain/types.ts:169`). A currency API needs a model
  extension (quote currency + normalised USD value), not only a UI widget.
- Suppliers already carry an ISO 3166-1 alpha-2 `country` (`web/src/domain/types.ts:138`), which fits a
  holiday-calendar API with no model change.

### R3. GitHub repository and project documentation — **Partially completed**
**Evidence (done)**
- Repository `github.com/elifbguneyli/AeroTrack` (`git remote -v`), `README.md` (features, stack, local dev,
  Netlify deploy, layout), `CLAUDE.md`, architecture/data/test/security docs, five ADRs in `docs/decisions/`,
  CI workflow `.github/workflows/ci.yml`.

**Gaps**
- `README.md` states "There is no backend, no accounts and no secrets or environment variables". This will become
  false and must be rewritten for A2.
- No `.env.example`; no `LICENSE` file ("No license specified").
- No release tag or changelog for the Assignment 1 baseline (no `git tag` exists).
- No A2 architecture document, ADRs for auth/console/PWA/API, or setup guide for Supabase, Google OAuth and GitHub.

### R4. Research based on official technical documentation — **Partially completed**
**Evidence (done)**
- Domain research cites regulators and standards: `docs/13-sources.md` (42 links; section A "Regulators and
  official guidance").
- Local AI research cites official docs with dated evidence tags: `docs/local-ai-architecture.md` §7 (LiteRT-LM
  Web API, Gemma 4 model card, Transformers.js, caniuse/MDN WebGPU).
- Persistence options were researched (`docs/decisions/ADR-0002-...`), including Supabase.

**Gaps:** no official-documentation research yet for Supabase Auth (email/password, Google provider, RLS, JWT
verification, new API keys), Google OAuth client setup, PWA (web app manifest, service workers, Workbox /
`vite-plugin-pwa`), Netlify Functions and environment-variable scopes, the GitHub REST API (contents / Git data
endpoints, fine-grained tokens or GitHub Apps), and the chosen external API.

Already confirmed in official sources on 2026-12-12 (to seed that research):
- Supabase: the **publishable key** (`sb_publishable_…`) is "safe to expose online"; **secret keys**
  (`sb_secret_…`) are for backend components only; the legacy `anon` / `service_role` keys are being
  **deprecated in early 2027** — https://supabase.com/docs/guides/getting-started/api-keys,
  https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys `[VERIFIED]`. A2 should start on the
  new keys.

### R5. Expert agent roster and orchestrator — **Completed** (extension needed)
**Evidence**
- `docs/expert-roster.md` (18 agents, research-derived roles, "added" roles justified), `CLAUDE.md` team table.
- Orchestrator `.claude/agents/orchestrator.md` with an `Agent(...)` allowlist of all 17 specialists; playbook
  skill `task-orchestration`; execution evidence `docs/agent-execution-log.md` (16/18 agents participated in v1,
  waves, conflict resolution ADR-0004/0005).
- Validation script PASS.

**Gaps:** no role owns authentication/identity, the local-AI engine, external integrations or the PWA (section 4).
The two v1.1 local-AI increments were built by the main session without subagents
(`docs/agent-execution-log.md`, "Post-v1 increment" sections). For A2 the work should run through the team.

### R6. Project subagents and shared skills — **Completed** (A2 skills missing)
**Evidence:** 18 agents in `.claude/agents/`, each with `name`, `description`, `tools`, `model`, `color`,
`memory: project` and preloaded `skills:`; 25 skills in `.claude/skills/*/SKILL.md`; matrix `docs/skills-matrix.md`;
shared guardrail skills (`aviation-compliance-guardrails`, `synthetic-data-policy`, `agent-handoff-protocol`).

**Gaps:** no skills for `supabase-auth-rls`, `pwa-offline`, `github-change-pipeline` (propose → diff → approve →
commit), `external-api-integration`, `netlify-functions-secrets`. `security-review-checklist` and
`devops-ci-cd` assume no backend and no secrets; they need A2 sections.

### R7. Knowledge folders with official sources and tested examples — **Partially completed**
**Evidence (done):** 18 folders `knowledge/<agent>/README.md` (30–34 lines each), each with "what belongs here",
"always-relevant research" and an index table; agents must read them before every task.

**Gaps (main gap)**
- Every folder contains **only the template README**; each index lists only `README.md`
  (e.g. `knowledge/software-architect/README.md`, `knowledge/security-reviewer/README.md`).
- **No official sources** with URL and date checked, and **no tested examples** in any folder.
- The AI Experts console bundles `.claude/` and `knowledge/` into the public site (`web/vite.config.ts` allows
  `..`; `web/src/agents/registry.ts`). Anything filed in `knowledge/` is therefore **public on the deployed site**.
  This is acceptable only because the content is public by policy; it must never hold credentials.

**Proposed standard:** per relevant agent, a `sources.md` (official URLs, date checked, one-line takeaway) and an
`examples/` folder whose snippets are executed by a test (for example a Vitest file that imports the snippet), so
"tested" is provable in CI.

### R8. Agent models and personalities — **Completed**
**Evidence:** model per agent in frontmatter (opus 6 for judgement-heavy roles, sonnet 11 for builders, haiku 1 for
the librarian), rationale in `docs/agent-brains.md` and `docs/expert-roster.md`; each agent has a named identity
with **Personality**, **Communication style** and **Working approach** (e.g. `.claude/agents/software-architect.md`,
"Viktor … prefers boring, proven technology").

**Gap:** new A2 roles need the same treatment; models for new roles are a decision (roadmap D-6).

### R9. Direct technical interviews with expert agents before implementation — **Missing**
**Evidence:** no interview records exist. A search for "interview" in `docs/`, `.claude/`, `knowledge/` and
`web/src` finds only unrelated text (`docs/01-aviation-procurement.md`, `LocalAiPanel.tsx`). The execution log
records delegated tasks, not question-and-answer interviews.

**Gap:** before any A2 code, run and record structured interviews (question list, the agent's verbatim answers,
decisions taken) with at least the architect, security reviewer, DevOps engineer, domain expert and the new roles.
Store them in `docs/interviews/` (roadmap Phase 2).

### R10. Supabase auth with email/password, Google sign-in and `super_admin` — **Missing**
**Evidence**
- `docs/decisions/ADR-0002-persistence-localstorage-supabase-deferred.md`: Supabase evaluated and **deferred to
  v2**; "no authentication, so BR-01 segregation of duties is not enforceable in v1"; `@supabase/supabase-js` not
  installed (`web/package.json`).
- No login route in `web/src/App.tsx`; no auth code in `web/src`.

**Gap:** Supabase project, Auth (email/password + Google provider), `profiles`/`user_roles` table with RLS,
`super_admin` bootstrapped server-side only, route guards in the UI, and **server-side** role checks in every
privileged function. ADR-0002 must be superseded.

### R11. Mobile-friendly PWA with installability and offline fallback — **Partially completed**
**Evidence (done):** responsive layout tested at 390×844 with a mobile drawer, Escape-to-close and no horizontal
overflow (`docs/test-report.md` §3.2, checks 12–14; 76/76 e2e).

**Missing:** no web app manifest, no service worker, no PNG/maskable icons (`web/public` has only `favicon.svg`
and `theme-init.js`; `web/index.html` has no manifest link), no offline fallback page, no install prompt.

**Constraints:** the service worker must **not** precache the ≈ 27 MB self-hosted ONNX Runtime WASM or intercept
Hugging Face model downloads (already cached in Cache API `aerotrack-local-models-v1`), and must never cache
authenticated or function responses.

### R12. Agent Console: propose code changes, show diff, commit approved changes — **Partially completed**
**Evidence (done)**
- `/ai-experts` (`web/src/pages/AgentConsolePage.tsx`, `web/src/pages/agentConsole/*`): per-agent chat, "Ask the
  Whole Team" with orchestrator consolidation, Agent Generator with human review/approve, source lists.
- Local AI (`web/src/ai/*`): Gemma 4 E2B via LiteRT-LM (WebGPU), Qwen2.5-0.5B fallback via Transformers.js,
  consent-gated download, crash/stall recovery, figure check (`numberCheck.ts`), sanitising (`sanitize.ts`).
- Read-only, deterministic data-query layer (`web/src/ai/dataQuery.ts`, 11 queries) with documented vs generated
  separation.
- Hand-off to the real repository today is **manual**: "Copy meta-agent command" copies a Claude Code command
  (`AgentGenerator.tsx:75`, `AgentChat.tsx:71`).

**Missing:** structured change proposals against repository files, a diff viewer, an approval workflow, any
GitHub write path, a server component to hold the GitHub credential, and an audit trail of approvals.

### R13. Automatic Netlify redeployment after approved changes — **Requires verification**
**Evidence:** `netlify.toml` (base `web`, `npm run build`, publish `dist`, SPA redirect, security headers);
README "Deploy to Netlify" options A/B; `docs/devops/runbook.md`, `docs/devops/environments.md`.

**Cannot be confirmed from the repository:** whether a Netlify site exists, is linked to GitHub with continuous
deployment on `main`, and its URL. No deployed URL or post-deploy header check is recorded. **Owner to confirm.**
If continuous deployment is linked, a commit to `main` redeploys automatically and no extra credential is needed.

### R14. Secure credential management and server-side authorization — **Partially completed**
**Evidence (done)**
- No secrets by design; `.gitignore` excludes `.env*` except `.env.example`; `scripts/secret-scan.sh` (AWS,
  GitHub `ghp_`/`github_pat_`, `sk-`, Slack, Google, private keys, JWTs, `*.supabase.co`) runs in CI.
- CI gates: `npm audit --omit=dev --audit-level=high`, no inline scripts, **no `VITE_` variables in `src`**.
- Strict CSP, COOP/CORP, HSTS (`netlify.toml`); threat model `docs/security/threat-model.md` (SEC-01..20);
  security review approved v1 and the local-AI re-review (0 Critical/High; S-10 Medium residual: no SRI for the
  LiteRT-LM CDN scripts).

**Missing:** there is **no server side at all**, so there is no server-side authorization. A2 needs Netlify
Functions (or Supabase Edge Functions) that verify the Supabase JWT and the role on every request, secrets stored
only in the hosting provider, and least-privilege GitHub access.

**Conflicts with existing gates (must be changed deliberately, with security sign-off):**
1. CI rule "No `VITE_` variables in `src`" blocks the two **public** Supabase values the browser needs.
2. `secret-scan.sh` flags `[a-z0-9]{20}\.supabase\.co` and JWT-shaped strings in `web/dist`. The project URL will
   be in the built bundle. The scan must treat the Supabase URL and the **publishable** key as public while still
   failing on `sb_secret_`, `service_role` JWTs and GitHub tokens.
3. The CSP `connect-src` must add the Supabase project origin, the external API origins and the GitHub/Google
   endpoints the browser actually calls (Google sign-in redirects through Supabase).

### R15. How It Works and Resources pages — **Partially completed**
**Evidence:** `/resources` (`web/src/pages/ResourcesPage.tsx`) lists libraries, regulatory sources, project links,
local-AI sources and the assignment guide; tests in `ResourcesPage.test.tsx`.
**Missing:** no How It Works page or route (`web/src/App.tsx`, `web/src/components/navigation.ts`). Resources
does not yet list Supabase, PWA, GitHub API, Netlify Functions or the external API sources.

### R16. Testing, deployment and submission evidence — **Partially completed**
**Evidence (done):** `docs/test-report.md` (unit, coverage 88.69 % statements at v1, e2e 76/76 desktop+mobile,
guardrail scan, SEC hooks 10/10, local-AI real inference 17/17, data questions and recovery), security review,
execution log, Playwright scripts in `web/e2e/`, results JSON in `web/e2e/results/`. Current gate: 254/254.
**Missing:** no tests for auth, RLS, role checks, functions, PWA, external API, proposal/diff/commit; no recorded
production URL, header check, Lighthouse PWA audit or screenshots; no submission evidence pack (checklist mapping
each requirement to proof).

---

## 3. Recommended free external data APIs

Selection criteria: genuine value for a materials/repair/logistics desk, no key, browser-callable (CORS) or cheap
to proxy, stable official documentation, and fit with the existing deterministic data-query layer.

| Rank | API | No key? | Business value in AeroTrack | Fit | Notes |
|---|---|---|---|---|---|
| **1** | **Frankfurter** (exchange rates) — https://frankfurter.dev | Yes: "No API key required", public API at `api.frankfurter.dev`; v2 covers 219 currencies, v1 serves ECB data `[VERIFIED]` | Normalise multi-currency quotes and POs to USD for spend KPIs and quote comparison (docs/01 quote normalisation; docs/07 spend) | New data-query `fx_normalised_spend`; needs `quoteCurrency` + rate date on POs/quotes | Store the rate and its date on the record when the PO is approved so history is reproducible |
| **2** | **Nager.Date** (public holidays) — https://date.nager.at | Yes `[REPORTED]`, confirm in docs `[NEEDS VERIFICATION]` | Warn when a promised delivery, customs clearance or vendor TAT end date falls on a holiday in the supplier's country; better ETA realism | Uses existing supplier `country` (ISO-2) — no model change | Low volume, cacheable per country-year; good offline story |
| **3** | **Federal Register API** — https://www.federalregister.gov/developers/documentation/api/v1 | Yes: "APIs do not require API keys" `[VERIFIED]` | "Regulatory watch" on Resources/Alerts: recent FAA rules and airworthiness-directive notices by keyword | Read-only feed; informational links only | Guardrail: show titles and links only, never "applies to this part" or any airworthiness determination. Harald must approve wording |
| 4 | **Open-Meteo** (weather) — https://open-meteo.com | Yes; CORS supported; free for **non-commercial** use, 10,000 calls/day, CC BY 4.0 attribution `[VERIFIED]` | Weather risk at shipment origin/destination for AOG shipments | Needs coordinates for shipment locations (data-model change) | Attribution required; fine for an educational prototype |
| 5 | **aviationweather.gov Data API** — https://aviationweather.gov/data/api/ | No key documented `[VERIFIED]`; CORS `[NEEDS VERIFICATION]` | METAR/TAF at hub airports | Likely needs a Netlify Function proxy | US-centric |
| — | OpenSky Network | Anonymous access limited; REST credentials now OAuth2 client credentials; heavy/operational use needs a licence `[VERIFIED]`/`[REPORTED]` | Flight tracking has little value for procurement/repair | Poor fit | **Not recommended** |

**Recommendation:** integrate **Frankfurter** as the primary API (clear procurement value, deterministic, testable)
and **Nager.Date** as the secondary logistics API. Keep Federal Register as an optional stretch item subject to
Harald's wording review. All three go through one `externalData` module with timeouts, caching (also offline via the
service worker), clear "External data — source, retrieved at" labels and recorded-fixture tests (no live network in
CI).

---

## 4. Agent team for Assignment 2

### 4.1 Existing agents that can support the new requirements
| Requirement | Lead | Support |
|---|---|---|
| Auth, RLS, `super_admin` | Viktor (architecture, ADR), Tomasz (tables, RLS policies) | Zara (threat model, veto), Diego (functions), Nina (login UI) |
| PWA | Nina (implementation), Leila (install/offline UX) | Owen (headers, caching), Rafael (Lighthouse, offline tests) |
| Agent Console code proposals | Viktor (pipeline design) | Diego (functions), Nina (diff UI), Zara (abuse cases), Quinn (agent/skill updates) |
| Netlify redeploy, secrets | Owen | Zara |
| External API | Diego (client), Ingrid (KPI use) | Sofia (FX in quotes), Amara (holidays/logistics), Harald (regulatory wording) |
| How It Works / Resources | Leila, Nina | Pip (links), Priya (narrative) |
| Interviews, evidence pack | Maya (orchestrates), Priya | Pip (filing), Rafael (test evidence) |

### 4.2 Gaps in the roster and recommended new roles
| Proposed agent | Why it is needed | Suggested model |
|---|---|---|
| **identity-access-engineer** (Supabase Auth, OAuth providers, RLS, JWT verification, role bootstrap) | Auth is the highest-risk A2 feature; no current agent owns it end to end, and Diego's prompt assumes an RBAC API that does not exist yet | opus `[ASSUMPTION]` (security-critical) |
| **local-ai-engineer** (Gemma/LiteRT-LM, Transformers.js, prompts, constrained output, evaluation) | The local AI stack (≈ 2,600 lines in `web/src/ai` and `pages/agentConsole`) has no owning agent; code proposals extend it | sonnet, with Viktor reviewing |
| **integration-engineer** (external APIs, GitHub REST API, Netlify Functions, webhooks) | Three new external boundaries; keeps Diego focused on domain logic | sonnet |
| *(optional)* pwa-mobile-engineer | Could be folded into Nina's role; add only if the PWA scope grows | sonnet |

Each new agent needs a definition, personality, preloaded skills, a populated knowledge folder (sources + tested
examples), an entry in the orchestrator allowlist, the roster and the skills matrix, and a passing validation run.

---

## 5. Can the Gemma 4 local AI produce reliable code-change proposals without an Anthropic key?

### 5.1 What the evidence says
| Fact | Source |
|---|---|
| Gemma 4 E2B needs a WebGPU adapter and a 2.34 GB download; it could not run in the WebGPU-less test sandbox. **Correction 2026-12-12:** the owner reports it has run successfully in their Chrome (agent chat; generated agent "Alex") `[REPORTED]` | `docs/local-ai-architecture.md` §2, §6.1 |
| The fallback Qwen2.5-0.5B often fails at structured output: agent JSON failed 3/3 before a few-shot fix; model-based query selection "rarely produced valid JSON"; data explanations "can contain invented figures" | `docs/local-ai-architecture.md` §6.2, §6.7, §6.9; `docs/test-report.md` |
| CPU inference takes tens of seconds per answer | `docs/local-ai-architecture.md` §6.3 |
| Most phones cannot run Gemma 4 E2B in practice (download size, WebGPU availability) | `[ASSUMPTION]`, `docs/local-ai-architecture.md` §2 support table |

### 5.2 Assessment
- **General code changes (multi-file features, refactors): not reliable** with a ≈ 2B-effective-parameter model in
  the browser, and not feasible with the 0.5B fallback `[ASSUMPTION]`, consistent with the measured structured-output
  failures above. Small models commonly produce malformed unified diffs, wrong line numbers and invented APIs.
- **Small, constrained edits: feasible if reliability comes from the pipeline, not the model.** The design that
  makes this safe:
  1. The model never writes a diff. It returns a strict JSON proposal of **search/replace blocks** (or a full
     replacement of one small file) plus a rationale.
  2. Deterministic code applies the blocks (each `search` must match exactly once) and computes the diff (e.g. the
     `diff` npm package). An invalid proposal is shown as a failure, never "repaired" silently.
  3. A **path allowlist** limits scope (e.g. `docs/**`, `knowledge/**`, UI copy/content files, CSS tokens); a
     **denylist** always blocks `.github/workflows/**`, `netlify.toml`, `package*.json`, `scripts/**`, auth and
     function code. Size limits per proposal.
  4. The server function re-validates everything (path, size, base file SHA) — the browser is never trusted.
  5. Changes go to a branch / pull request so **CI (lint, typecheck, 254+ tests, build, secret scan) is the real
     correctness gate** before anything reaches `main`.
  6. A human `super_admin` reviews the diff and approves; every step is audited.
- **No Anthropic API key is required** for this design. The Gemma path stays the default, preserving the local AI
  architecture.

### 5.3 Options for stronger proposals without paid services
| Option | Key needed | Quality | Works on the hosted site | Recommendation |
|---|---|---|---|---|
| A. In-browser Gemma 4 E2B, constrained edits (above) | No | Low–medium for small edits | Yes (WebGPU desktops) | **Default** |
| B. Claude Code subagents in the terminal (existing team, user's subscription) push proposals as `agent/*` branches/PRs; the console lists them, shows the diff and lets `super_admin` approve/merge | No API key (uses the existing Claude Code login) | High | Review/approve: yes; generation: on the developer machine | **Recommended complement**: real expert agents propose, the console governs |
| C. Local Ollama with a coder model (e.g. Qwen2.5-Coder 7B) via a local bridge | No | Medium–high | No (developer machine only) | Optional experiment |
| D. Anthropic API in a Netlify Function | **Yes, paid** | High | Yes | Only as an off-by-default adapter if the instructor's guide requires it `[NEEDS VERIFICATION]` |

---

## 6. Public configuration vs sensitive credentials

| Item | Class | Where it lives | Notes |
|---|---|---|---|
| Supabase project URL | **Public** | Build-time env (e.g. `VITE_SUPABASE_URL`), bundled in the client | Visible to every visitor by design |
| Supabase **publishable** key `sb_publishable_…` (legacy: `anon`) | **Public** | Build-time env, bundled | Safe to expose **only** with RLS on every table `[VERIFIED]` |
| Google OAuth **client ID** | Public | Supabase dashboard (Auth → Providers) | Shown in the Google consent redirect |
| OAuth redirect URLs, site URL | Public | Supabase dashboard; Google Cloud console | Must list production, deploy-preview and localhost URLs |
| External no-key API base URLs | Public | Source code / CSP | — |
| GitHub owner/repo/branch names | Public | Function config | — |
| Supabase **secret** key `sb_secret_…` (legacy: `service_role`) | **Sensitive** | Netlify env, **Functions scope only** | Bypasses RLS; never in the browser, repo or `VITE_*` |
| Google OAuth **client secret** | **Sensitive** | Supabase dashboard only | Never in the repo or Netlify |
| GitHub credential (fine-grained PAT or GitHub App private key + app ID/installation ID) | **Sensitive** | Netlify env, Functions scope only | Single repo; Contents read/write, Pull requests read/write; expiry set |
| Supabase JWT signing secret / JWKS | Sensitive (secret) / public (JWKS) | Supabase | Prefer verifying user tokens via JWKS or `auth.getUser()` server-side |
| Netlify build hook URL (if used) | **Sensitive** | Netlify / GitHub secret | Anyone holding it can trigger builds; not needed with continuous deployment |
| Netlify personal access token (CLI) | **Sensitive** | Developer machine only | Not needed by the app |
| `super_admin` email list | Personal data, not a secret | SQL seed run once in Supabase, **not committed** | Role assignment must be server-side only |

Rules: everything prefixed `VITE_` is public by construction; only the two Supabase public values may use it.
`.env.example` holds dummy values only. No credential is created or stored by the AI team.

---

## 7. Preserving the Assignment 1 application (versioning)

Current state: no tags; `main` = working branch = `2eecc76`.

Recommended (needs approval, D-1 in the roadmap):
1. Annotated tag **`v1.0-assignment-1`** on `2eecc76` (immutable reference for grading).
2. Branch **`release/assignment-1`** from the same commit, protected (no direct pushes, no deletion).
3. GitHub Release "Assignment 1 submission" from the tag, with the test report and security review linked.
4. Keep the Assignment 1 deployment reachable: either a Netlify **branch deploy** of `release/assignment-1`, or a
   second Netlify site pinned to that branch, so the graded URL never changes.
5. A2 work on short-lived feature branches merged into `main` via pull requests with CI; `package.json` version
   moves to `0.2.0` → `2.0.0` at A2 submission, tag `v2.0-assignment-2`.
6. Feature flags/environment checks so the app still runs **without** Supabase configured (local demo mode), which
   preserves the A1 experience and keeps tests deterministic.

---

## 8. Technical risks and expected limitations

| # | Risk / limitation | Impact | Mitigation |
|---|---|---|---|
| T1 | Agent Console write path is a remote-code-change capability | Critical if abused (supply-chain change via CI/Netlify build) | Server-side `super_admin` check, path allow/denylist, PR + CI gate, no workflow/package/config edits, audit log, rate limit, token least privilege and expiry |
| T2 | Small local model quality | Low-quality or invalid proposals | Constrained format, deterministic diff, clear failure states, option B (Claude Code proposals) |
| T3 | Role escalation via client-writable profile | Critical | Roles in a table writable only by the secret key/SQL; RLS denies self-update of role; functions re-check role |
| T4 | Existing CI gates block public Supabase config | Build failures / pressure to weaken scanning | Rewrite the gates precisely (section R14), reviewed by Zara |
| T5 | Service worker caching stale bundles or auth data | Broken updates, data leakage | `NetworkFirst` for navigation with offline fallback, no caching of `/.netlify/functions/*` or Supabase, update prompt, exclude large WASM |
| T6 | Supabase free tier pauses inactive projects `[REPORTED]` (ADR-0002) | Login fails at grading time | Keep-alive plan, demo-mode fallback, check before submission |
| T7 | Google OAuth setup errors (redirect URIs, consent screen in testing mode) | Google sign-in fails for graders | Test with deploy URL; publish consent screen or add test users; document |
| T8 | Netlify deploys `main` without waiting for GitHub Actions | A broken commit could deploy | Merge only via PR after CI passes; branch protection on `main` |
| T9 | Operational data stays in localStorage while users are authenticated | Auth protects the console and admin features, not shared business data | State this explicitly; optional later migration of entities to Postgres (out of A2 core scope) |
| T10 | External API availability/rate limits/terms (e.g. Open-Meteo non-commercial) | Missing data | Caching, timeouts, labelled fallbacks, recorded fixtures for tests |
| T11 | Public bundling of `.claude/` and `knowledge/` | Leak if anyone files sensitive text | Secret scan covers them; policy in knowledge READMEs |
| T12 | Instructor's guide not readable here | Misaligned scope | Owner to confirm requirements and whether a paid AI API is expected |
| T13 | Gemma 4 path not run in the CI/sandbox (corrected 2026-12-12: the owner has run it successfully in Chrome) | Evidence risk, not a functional gap | File a screenshot or recording of the owner's Gemma session as evidence |

---

## 9. Decisions requiring owner approval

Listed with recommendations in [assignment-2-roadmap.md §2](assignment-2-roadmap.md#2-decisions-requiring-your-approval).
In short: versioning strategy; external API choice; data scope of Supabase (auth-only vs data migration); code-proposal
engine (Gemma default + Claude Code branches, no paid API); commit mode (PR + CI vs direct to `main`); GitHub credential
type (fine-grained PAT vs GitHub App); new agents and models; CI/secret-scan gate changes; who is `super_admin`;
confirmation of the Netlify site and the instructor's guide.
