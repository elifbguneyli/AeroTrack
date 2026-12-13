# AeroTrack V2: implementation plan and Wave 1 briefs (Maya, 2026-12-13)

**Tool check:** I don't have an Agent tool in this session, so I can't dispatch anyone. This report has the full plan and dispatch-ready briefs for Wave 1. I edited no repository files and did not commit or push. I did not write agent memory either, because `.claude/agent-memory/` is in the repo; I'll save memory once edits are allowed.

**What I read:** the owner brief and the four interviews (Viktor, Ines, Zara, Mateo) in the scratchpad; CLAUDE.md; `knowledge/orchestrator/`; the roadmap, the gap analysis, `docs/decisions/`, `docs/interviews/README.md` and Arjun's questions; the `web/` tree; `netlify.toml`, `ci.yml`, `package.json`; and `persistence.ts`, `store.ts`, `models.ts` and `SettingsPage.tsx`.

**IDs used in this plan**
- **OD-n:** owner brief decision n (1–15).
- **R-n:** requirements in `docs/assignment-2-gap-analysis.md`.
- **A2-S-nn:** Zara's findings.
- **D-n, Q-n:** roadmap decisions.
- **SD-n:** Zara's decision items.
- FR/BR/NFR IDs from `docs/10` where they apply.

I'm not adding a Priya requirements WP. The owner brief fixes the scope, and OD/R IDs are enough to trace it (no scope expansion).

---

## 0. Planning decisions (one line each)

| # | Decision | Reason |
|---|---|---|
| P-1 | **ADR set:** 0008 auth/roles/MFA/previews (Sienna); 0009 Functions, secrets, fail-closed, origin, kill switch (Viktor); 0010 PWA caching/update/kill switch (Viktor, from Mateo's interview); 0011 external data and multi-currency (Viktor, from Ines's interview); 0012 agent change pipeline (Arjun); **new 0013** local data safety (Viktor); **new 0014** local AI runtime integrity (Arjun). | Q-5 numbering kept. The new topics (OD-7, OD-13) get their own ADRs instead of overloading others. |
| P-2 | **One owner per shared file:** `netlify.toml`, `.github/**`, `scripts/secret-scan.sh` and the `package.json` *scripts* belong to Owen. `package.json` dependencies may change in only one WP per wave (named below). `App.tsx` and `navigation.ts` may be touched by only one WP per wave. | This prevents parallel edit conflicts. |
| P-3 | Peer review goes into a new file per review, `docs/reviews/a2/<WP>-<reviewer-id>.md`. Reviewers never edit the deliverable they review. | This gives evidence of peer review, with no file conflicts. |
| P-4 | Gemma may propose **Class A and A+** only. **Qwen never proposes.** Class B comes only from Claude Code branches. Class C is never merged by the app. | OD-12, OD-15, Zara SD-1, and the owner's Agent Console section. |
| P-5 | **Previews run in demo mode by default:** `VITE_SUPABASE_*` is set for the production context only. Privileged functions return 503 off production. Sienna confirms this in ADR-0008. | OD-14 and A2-S-10. It's the simplest technical way to keep `super_admin` off previews. |
| P-6 | The shared policy module is one plain-ESM file plus a `.d.ts` in `web/shared/`, imported by the browser, the functions and the CI script, with no new dependency. | OD-15. Arjun confirms the format in ADR-0012. |
| P-7 | **No diff library.** We port Arjun's tested line-diff (Viktor decision 12, alternative) and implement SHA-256 in-house with test vectors. | No new supply-chain items. The `package.json` dependency changes are then only `@supabase/supabase-js` and `vite-plugin-pwa`. |
| P-8 | Contingency **WP2.6** (an allowlisted Frankfurter proxy) is built **only if** the owner's live CORS probe fails. | OD-3 and A2-S-14. |

---

## 1. Master plan (work packages)

Every code WP is accepted only when all of these pass: `cd web && npm run check`, `node scripts/run-knowledge-examples.mjs`, the guardrail self-check, the secret scan, all existing tests (254 at baseline), and the peer review. "May touch" is exclusive within that WP's wave.

### Phase 1: Architecture, security foundations, data-loss prevention, configuration

