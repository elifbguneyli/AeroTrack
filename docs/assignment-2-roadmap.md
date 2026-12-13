# Assignment 2 — Implementation Roadmap

> **Status update 2026-12-13 - reduced scope (owner decision).** Short, accurate delivery with no new process.
> **Done (committed):** auth (Supabase email/password, Google, TOTP MFA), Frankfurter rates, PWA, How It Works, local data
> safety, self-hosted LiteRT runtime, CI and Netlify configuration. **Done (uncommitted, awaiting review):** agent
> pipeline (Netlify Functions `agent-base`, `proposals`, `proposal-decide`, `proposal-commit`, `proposal-status`,
> `proposal-merge`, migration 0002, `path-policy` workflow). **Owner steps:** [devops/deploy-a2.md](devops/deploy-a2.md).
> **Deferred:** Nager.Date holidays UI, proposal resume after a crash, function rate limits, service-worker kill switch
> automation, client-commit header. The phase table below is the original plan and is not updated for this scope.

Status: **v1.1 — decisions approved by the owner; Phases 0–2 done (preparation only); Q-1…Q-5 and D-12 approved; Phase 3 interviews pending (owner-led); no A2 application features implemented** · Updated: 2026-12-12
Inputs: [assignment-2-gap-analysis.md](assignment-2-gap-analysis.md) · Baseline commit `2eecc76` (254/254 tests, team validation PASS)

Principles: extend, do not rebuild; keep the local AI (Gemma 4 E2B + Qwen fallback) as the default AI; no paid AI
services; no secrets in the repository; every privileged action is authorised **on the server**; educational
prototype guardrails and synthetic data rules apply throughout.

## 0. Status at a glance (2026-12-12)

| Phase | Status | Evidence |
|---|---|---|
| 0 Preserve A1 | **Done 2026-12-12** (owner configuration; see D-12 below). Earlier note: branch `release/assignment-1` pushed at `2eecc76`; annotated tag `v1.0-assignment-1` created locally but the push was refused (HTTP 403) by this session's git proxy → **owner creates the tag** on GitHub (Releases → new tag on `2eecc76`). Netlify wiring could not be read from here → owner checklist | [ADR-0007](decisions/ADR-0007-assignment-1-preservation-and-deployment.md), [a2-04 §4](research/a2-04-netlify-deployment.md) |
| 1 Official-docs research | **Done** | [research/README.md](research/README.md) (a2-01 … a2-08) |
| 2 Team and knowledge | **Done** — 23 agents, 32 skills, 23 knowledge folders, 28/28 examples pass, validator PASS | [expert-roster.md](expert-roster.md) §2a, [knowledge-examples-results.md](assignment-2/knowledge-examples-results.md) |
| 3 Interviews | **In progress (owner-led), starting 2026-12-12** — the owner runs them in a new Claude Code session and captures screenshots | [interviews/README.md](interviews/README.md) |
| 4–9 | Not started | — |

### Owner decisions recorded 2026-12-12

