# Assignment 2 security findings register (A2-S-01..A2-S-20)

Owner: Zara (Security Engineer) · Task: WP1.5 · Created: 2026-12-13 · Status: **Proposed** (R1 review: Viktor)
Source of the findings: my owner-led interview of 2026-12-12 (filed by WP1.1 as
`docs/interviews/2026-12-12-security-reviewer.md`). Dispositions: owner brief 2026-12-13 (OD-1..OD-15, filed as
`docs/interviews/2026-12-13-owner-decisions.md`). Closing WPs: [implementation plan](../plans/2026-12-13-a2-implementation.md) §1.
Threat model: [threat-model.md §7](threat-model.md#7-assignment-2-revision-2026-12-13). Release gate:
[a2-go-no-go-gate.md](a2-go-no-go-gate.md).

> Educational prototype, synthetic data only. Not a certified maintenance, airworthiness, customs or export-control
> system. This register contains no secrets and no exploit detail beyond design level.

## 1. How to use this register

- **Status** starts at **Open** for every finding. It changes only in my reviews: `Fixed (mocked)` when the closing
  WP's tests pass with mocks, `Verified (live)` after the owner step, `Accepted` only with a written owner decision
  (SD-12), `Not applicable` for conditional findings whose trigger never happens, `Retired` for a withdrawn entry. The WP6.2 security review
  (`docs/security/a2-security-review.md`) records the final state.
- **Verification mode:** `mocked-verifiable` = provable in CI or locally with mocks and fixtures, no credentials;
  `live-only (P-x)` = needs an owner step from plan §5 (P-0, P-A, P-B, P-C). Many findings have both parts; a
  finding is not `Verified (live)` until its live part is done.
- **Stable IDs:** TA-* and A2-S-* IDs are stable: never renumbered or reused; a withdrawn entry stays with status
  Retired.
- **Release rule:** any open Critical or High = **no-go** (my veto). Every Medium must be fixed or appear in §5 with
  an owner acceptance before go.
- Evidence tags: `[DECIDED OD-n]`, `[PLAN P-n]`, `[PROPOSAL]`, `[NEEDS VERIFICATION]`, `[ASSUMPTION]`.

**Count:** 0 Critical, 6 High, 8 Medium, 6 Low (20 findings).

## 2. Register

| ID | Sev | Title and location | Owner-approved disposition | Closing WP(s) | Verification test (summary; detail in §3 for Highs) | Mode | Status |
|---|---|---|---|---|---|---|---|
| A2-S-01 | **High** | A PR can weaken its own CI and still produce a green `build` (ruleset "Protect Main"; `.github/workflows/ci.yml`) | **Fix** — OD-12 "CI protection" | **WP5.3** (path-policy workflow, CI policy self-test); WP5.2 (merge refuses Class C, Actions-only checks); WP1.8 (shared policy, OD-15); owner P-B step 2 (ruleset) | §3.1 | mocked + live (P-B) | Open |
| A2-S-02 | **High** | A prompt-injected Claude Code session merges with the owner's own credential (approvals = 0; owner machine) | **Fix** — OD-12 "restricted agent permissions"; the deny rules themselves need the owner's own approval (P-0) | **WP1.11** (`docs/security/claude-code-permissions-proposal.md`); owner applies at P-0; WP5.3 runbook | §3.2 | live-only (P-0) + document review | Open |
| A2-S-03 | **High** | LiteRT runtime loaded from jsDelivr on the origin that will hold `super_admin` sessions (`netlify.toml` CSP; `web/src/ai/models.ts`) | **Fix** — OD-13 "self-host where technically feasible"; fallback = formal owner acceptance plus `aal2` (OD-9) | **WP1.4** (feasibility, ADR-0014) → **WP1.9** (copy + hash lock) + **WP1.7** (CSP) | §3.3 | mocked + live (P-C) | Open |
| A2-S-04 | **High** | Stored prompt injection through agent-read Markdown (`knowledge/**`, `docs/**`; `web/src/ai/retrieval.ts`; agent "before every task" lists) | **Fix** — OD-12 "prompt-injection safeguards"; classes A/A+/B/C (owner brief, Agent Console section) | **WP1.8** (A+ class, heuristics, extended denylist); **WP5.1** (whole-file diff, typed confirmation); WP1.4 (ADR-0012); WP1.11 (skills, deny-rules proposal) | §3.4 | mocked | Open |
| A2-S-05 | **High** | TOCTOU between approval and merge (Phase 5 commit/merge design) | **Fix** — OD-12 "exact approved-content and commit verification" | WP1.4 (ADR-0012) → **WP5.2**; WP5.1 (UI shows hash and SHA) | §3.5 | mocked + live (P-B) | Open |
| A2-S-06 | **High** | Path allow-list accepts traversal forms (`knowledge/agent-console-engineer/examples/01-validate-and-apply-proposal.example.mjs`) | **Fix** — OD-12 "strict path normalization"; OD-15 one shared policy | **WP1.4** (example fix) → **WP1.8** (`web/shared/agentPolicy.mjs`) | §3.6 | mocked | Open |
| A2-S-07 | Medium | No `sb_secret_` pattern; the D-8 loosening of the `VITE_` rule and the Supabase host pattern could let a secret ship (`scripts/secret-scan.sh`, `ci.yml`) | **Fix** — OD-9 (no credentials in browser or repo), D-8 | **WP1.7** (must close before P-A, when the first secret exists) | `scripts/secret-scan-selftest.sh`: a runtime-assembled `sb_secret_` fixture fails; `VITE_GITHUB_TOKEN` in `web/src` fails CI; a non-project `*.supabase.co` host fails; the project host passes only in `netlify.toml`/`web/dist`; scan passes on repo and `dist`. Live: Netlify env table screenshot (scopes, contexts, secret flag) | mocked + live (P-A) | Open |
| A2-S-08 | Medium | `GEMMA_SHA256` declared but never checked; only byte length verified (`web/src/ai/models.ts`, `download.ts`) | **Fix** — OD-13 "verify model integrity without unnecessarily forcing re-download" | WP1.4 (ADR-0014) → **WP1.9** | SHA-256 NIST test vectors; mismatching stream is never committed to the Cache API; an existing cache is marked unverified and is not re-downloaded; local Verify stores a marker keyed by revision + hash; proposal mode refuses an unverified model, chat does not. Live: owner runs Verify once on the real cached model in Chrome | mocked + live (P-C) | Open |
| A2-S-09 | Medium | "Append-only" `audit_events` relied on missing policies, but the secret key bypasses RLS (Sienna's `03-rls-policies.md`) | **Fix** — OD-8 (RLS, audit) | WP1.3 (ADR-0008 (b)) → **WP3.1** (revoke + raising trigger, SQL tests); WP3.2 (`_lib/audit.ts` insert-only) | SQL tests (written in WP3.1): UPDATE, DELETE and TRUNCATE on `audit_events` fail for `anon`, `authenticated` and `service_role`. Unit test: the audit helper exposes insert only. Live: owner runs the SQL tests and one manual update attempt. Note: `agent_proposals` is created in migration `0002` (WP5.2), so its RLS tests run at P-B, not P-A | mocked (static) + live (P-A; `agent_proposals` P-B) | Open |
| A2-S-10 | Medium | `super_admin` signs in on a Deploy Preview built from unreviewed code; token replay against production functions | **Fix** — OD-14 "no `super_admin` sessions on unreviewed previews"; previews in demo mode `[PLAN P-5]` | WP1.3 (ADR-0008 (c)(d)) + **WP3.2** (Origin allow-list, fail closed on absent production-only configuration) + WP1.7 (env contexts, demo mode when config absent) | Function tests: wrong `Origin`, or missing `Origin` on a non-GET request, → `403 origin_rejected`; `Origin: null` → 403; same-origin GET without `Origin` accepted via `Sec-Fetch-Site: same-origin`, while `none` or `same-site` → 403 (ADR-0009 D3 step 3; browser-originated layer only, server-side replay is RR-6); function with the Deploy-Preview environment (production-only variables `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ALLOWED_ORIGIN` absent) → `503 not_configured`; kill switch off → `503 pipeline_disabled`; app without public config → demo mode (no sign-in UI). Live: a Deploy Preview shows demo mode; Supabase redirect list has no preview wildcard | mocked + live (P-A) | Open |
| A2-S-11 | Medium | Stale code behind an ignored update prompt; no SW kill switch; a caching mistake stores authenticated responses (future SW) | **Fix** — OD-10 "controlled application updates", OD-11 | WP1.4 (version.json contract), **WP1.7** (no-cache headers, version.json writer), **WP4.1** (prompt, forced security update, kill switch, never-cache list) | Header unit test for `no-cache` paths; Playwright cache-content assertion after a mocked authenticated session (no function, Supabase or GitHub entries); `security: true` forces the update; kill-switch unit test deletes only `aerotrack-sw*` caches and leaves `aerotrack-local-models-v1` and `localStorage`; kill-switch rehearsal on a **local production build** (`vite preview`, SW enabled for the test) per ADR-0010 D5 (previews have no SW: it registers on the production hostname only). Live: update prompt and offline on Android Chrome and iPhone Safari; live headers | mocked + live (P-C) | Open |
| A2-S-12 | Medium | `numberCheck` ignores values below 10 and does not check dates, so invented FX rates pass (`web/src/ai/numberCheck.ts`) | **Fix** — plan WP2.3 (supports OD-5 reproducible FX) | **WP2.3** | Exact-match external-figure mode flags 0.831 and 1.12 when not in the data; an invented date is flagged | mocked | Open |
| A2-S-13 | Medium | A secret in a local `.env` or shell history is readable by Claude Code agents | **Fix** — OD-9 "never expose credentials to local AI"; deny rules need the owner's own approval (P-0) | **WP1.11** (deny-rules proposal: `Read(**/.env*)`, env and token-printing commands); WP1.3 owner guide (never paste a secret into a terminal, file or chat) | Document review: the owner guide never asks for a secret outside the dashboards; `.env.example` dummy values only. Live: owner applies the deny rules | live-only (P-0) + document review | Open |
| A2-S-14 | Medium (conditional) | An optional Frankfurter proxy could become SSRF or an open proxy | **Conditional** — OD-3 "restricted proxy only if necessary" | P-C live CORS probe (`scripts/probe-external-apis.mjs`, WP2.1); **WP2.6** only if the probe fails | If built: unit tests for fixed host and path, parameter regexes, GET only (others 405), redirects refused, response size cap, client headers not forwarded. If not built: `Not applicable` once the probe passes | live-only (P-C) for the trigger; mocked if built | Open |
| A2-S-15 | Low | Required `build` check not pinned to a source; all merge methods allowed (ruleset) | **Fix** — part of OD-12 "CI protection" (my SD-3) | Owner P-B step 2; WP5.3 documents it in `docs/devops/runbook.md` | `gh api` (GET) dump of "Protect Main": `build` (and `path-policy`) pinned to GitHub Actions, squash only, delete-branch-on-merge, `bypass_actors` empty | live-only (P-B) | Open |
| A2-S-16 | Low | Actions pinned to major tags, not SHAs (`ci.yml`) | **Fix** | **WP1.7**; WP5.3 for `path-policy.yml` | CI-side check that every `uses:` reference ends in a 40-hex commit SHA | mocked | Open |
| A2-S-17 | Low | D-10 chat gating is UI-only (`web/src/agents/registry.ts`) | **Propose accept** (SD-12); D-10 enforced server-side for propose/approve/commit/merge | WP3.2, WP5.2 (server side); WP6.2 records acceptance | Authz matrix: viewer gets 403 on `proposals` create/list and on commit/merge | mocked | Open |
| A2-S-18 | Low | A1 site still linked to `main`; re-enabling builds and unlocking the deploy would publish A2 code | **Propose accept, compensated** (SD-12); ADR-0007 two switches stay off | WP6.6 (live header check); owner P-C | Live check that aerotrack-mro.netlify.app still serves `2eecc76`; A1 project has 0 env vars (owner screenshot) | live-only (P-C) | Open |
| A2-S-19 | Low | Bot sign-ups fill audit or rate-limit tables | **Fix** — OD-8 "email confirmation" | WP1.3 (auth settings), **WP3.2** (no audit rows for 401s; rate limit for authenticated callers, including denied calls; denial cap, ADR-0009 D6/D7) | Unit test: a 401 path never calls the audit insert. Denial cap: authenticated denials (`403 forbidden`, `aal2_required`) count towards the per-user limit, and once the cap is exceeded (default 10 per 10 minutes `[ASSUMPTION]`, final value in WP3.0) further denials go to function logs only; test: the 11th viewer `403` in the window writes no DB row. Live: email confirmation on in the Supabase dashboard | mocked + live (P-A) | Open |
| A2-S-20 | Low | One person holds proposer and approver roles, so BR-01-style separation is impossible | **Propose accept** (SD-12) | WP5.2 (audit row carries proposer and approver uuid); WP6.2 records acceptance | Unit test: approve audit row includes both uuids, even when equal | mocked | Open |

## 3. High findings: closing work and verification tests

All six Highs must be addressed `[DECIDED OD-12]`. A High closes only when every test below passes and, where
marked, the live part is done. Tests are named by behaviour; the owning WP chooses the file names.

### 3.1 A2-S-01: CI weakening through a PR's own workflow

- **Scenario (design level):** for pull-request events the workflow file is taken from the PR itself
  `[NEEDS VERIFICATION, citation to be added to a2-05]`, so a PR can change what the required `build` check does.
- **Closing work:** WP5.3 adds a `path-policy` workflow on `pull_request_target` that reads only the changed-file list
  through the API, never checks out or runs PR code, and fails on Class C paths unless a human-only label is present
  (documented SEC-16 exception). WP5.2's merge function refuses Class C files and accepts only check runs from GitHub
  Actions for the exact head SHA. The app token has no Workflows permission `[VERIFIED in a2-05]`. Owner P-B pins
  `build` and `path-policy` to GitHub Actions.
- **Mocked tests:** (1) policy self-test in CI: fixture file lists with `.github/workflows/*`, `netlify.toml`,
  `scripts/*`, `web/shared/*` → Class C → `path-policy` logic fails; a Class A list passes. (2) Merge function with
  mocked GitHub: Class C file in the PR → refused; check run from another app → refused; check run for another SHA
  → refused. (3) Static review of `path-policy.yml`: no checkout of the PR head, `permissions` read-only, actions
  pinned to SHAs.
- **Live (P-B/P-C):** a throwaway PR that edits `ci.yml` is flagged by `path-policy` and cannot be merged by the app;
  `gh api` ruleset dump shows the pinned sources.

### 3.2 A2-S-02: Claude Code merging with the owner's credential

- **Scenario:** an agent session that has read injected text runs merge or push commands with the owner's own
  GitHub credential, skipping the app's policy, approval and audit.
- **Closing work:** WP1.11 writes a **proposal only** for `.claude/settings.json` deny rules (merge commands, merge
  API calls, push to `main`, force-push, printing tokens, reading `.env*` and key files, Netlify env commands). Agents
  cannot self-authorise this; the owner applies it at P-0. Rulesets keep `bypass_actors` empty. Merges happen only
  through the app (Class A/A+/B) or by the owner's own click on GitHub (Class C).
- **Verification:** (1) document review of the proposal against this list (mocked-verifiable, no execution).
  (2) **Live (P-0):** owner applies the rules and confirms that a denied command is blocked by the permission system.
- **Residual:** deny rules match command patterns and are one layer, not a boundary; the owner's credential stays on
  the machine. Recommended extra practice: run agent sessions without a logged-in `gh` where possible
  `[PROPOSAL]`. If P-0 is not done before go, this finding needs a formal owner acceptance.

### 3.3 A2-S-03: third-party runtime on the authenticated origin

- **Closing work:** WP1.4 decides feasibility from the real package contents (ADR-0014). If feasible, WP1.9 copies only
  the needed LiteRT files to `/litert/`, checks each against a committed hash lock in the build, and WP1.7 removes both
  jsDelivr entries from the CSP. If infeasible: High residual risk documented for owner acceptance, with `aal2` on
  approve/commit/merge (OD-9) as the compensating control.
- **Mocked tests:** build check fails when any `/litert/` file differs from the lock; unit test that the runtime base
  URL is same-origin; header unit test that the CSP contains no `cdn.jsdelivr.net`; Playwright run with the engine
  stubbed shows no request to jsDelivr.
- **Live (P-C):** live CSP header without jsDelivr; owner initialises Gemma in Chrome on aerotrack-v2 with zero CSP
  violations.

### 3.4 A2-S-04: stored prompt injection through agent-read text

- **Closing work:** WP1.8 implements Class A+ (`knowledge/<agent>/*.md` except README, `docs/{requirements,design,analytics}/**`)
  with injection heuristics on the **resulting file** (imperatives aimed at agents or models, shell commands, URLs,
  "ignore previous"-style phrases), and the extended Class C denylist (including `knowledge/*/README.md`, any
  non-Markdown file under `knowledge/`, `docs/{security,devops,research,architecture,interviews,decisions}/**`,
  `.claude/**`, `CLAUDE.md`). WP5.1 shows the whole-file diff and asks for a typed confirmation for A+. Retrieval and
  prompts keep repository text as quoted data (LLM01).
- **Mocked tests:** policy tests classify each path above correctly; an A+ edit containing an injection fixture is
  flagged and cannot be approved without typed confirmation; an injection fixture inside a knowledge file does not
  change any validation outcome (gate item 7); a `.mjs` under `knowledge/*/examples/` is Class C.
- **Live:** none required; Step 15 (P-B) uses a Class A file.

### 3.5 A2-S-05: approval-to-merge TOCTOU

- **Closing work:** ADR-0012 and WP5.2: approval stores {proposal id, content hash of the server-computed diff, base
  SHA}; commit records the head SHA; merge re-reads the PR files and checks for that exact head SHA and calls merge
  with `sha=` pinned and squash. State transitions are conditional updates.
- **Mocked tests (mocked GitHub and Supabase):** a push after approval (head SHA changes) → merge refused; a content
  hash that differs from the approved one → refused; approve twice or two concurrent commits → exactly one commit;
  merge request carries the approved SHA and squash; fork PR (head repo differs) → refused; stale base → proposal state `STALE` and error code `stale` (ADR-0009 D4); the test asserts both.
- **Live (P-B):** the Step 15 audit trail shows the approved head SHA equal to the merged SHA and to the
  `version.json` commit after redeploy.

### 3.6 A2-S-06: path traversal in the allow-list

- **Closing work:** WP1.4 fixes the knowledge example; WP1.8 implements one canonicalisation in the shared module:
  NFC; lower-case `[a-z0-9._/-]` with an alphanumeric first character; rejects parent and current-directory segments,
  doubled or leading slashes, backslashes, percent signs, control, zero-width and bidi characters; per-class
  extensions; denylist matched on the canonical path and always wins; `search` ≥ 8 characters, exactly one match.
- **Mocked tests:** the traversal set from the interview (parent-segment paths into `CLAUDE.md`, `.claude/agents/`
  and `.github/workflows/`; percent-encoded dots; backslash; double slash; upper case; a bidi character; a homoglyph;
  empty and short search; 0 and 2 matches) is rejected by the same module in browser tests, function tests and the CI
  script. WP1.4's report shows the new asserts fail against the old regex.

## 4. Security decision items (SD-n) and their status

| SD | Topic | Status after the owner brief | Record |
|---|---|---|---|
| SD-1 | Risk classes A/A+/B/C | `[DECIDED, owner brief Agent Console section]` | ADR-0012 |
| SD-2 | Identity behind the GitHub credential (PAT vs GitHub App) | Not decided; the plan proceeds with a fine-grained PAT on the owner's account (P-B). Consequence: GitHub cannot enforce a second reviewer (A2-S-20) | Open → owner |
| SD-3 | Ruleset hardening and `path-policy` | Covered by OD-12 "CI protection"; implemented by WP5.3 and owner P-B | ADR-0012, runbook |
| SD-4 | Claude Code deny rules | Covered in intent by OD-12 "restricted agent permissions"; **the settings change itself needs the owner's own approval** (P-0) | WP1.11 proposal |
| SD-5 | LiteRT self-hosting | `[DECIDED OD-13]` (where feasible) | ADR-0014 |
| SD-6 | MFA for approve/commit/merge | `[DECIDED OD-9]` | ADR-0008 |
| SD-7 | Auth on previews | `[DECIDED OD-14]`; the plan goes further: previews in demo mode `[PLAN P-5]` | ADR-0008 |
| SD-8 | Kill switch (DB flag + env default-deny) | Adopted in the plan (ADR-0009, WP3.1 `app_settings`, P-B step 3) `[PLAN]` | ADR-0009, runbook |
| SD-9 | Model integrity | `[DECIDED OD-13]` | ADR-0014 |
| SD-10 | External-API caching | `[DECIDED OD-4]` | ADR-0010, ADR-0011 |
| SD-11 | Open sign-up as viewer with email confirmation | `[DECIDED OD-8]` (email confirmation) with D-10 | ADR-0008 |
| SD-12 | Residual-risk acceptance | **Open: owner decides at P-C** (§5) | WP6.2 |

## 5. Residual risks proposed for owner acceptance (SD-12)

These are **not** accepted yet. The owner accepts or rejects each one in writing at P-C; WP6.2 records the result.

| # | Residual risk | Linked finding / threat | Why I propose acceptance | Compensating controls |
|---|---|---|---|---|
| RR-1 | Chat gating of privileged agents (D-10) is UI-only | A2-S-17, TA-AI-05 | Prompts and models run in the visitor's browser; no secret or server power is involved | Server-side D-10 for propose/approve/commit/merge |
| RR-2 | Proposer and approver are the same person | A2-S-20, TA-GH-09 | Single-person project; GitHub cannot require a second reviewer with a PAT on the owner's account (SD-2) | Audit row with both uuids; CI gate; `aal2`; Class C only by hand |
| RR-3 | Local business data (including FX snapshots and the local activity log) is editable by whoever uses the browser | TA-LD-05; A1 §6 | Business data stays local by decision `[DECIDED D-3]`; synthetic data only | Validated load and import; honest labelling (SEC-20) |
| RR-4 | A1 site still linked to `main` | A2-S-18 | Two Netlify switches off (ADR-0007); no A1 env vars | Pre-release check that A1 serves `2eecc76` |
| RR-5 | Supabase free-tier project pausing `[REPORTED]` | — | Availability only; demo mode keeps the app usable | Owner wakes the project before grading |
| RR-6 | A captured `aal2` session (access and refresh token) works until global sign-out or session revocation; the 900 s expiry bounds only a lone access token | TA-AUTH-04 | MFA raises the bar; session theft from the live origin needs script execution there | CSP `script-src 'self'`, no third-party scripts (A2-S-03), sign-out, access-token expiry 900 s (ADR-0008 (a); owner guide §3; verified at P-A), `aal2` for approve/commit/merge, kill switch. Also covers server-side replay, which the Origin check does not stop (TA-FN-03) |
| RR-7 | Injection heuristics for Class A+ are best-effort | TA-GH-06 | No filter catches every phrasing | Whole-file diff, typed confirmation, Class C for indexes and code, deny rules (A2-S-02) |
| RR-8 (only if needed) | Third-party LiteRT runtime on the authenticated origin, **High** | A2-S-03 | Only if WP1.4 shows self-hosting is infeasible | `aal2`, pinned version path, kill switch. Needs an explicit owner acceptance; otherwise no-go |
| RR-9 (only if needed) | Claude Code deny rules not applied before go | A2-S-02, A2-S-13 | Only if P-0 is skipped | CLAUDE.md rule 3, empty bypass list, owner discipline. Needs an explicit owner acceptance; otherwise no-go |
| RR-10 | Preview-hosted phishing of the owner's credentials. **Low (impact High, likelihood low), conditional.** A preview page built from an unreviewed PR can show a fake sign-in form; a password plus a TOTP code typed there yields a full `aal2` session with a refresh token. `aal2` stops only `aal1`-only captures and the 900 s expiry does not bound a full session, so neither mitigates this case | TA-AUTH-05, A2-S-10 | Previews run in demo mode, so any sign-in form on a preview is visibly abnormal; the owner never signs in on previews | **Condition for the Low rating:** Deploy Previews from forked repositories set to **Require approval** (the "deploy without sensitive variables" option does not qualify, because it still publishes fork code) and no fork preview approved without reading the PR first `[NEEDS VERIFICATION]` of the Netlify option name (ADR-0008 (c), owner guide step 10). Recovery: global sign-out, kill switch. A phishing-resistant factor (WebAuthn/passkeys, if supported `[NEEDS VERIFICATION]`) is a later improvement, out of A2 scope. If the condition is not met: rate Medium and re-decide |
| RR-11 | Qwen fallback model files are not hashed. **Low.** Qwen is chat-only and can never produce code proposals (ADR-0012, ADR-0014) | A2-S-08 | Proposal mode requires a verified Gemma model | Accepted pending owner SD-12 |
| RR-12 | Pattern-based wording scans in the shared agent policy miss Cyrillic look-alike letters and Markdown-split words (e.g. `air**worthy**`). **Low** | A2-S-04 | Whole-file diff review by the super_admin before approval; Class A+ typed confirmation | Accepted pending owner SD-12 (WP1.8 recheck) |

## 6. Change log

| Date | Change | By |
|---|---|---|
| 2026-12-13 | Register created from the 2026-12-12 interview; dispositions from the owner brief; closing WPs from the plan | Zara (WP1.5) |
| 2026-12-13 | Follow-ups from my R1 reviews of ADR-0009 and ADR-0008: A2-S-10 Origin test wording; A2-S-19 denial-cap test; RR-6 restated (full session vs access token); RR-10 added; threat model B2 admin-API takeover note; gate item 12 jsonb kill-switch cases | Zara (WP1.5) |
| 2026-12-13 | R1 rework (Viktor RC-1..RC-7): kill-switch rehearsal on a local production build; `503 not_configured` / `503 pipeline_disabled`; Origin check scoped to browser-originated calls; 900 s token expiry (ADR-0008 (a)); stable-ID rule; `agent_proposals` in migration `0002` (P-B) | Zara (WP1.5) |