| WP | Owner | Reviewer(s) | Depends on | Outputs / may touch (exact) | Acceptance / tests |
|---|---|---|---|---|---|
| WP1.0 | Maya (main session writes) | Owner | none | `docs/plans/2026-12-13-a2-implementation.md` (this plan), `docs/plans/status.md`, roadmap §0 status rows | Plan saved; roadmap shows that implementation is authorised |
| WP1.1 | Pip | Maya (diff against source) | none | `docs/interviews/2026-12-12-{software-architect,api-integration-engineer,security-reviewer,pwa-mobile-engineer}.md`, `docs/interviews/2026-12-13-owner-decisions.md`, `docs/interviews/README.md` | Verbatim (a header block only is added); secret scan clean; README status updated |
| WP1.2 | Viktor | Zara (0009), Mateo (0010, 0013), Ines (0011), Tomasz (0013) | none | `docs/decisions/ADR-0009-*.md`, `ADR-0010-*.md`, `ADR-0011-*.md`, `ADR-0013-*.md`, `docs/architecture/overview.md`; header-only status note on `ADR-0004` (D3 superseded in part) | ADR template; owner decisions cited; Mermaid diagrams; no open contradictions with the interviews |
| WP1.3 | Sienna | Zara, Viktor | none | `docs/decisions/ADR-0008-*.md`, `docs/devops/owner-setup-supabase-google.md`; header-only status note on `ADR-0002` | Resolves the five Sienna items (§3); gives exact owner steps; no secrets |
| WP1.4 | Arjun | Zara, Viktor | none | `ADR-0012-*.md`, `ADR-0014-*.md`, `docs/architecture/version-json-contract.md`, `knowledge/agent-console-engineer/examples/01-validate-and-apply-proposal.example.mjs` (A2-S-06 fix), `knowledge/agent-console-engineer/reference-notes.md` | Resolves the five Arjun items (§3); example passes with the traversal set; examples runner green |
| WP1.5 | Zara | Viktor | none | `docs/security/threat-model.md` (A2 section appended), `docs/security/a2-findings-register.md`, `docs/security/a2-go-no-go-gate.md` | 20 findings mapped to WPs; 13-item gate; no exploit detail beyond design level |
| WP1.6 | Diego | Tomasz, Rafael | none | `web/src/data/{persistence,store,storage,index}.ts`, new `web/src/data/backup.ts`, tests in `web/src/data/*.test.ts` | Forward guard, multi-tab safety, rollback safety, pre-migration backup, validated import/export API (brief below) |
| WP1.7 | Owen | Zara (mandatory, D-8), Viktor | WP1.2, 1.3, 1.4 accepted | `.env.example`, `web/src/config/publicConfig.ts` (+test), `.github/workflows/ci.yml` (two-name `VITE_` allowlist, SHA-pinned actions, A2-S-16), `scripts/secret-scan.sh` (+`sb_secret_`, exact-host rule) and new `scripts/secret-scan-selftest.sh` (negative tests, A2-S-07), `netlify.toml` (no-cache on `/sw.js`, `/index.html`, `/version.json`, `/manifest.webmanifest`, `/offline.html`; jsDelivr removed from CSP per ADR-0014), `web/package.json` scripts (version.json writer, LiteRT copy hook), new `web/scripts/write-version-json.mjs`, `web/vite.config.ts` (`__APP_COMMIT__` define only), `docs/devops/environments.md`, `docs/devops/runbook.md` (kill switch, rollback) | Demo mode when the public config is absent; the negative tests fail as intended; version.json matches the contract; CI green |
| WP1.8 | Arjun | Zara, Rafael | WP1.4 | `web/shared/agentPolicy.mjs` + `agentPolicy.d.ts`, `web/shared/agentPolicy.test.ts`, `web/tsconfig.app.json` (include `shared` only) | Canonical paths; classes A/A+/B/C; extended denylist (Viktor + Zara §5); exactly-once search with ≥ 8 characters; ≤ 3 edits; ≤ 200 KB; secret, guardrail and injection-heuristic scans on the **resulting file**; generic content-JSON rules for `web/src/content/*.json`; Zara §9.5 abuse set as tests |
| WP1.9 | Arjun | Zara, Rafael | WP1.4 | `web/src/ai/{models,litertEngine,download,compat}.ts`, new `web/src/ai/sha256.ts` (+worker) and `web/src/ai/integrity.ts`, new `web/scripts/copy-litert-runtime.mjs` (+ `web/src/ai/litert-runtime.lock.json`), tests | LiteRT served from `/litert/` (if feasible); per-file hashes checked against the lock; SHA-256 test vectors; streaming verification for new downloads; "Verify cached model" for existing caches with **no re-download**; proposal mode requires a verified Gemma |
| WP1.10 | Nina | Wren (in W3), Rafael | WP1.6 | `web/src/pages/SettingsPage.tsx`, `web/src/components/DataSafetyNotice.tsx` (new), `web/src/components/AppShell.tsx` (notice slot only) | Validated import with confirm and pre-import backup; read-only/newer-schema notice; storage persist request and status line; RTL tests |
| WP1.11 | Quinn | Viktor, Zara (deny rules) | WP1.2, 1.4 accepted | `.claude/skills/{pwa-offline,agent-change-pipeline,external-api-integration,server-side-authorization-secrets,local-ai-runtime}/SKILL.md`, `knowledge/pwa-mobile-engineer/examples/02-cache-rules.example.mjs` + `03-offline-test-plan.md`, `knowledge/software-architect/reference-notes.md` (ADR numbering), `docs/research/a2-03-pwa.md` §3 amendment, `docs/security/claude-code-permissions-proposal.md` (**proposal only**; it does not edit `.claude/settings.json`) | Skills match the accepted ADRs; `validate_team.py` PASS; examples green |
| WP2.0 | Tomasz | Sofia, Kenji, Amara, Viktor | WP1.2 (0011, 0013) | `docs/data-model.md` (new "Schema v2 (A2)" section) | Defines FxSnapshot, the commitment point, RO currency, shipment countries, `homeCountry`, KNOWN_KEYS changes and the v1→v2 migration; the "never 1:1" rule (OD-5) |

**Phase 1 exit:** quality gates green. Commit groups C1 and C2 pushed.

### Phase 2: External APIs, multi-currency, holiday warnings, deterministic AI queries, migration

| WP | Owner | Reviewer(s) | Depends on | Outputs / may touch | Acceptance |
|---|---|---|---|---|---|
| WP2.1 | Ines | Viktor, Zara, Rafael | WP1.2 (0011) | `web/src/integrations/{http,frankfurter,nager,cache,types,config}.ts` + tests + `web/src/integrations/fixtures/**`; `scripts/probe-external-apis.mjs` (manual, opt-in, never run in CI) | 8 s timeout and one retry (not on 4xx); `credentials:'omit'`, `no-referrer`, `no-store`; strict parsers including Zara's sanity bands and bidi stripping; one validated localStorage cache under a separate key with TTLs and a size cap; nothing touches the network in CI |
| WP2.2 | Diego | Tomasz, Sofia, Rafael | WP1.6, WP2.0 | `web/src/domain/{types,validation,workflows,alerts}.ts`, new `web/src/domain/{money,holidays}.ts`, `web/src/data/persistence.ts` (MIGRATIONS 1→2), `web/src/data/seed.ts`, `web/src/lib/kpi.ts` + tests | SCHEMA_VERSION 2; the migration is idempotent and spend is unchanged; KNOWN_KEYS keeps the new fields; snapshot written at the commitment point; missing rate → blocked or manual-with-reason, **never 1:1**; `poTotalUsd` excludes POs without a snapshot and counts them; holiday alerts say "may", advisory only (OD-6) |
| WP2.3 | Arjun | Ines, Harald, Zara | WP2.2 | `web/src/ai/{dataQuery,numberCheck,prompts,sanitize,dataPrompts}.ts` + tests | `fx_normalised_spend`, `fx_exposure`, `holiday_context`, `quote_compare_usd`; `usd()` fix; exact-match external-figure mode catches 0.831 and 1.12 (A2-S-12); provider names sanitised |
| WP2.4 | Nina | Wren, Harald, Rafael | WP2.1, 2.2 | `web/src/pages/{ProcurementPage,RepairsPage,LogisticsPage}.tsx`, `web/src/pages/shared/{detail,form,format}.tsx`, new `web/src/components/ExternalDataLabel.tsx`; `SettingsPage.tsx` (`homeCountry` only) | Labels "Reference rate (ECB via Frankfurter), <date>" and "Public holidays: Nager.Date, retrieved <time>"; indicative vs fixed values; stale/offline/"Unavailable" states; axe-clean |
| WP2.5 | Owen | Zara | WP2.1, WP1.3 | `netlify.toml` CSP `connect-src` (exact Frankfurter and Nager origins plus the Supabase origin approach from ADR-0008/0009) | No wildcards beyond those agreed; header test |
| WP2.6 (contingency) | Ines + Diego | Zara | Probe fails | `web/netlify/functions/fx-proxy.ts` | Fixed host and path, regex-validated parameters, GET only, `redirect:'error'`, size cap (A2-S-14) |

### Phase 3: Supabase auth, authorization, audit, secure Functions (mocked until pause P-A)

