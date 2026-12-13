# ADR-0009: Netlify Functions, secrets and fail-closed privileged services

Status: Proposed
Implementation note (WP-3, 2026-12-13, reduced MVP scope by owner): shared guard is plain ESM `web/netlify/functions/_shared/auth.mjs` (not `_lib/*.ts`); denial auditing and rate limiting (D6/D7) are left to the pipeline functions; extra code `role_unavailable` (503) when the role read fails.
Date: 2026-12-13   Deciders: owner (OD-8, OD-9, OD-14, OD-15 approved 2026-12-13; addendum item 3: Deploy Previews stay
in demo mode without authentication or privileged operations); Viktor (Software Architect, author).
Reviewers (R1): Zara (security veto). Related: [ADR-0008](ADR-0008-auth-roles-mfa-and-previews.md) (auth, roles, MFA,
previews; Sienna), [ADR-0012](ADR-0012-agent-change-pipeline.md) (pipeline; Arjun), [overview](../architecture/overview.md).

Evidence tags as in `docs/README.md`. Threat IDs `TA-*` refer to `docs/security/threat-model.md` §7.5 (stable IDs). `[DECIDED OD-n]` = owner decision n in the owner brief of 2026-12-13
(`docs/interviews/2026-12-13-owner-decisions.md`). `A2-S-nn` / `SD-n` = Zara's findings and decision items
(`docs/interviews/2026-12-12-security-reviewer.md`, register `docs/security/a2-findings-register.md`).

## Context
Assignment 2 adds privileged operations that the browser must never perform with its own power: reading the
authoritative role, writing `agent_proposals` and `audit_events`, and calling GitHub (branch, contents, pull request,
merge). These need two secrets, the Supabase secret key (`sb_secret_…`, bypasses RLS) and a fine-grained GitHub
token. Forces:

- **OD-9 / OD-14** `[DECIDED]`: confidential credentials never reach the browser, local AI models, the repository or
  Deploy Previews; production-only secrets; fail closed when privileged services are unavailable; no `super_admin`
  sessions on unreviewed previews.