| ID | Decision |
|---|---|
| D-1 | **Approved:** tag + release branch. Verify Netlify wiring before any change that could affect the live A1 app. |
| D-2 | **Approved:** Frankfurter (exchange rates) + Nager.Date (supplier-country holidays), both with real operational value. Note: Nager.Date moved to `nagerholidays.com` API v4; non-profit use is free, commercial use needs sponsorship ([a2-01](research/a2-01-external-data-apis.md)). |
| D-3 | **Approved:** Supabase for auth, roles and audit only; business data stays local. |
| D-4 | **Approved:** Gemma 4 primary + Claude Code proposal branches; no paid Anthropic API. **Owner correction:** Gemma 4 E2B has run successfully in the owner's Chrome (chat with agents; generated an agent "Alex"). This sandbox's lack of WebGPU is not evidence against that. |
| D-5 | **Approved:** pull requests, automated gates, explicit `super_admin` approval, controlled merge, then Netlify redeploy. |
| D-6 | **Approved with change:** mapped to the instructor's 12 roles (see [expert-roster.md §2a](expert-roster.md)). New: Ines (API integration), Sienna (Supabase Auth), Mateo (Mobile/PWA), Arjun (Agent Console **and** local AI owner), Sable (Liquid Glass UI). Adapted: Wren (was Leila), Zara (Security Engineer), Owen (Netlify Engineer), Rafael (QA Engineer). Supersedes the "identity-access / local-ai / integration engineer" proposal below. |
| D-7 | **Approved in principle:** fine-grained, single-repo, expiring GitHub token, server-side only. Not created or requested yet. |
| D-8 | **Approved:** allow only the public Supabase URL and publishable key; keep all other secret-scan rules. |
| D-9 | **Approved:** the owner appoints their own account as `super_admin` manually. |
| D-10 | **Approved:** ordinary users cannot chat with privileged agents, propose or approve code changes, or change their own roles. |
| D-11 | **Answered:** live A1 site is https://aerotrack-mro.netlify.app and has received updates from `main`. The guide uses the Claude API; AeroTrack keeps local AI as a **documented architectural deviation** ([ADR-0006](decisions/ADR-0006-local-ai-instead-of-claude-api.md)), not as an instructor-approved change. |

### Phase 2 questions — answered by the owner 2026-12-12

| ID | Question | Owner decision |
|---|---|---|
| Q-1 | Agent Console and local AI under one agent? | **Approved:** Arjun owns both the Agent Console and the local AI architecture (Gemma 4 E2B primary, Qwen fallback). |
| Q-2 | Leila → Wren rename? | **Approved:** Wren (id `ux-ui-designer` unchanged; A1 records keep "Leila"). |
| Q-3 | Knowledge examples in CI? | **Approved and done:** `node scripts/run-knowledge-examples.mjs --no-write` runs in `.github/workflows/ci.yml` and in `npm run check`. |
| Q-4 | When to protect the A1 deploy? | **Approved:** before the first A2 merge into `main`. Owner also asked to evaluate a **separate Netlify site for A2** → evaluated in [ADR-0007 Amendment A](decisions/ADR-0007-assignment-1-preservation-and-deployment.md); recommendation: second site for A2, A1 site pinned to `release/assignment-1`. **Owner decision pending (D-12).** |
| Q-5 | ADR renumbering? | **Approved:** ADR-0006 = local AI deviation, ADR-0007 = A1 preservation and deployment. Planned Phase 3 ADRs: **ADR-0008** auth and roles (supersedes ADR-0002 for auth), **ADR-0009** server-side functions and secrets, **ADR-0010** PWA caching, **ADR-0011** external data (incl. Nager.Date terms), **ADR-0012** agent change pipeline. |

### Additional owner requirements (2026-12-12)
- **Nager.Date terms:** free only for private/non-profit use; commercial use needs sponsorship. AeroTrack is a
  non-commercial educational prototype, so use is permitted. Documented in
  [a2-01 §2](research/a2-01-external-data-apis.md) and the `external-api-integration` skill; it is a release-gate
  item (Phase 9) and must be re-approved before any commercial or production use.
- Preserve the Gemma 4 architecture; no paid AI APIs (ADR-0006).
- No A2 application features, no merge into `main`, no production deployment changes until the owner approves
  implementation.

### D-12 — Netlify topology (approved 2026-12-12)