| WP | Owner | Reviewer(s) | Depends on | Outputs / may touch | Acceptance |
|---|---|---|---|---|---|
| WP3.0 | Viktor | Zara, Sienna | WP1.3, 1.4 accepted | `docs/architecture/openapi.yaml` | Every function, with problem+json errors, aal2 requirements, 401/403/409/503 |
| WP3.1 | Sienna | Zara, Rafael | WP1.3 | `supabase/migrations/0001_auth_roles_audit.sql`, `supabase/tests/*.sql`, `web/src/auth/{supabaseClient,AuthProvider,useSession,safeRedirect,mfa}.ts(x)` + tests (mocked); **package.json deps: `@supabase/supabase-js` (only WP in W3)** | RLS on every table; no self-escalation; audit append-only (revoke + trigger); role-change audit; `app_settings` kill switch; demo mode unchanged; SQL tests marked "written, not executed" until P-A |
| WP3.2 | Diego | Zara, Sienna, Rafael | WP3.0, 3.1 | `web/netlify/functions/_lib/{requireRole,supabaseAdmin,origin,problem,validate,audit,rateLimit,killSwitch}.ts`, `web/netlify/functions/me.ts` + tests | Fail closed (503) without secrets or off production; exact Origin allowlist; `getUser` plus a DB role re-read; aal2 helper; 401s not written to the DB; authz matrix (Rafael's example 01) passes with mocks |
| WP3.3 | Nina | Wren, Sienna, Rafael | WP3.1, Wren specs | `web/src/pages/auth/{LoginPage,SignUpPage,ResetPasswordPage,AuthCallbackPage,MfaPage}.tsx`, `web/src/auth/RequireRole.tsx`, `web/src/App.tsx`, `web/src/components/{navigation.ts,AppShell.tsx}` (account menu, sign-out, shared-device hint) | Same-host `next` only; email-confirmation message; visible sign-out; privileged UI hidden in demo mode and for viewers (convenience only) |
| WP-UX | Wren | Harald, Sable | WP1.2–1.4 | `docs/design/a2-screen-specs.md` (auth/MFA, backup/restore, FX/holiday labels, install sheet, update prompt, How It Works, proposal review/diff); `docs/reviews/a2/WP1.10-ux-ui-designer.md` | Preserves the existing design (no redesign); HIG; 44 px targets; neutral wording |

### Phase 4: PWA, mobile, offline, How It Works

| WP | Owner | Reviewer(s) | Depends on | Outputs / may touch | Acceptance |
|---|---|---|---|---|---|
| WP4.1 | Mateo | Zara, Rafael, Owen | WP1.7, 1.2 (0010) | `web/vite.config.ts` (PWA plugin), `web/index.html`, `web/public/icons/*`, `web/public/offline.html`, `web/public/sw-kill.js`, new `web/src/pwa/{register,UpdatePrompt,usePwa}.ts(x)`, `web/src/main.tsx`; **package.json deps: `vite-plugin-pwa` (only WP in W4)** | Precache the shell only; cache prefix `aerotrack-sw`; network-only or no route for functions, Supabase, GitHub, HF, jsDelivr, the API hosts, `version.json` and `sw.js`; never store opaque or non-200 responses; `registerType:'prompt'`, deferred while forms are open, forced for `security:true`; kill switch never deletes `aerotrack-local-models-v1` or localStorage (OD-11); SW registered on the production hostname only |
| WP4.2 | Nina | Wren, Harald, Rafael | WP-UX, WP1.8 | `web/src/pages/HowItWorksPage.tsx`, **`web/src/content/how-it-works.json`** + `web/src/content/howItWorks.ts` (typed parser) + test, `web/src/pages/ResourcesPage.tsx` (A2 sources), `web/src/App.tsx`, `navigation.ts` | Content rendered as React text only; the CI test validates the JSON shape; this is the **Step 15 target** (§4) |
| WP4.3 | Sable | Wren, Zara (no banner hiding) | WP-UX | `web/src/styles/glass.css` (new), `web/src/styles/tokens.css`, `web/src/styles/base.css` (import only) | Glass on navigation and controls only; reduced-transparency, increased-contrast and reduced-motion fallbacks; contrast example green; no redesign |
| WP4.4 | Mateo | Wren, Rafael | WP4.1 | `web/src/styles/{layout,modules}.css` (safe areas, overflow), `web/src/pwa/InstallSheet.tsx`, `AppShell.tsx` (install button only) | `viewport-fit=cover` and `env()` padding; no horizontal overflow at 390×844; iOS install sheet; existing mobile e2e still green |

### Phase 5: Agent proposals, diff, approval, GitHub, deploy verification (mocked until pause P-B)

| WP | Owner | Reviewer(s) | Depends on | Outputs / may touch | Acceptance |
|---|---|---|---|---|---|
| WP5.1 | Arjun | Zara, Viktor, Wren | WP1.8, 1.9, 3.3 | `web/src/agentChanges/{proposalSchema,apply,diff,ProposalReview,DiffView,useProposals,deployStatus}.ts(x)` + tests, `web/src/ai/proposalPrompt.ts`, `web/src/pages/AgentConsolePage.tsx`, `web/src/pages/agentConsole/*` | Strict parser (never `agentParser.ts`); Gemma only (Qwen path rejected and tested); diff rendered as text; failures shown, never repaired; super_admin and aal2 controls; offline disables actions; deploy confirmed via `/version.json` polling |
| WP5.2 | Diego | Zara, Sienna, Viktor | WP3.2, 1.8 | `web/netlify/functions/{proposals,proposal-commit,proposal-merge,agent-prs}.ts`, `_lib/github.ts` (method/path allowlist) + tests with mocked GitHub and Supabase | Server re-validation at the base SHA; approval bound to {id, content hash, base SHA}; conditional state transitions; serial writes to `agent/app-<uuid>`; class taken from the real `pulls/{n}/files` (paginated, renames); Class C refused; merge with `sha=` pinned, squash, checks green from GitHub Actions; STALE handling; audit every step |
| WP5.3 | Owen | Zara, Viktor | WP1.8 | `.github/workflows/path-policy.yml` (`pull_request_target`, base checkout only, never runs PR code), `.github/workflows/ci.yml` (policy self-test), `netlify.toml`, `docs/devops/runbook.md` (kill switch drill, PAT revoke, rollback) | SEC-16 exception documented; the workflow never checks out PR head code |

### Phase 6: Security review, regression, accessibility, documentation, release readiness

| WP | Owner | Reviewer(s) | Depends on | Outputs | Acceptance |
|---|---|---|---|---|---|
| WP6.1 | Rafael | Zara, Maya | all build WPs | `docs/test-report.md` (A2 section), `web/e2e/{offline,auth-mock,proposal-mock,cache-content}.mjs` | Unit, function authz matrix, SQL (if live), e2e desktop/mobile, offline, cache content, guardrail scan; a **mocked vs real** column; no untested claims |
| WP6.2 | Zara | Viktor | WP6.1 draft | `docs/security/a2-security-review.md`, findings register status | Every High closed or formally owner-accepted; go/no-go |
| WP6.3 | Harald | Maya | all UI WPs | `docs/reviews/a2/compliance-review.md` | Forbidden-wording scan clean; FX, holiday and How It Works wording reviewed |
| WP6.4 | Wren (+ Sable as co-reviewer) | Rafael | all UI WPs | `docs/reviews/a2/accessibility-ux-review.md` | axe; contrast; reduced transparency; touch targets; keyboard |
| WP6.5 | Pip | Maya | all | `README.md`, `docs/README.md`, `docs/agent-execution-log.md`, ADR index, link check, `docs/assignment-2-evidence.md` skeleton | Links resolve; the evidence table separates mocked from real |
| WP6.6 | Owen | Zara | WP5.3 | `scripts/check-live-headers.mjs` (owner-run), release checklist in `docs/devops/runbook.md` | A1 still serves `2eecc76`; A2 headers as specified |
| WP6.7 | Maya | Owner | all | `docs/plans/status.md`, roadmap, final report, CLAUDE.md status lines (**owner approval required**) | Consolidated |

---

## 2. Waves (≤ 6 agents each; a review wave follows each build wave)

| Wave | Build WPs in parallel (agents) | Review wave (new review files only) | Commit after acceptance |
|---|---|---|---|
| **W1** | WP1.1 Pip, WP1.2 Viktor, WP1.3 Sienna, WP1.4 Arjun, WP1.5 Zara, WP1.6 Diego | **R1:** Zara (1.2: ADR-0009; 1.3; 1.4), Viktor (1.3, 1.4, 1.5), Mateo (1.2: 0010, 0013), Ines (1.2: 0011), Tomasz (1.2: 0013; 1.6), Rafael (1.6 tests). Maya checks WP1.1 against the source. | **C1** "Phase 1a: interviews, ADR-0008..0014, threat model, data-loss guard" |
| **W2** | WP1.7 Owen, WP1.8 Arjun, WP1.9 Arjun (separate dispatch, disjoint files), WP1.10 Nina, WP1.11 Quinn, WP2.0 Tomasz | **R2:** Zara (1.7, 1.8, 1.9, the 1.11 deny-rules proposal), Rafael (1.8, 1.9, 1.10), Viktor (2.0, 1.11, 1.7 version.json), Sofia, Kenji and Amara (2.0, one short review each) | **C2** "Phase 1 complete" → push |
| **W3** | WP2.1 Ines, WP2.2 Diego, WP3.0 Viktor, WP3.1 Sienna, WP-UX Wren | **R3:** Zara (2.1, 3.0, 3.1), Tomasz (2.2), Viktor (2.1), Rafael (2.1, 2.2, 3.1), Harald (WP-UX wording, 2.1 labels), Sofia (2.2 commitment point) | **C3** |
| **W4** | WP2.3 Arjun, WP2.4 Nina, WP3.3 Nina (separate dispatch, disjoint files), WP3.2 Diego, WP4.1 Mateo, WP2.5 Owen | **R4:** Zara, Rafael, Sienna (3.2, 3.3), Ines (2.3, 2.4), Harald (2.3 prompts, 2.4 labels), Wren (2.4, 3.3) | **C4** "Phase 2 complete; Phase 3 complete (mocked)" → push → **PAUSE P-A** (non-blocking for W5) |
| **W5** | WP4.2 Nina, WP4.3 Sable, WP4.4 Mateo, WP5.1 Arjun, WP5.2 Diego, WP5.3 Owen | **R5:** Zara (5.1, 5.2, 5.3, 4.3 banner), Viktor (5.1, 5.2), Sienna (aal2 in 5.2), Rafael, Wren (4.2, 4.4, 5.1 UX), Harald (4.2 content) | **C5** "Phase 4 complete; Phase 5 complete (mocked)" → push → **PAUSE P-B** |
| **W6** | WP6.1 Rafael, WP6.3 Harald, WP6.4 Wren, WP6.5 Pip, WP6.6 Owen; then WP6.2 Zara (needs the 6.1 draft) | **R6:** Zara reviews 6.1, Viktor reviews 6.2, Maya accepts all | **C6** "Phase 6: release readiness" → push → **PAUSE P-C** (live verification) → WP6.7 final report |

**Critical path:** WP1.6 → WP2.0 → WP2.2 → WP2.3 / 2.4, and WP1.4 → WP1.8 → WP5.1 / 5.2 → P-B.

**Avoiding repeated research:** the interview files are the design inputs. Briefs say to *cite* them and `docs/research/a2-*`, not to re-research. Live web checks are limited to Sienna's supabase-js MFA claim handling and Arjun's LiteRT package inspection.

**Same-agent double dispatch:** Arjun in W2 and Nina in W4 each get two dispatches with disjoint file lists. If the main session prefers, run each pair back-to-back instead.

---

## 3. Arjun and Sienna open items, resolved inside Phase 1 (WP1.4, WP1.3)

**Arjun (WP1.4 decides and records; WP1.8 and WP1.9 implement)**

| Item | Required resolution | Recorded in |
|---|---|---|
| LiteRT self-hosting | Inspect `@litert-lm/core@0.20.0` after `npm ci`: wasm file list, sizes, which variants the WebGPU path needs, and whether the loader accepts a same-origin base (`LITERT_WASM_BASE` in `web/src/ai/models.ts:45`). If feasible: copy only the needed files to `dist/litert/`, verify per-file SHA-256 against a committed lock generated from the npm tarball (lockfile `integrity`), drop both jsDelivr entries from the CSP (Owen applies), exclude from precache. If not feasible: keep the pinned CDN, document High residual risk A2-S-03 for owner acceptance, and require MFA step-up. | ADR-0014 |
| Model SHA-256 without forced re-download | New downloads: streaming SHA-256 in a worker, committed to the Cache API only on a match. **Existing cached models stay in place** and are marked "integrity not yet verified". A one-time local "Verify" hashes the cached bytes in a worker (no network) and stores a marker keyed by revision and hash. On a mismatch, offer deletion. Proposal mode requires a verified model; chat does not. In-house SHA-256 with NIST test vectors (no dependency). | ADR-0014 |
| Gemma-only proposals | A proposal prompt exists only on the Gemma engine path. The Qwen engine id is rejected with "Code proposals need Gemma 4 (WebGPU)". The server records `generator` as informational only. Tests assert that Qwen cannot reach the proposal path. | ADR-0012 |
| version.json contract | `{app:"aerotrack", commit:<40-hex or "local">, context:"production"\|"deploy-preview"\|"branch-deploy"\|"dev", builtAt:ISO, schemaVersion:int, security:boolean, minClientCommit?:string}`. Written at build from `COMMIT_REF` and `CONTEXT` (`[NEEDS VERIFICATION]`, with a safe fallback). The client embeds `__APP_COMMIT__`. Served `no-cache`; the SW never caches it. The console polls with backoff for up to 10 min until `commit` equals the merged SHA, then shows "Deployed <sha7>". Functions refuse privileged actions when the client commit is older than `minClientCommit` (when present). | `docs/architecture/version-json-contract.md` + ADR-0012 |
| Path-policy example fix (A2-S-06) | Apply Zara §5 canonicalisation to `examples/01`: NFC; `^[a-z0-9][a-z0-9._/-]*$`; reject `..`, `./`, `//`, `\`, `%`, a leading `/`, control, zero-width and bidi characters; per-class extensions; denylist wins; search ≥ 8 characters and exactly once. Add asserts for `docs/../CLAUDE.md`, `knowledge/../.claude/agents/x.md`, `docs/../.github/workflows/x.md`, upper case, `%2e%2e` and an empty search. | knowledge example |

**Sienna (WP1.3)**

| Item | Required resolution |
|---|---|
| MFA aal2 | Client: `mfa.enroll`, `challenge`, `verify` and `getAuthenticatorAssuranceLevel()` for step-up UX. Server: read `aal` **only from a verified token** (check which supabase-js/Auth API returns verified claims, e.g. `getClaims` versus `getUser`, and cite the official docs). approve/commit/merge require `aal2`; propose/list require `super_admin` (aal1 acceptable). An error code drives the step-up UI. |
| service_role revoke | Keep the revoke *and* the trigger that raises on UPDATE/DELETE for `audit_events` (the trigger is the reliable layer). `_lib/audit.ts` is insert-only by construction. The owner verifies with one SQL attempt during P-A. Status stays `[NEEDS VERIFICATION]` until then. |
| Preview behaviour | `VITE_SUPABASE_*` in the production context only, so previews run in demo mode. Privileged functions return 503 off production (secrets are production-only). Exact `ALLOWED_ORIGIN` check. Rule: no `super_admin` sign-in on previews. Residual risk (a malicious PR hard-coding the public key) is documented with its mitigations: Origin check, aal2 and short JWT lifetime. |
| Redirect URLs | Site URL `https://aerotrack-v2.netlify.app`. Exact allowlist `https://aerotrack-v2.netlify.app/auth/callback` and `http://localhost:5173/auth/callback`. No A1 URL, no preview wildcard (consistent with demo-mode previews). `next` is validated same-host. |
| Roles bootstrap | Trigger creates `viewer` plus a profile. The owner runs the D-9 SQL in the dashboard and checks that exactly one `super_admin` row exists. Role changes are audited. Enrol TOTP before enabling the pipeline. |

---

## 4. Step 15 demo change

**Change:** from the live Agent Console, the `super_admin` asks Gemma to add one release-note entry to the **How It Works** page. The page's content lives in `web/src/content/how-it-works.json`. Example request: *"Add a release note: 'Holiday warnings now show the data source and retrieval time.'"* Gemma returns one search/replace edit on the JSON. It is Class A: content as data, rendered as React text, no code, no URLs or HTML, guardrail-scanned, JSON-shape tested in CI. The result is visible on https://aerotrack-v2.netlify.app/how-it-works after merge and redeploy, confirmed by the `version.json` SHA.

**Enabled by:**
- **WP4.2**: the content JSON, typed parser, page and CI shape test.
- **WP1.8**: `web/src/content/*.json` classified as Class A, with generic JSON rules.
- **WP5.1 and WP5.2**: the pipeline.
- **WP1.9**: a verified Gemma model.
- **P-B**: owner credentials and the pipeline switched on.

**Rehearsal:** the owner runs it in their own Chrome. Expected flow: propose, diff, approve (aal2), PR, green checks for the exact SHA, merge, "Deployed <sha7>". Arjun prepares five rehearsal prompts. No large inference test suites.

---

## 5. Owner-only manual steps and pauses

The team never asks for or handles secret values. The owner pastes secrets directly into the dashboards.

| Pause | When the team must stop | Owner steps (exact instructions come from WP1.3 `docs/devops/owner-setup-supabase-google.md` and WP1.7/5.3 `docs/devops/runbook.md`) | Done with mocks before it |
|---|---|---|---|
| **P-0** (any time, non-blocking) | none | Add interview screenshots to `docs/interviews/screenshots/<agent-id>/`. Approve (or reject) Quinn's `.claude/settings.json` deny-rules proposal (SD-4, A2-S-02/-13). Agents cannot self-authorise this, and the same applies to CLAUDE.md edits. | none |
| **P-A** after C4 (setup can start any time after R1) | Live auth verification only; W5 continues | 1) Create the Supabase project. Set auth settings: email confirmation on, password ≥ 10, site URL and the exact redirect URLs above. 2) Google Cloud: OAuth client, consent screen with basic scopes, test users or publish; client secret entered **only** in Supabase. 3) Run `supabase/migrations/0001…sql` in the SQL editor and run the SQL tests. 4) Netlify A2: `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (Builds, **production only**); `SUPABASE_URL`, `ALLOWED_ORIGIN`, `AGENT_PIPELINE_ENABLED=false` (Functions); `SUPABASE_SECRET_KEY` (Functions, production, marked secret). A1 site: none. 5) Sign up, confirm, run the D-9 SQL, check for a single super_admin. 6) Enrol TOTP. 7) **Owner merges the working-branch PR into `main`** (the team never merges) so aerotrack-v2 deploys, then checks login, Google sign-in, MFA and `/me` live. | All auth code, RLS SQL (written, unexecuted), functions with mocked Supabase, authz matrix, demo mode |
| **P-B** after C5 | Live pipeline and Step 15 | 1) Fine-grained PAT: this repo only; Contents RW, Pull requests RW, Metadata R, Checks R; no Workflows/Admin/Secrets/Actions/Issues; ≤ 90 days. Created in the GitHub UI and pasted into Netlify `GITHUB_TOKEN` (Functions, production, secret). Never typed in a terminal or chat. 2) Rulesets: pin `build` (and `path-policy` once it's on `main`) to GitHub Actions; squash-only; delete-branch-on-merge; bypass list stays empty. 3) Insert the `app_settings` kill-switch row; set `AGENT_PIPELINE_ENABLED=true`. 4) Merge the C5 PR into `main`. 5) Run the Step 15 demo. 6) Record one GitHub refusal of a `.github/workflows` write with the PAT on a test branch. | Whole pipeline with mocked GitHub and Supabase, abuse-case tests, path-policy workflow |
| **P-C** after C6 | Final evidence | Live CORS/API probe (`node scripts/probe-external-apis.mjs` on the owner's machine, or allow the two hosts in a session); if it fails, run WP2.6. Real devices: Android Chrome (install, offline, update prompt) and iPhone Safari (Add to Home Screen, safe areas, offline, storage). Lighthouse installability screenshot. Live header check. A1 still serves `2eecc76`. Kill-switch rehearsal on a local preview build. Decide on Zara's residual risks (SD-12). Tag `v2.0-assignment-2` after go. | Fixtures, Playwright offline, cache-content assertions, header unit checks |

**Recommendation (owner choice):** merge Phase 1 (C2) to `main` before schema v2 ships. Then any open aerotrack-v2 tab already carries the forward-compatibility guard before the v1→v2 migration ships (Mateo's §2 hazard).

---

## 6. Git policy

- **Branch:** only `claude/laughing-ritchie-ji78ff`. Never `main` or `release/assignment-1`, no tags, no force-push, no rulesets touched. Push with `git push -u origin claude/laughing-ritchie-ji78ff` (retry on network failure).
- **Who commits:** the main session, after Maya accepts a wave's review results. Specialists never commit.
- **When:** one commit per accepted WP group (C1–C6 above). Push at least at every phase exit (C2, C4, C5, C6).
- **Gates before every commit:**
  - `cd web && npm run check`
  - `node scripts/run-knowledge-examples.mjs`
  - `bash scripts/secret-scan.sh`
  - `python3 .claude/skills/validate-agent-team/scripts/validate_team.py` whenever `.claude/**` or `knowledge/**` changed (C1, C2 at least).
- **Commit messages** end with the attribution lines from the system reminder. PR descriptions (owner-opened, or opened by the session on request) end with the Claude Code footer.
- **Never committed:** `.env` files, screenshots containing personal data, real hostnames other than the public A1/A2 URLs already in the repo, any key or token.

---

## 7. Wave 1 dispatch-ready briefs

**Common constraints for every W1 brief (the main session should paste them into each brief):**
- Read first: your `knowledge/<agent-id>/` folder (README, `reference-notes.md`, `examples/`), your agent memory, `CLAUDE.md`, and the owner brief `/tmp/claude-0/s/385112172712/scratchpad/interviews/owner-brief-2026-12-13.md`.
- Read the interviews listed in your brief from `/tmp/claude-0/s/385112172712/scratchpad/interviews/`, plus `docs/assignment-2-roadmap.md`.
- Follow `aviation-compliance-guardrails`, `synthetic-data-policy` and `documentation-standards`.
- No secrets, no credentials, no real hostnames beyond the public A1/A2 URLs already in the repo.
- Do not commit, push or merge. Do not touch `main` or `release/assignment-1`.
- Edit **only** the files in "May touch". If you need a change elsewhere, put it under Open questions.
- Don't repeat research: cite the interviews and `docs/research/a2-*`. Tag every claim with evidence tags; owner-approved items are `[DECIDED OD-n]`.
- Report in the agent-handoff-protocol REPORT format.

```
TASK WP1.1: File the A2 interview transcripts and owner decisions
Owner: knowledge-librarian (Pip)        Depends on: none
Goal: Put the four interview answers and the owner brief into docs/interviews/ verbatim, and update the interview index.
Inputs: /tmp/claude-0/s/385112172712/scratchpad/interviews/{viktor-software-architect,ines-api-integration,zara-security,mateo-pwa,owner-brief-2026-12-13}.md; docs/interviews/README.md (template and naming in section C).
Output:
 - docs/interviews/2026-12-12-software-architect.md, 2026-12-12-api-integration-engineer.md, 2026-12-12-security-reviewer.md, 2026-12-12-pwa-mobile-engineer.md (date from content: Ines records 2026-12-12; if a file has no date, use 2026-12-12 and note "[ASSUMPTION] date from interview session")
 - docs/interviews/2026-12-13-owner-decisions.md
 - docs/interviews/README.md: status line "Interviews conducted by the owner 2026-12-12 (Viktor, Ines, Zara, Mateo); Arjun and Sienna not interviewed — technical decisions delegated by the owner (owner brief 2026-12-13) and recorded in ADR-0012/0014 and ADR-0008"; table with links; screenshots folder noted as owner-supplied.
May touch: only the six files above.
Acceptance criteria:
 - Body text byte-identical to the source (verify with diff against the source after stripping your header). Header block only: title, expert, agent id, conducted by "owner", date, source "owner-supplied transcript", "Decisions: see docs/interviews/2026-12-13-owner-decisions.md and ADR-0008..0014".
 - bash scripts/secret-scan.sh passes; no personal data added.
 - Relative links in the README resolve.
Constraints: as in the common block; do not summarise or "fix" transcript content.
```

```
TASK WP1.2: Architecture overview and ADR-0009, ADR-0010, ADR-0011, ADR-0013
Owner: software-architect (Viktor)        Depends on: none
Goal: Turn the owner-approved decisions (OD-1..OD-15) and the four interviews into accepted-ready ADRs and one A2 architecture overview.
Inputs: owner brief; all four interviews (yours, plus Zara's §1–§10 and SD-1..SD-12, Ines §4–§6, Mateo §2–§3); docs/decisions/ADR-0002, 0004, 0006, 0007; docs/research/a2-01..a2-07; docs/software-architecture.md; web/src/data/{persistence,store}.ts; netlify.toml; .github/workflows/ci.yml.
Output (architecture-decision-records template, Status: Proposed, Deciders listed, cite OD/R/A2-S IDs):
 - docs/decisions/ADR-0009-netlify-functions-secrets-and-fail-closed.md: one function per privileged action plus _lib; secrets in Functions scope, production only; fail closed (503) without secrets or off production; exact Origin allowlist; DB kill switch (app_settings) + AGENT_PIPELINE_ENABLED default-deny; audit rules; rate limit for authenticated callers only; problem+json. (OD-9, OD-14, A2-S-10, SD-8)
 - docs/decisions/ADR-0010-pwa-caching-update-and-kill-switch.md: Mateo's final cache table (§3b); API hosts network-only (OD-4); cache prefix aerotrack-sw; prompt updates + forced security updates via version.json; kill switch that never deletes aerotrack-local-models-v1 or localStorage (OD-11); no-cache headers; SW on the production hostname only; opt-in AI runtime cache = deferred unless trivial (lean).
 - docs/decisions/ADR-0011-external-data-and-multi-currency.md: browser-direct + CORS probe gate + allowlisted proxy contingency (OD-3, A2-S-14); one validated app cache (OD-4); FxSnapshot fields (Ines §4); currency allowlist; USD base; rate policy at the commitment point (cached ≤ 5 days, else manual with reason, else blocked; never 1:1, OD-5); holidays advisory only, never delay reasons (OD-6); Nager terms gate; supersedes ADR-0004 D3 SPEND_DEFINITION in part. The exact commitment state (SUBMITTED vs a new approval state) is left for WP2.0 (Tomasz, with Sofia's review); state the constraint, not the answer.
 - docs/decisions/ADR-0013-local-data-safety-schema-evolution.md: forward-compatibility guard (an older build never resets or writes newer-schema data; read-only + "reload to update"), multi-tab safety (storage events with a newer schema → read-only; compare-and-set before write), rollback floor = the first build containing the guard, pre-migration backups (bounded), validated JSON import/export through the loadState path (OD-7); SW/kill-switch never touch business data, chat history, generated agents or models (OD-11).
 - docs/architecture/overview.md: context diagram (Mermaid), trust boundaries, data placement table, flows (auth, external data, proposal → merge → version.json), Class A/A+/B/C summary (link ADR-0012, owned by Arjun), A1/A2 separation.
 - Header-only status note in docs/decisions/ADR-0004-*.md: "D3 superseded in part by ADR-0011". Do not change its decision text.
May touch: exactly the six files above. Do NOT write ADR-0008 (Sienna), ADR-0012 or ADR-0014 (Arjun), or openapi.yaml (WP3.0, later). Reference them by number.
Acceptance criteria:
 - Every owner decision OD-1..OD-15 maps to at least one ADR (traceability table in overview.md).
 - Disagreements from the interviews are resolved in favour of the owner brief; resolved conflicts are listed (e.g. Mateo SWR → network-only).
 - No implementation code; no secrets; [NEEDS VERIFICATION] kept for COMMIT_REF, Functions seeing Builds-scoped vars, and env changes needing a redeploy.
 - Lean: no new features beyond the owner brief; deferred items listed explicitly.
Constraints: common block. Your reviewers in R1 are Zara (0009), Mateo (0010, 0013), Ines (0011) and Tomasz (0013).
```

```
TASK WP1.3: Resolve auth technical decisions — ADR-0008 and owner setup guide
Owner: supabase-auth-engineer (Sienna)        Depends on: none
Goal: Settle MFA aal2 handling, service_role hardening, preview behaviour, redirect URLs and roles bootstrap, and give the owner exact manual setup steps.
Inputs: owner brief (OD-8, OD-9, OD-14); Zara interview §1–§4, §9, SD-6/7/11; Viktor interview §2.2 and decisions 2 and 11; docs/research/a2-02-supabase-auth-google-oauth.md; knowledge/supabase-auth-engineer/examples/01–03; .claude/skills/supabase-auth-rls and server-side-authorization-secrets; ADR-0002; docs/devops/netlify-two-site-setup.md.
Output:
 - docs/decisions/ADR-0008-auth-roles-mfa-and-previews.md (Status: Proposed; supersedes ADR-0002 for auth only). Must decide:
   (a) MFA: TOTP; client enrol/challenge/verify and AAL check; the server reads `aal` only from a verified token. Name the exact supabase-js/Auth method and cite the official Supabase docs URL with the retrieval date (one targeted check allowed; if unreachable, tag [NEEDS VERIFICATION] and give the fallback). approve/commit/merge require aal2; propose/list require super_admin; the error code the UI uses for step-up.
   (b) audit_events append-only: revoke UPDATE/DELETE/TRUNCATE for anon, authenticated and service_role, plus a raising trigger; state which layer is authoritative; the verification step the owner runs (A2-S-09).
   (c) Previews: recommended VITE_SUPABASE_* set for the production context only (previews = demo mode); functions 503 off production; exact Origin allowlist; no super_admin sign-in on previews; residual risk stated (OD-14, A2-S-10).
   (d) Redirect URLs: exact list (production /auth/callback, localhost:5173/auth/callback); no A1 URL; preview wildcard yes/no consistent with (c); same-host `next` rule.
   (e) Roles: app_role enum, user_roles, profiles (column-level grant), handle_new_user trigger, is_super_admin(), role-change audit trigger, app_settings kill switch; D-9 bootstrap SQL with the email typed only in the dashboard; single-super_admin check; open sign-up as viewer with email confirmation (SD-11).
   Plus a short "decisions for implementation" list for WP3.1 (SQL, client) and WP3.2 (functions).
 - docs/devops/owner-setup-supabase-google.md: numbered owner-only steps (Supabase project, auth settings, Google OAuth client and consent screen, redirect URLs, running migrations and SQL tests, Netlify A2 env vars with scope/context/secret flag, bootstrap, MFA enrolment, verification checks, emergency demotion). Placeholders only (e.g. <project-ref>); never real values.
 - Header-only status note in docs/decisions/ADR-0002-*.md ("Auth part superseded by ADR-0008").
May touch: exactly these three files. No SQL migration files and no code yet (WP3.1).
Acceptance criteria:
 - All five items decided with rationale and alternatives; each claim tagged; official URLs with retrieval dates.
 - The env-var table matches Zara §3 (or explains any difference); the A1 project gets nothing.
 - The owner guide can be followed without asking the team for values; it never asks the owner to paste a secret into a terminal, file or chat.
Constraints: common block. Reviewers in R1: Zara (security veto), Viktor.
```

```
TASK WP1.4: Resolve local-AI and pipeline technical decisions — ADR-0012, ADR-0014, version.json contract, policy example fix
Owner: agent-console-engineer (Arjun)        Depends on: none
Goal: Settle LiteRT self-hosting feasibility, model integrity without forced re-download, Gemma-only proposals, the version.json contract and the path-policy rules, and fix the vulnerable example.
Inputs: owner brief (OD-12, OD-13, OD-15, Agent Console section); Zara interview §4–§6, §8, A2-S-01..-06, -08, -12; Viktor interview §2.3–§2.4, Q4, Q5, decisions 3–6, 9, 10; Mateo interview §3c (version.json) and decisions 4–5; docs/research/a2-05, a2-07; ADR-0006; web/src/ai/{models,download,litertEngine,compat}.ts; knowledge/agent-console-engineer/examples/01–03; .claude/skills/agent-change-pipeline, local-ai-runtime.
Output:
 - docs/decisions/ADR-0012-agent-change-pipeline.md (Proposed): the 8-step pipeline as implemented in A2; risk classes A/A+/B/C (Zara §5) with exact path patterns; Gemma = A/A+ only, Qwen never, Class B via Claude Code branches only, Class C never merged by the app; branch prefixes agent/app-<uuid> and agent/cc-<slug>; approval bound to {proposal id, content hash, base SHA}; server state machine with conditional updates; SHA-pinned squash merge; class decided from the real PR file list (paginated, renames, removals); STALE handling; shared policy module location and format (one plain-ESM file + .d.ts in web/shared/, importable by browser, Netlify Functions and a Node 22 CI script without a new dependency, or explain a better option); generic validation rules for web/src/content/*.json (Class A, used by the Step 15 demo: valid JSON, string values ≤ 500 chars, no URLs, no HTML angle brackets, guardrail scan); injection-heuristic rules for A+.
 - docs/decisions/ADR-0014-local-ai-runtime-integrity.md (Proposed): (1) LiteRT self-hosting feasibility. Run `cd web && npm ci` (registry only) and inspect node_modules/@litert-lm/core: file list, sizes, needed variants, whether the loader accepts a same-origin base. Decide: self-host under /litert/ with a committed per-file hash lock checked in the build, and remove jsDelivr from the CSP; or, if infeasible, state why and the residual-risk path (A2-S-03). (2) Gemma SHA-256: streaming verification for new downloads before the Cache API commit; existing caches are NOT re-downloaded: marked unverified, plus a one-time local "Verify" in a worker; a marker keyed by revision+hash; mismatch → offer deletion; proposals require a verified model, chat does not. In-house SHA-256 with NIST vectors (no dependency) unless you justify otherwise. (3) Gemma-only proposals: how it's enforced and tested.
 - docs/architecture/version-json-contract.md: fields {app, commit, context, builtAt, schemaVersion, security, minClientCommit?}; build source (COMMIT_REF/CONTEXT [NEEDS VERIFICATION] + fallback); `__APP_COMMIT__` embedding; no-cache; SW never caches it; polling algorithm and timeout; forced-update and minimum-client semantics (Mateo §3c-6, Zara A2-S-11).
 - knowledge/agent-console-engineer/examples/01-validate-and-apply-proposal.example.mjs: canonicalisation per Zara §5 and asserts for docs/../CLAUDE.md, knowledge/../.claude/agents/x.md, docs/../.github/workflows/x.md, %2e%2e, backslash, //, upper case, a bidi char, an empty or short search (A2-S-06). Update knowledge/agent-console-engineer/reference-notes.md with a dated note.
May touch: exactly these five files (plus web/node_modules locally for inspection; do not commit package changes). No production code (WP1.8, WP1.9 later).
Acceptance criteria:
 - `node scripts/run-knowledge-examples.mjs` is green and the new traversal asserts fail on the old regex (show that in the report).
 - Every Arjun item from the owner brief is decided, with evidence (file sizes and paths from the package, not guesses).
 - ADR-0012's denylist includes at least: .github/**, netlify.toml, package*.json, .npmrc, scripts/**, web/netlify/**, supabase/**, web/src/{auth,config,ai}/**, web/shared/**, web/public/**, web/index.html, web/vite.config.ts, web/eslint.config.js, web/tsconfig*.json, existing tests, web/e2e/**, .claude/**, CLAUDE.md, .gitignore, .gitattributes, docs/decisions/**, docs/security/**, docs/devops/**, docs/research/**, docs/architecture/**, docs/interviews/**, docs/0*-*.md, docs/1[0-3]-*.md, knowledge/*/README.md, non-.md files under knowledge/.
