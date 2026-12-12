# Assignment 2 — Implementation Roadmap

Status: **Draft for owner review — no implementation has started** · Date: 2026-12-12
Inputs: [assignment-2-gap-analysis.md](assignment-2-gap-analysis.md) · Baseline commit `2eecc76` (254/254 tests, team validation PASS)

Principles: extend, do not rebuild; keep the local AI (Gemma 4 E2B + Qwen fallback) as the default AI; no paid AI
services; no secrets in the repository; every privileged action is authorised **on the server**; educational
prototype guardrails and synthetic data rules apply throughout.

---

## 1. Phase overview

The order follows the instructor's pattern as summarised in the brief: idea → research from official docs → expert
team and knowledge → interviews → build → test → deploy → evidence. Each phase ends with a gate the owner can check.

| Phase | Goal | Lead agents | Owner action needed | Gate |
|---|---|---|---|---|
| 0 | Preserve Assignment 1 | Owen, Maya | Approve D-1; confirm Netlify site | Tag + release branch + A1 URL recorded |
| 1 | Scope and official-docs research | Priya, Viktor, Zara, new roles | Approve D-2..D-5 | A2 requirements + research notes with sources |
| 2 | Team extension and knowledge folders | Quinn, Pip | Approve D-6 | Validation PASS; sources + tested examples in CI |
| 3 | Expert interviews and ADRs | Maya with each expert | Read and confirm decisions | `docs/interviews/*` + ADR-0006..0011 accepted |
| 4 | Auth, server-side authorization, secrets, CI gates | identity-access-engineer, Tomasz, Diego, Nina, Owen, Zara | Create Supabase project + Google OAuth client; set secrets in dashboards | Login works; RLS/role tests pass; Zara sign-off |
| 5 | PWA | Nina, Leila, Owen | — | Installable; offline fallback; Lighthouse PWA checks |
| 6 | External data API | integration-engineer, Diego, Sofia/Amara, Ingrid | — | Labelled external data, cached, fixture tests |
| 7 | Agent Console change pipeline + GitHub + auto-deploy | Viktor, local-ai-engineer, integration-engineer, Nina, Zara | Create GitHub credential; set in Netlify | Propose → diff → approve → PR/commit → CI → deploy, audited |
| 8 | How It Works and Resources | Leila, Nina, Priya, Pip | — | Pages live, links checked |
| 9 | Verification, security review, release, evidence pack | Rafael, Zara, Harald, Owen, Maya | Final review; submit | Go/no-go; `v2.0-assignment-2`; evidence index |

Phases 5, 6 and 8 are independent of each other and can run in parallel after Phase 4's foundation (routing,
config module, CSP approach) is merged. Phase 7 depends on Phase 4.

---

## 2. Decisions requiring your approval

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D-1 | Preserve Assignment 1 | (a) tag + protected `release/assignment-1` branch + pinned A1 deploy; (b) tag only; (c) separate repository | **(a)** |
| D-2 | External APIs | Frankfurter, Nager.Date, Federal Register, Open-Meteo, aviationweather.gov | **Frankfurter (primary) + Nager.Date (secondary)**; Federal Register as optional stretch after Harald's wording review |
| D-3 | Supabase scope | (a) Auth + roles + proposals/audit tables only; operational data stays in localStorage; (b) also migrate all entities to Postgres | **(a)** for A2 — lower risk, preserves A1 behaviour; (b) recorded as backlog |
| D-4 | Code-proposal engine | (A) in-browser Gemma, constrained edits; (B) Claude Code subagents push `agent/*` branches, console reviews/approves; (C) local Ollama; (D) Anthropic API (paid) | **A as default + B as complement**; no paid API. D only if the guide strictly requires it |
| D-5 | Commit mode after approval | (a) function creates branch + PR, CI runs, approve-and-merge to `main` → Netlify deploys; (b) direct commit to `main` | **(a)** — CI stays the correctness gate; Netlify deploy previews give a visible check before merge |
| D-6 | New agents and models | identity-access-engineer, local-ai-engineer, integration-engineer, optional pwa-mobile-engineer | **Add the first three** (opus / sonnet / sonnet); fold PWA into Nina |
| D-7 | GitHub credential | (a) fine-grained PAT, single repo, Contents + Pull requests read/write, 90-day expiry; (b) GitHub App with installation token | **(a)** for the assignment (simpler); document (b) as the production path |
| D-8 | CI/secret-scan changes | Allow `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` only; keep failing on `sb_secret_`, `service_role` JWTs, GitHub tokens | **Approve**, with Zara's review in the same PR |
| D-9 | `super_admin` bootstrap | (a) SQL insert run once by you in the Supabase SQL editor; (b) env-var email allowlist read by functions | **(a)**, never client-assignable; your email is not committed |
| D-10 | Sign-up policy | Open sign-up (new users get `viewer`) vs invite-only | **Open sign-up as `viewer`**; console write actions only for `super_admin` |
| D-11 | Confirmations | Live Netlify site linked to GitHub `main`? Instructor guide requirements (link is not readable from here)? | **Owner to confirm** before Phase 1 ends |