**Two separate Netlify sites.** A1 stays at https://aerotrack-mro.netlify.app, built from `release/assignment-1`
(locked, previews off, no A2 credentials). A2 gets a new project, preferably `aerotrack-v2`
(https://aerotrack-v2.netlify.app/, confirmed by the owner), built from `main` with Deploy Previews. All A2
credentials are isolated on the A2 project and in Supabase. The owner configures Netlify and GitHub manually using
[devops/netlify-two-site-setup.md](devops/netlify-two-site-setup.md); record in [ADR-0007 Amendment A](decisions/ADR-0007-assignment-1-preservation-and-deployment.md).

**Owner actions — completed 2026-12-12:**

| Item | State (2026-12-12) | Verified by |
|---|---|---|
| Release / tag | GitHub release "AeroTrack V1 – Assignment 1", tag `v1.0-assignment-1` → `2eecc76` (target `release/assignment-1`), published 2026-12-12 | `gh api` (tag ref + release) `[VERIFIED]` |
| Ruleset "Protect Assignment 1" | Active on `refs/heads/release/assignment-1`: restrict deletions, block force pushes, restrict updates | `gh api` rulesets `[VERIFIED]` |
| Ruleset "Protect Main" | Active on the default branch: restrict deletions, block force pushes, pull request required, required status check `build` | `gh api` rulesets `[VERIFIED]` |
| A1 site `aerotrack-mro` | https://aerotrack-mro.netlify.app/ — published deploy locked (auto publishing **disabled**), builds **disabled** (stopped). Production branch could **not** be changed to `release/assignment-1` in the current Netlify UI, so the site is still linked to `main` | Owner report `[REPORTED]` (Netlify not reachable from the sandbox) |
| A2 site `aerotrack-v2` | https://aerotrack-v2.netlify.app/ — separate Netlify project, production branch `main`, Deploy Previews for pull requests **enabled** | Owner report `[REPORTED]` |

Deviation: the A1 production branch could not be changed in the new Netlify UI; builds stopped + deploy locked are the
compensating controls ([ADR-0007](decisions/ADR-0007-assignment-1-preservation-and-deployment.md) "Implementation status").

---|---|---|
| Q-1 | Keep Agent Console and local AI under one agent (Arjun), or split out a separate local-AI engineer? | Keep one owner (shared files, fewer handoffs) |
| Q-2 | Accept the Leila → Wren rename (id `ux-ui-designer` unchanged)? | Accept; A1 records keep "Leila" |
| Q-3 | Add `node scripts/run-knowledge-examples.mjs` to CI? | Yes, in the Phase 4 CI PR (it is offline and takes < 1 s) |
| Q-4 | When to lock the A1 production deploy ("stop auto publishing")? | Before the first A2 merge to `main` |
| Q-5 | Planned ADR numbers: ADR-0006/0007 are now used (local AI deviation; A1 preservation). Phase 3 ADRs become ADR-0008 … ADR-0012 | Accept renumbering |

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
| 4 | Auth, server-side authorization, secrets, CI gates | Sienna, Tomasz, Diego, Nina, Owen, Zara | Create Supabase project + Google OAuth client; set secrets in dashboards | Login works; RLS/role tests pass; Zara sign-off |
| 5 | PWA | Mateo, Wren, Sable, Nina, Owen | — | Installable; offline fallback; Lighthouse PWA checks |
| 6 | External data API | Ines, Diego, Sofia/Amara, Ingrid | — | Labelled external data, cached, fixture tests |
| 7 | Agent Console change pipeline + GitHub + auto-deploy | Arjun, Viktor, Owen, Sienna, Nina, Zara | Create GitHub credential; set in Netlify | Propose → diff → approve → PR/commit → CI → deploy, audited |
| 8 | How It Works and Resources | Wren, Sable, Nina, Priya, Pip | — | Pages live, links checked |
| 9 | Verification, security review, release, evidence pack | Rafael, Zara, Harald, Owen, Maya | Final review; submit | Go/no-go; `v2.0-assignment-2`; evidence index |

Phases 5, 6 and 8 are independent of each other and can run in parallel after Phase 4's foundation (routing,
config module, CSP approach) is merged. Phase 7 depends on Phase 4.

---