Constraints: common block; no real-model inference runs. Reviewers in R1: Zara, Viktor.
```

```
TASK WP1.5: A2 threat model, findings register and go/no-go gate
Owner: security-reviewer (Zara)        Depends on: none
Goal: Turn your interview into durable security artefacts that the later WPs and the Phase 6 review are checked against.
Inputs: your interview (zara-security.md), the other three interviews, the owner brief (OD-9, OD-11, OD-12, OD-14, OD-15), docs/security/threat-model.md, docs/security-review.md, knowledge/security-reviewer/examples/02-stride-a2.md, docs/research/a2-06.
Output:
 - docs/security/threat-model.md: append an "Assignment 2 revision (2026-12-13)" section (STRIDE for auth, functions, GitHub write path, CI, PWA cache, local AI runtime, external APIs, local data). Do not rewrite the A1 sections.
 - docs/security/a2-findings-register.md: A2-S-01..A2-S-20 with severity, owner-approved disposition (from the owner brief: all six Highs to be addressed; OD-12), the closing WP ID from Maya's plan (WP1.4/1.7/1.8/1.9/1.11/3.1/3.2/4.1/5.1/5.2/5.3), status "Open", and the verification test.
 - docs/security/a2-go-no-go-gate.md: your 13-item gate, each item marked "mocked-verifiable" or "live-only (owner step P-A/P-B/P-C)".