- **OD-8** `[DECIDED]`: server-side authorization (also NFR-05, D-10, R14).
- Netlify builds and deploys functions **with each Deploy Preview**, so preview functions run unreviewed PR code
  `[VERIFIED]` ([a2-04 §1](../research/a2-04-netlify-deployment.md), https://docs.netlify.com/build/functions/overview/).
- Env vars have scopes (Builds, Functions, Runtime, Post processing) and per-context values; the Functions scope is
  for sensitive values `[VERIFIED]` (https://docs.netlify.com/build/environment-variables/overview/).
- Zara's findings A2-S-07 (secret scan gaps), A2-S-09 (audit mutability), A2-S-10 (token replay from previews),
  A2-S-19 (sign-up noise) and SD-8 (kill switch).

## Options considered
1. **One function per privileged action plus a shared `_lib/`** (interview decision 10).
2. A single router function dispatching on a path or action field.
3. Supabase Edge Functions instead of Netlify Functions.

Secrets on previews: (a) production-only secrets, privileged functions fail closed off production; (b) give previews
the secrets (rejected: PR code runs there and could exfiltrate them); (c) a separate staging Supabase project for
previews (more owner setup; not needed for the A2 scope).

Kill switch: (i) env flag only (needs a redeploy `[NEEDS VERIFICATION]`); (ii) **DB flag read on every call plus env
default-deny** (SD-8); (iii) none.

## Decision
**Option 1, secrets option (a), kill switch option (ii).**

### D1. Shape and location
- Functions live in `web/netlify/functions/` (default directory relative to base `web` `[VERIFIED]` a2-04 §1). Each
  file is one endpoint at `/.netlify/functions/<name>`. Contract: `docs/architecture/openapi.yaml` (WP3.0, later).
- Endpoints (names fixed here; request and response schemas in WP3.0):

| Function | Purpose | Caller | Extra guards |
|---|---|---|---|
| `me` | Return `{userId, role, aal, mfaEnrolled}` (DB role; no email) | any signed-in user | none beyond D3 steps 1–4 |
| `proposals` | Create, list, read, approve, reject proposals | `super_admin` | kill switch; approve requires `aal2` |
| `proposal-commit` | Branch, serial writes, open PR | `super_admin` | kill switch; `aal2`; `GITHUB_TOKEN` present |
| `proposal-merge` | Re-check files and checks for the exact head SHA, squash-merge with `sha=` | `super_admin` | kill switch; `aal2`; `GITHUB_TOKEN` present |
| `agent-prs` | Read-only list of `agent/*` PRs and their files | `super_admin` | `GITHUB_TOKEN` present |
| `fx-proxy` (contingency only) | Allowlisted Frankfurter proxy, built only if the CORS probe fails ([ADR-0011](ADR-0011-external-data-and-multi-currency.md)) | anonymous | not privileged; fixed host and path (A2-S-14) |

- Shared modules in `web/netlify/functions/_lib/`: `requireRole`, `supabaseAdmin`, `origin`, `problem`, `validate`,
  `audit`, `rateLimit`, `killSwitch`, `github` (method and path allowlist). Pipeline validation imports the one shared
  policy module in `web/shared/` (OD-15, format decided in ADR-0012).
- GitHub owner, repository and API base are **code constants** in `_lib/github.ts`, not env vars, so a mis-set
  variable cannot redirect writes. The method + path template allowlist follows Zara §4.
- `web/netlify/**` and `web/shared/**` are Class C (never changed through the app pipeline; ADR-0012).

### D2. Configuration and secret placement (OD-14)

| Name | Class | Netlify scope | Context | Notes |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Public | Builds | **production only** | Previews build without it, so they run in demo mode (plan P-5; ADR-0008 confirms). Differs from Zara §3 "all contexts"; resolved in favour of OD-14 |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public | Builds | production only | `sb_publishable_…` only |
| `SUPABASE_URL` | Non-secret | Functions | production only | Separate because Functions may not see Builds-scoped vars at runtime `[NEEDS VERIFICATION]` |
| `ALLOWED_ORIGIN` | Non-secret | Functions | production only | `https://aerotrack-v2.netlify.app` |
| `AGENT_PIPELINE_ENABLED` | Non-secret flag | Functions | production only | Absent or not exactly `true` = disabled |
| `SUPABASE_SECRET_KEY` | **Secret** | Functions | production only, marked "Contains secret values" | Bypasses RLS; used for role reads, proposal writes, audit inserts |
| `GITHUB_TOKEN` | **Secret** | Functions | production only, marked secret | Fine-grained, this repo only, Contents RW, Pull requests RW, Metadata R, Checks R, no Workflows, ≤ 90 days (D-7, Zara §4) |
| Google OAuth client secret | **Secret** | none (Supabase dashboard only) | — | Never in Netlify, repo or browser |

- The A1 project `aerotrack-mro` receives **none** of these `[DECIDED D-12]`.
- No secret is ever put in `netlify.toml`, `.env.example`, CI or GitHub repository secrets (CI keeps zero secrets,
  Zara §6). The owner pastes secrets into the dashboards; the team never creates, requests or handles values (plan §5).
- Gates (D-8, owned by Owen in WP1.7, reviewed by Zara): the CI `VITE_` rule becomes an exact two-name allowlist;
  the secret scan adds `sb_secret_` and keeps the JWT, `ghp_`/`github_pat_` and private-key patterns, with negative
  self-tests (A2-S-07).
- Env-var changes may need a redeploy to take effect `[NEEDS VERIFICATION]`; that is why the kill switch (D5) has a DB
  layer that needs no redeploy.

### D3. Request pipeline of every privileged function (fixed order, deny by default)
```mermaid
flowchart TD
  A[Request] --> B{Method allowed?}
  B -- no --> X405[405 problem+json]
  B -- yes --> C{Config present?<br/>SUPABASE_URL, SUPABASE_SECRET_KEY,<br/>ALLOWED_ORIGIN; GITHUB_TOKEN if needed}
  C -- no --> X503a[503 not_configured<br/>fail closed: previews land here]
  C -- yes --> D{Origin check}
  D -- fail --> X403o[403 origin_rejected<br/>never written to the DB]
  D -- ok --> E{Bearer token verified<br/>with Supabase Auth}
  E -- no --> X401[401 auth_required<br/>function log only, no DB write]
  E -- yes --> F{Role re-read from user_roles<br/>with secret key}
  F -- not super_admin --> X403[403 forbidden<br/>audited up to the denial cap]
  F -- ok --> G{aal2 needed and present?}
  G -- missing --> X403m[403 aal2_required + mfa member<br/>audited up to the denial cap]
  G -- ok --> H{Kill switch on?<br/>env 'true' AND jsonb true}
  H -- off or unreadable --> X503b[503 pipeline_disabled]
  H -- on --> I{Body schema strict?<br/>unknown fields rejected, size cap}
  I -- no --> X422[422 validation errors]
  I -- yes --> J{Rate limit ok?}
  J -- no --> X429[429 rate_limited, audited]
  J -- yes --> K[Audit intent row] --> L[Act: conditional state transition,<br/>GitHub call] --> M[Audit result row] --> N[2xx derived fields only]
```
1. **Method allowlist** per function.
2. **Fail closed on configuration.** Any required variable missing → `503 not_configured`. Never "skip auth" or
   fall back to a default. Because secrets and `ALLOWED_ORIGIN` exist only in the production context, every Deploy
   Preview and branch deploy lands here (OD-14, A2-S-10). An expired or revoked GitHub token gives
   `503 github_unavailable` on the GitHub functions.
3. **Origin allowlist** (TA-FN-03, A2-S-10; exact string compare with `ALLOWED_ORIGIN`; `http://localhost:5173` only
   in a local development build against a separate dev Supabase project, never with production values). Exact rules:
   - (a) any method other than `GET`/`HEAD` must carry `Origin` exactly equal to `ALLOWED_ORIGIN`; a missing `Origin`
     is rejected;
   - (b) a `GET`/`HEAD` without an `Origin` header is accepted only if `Sec-Fetch-Site` is exactly `same-origin`
     (browsers omit `Origin` on same-origin `GET`/`HEAD` `[INDUSTRY PRACTICE]`); `same-site`, `cross-site`, `none` or a
     missing header is rejected. A Deploy Preview page reaches production as `cross-site`, because `netlify.app` is on
     the Public Suffix List `[INDUSTRY PRACTICE]`;
   - (c) the literal `Origin: null` is a present, non-matching Origin and is rejected; it is never treated as absent;
   - (d) `GET` handlers are side-effect free: no state change and no GitHub write;
   - (e) every rejection returns `403 origin_rejected`, before authentication, and is written to function logs only
     (never to the DB);
   - functions send **no CORS headers**, so a cross-origin page cannot pass the preflight that a Bearer header
     triggers. The Origin check is a browser-side second layer; a non-browser attacker can forge both headers, which
     is why the token, the role re-read and `aal2` are the real controls (TA-AUTH-04, RR-6). Browser behaviour stays
     `[NEEDS VERIFICATION]` until the P-A real-browser check. A URL typed in the address bar sends
     `Sec-Fetch-Site: none` and therefore gets `403 origin_rejected`, not `401`.
4. **Authentication**: `Authorization: Bearer <access token>` only (no cookies, so no CSRF surface). The token is
   verified by Supabase on the server with the method ADR-0008 names; `aal` is read only from that verified result.
5. **Authorization**: the role is re-read from `user_roles` with the secret key on every call, so a demotion takes
   effect immediately. Role, user id, path, status or class sent by the browser are ignored (D-10, OWASP A01).
6. **MFA step-up** (TA-AUTH-04): approve, commit and merge require `aal2` `[DECIDED OD-9]`; create, list, read and
   reject accept `aal1` with `super_admin`. A missing `aal2` returns `403 aal2_required` with the member
   `mfa: "enroll" | "verify"` (D4); the UI behaviour is defined in ADR-0008.
7. **Kill switch** (D5) for pipeline write actions.
8. **Strict body validation**: explicit schema, unknown fields rejected, string and array caps, total body cap
   (default 256 KB `[ASSUMPTION]`, final value in WP3.0); `422` with field errors.
9. **Rate limit** (D7), then **audit intent**, **act**, **audit result** (D6).

### D4. Error model
All errors are `application/problem+json` (RFC 9457 style, `api-design-conventions`):
`{type, title, status, detail, code, errors?[{field, message}], traceId}`. `code` is a stable machine string
(`not_configured` 503, `origin_rejected` 403, `auth_required` 401, `forbidden` 403, `aal2_required` 403,
`pipeline_disabled` 503, `github_unavailable` 503, `validation_failed` 422, `conflict` 409, `stale` 409,
`rate_limited` 429). The only extension member is `mfa: "enroll" | "verify"`, allowed **only** with `aal2_required`
(ADR-0008). A token whose subject or assurance level cannot be verified is `401 auth_required`, never a new code. Responses carry only derived fields:
never raw GitHub or Supabase bodies, headers, stack traces, tokens or emails. `409` covers lost races in conditional
state transitions and stale proposals (ADR-0012). Clients older than the server's minimum are refused as defined in
[`version-json-contract.md`](../architecture/version-json-contract.md) (Arjun).

### D5. Kill switch (SD-8)
- The pipeline is **enabled only if both** `AGENT_PIPELINE_ENABLED === 'true'` (env, exact string, default-deny)
  **and** the `public.app_settings` row `agent_pipeline_enabled` has `value` equal to the **jsonb boolean `true`**
  (compared in SQL as `value = 'true'::jsonb`, or `=== true` on the parsed value; never a truthiness check). A jsonb
  string `"true"` or `"false"`, `1`, `null`, a missing row, a duplicate or a read error all mean **disabled**
  (`503 pipeline_disabled`). The row is read on every call with no caching. P-B enables it with
  `value = 'true'::jsonb`; disabling uses `'false'::jsonb` (owner guide).
- ADR-0008 revokes writes on `app_settings` from `service_role`, so even a leaked secret key cannot re-enable the
  pipeline.
- Scope: blocks create, approve, reject, commit and merge. `me`, list and read stay available so the owner can see
  state during an incident.
- The owner flips the row in the Supabase SQL editor; no redeploy is needed. The table has RLS on and no policies, so
  only the secret key (functions) and the dashboard can read it (ADR-0008 owns the SQL).
- Runbook entries (kill switch, token revoke, rollback) are Owen's (`docs/devops/runbook.md`, WP1.7/WP5.3).

### D6. Audit rules (A09, A2-S-09)
- `_lib/audit.ts` exposes **insert only**. Append-only is enforced in the database by revokes plus a raising trigger
  (ADR-0008; the trigger is the authoritative layer).
- Row content: actor uuid, action, outcome, proposal id, PR number, base/head SHA, class, request `traceId`, time.
  **No email, token, secret, raw prompt or file content.**
- What is written: every authenticated privileged call's decision (allowed, `403 forbidden`, `403 aal2_required`,
  `429`, `409`) and every state-changing step (intent and result), **except** that denials above the per-user denial
  cap (D7) go to function logs only. **Unauthenticated `401`s and `403 origin_rejected` are never written to the DB**
  (function logs only) to avoid amplification from open sign-up (A2-S-19, TA-AUTH-06, TA-FN-08).
- If the intent row cannot be written, the action is refused (`503`) before any side effect. If the result row fails
  after a GitHub side effect, the function retries once and logs the failure; the next call reconciles from GitHub
  state (ADR-0012 owns reconciliation).
- The `Authorization` header and secrets are never logged.

### D7. Rate limiting
- Only for **authenticated** callers (Zara §1, TA-FN-06): count the caller's audit rows in a sliding window (index
  `audit_events (actor, at)`, ADR-0008). Two limits per user `[ASSUMPTION]`, final numbers in WP3.0:
  - write actions: 20 per 10 minutes, then `429 rate_limited`;
  - **denied privileged calls** (`403 forbidden`, `403 aal2_required`): a denial cap of 10 per 10 minutes. Above the
    cap, further denials are still refused but are written to function logs only, so a scripted viewer cannot fill
    `audit_events` (ZR-1.2-03). Origin rejections happen before auth and never count or reach the DB.