---

## 3. Phases in detail

### Phase 0 — Preserve Assignment 1
- Tag `v1.0-assignment-1` on `2eecc76`; create protected `release/assignment-1`; GitHub Release with links to the
  test report and security review.
- Record the A1 Netlify URL; enable a branch deploy (or a second site) pinned to `release/assignment-1`.
- Branch protection on `main`: pull request required, CI required.
- **Exit:** tag, branch and A1 URL listed in `docs/assignment-2-evidence.md` (created in this phase).

### Phase 1 — Scope and research from official documentation
- Priya: A2 requirements (`A2-FR-*`, `A2-NFR-*`) and acceptance criteria per requirement R1–R16; business value of
  each A2 feature for a materials team.
- Research notes, each with official URLs and the date checked, in `docs/research/`:
  Supabase Auth (password, Google provider, PKCE redirect flow), RLS, API keys (publishable/secret, legacy
  deprecation in early 2027), JWT verification server-side; Google OAuth client and consent screen; web app manifest,
  service workers, Workbox/`vite-plugin-pwa`; Netlify Functions, environment-variable scopes, deploy previews,
  continuous deployment; GitHub REST API (contents, git refs/trees, pulls), fine-grained PAT permissions;
  the chosen external APIs (terms, limits, CORS); diff libraries.
- **Exit:** requirements approved by you; every research note has sources.

### Phase 2 — Team extension and knowledge folders
- Quinn (meta-agent) creates the approved new agents with personalities, models, skills and knowledge folders;
  updates the orchestrator allowlist, `docs/expert-roster.md`, `docs/skills-matrix.md`, `docs/agent-brains.md`,
  `CLAUDE.md`, `docs/agent-changelog.md`.
- New skills: `supabase-auth-rls`, `server-side-authorization`, `pwa-offline`, `external-api-integration`,
  `agent-change-pipeline`, `secrets-and-config`. Update `security-review-checklist` and `devops-ci-cd` for a
  backend with secrets.
- Knowledge folders (all relevant agents, not only new ones): `sources.md` (official URLs, date checked, takeaway)
  and `examples/` with small snippets **executed by a Vitest file** (e.g. role-check helper, path allowlist,
  search/replace applier, FX normalisation, manifest validation). Pip files and indexes them.
- **Exit:** `validate_team.py` PASS; example tests run in `npm run check`.

### Phase 3 — Direct technical interviews before implementation
- Maya runs structured interviews, each recorded verbatim with questions, answers and resulting decisions in
  `docs/interviews/YYYY-MM-DD-<agent>.md`:
  - Viktor: A2 architecture, function boundaries, config module, proposal pipeline.
  - identity-access-engineer + Tomasz: auth flows, tables, RLS policies, role bootstrap.
  - Zara: threat model update (STRIDE for auth, functions, GitHub write path, PWA cache), required gates.
  - Owen: Netlify env scopes, functions build, CI changes, deploy previews, rollback.
  - local-ai-engineer: Gemma feasibility for constrained edits, evaluation set, failure handling.
  - integration-engineer + Sofia/Amara: external API value, data-model changes, fallbacks.
  - Harald: wording for external regulatory data and agent-proposed text changes.
  - Leila: login, install prompt, offline page, diff review UX, How It Works page.
- Decisions recorded as ADRs: ADR-0006 auth and roles (supersedes ADR-0002 for auth), ADR-0007 server-side
  functions and secrets, ADR-0008 PWA caching, ADR-0009 external data, ADR-0010 agent change pipeline,
  ADR-0011 versioning and release.
- **Exit:** you confirm the interview outcomes; ADRs accepted.

### Phase 4 — Authentication, server-side authorization, secrets, CI gates
- **You** create: Supabase project; Google Cloud OAuth client (client secret entered only in Supabase); redirect
  URLs for production, deploy previews and localhost. The team never handles secret values.
- Database: `profiles`, `user_roles` (`viewer`, `super_admin`), `agent_proposals`, `audit_events`; RLS on every
  table; role changes only through SQL / secret key; migration files committed (no data, no emails).
- Client: `@supabase/supabase-js`, config module that reads only the two public values and falls back to **demo
  mode** when they are absent (A1 experience preserved, tests deterministic); login/sign-up/reset pages; Google
  button; route guard for admin areas; session display and sign-out.
- Server: Netlify Functions directory with a shared `requireRole('super_admin')` that verifies the user token
  server-side and reads the role from the database — never from client input.
- CI and scan changes per D-8; `.env.example` with dummy values; CSP updated for the Supabase origin.
- **Exit:** unit tests for guards and role checks; function tests for 401/403/200; RLS policy tests (SQL);
  Zara's review with no Critical/High.

### Phase 5 — Progressive Web App
- Manifest (name, short name, theme colours, `display: standalone`, start URL, scope), PNG icons 192/512 and a
  maskable icon, Apple touch icon.