May touch: exactly these three files.
Acceptance criteria: each High has a WP, a test and a verification mode; nothing beyond design-level exploit detail; residual risks proposed for owner acceptance are listed separately (SD-12); no secrets.
Constraints: common block; report-only role (no code). Reviewer in R1: Viktor.
```

```
TASK WP1.6: Data-loss prevention in the local data layer (before any schema change)
Owner: backend-developer (Diego)        Depends on: none
Goal: Make schema migrations, multiple tabs and application rollbacks unable to destroy existing business data, and provide a validated JSON backup/restore API (OD-7, OD-11).
Inputs: owner brief OD-7; Mateo interview §2 (multi-tab hazard), §3c-7; Ines interview §4 "Traps"; Viktor interview §2.5; web/src/data/{persistence,store,storage,repository,index}.ts and tests; web/src/domain/{types,validation}.ts (read-only); web/src/pages/SettingsPage.tsx (read-only; Nina builds the UI in WP1.10); docs/data-model.md §8; .claude/skills/data-modeling-conventions, testing-strategy.
Output / May touch: web/src/data/persistence.ts, store.ts, storage.ts, index.ts, a new web/src/data/backup.ts, and tests web/src/data/*.test.ts. Do NOT change SCHEMA_VERSION, domain types, validation or any UI file.
Required behaviour:
 1. Forward guard: loadState with schemaVersion > SCHEMA_VERSION must not reset or write. Return a READ_ONLY_NEWER_SCHEMA notice; the store enters read-only (all mutations rejected with a clear error) and the raw value stays untouched. Invalid or corrupt data keeps today's behaviour but always backs up first.
 2. Multi-tab: a storage event carrying a newer schema → read-only, no reset, no write. Before every write, re-read the stored schemaVersion (compare-and-set); if newer, abort and go read-only.
 3. Pre-migration backup: before running MIGRATIONS, write a versioned backup key (e.g. aerotrack:db:backup:v<from>:<iso>), keep at most 3, handle quota errors without losing the primary value.
 4. Backup API: exportBackup() → envelope {app:"aerotrack", kind:"backup", schemaVersion, exportedAt, data}; importBackup(text) → size cap (decide and justify, e.g. 5 MB), JSON parse, envelope check, reject newer schema, run through the same loadState validation and migrations, report dropped-record counts, back up the current state first, then replace atomically. Returns a typed result; never throws raw errors to the UI.
 5. Make MIGRATIONS injectable in tests, so a fake v1→v2 migration can prove that backup-before-migrate and rollback safety work without changing SCHEMA_VERSION.
Acceptance criteria (tests required):
 - v2-shaped envelope loaded by v1 code → read-only, storage byte-identical afterwards.
 - storage event with a newer schema → no reset, no write.
 - compare-and-set prevents an overwrite after another tab wrote a newer schema.
 - backup written before the (fake) migration; at most 3 kept.
 - import round-trip equals the original; corrupt, oversize, newer-schema or wrong-kind imports are rejected with state unchanged; partial-drop import reports counts.
 - All existing tests still pass; `cd web && npm run check` green.
 - In the report: the exact public API for Nina (function names, result types, notice kinds) and the rollback floor statement for ADR-0013.
Constraints: common block; synthetic data only in fixtures. Reviewers in R1: Tomasz (data integrity), Rafael (tests).
```

---

**REPORT MAYA-PLAN-A2 — DONE (planning only)**

**Summary:** Six phases are mapped to 33 WPs plus one contingency, in six build waves, each followed by a review wave. Every agent and owner open item is resolved inside a WP. The Step 15 demo is a Class A edit to `web/src/content/how-it-works.json`, enabled by WP4.2. There are three owner pauses (P-A, P-B, P-C) plus the non-blocking P-0, and Wave 1 briefs are ready to dispatch.

**Files created/changed:** none.

**Decisions made:** P-1…P-8 (§0).
- New ADR numbers 0013 and 0014 extend the Q-5 set.
- No new dependencies beyond `@supabase/supabase-js` and `vite-plugin-pwa`.
- Previews run in demo mode.

**Assumptions:**
- `[ASSUMPTION]` Interview date 2026-12-12 for all four transcripts.
- `[ASSUMPTION]` Two dispatches of the same agent with disjoint files in one wave are acceptable; they can be serialised if preferred.

**Open questions:**
1. **Owner:** approve the ADR-0013/0014 additions to the Q-5 numbering?
2. **Owner:** merge C2 to `main` before schema v2 ships (recommended)?
3. **Owner:** keep previews in demo mode (no preview redirect URLs)? Sienna confirms the technical side in WP1.3.
4. **Owner:** the `.claude/settings.json` deny rules and the CLAUDE.md status edits need your own explicit approval. Agent messages can't authorise them.

**Risks:**
- Frankfurter CORS is unverified (contingency WP2.6).
- `COMMIT_REF`/`CONTEXT` availability is unverified.
- LiteRT self-hosting feasibility is unknown until WP1.4.
- With a single super_admin, proposer and approver can't be separated (A2-S-20, to accept).
- The A1 site is still linked to `main`; the two Netlify switches compensate (A2-S-18).

**Next steps:**
1. The main session saves this plan as WP1.0.
2. Dispatch W1 (six briefs above) in parallel.
3. Send me the reports. I verify them, then issue the R1 review briefs.

**Knowledge to file (Pip, after acceptance):** `docs/plans/2026-12-13-a2-implementation.md`.