- Unauthenticated noise is handled by Supabase Auth limits and email confirmation (ADR-0008); a platform-level limit
  is optional `[NEEDS VERIFICATION]`.

## Rationale
- One function per action gives small, separately testable units and one audit vocabulary; a router concentrates
  every privilege in one file for no gain. Netlify Functions are already in the hosting path (ADR-0003, ADR-0007);
  Supabase Edge Functions would add a second deploy pipeline.
- Production-only secrets plus fail-closed checks make "a preview cannot act with privilege" a property of
  configuration, not of code that a PR could change (OD-14). The cost is that the end-to-end pipeline is exercised
  only on production or with mocks; Phase 3 and 5 tests mock Supabase and GitHub, and live verification happens in
  owner pauses P-A and P-B (plan §5).
- A DB kill switch acts in seconds without Netlify access; the env flag keeps the default at "off" until the owner
  deliberately enables the pipeline (P-B).

## Consequences
- Positive: no secret in any browser bundle, preview or model context; a stolen session alone cannot approve, commit or
  merge (`aal2`); demotion and kill switch act on the next call; one error model for the UI.
- Negative: privileged flows cannot be demonstrated on Deploy Previews; Supabase free-tier pauses make functions
  return `503` until the project wakes `[REPORTED]`; per-call DB reads add latency (acceptable for low-volume admin
  actions).