- Service worker via `vite-plugin-pwa` (Workbox): precache the app shell only; **exclude** ONNX Runtime WASM and
  model files; never cache `/.netlify/functions/*`, Supabase or GitHub responses; navigation fallback to an
  offline page; update prompt.
- Install button (where `beforeinstallprompt` is supported) plus iOS "Add to Home Screen" guidance.
- **Exit:** Lighthouse/Chrome installability checks pass; Playwright offline test (load, go offline, reload →
  offline fallback; cached pages and localStorage data still work); mobile e2e still 100 %.

### Phase 6 — External data API
- `externalData` module: typed clients, timeouts, retry once, cache with retrieval timestamp, CSP additions.
- Frankfurter: optional quote/PO currency; normalised USD value with the rate and its date stored on approval;
  new data-query `fx_normalised_spend` usable by AI Experts (deterministic, not model-computed).
- Nager.Date: holiday warnings on PO promised dates, shipment ETAs and RO expected completion, based on the
  supplier's `country`.
- UI labels "External data — <source>, retrieved <time>"; offline shows the last cached value or "Unavailable".
- **Exit:** fixture-based unit tests (no live network in CI); one recorded live smoke run as evidence;
  Harald/Sofia/Amara review.

### Phase 7 — Agent Console code-change pipeline, GitHub commit, Netlify redeploy
1. **Propose:** an agent (local Gemma, or a Claude Code subagent per D-4 B) produces a structured proposal: target
   files, search/replace blocks or small full-file content, rationale, risk notes, the agent's name.
2. **Validate (browser + server):** path allowlist/denylist, size limits, each search block matches exactly once
   against the current file at a known base SHA, guardrail wording scan, secret scan.
3. **Diff:** deterministic unified diff rendered side by side; failures shown clearly, never auto-repaired.
4. **Approve:** only `super_admin`; approval and reviewer stored in `agent_proposals` and `audit_events`.
5. **Commit:** Netlify Function (server-side role check) uses the GitHub credential to create branch
   `agent/<proposal-id>`, commit, and open a pull request (D-5 a).
6. **CI + preview:** GitHub Actions runs `npm run check` and scans; Netlify builds a deploy preview.
7. **Merge → deploy:** `super_admin` clicks "Merge" after green CI; Netlify continuous deployment redeploys `main`
   automatically; the console shows the deploy status/link.
- Gemma evaluation set (e.g. 20 small edit tasks) with a measured validity rate; results recorded honestly.
- **Exit:** e2e test of the full flow against a test repository or branch with mocked GitHub in CI; one real,
  recorded run on the actual repository; Zara's abuse-case review (forged role, path traversal, workflow edits,
  replay, oversized payloads, prompt injection via repository content).

### Phase 8 — How It Works and Resources
- How It Works: architecture diagram (browser, local AI, Supabase, Netlify Functions, GitHub, Netlify deploy),
  the agent team and orchestrator, the proposal → approval → deploy flow, the security model (public vs secret
  values), data sources and limitations, the educational disclaimer.
- Resources: add Supabase, Google OAuth, PWA, Netlify Functions, GitHub API and external API documentation;
  interviews, ADRs and the evidence pack.
- **Exit:** page tests, link check by Pip, guardrail scan clean.

### Phase 9 — Verification, release and submission evidence
- Rafael: A2 test plan and report (unit, function, RLS, e2e desktop/mobile, offline, external API fixtures,
  proposal pipeline), coverage ≥ the v1 baseline.
- Zara: A2 security review and sign-off; Harald: compliance review; Leila: UX review.
- Owen: production deploy, header/CSP check on the live URL, rollback test, Supabase keep-alive check.
- Evidence pack `docs/assignment-2-evidence.md`: requirement → proof (file, test, screenshot, URL, commit),
  interview list, agent execution log, live URLs (A1 and A2), screenshots/video of login, Google sign-in, install,
  offline, external data, proposal → diff → approve → commit → redeploy.
- Tag `v2.0-assignment-2`; GitHub Release.
- **Exit:** go/no-go recorded; you submit.

---

## 4. Credentials checklist (created and stored by you, never by the agents)

| Credential | Created in | Stored in | Used by |
|---|---|---|---|
| Supabase project URL, publishable key (public) | Supabase dashboard | Netlify env (build) and local `.env` (git-ignored) | Browser |
| Supabase secret key | Supabase dashboard | Netlify env, Functions scope only | Functions |
| Google OAuth client ID + secret | Google Cloud console | Supabase Auth provider settings only | Supabase Auth |
| GitHub fine-grained PAT (single repo; Contents + Pull requests read/write; expiry) | GitHub settings | Netlify env, Functions scope only | Commit function |

---

## 5. Out of scope for Assignment 2 (unless you decide otherwise)
- Migrating procurement/repair/logistics records from localStorage to Postgres (D-3 b).
- Paid AI APIs (Anthropic, OpenAI or others); kept only as an optional, disabled adapter if required by the guide.
- Any airworthiness, customs or export-control determination from external data or AI output.