## 2. Decisions as originally proposed (kept for the record; see §0 for the approved versions)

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
> **Status 2026-12-12: done.** Release `v1.0-assignment-1` published by the owner; rulesets active; A1 builds stopped and deploy locked; A2 site live (see §0 D-12). Earlier: `release/assignment-1` pushed; tag push refused by the session proxy → owner action. Owner
> checklist (Netlify site → Build & deploy: linked repo, production branch, base dir `web`; lock the current published
> deploy; optional branch deploy of `release/assignment-1`; branch protection on `main`) is in
> [a2-04 §4](research/a2-04-netlify-deployment.md). Nothing in production was changed. Separate-site evaluation (Q-4): ADR-0007 Amendment A, decision D-12.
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
> **Done 2026-12-12** with these differences: the skill set is `supabase-auth-rls`, `server-side-authorization-secrets`
> (merges the planned `server-side-authorization` and `secrets-and-config`), `pwa-offline`, `external-api-integration`,
> `agent-change-pipeline`, `local-ai-runtime`, `apple-design-language`; knowledge folders use `reference-notes.md`
> instead of `sources.md`; executable examples run with `node scripts/run-knowledge-examples.mjs` (28/28 pass), not
> yet in `npm run check` (Q-3).
- Knowledge folders (all relevant agents, not only new ones): `sources.md` (official URLs, date checked, takeaway)
  and `examples/` with small snippets **executed by a Vitest file** (e.g. role-check helper, path allowlist,
  search/replace applier, FX normalisation, manifest validation). Pip files and indexes them.
- **Exit:** `validate_team.py` PASS; example tests run in `npm run check`.

### Phase 3 — Direct technical interviews before implementation
> **Updated 2026-12-12:** the **owner** conducts the interviews in a new Claude Code session (`claude --agent <id>`)
> and captures screenshots; agents must not conduct them on the owner's behalf. Prepared questions for Viktor, Ines,
> Zara, Mateo and Arjun are in [interviews/](interviews/README.md). Role names below are the original plan:
> identity-access-engineer = Sienna, local-ai-engineer = Arjun, integration-engineer = Ines, Leila = Wren.
> The ADRs listed below are renumbered (Q-5 approved): ADR-0008 auth and roles, ADR-0009 functions and secrets,
> ADR-0010 PWA caching, ADR-0011 external data, ADR-0012 agent change pipeline; versioning and release is already
> ADR-0007.
- Original plan: Maya runs structured interviews, each recorded verbatim with questions, answers and resulting decisions in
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
- Zara: A2 security review and sign-off; Harald: compliance review; Wren and Sable: UX and visual review.
- Owen: production deploy, header/CSP check on the live URL, rollback test, Supabase keep-alive check.
- Evidence pack `docs/assignment-2-evidence.md`: requirement → proof (file, test, screenshot, URL, commit),
  interview list, agent execution log, live URLs (A1 and A2), screenshots/video of login, Google sign-in, install,
  offline, external data, proposal → diff → approve → commit → redeploy.
- Tag `v2.0-assignment-2`; GitHub Release.
- External-data terms gate: confirm AeroTrack is still non-commercial (Nager.Date terms); otherwise sponsor or
  replace the holiday source before release.
- Netlify topology per D-12: aerotrack-mro.netlify.app still serving A1; the A2 project URL serving the release.
- **Exit:** go/no-go recorded; you submit.

---

## 4. Credentials checklist (created and stored by you, never by the agents)

| Credential | Created in | Stored in | Used by |
|---|---|---|---|
| Supabase project URL, publishable key (public) | Supabase dashboard | **A2 Netlify project only** (Builds scope) and local `.env` (git-ignored) | Browser |
| Supabase secret key | Supabase dashboard | **A2 Netlify project only**, Functions scope, production context | Functions |
| Google OAuth client ID + secret | Google Cloud console | Supabase Auth provider settings only | Supabase Auth |
| GitHub fine-grained PAT (single repo; Contents + Pull requests read/write; expiry) | GitHub settings | **A2 Netlify project only**, Functions scope, production context | Commit function |

The A1 project (`aerotrack-mro`) never receives any of these values (D-12).

---

## 5. Out of scope for Assignment 2 (unless you decide otherwise)
- Migrating procurement/repair/logistics records from localStorage to Postgres (D-3 b).
- Paid AI APIs (Anthropic, OpenAI or others); kept only as an optional, disabled adapter if required by the guide.
- Any airworthiness, customs or export-control determination from external data or AI output.