- Follow-up: WP3.0 `openapi.yaml` (schemas, codes, limits, `me` shape, `mfa` member); WP3.2 `_lib` and `me` with the
  Rafael authz matrix (401, 403 incl. forged role fields, 403 after demotion, 503 without secrets, `aal1` refused with
  `aal2_required`) plus these required cases:
  - Origin: `POST` without `Origin` but with `Sec-Fetch-Site: same-origin` → 403; `Origin: null` → 403; `GET` with
    `Sec-Fetch-Site: none` → 403; `GET` with `same-site` → 403; same-origin `GET` without `Origin` → passes to auth;
  - kill switch: jsonb strings `"true"` and `"false"`, `1`, `null`, missing row, read error → all disabled; jsonb
    `true` → enabled;
  - denial cap: the 11th viewer `403` in the window writes no DB row.
- WP1.7 env documentation and gates; WP5.2 pipeline functions; `agent_proposals` is created in Supabase migration
  `0002` (WP5.2), the other tables in `0001` (WP3.1, ADR-0008).

## Compliance/security notes
- Zara's High/Critical findings override this ADR. R1 review: `docs/reviews/a2/WP1.2-security-reviewer.md`
  (ZR-1.2-01..04 applied in D3, D4, D5, D6, D7).
- Threat coverage (`docs/security/threat-model.md` §7.5.1–7.5.2): TA-FN-01 (D3 step 5), TA-FN-02 (D3 step 2, D5),
  TA-FN-03 (D3 step 3), TA-FN-05 (D4), TA-FN-06 (D7), TA-FN-07 (D4, version contract), TA-FN-08 (D6), TA-AUTH-04 and
  TA-AUTH-05 (D2, D3 step 6, with ADR-0008), TA-AUTH-06 (D6, D7), TA-AUTH-07 (D3 step 5). A2-S-10 is addressed by D2,
  D3 steps 2–3 and `aal2`; A2-S-09 by D6 with ADR-0008; A2-S-07 by the D-8 gates in WP1.7; A2-S-19 by D6 and D7.
- No secrets, emails or real hostnames other than the public A2 URL appear in this ADR.
- `[NEEDS VERIFICATION]` items kept open: Functions seeing Builds-scoped vars; env changes needing a redeploy; browser
  `Origin`/`Sec-Fetch-Site` behaviour on same-origin `GET`; optional platform rate limiting.
