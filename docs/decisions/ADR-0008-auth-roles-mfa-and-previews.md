# ADR-0008: Authentication, roles, MFA step-up and Deploy Preview behaviour

Status: Proposed (supersedes [ADR-0002](ADR-0002-persistence-localstorage-supabase-deferred.md) **for authentication only**;
ADR-0002 stays valid for business data in localStorage)
Implementation note (WP-3, 2026-12-13, reduced MVP scope by owner): migration is `0001_profiles_roles_audit.sql`; no `user_roles` writer-guard trigger (service_role and the owner write roles), no `is_super_admin()`, profiles are client read-only; TOTP enrol/challenge UI deferred (server `aal2` option in `requireRole` is ready); CSP uses `https://*.supabase.co`.
Date: 2026-12-13   Deciders: owner (OD-8, OD-9, OD-14 approved 2026-12-13; remaining auth technical decisions
delegated to Sienna, owner brief 2026-12-13); Sienna (Supabase Auth Engineer, author).
Reviewers (R1): Zara (security veto), Viktor. Related: [ADR-0009](ADR-0009-netlify-functions-secrets-and-fail-closed.md)
(functions, secrets, fail-closed, error model), ADR-0012 (agent pipeline; Arjun), owner steps
[`docs/devops/owner-setup-supabase-google.md`](../devops/owner-setup-supabase-google.md).

Evidence tags as in `docs/README.md`. `[DECIDED OD-n]` = owner decision n (owner brief 2026-12-13,
`docs/interviews/2026-12-13-owner-decisions.md`). `[DECIDED D-n]` = roadmap decision. `A2-S-nn` / `SD-n` = Zara's
findings and decision items (`docs/interviews/2026-12-12-security-reviewer.md`). `[SIENNA]` = technical decision
taken by Sienna under the owner's delegation. Nothing here has run against a live Supabase project yet; every live
claim stays `[NEEDS VERIFICATION]` until owner pause P-A.

## Context
- **OD-8** `[DECIDED]`: Supabase email/password, Google sign-in, `viewer` and `super_admin`, email confirmation, RLS,
  server-side authorization (also NFR-05, D-10).
- **OD-9** `[DECIDED]`: MFA for privileged approve, commit and merge; no confidential credential in the browser, local
  models, repository or previews.
- **OD-14** `[DECIDED]`: production-only secrets; fail closed; **no `super_admin` sessions on unreviewed Deploy
  Previews**.
- D-3 (Supabase holds only `profiles`, `user_roles`, `agent_proposals`, `audit_events`), D-9 (owner appoints
  `super_admin` by SQL), D-10 (new users are `viewer`; no self-escalation), D-12 (A1 site gets nothing).
- Zara: A2-S-03/-10 (stolen or replayed session), A2-S-09 (audit mutable through the secret key), A2-S-19
  (sign-up noise), SD-6 (MFA), SD-7 (previews), SD-11 (sign-up). Viktor: interview §2.2, decisions 2 and 11.
- Research: [a2-02](../research/a2-02-supabase-auth-google-oauth.md), [a2-06](../research/a2-06-owasp-security.md)
  (OWASP A01, A07, A09).

Five items had to be settled: (a) MFA and `aal`, (b) append-only audit, (c) previews, (d) redirect URLs, (e) roles.

## Official-docs check (2026-12-13)
One targeted check of the Supabase MFA guide was allowed. `supabase.com` **did not resolve from this sandbox**
(DNS blocked by the session's network policy), so the MFA method names below come from the team's research notes
and my prior knowledge of supabase-js v2 and are tagged `[NEEDS VERIFICATION]`. Each one has a fallback that does
not depend on the unverified detail. URLs to check (owner or a later session with `supabase.com` allowed):
- https://supabase.com/docs/guides/auth/auth-mfa (MFA overview, `aal`/`amr`, enforcement)
- https://supabase.com/docs/guides/auth/auth-mfa/totp (TOTP enrolment)
- https://supabase.com/docs/reference/javascript/auth-mfa-api (client methods)
- https://supabase.com/docs/reference/javascript/auth-getclaims (verified claims; retrieved 2026-12-12 `[VERIFIED]` in
  [reference notes](../../knowledge/supabase-auth-engineer/reference-notes.md) for JWKS verification, not for `aal`)

## Options considered
| Item | Options | Chosen |
|---|---|---|
| (a) MFA factor | 1) TOTP · 2) phone/SMS · 3) none (password/Google only) | **1** |
| (a) Where `aal` is read on the server | 1) verified token claims after `getUser` · 2) client-reported `aal` · 3) RLS `auth.jwt()->>'aal'` only | **1** (2 rejected: client-controlled; 3 not applicable, writes go through functions) |
| (b) Append-only audit | 1) no UPDATE/DELETE policy only · 2) + revokes · 3) + revokes + raising triggers | **3** |
| (c) Previews | 1) public config in production only (previews = demo mode) · 2) previews get public config + viewer-only rule (SD-7) · 3) separate staging project | **1** |
| (d) Redirect allowlist | 1) exact production + localhost callback · 2) + `deploy-preview-*` wildcard (Viktor decision 11) · 3) domain-wide `/**` wildcards (Zara §2 outline) | **1** |
| (e) Role claim | 1) DB re-read in functions, no token hook · 2) custom access-token hook + DB re-read | **1** |

## Decision

### (a) MFA: TOTP, `aal2` step-up for approve, commit and merge `[DECIDED OD-9]` + `[SIENNA]`

**Factor.** TOTP only (authenticator app). Phone/SMS MFA stays disabled (needs an SMS provider, more cost, weaker
factor) `[SIENNA]`. Supabase issues `aal1` after password or Google sign-in and `aal2` after a verified second factor
in the same session `[NEEDS VERIFICATION]` (auth-mfa guide).

**Client (UX only, never a security decision)** — methods on `supabase.auth.mfa` `[NEEDS VERIFICATION]` of exact
signatures against the auth-mfa-api reference:

| Step | Method | Notes |
|---|---|---|
| Enrol | `mfa.enroll({ factorType: 'totp', friendlyName })` | Returns factor `id` and a `totp` object with a QR code (SVG data URI; CSP already allows `img-src data:`) and the setup secret. The QR and secret are shown once, never stored, logged or sent anywhere else |
| Activate | `mfa.challenge({ factorId })` → `mfa.verify({ factorId, challengeId, code })` | First successful verify activates the factor and upgrades the session to `aal2` |
| Step-up | `mfa.challenge` + `mfa.verify` (or `mfa.challengeAndVerify({ factorId, code })`) | Triggered by the server's step-up code (below) or proactively before Approve |
| Decide whether to prompt | `mfa.getAuthenticatorAssuranceLevel()` → `{ currentLevel, nextLevel }` | Decodes the **local** session token without server verification `[NEEDS VERIFICATION]`; therefore UX only |
| List / remove | `mfa.listFactors()`, `mfa.unenroll({ factorId })` | Removing a verified factor is expected to need `aal2` `[NEEDS VERIFICATION]` |

After `verify`, the client must send the **new** access token (supabase-js updates the session; the fetch wrapper
reads the current session on every call, never a cached token) `[SIENNA]`.

**Server (authoritative)** — inside `requireRole` (WP3.2), in this order:
1. `getUser(token)` with the server client. The Auth server validates the token and the session, so revoked or
   signed-out sessions fail `[VERIFIED]` (a2-02 §5). Failure → `401 auth_required` (ADR-0009 D4).
2. Read verified claims of **the same token string**: `getClaims(token)` `[NEEDS VERIFICATION]` that the pinned
   supabase-js accepts a JWT argument and returns `aal`, `sub`, `session_id`. Require `claims.sub === user.id`;
   a mismatch, or any `verifiedAal` failure, returns `401` problem+json with `code: "auth_required"` (ADR-0009 D4),
   never a new code.
   **Fallback if (2) is unavailable or behaves differently:** after step 1 succeeded for that exact token string,
   base64url-decode its payload in-house (no library) and read `aal`. This is safe because the Auth server has just
   verified that exact string; the payload is never taken from any other source. Both paths go behind one function
   `verifiedAal(token, user)` so tests cover either.
3. Re-read the role from `user_roles` with the secret key (ADR-0009 D3 step 5). Not `super_admin` → `403 forbidden`.
   The role check runs **before** the `aal` check, so a viewer never learns about MFA requirements.
4. If the action needs `aal2` and the verified `aal` is not exactly `"aal2"` → **`403` with `code: "aal2_required"`**
   (problem+json per ADR-0009 D4) plus a non-sensitive hint `mfa: "enroll"` (the user has no verified TOTP factor
   in `user.factors`) or `mfa: "verify"` (factor exists, session is `aal1`). Audited as a denied privileged call.
5. Any `aal`, `role`, `user_id` or `mfa` value in headers, query or body is ignored.

| Action (function) | Role | `aal` |
|---|---|---|
| `me` | any signed-in user | any (returns `{ userId, role, aal, mfaEnrolled }`; no email) |
| proposals: create, list, read | `super_admin` | `aal1` accepted |
| proposals: **approve**, **reject** (reject closes the PR on GitHub, ADR-0012) | `super_admin` | **`aal2`** |
| `proposal-commit` | `super_admin` | **`aal2`** |
| `proposal-merge` | `super_admin` | **`aal2`** |
| `agent-prs` (read-only) | `super_admin` | `aal1` accepted |

UI on `aal2_required`: open the TOTP prompt (or the enrolment screen for `mfa: "enroll"`), then retry the same
request once with the refreshed token. No automatic retry loop.

**Token lifetime.** Access-token (JWT) expiry is set to **900 s** in the Supabase auth settings (default 3600 s)
`[SIENNA]`. This bounds **only a leaked access token on its own**. A captured **session** (access token plus the
refresh token, which supabase-js keeps in localStorage) stays valid until sign-out or session revocation, and it
keeps its `aal` across refreshes `[NEEDS VERIFICATION]`. A TOTP code typed on a phishing page yields an `aal2`
session, so `aal2` stops `aal1`-only captures, not real-time phishing. The controls against session capture are
therefore: never sign in on a preview, demo mode making any preview sign-in form abnormal, approval-gated fork
previews, and global sign-out plus the kill switch as recovery (see (c)). A TOTP-freshness rule (e.g. `amr` TOTP
timestamp within N hours), session time-boxing and a phishing-resistant factor (WebAuthn/passkeys, if supported
`[NEEDS VERIFICATION]`) are **deferred** (lean, later improvements).

**Not chosen:** requiring `aal2` for every `super_admin` request (blocks incident read-outs such as listing proposals
while the authenticator is unavailable); RLS checks on `auth.jwt()->>'aal'` (clients have no write grants on pipeline
tables, so the check would never be reached).

### (b) `audit_events` append-only: revokes + triggers; the triggers are authoritative `[SIENNA]` (A2-S-09)

Layers, all in migration `0001` (WP3.1):
1. **RLS on, no client policies.** No select/insert/update/delete policy for `anon` or `authenticated`. Reads go
   through functions; the owner reads in the dashboard. (Zara's outline had a `super_admin` read policy; I chose
   deny-by-default because no A2 screen reads audit rows directly. If one is added later, it gets its own reviewed
   migration.)
2. **Revokes.** `revoke insert, update, delete, truncate on public.audit_events from anon, authenticated;`
   `revoke update, delete, truncate on public.audit_events from service_role;` (`service_role` keeps `insert` and
   `select` for the functions.)
3. **Row trigger** `audit_no_update` `before update or delete … for each row` raising
   `'audit_events is append-only'`.
4. **Statement trigger** `audit_no_truncate` `before truncate … for each statement` raising the same message.
   Row triggers do **not** fire on `TRUNCATE` in PostgreSQL `[INDUSTRY PRACTICE]` (documented in `CREATE TRIGGER`,
   https://www.postgresql.org/docs/current/sql-createtrigger.html; not re-fetched today), so this second trigger is
   required.

**Authoritative layer: the triggers.** They apply to every role, including `service_role` (which bypasses RLS but
not triggers) and the table owner. Whether `revoke … from service_role` holds on Supabase's managed default grants is
`[NEEDS VERIFICATION]` (Zara §2); the revokes are defence in depth. Only someone able to drop or disable the trigger
(the project owner in the SQL editor) can rewrite history; that is the owner trust root and is accepted.
`service_role` is not the table owner and cannot `alter table … disable trigger` `[ASSUMPTION]`.

**Owner verification (P-A).** In the SQL editor, inside a transaction that is rolled back, insert one synthetic row
as the owner, then `set local role service_role` and attempt `update`, `delete` and `truncate`. Each must fail. The
error text shows which layer stopped it: `permission denied` = revoke held; `audit_events is append-only` = trigger.
Either outcome passes; the guide records which one appeared, which closes the `[NEEDS VERIFICATION]`. Exact SQL:
owner guide step 9.

`_lib/audit.ts` exposes **insert only** by construction (ADR-0009 D6).

### (c) Deploy Previews run in demo mode `[DECIDED OD-14]` + `[SIENNA]` (A2-S-10)
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set for the Netlify **production context only**.
  Deploy Previews and branch deploys build without them, so the app runs in **demo mode** (no auth UI, exactly the A1
  behaviour; `supabase-auth-rls` rule 8). **This differs from Zara §3 ("Builds, all contexts") and from
  `netlify-two-site-setup.md` §3.5 ("All")**: OD-14 forbids `super_admin` sessions on unreviewed previews, and the
  only technical way to guarantee "no sign-in on previews" for the reviewed code is to give previews no auth config.
  Zara's SD-7 alternative "no preview redirect URLs at all" is the variant chosen.
- Secrets and `ALLOWED_ORIGIN` are production-only, so every privileged function returns `503 not_configured` on
  previews (ADR-0009 D2/D3). Functions accept only `Origin: https://aerotrack-v2.netlify.app` and send no CORS
  headers.
- **Rule for people:** nobody signs in on a `deploy-preview-*` URL. A sign-in form on a preview is itself a red flag
  (previews should be in demo mode) and must be reported, not used.
- **Where auth is tested instead:** locally (`http://localhost:5173`) against a **separate dev Supabase project**
  with its own public values in an ignored `web/.env.local`, or on production with a **viewer** test account.

**Residual risk (stated for owner acceptance under SD-12).** The publishable key and project URL are public; they are
in the production bundle. A malicious PR can hard-code them in its own preview build and show a convincing sign-in
form. Password sign-in is an API call that needs no redirect URL, so the missing preview redirect entry does not stop
it `[ASSUMPTION]` (Supabase Auth accepts browser calls from any origin). If the owner signed in there, the PR code
could capture the password, a TOTP code and the full session (access **and** refresh token). Impact if it happens
is **High**: a TOTP code entered there yields an `aal2` session that stays valid until sign-out or revocation, so it
could approve, commit and merge. Mitigations, honestly scoped:
1. **Primary:** the rule "never sign in on a preview", made obvious because previews run in demo mode (any sign-in
   form there is abnormal).
2. **Primary:** Deploy Previews from forked repositories set to **Require approval** in Netlify (the only accepted
   setting; "deploy without sensitive variables" is rejected because it still publishes fork code at a
   `deploy-preview-*` URL). The owner never approves a fork preview without reading the PR first
   `[NEEDS VERIFICATION]` of the setting label.
3. `aal2` on approve/commit/merge covers only captures where **no** TOTP code was typed (`aal1`-only).
4. 900 s access tokens bound only a leaked access token on its own, not a captured session.
5. The Origin check stops the preview page from calling production functions from the browser, but **not** a replay
   from an attacker's server (ADR-0009 D3 step 3).
6. Recovery: kill switch, global sign-out / session revocation (owner guide step 15).

Residual severity: **Low**, resting on **likelihood** (the attack needs the owner to enter credentials on a preview
URL despite controls 1 and 2), not on impact. Recorded by Zara as RR-10.

### (d) Redirect URLs `[SIENNA]`, consistent with (c)
| Supabase setting | Value |
|---|---|
| Site URL | `https://aerotrack-v2.netlify.app` |
| Redirect URLs (exact entries, no wildcards) | `https://aerotrack-v2.netlify.app/auth/callback` · `http://localhost:5173/auth/callback` |
| Not added | any `aerotrack-mro` URL (A1, D-12); any `deploy-preview-*` wildcard (Viktor decision 11 declined, see (c)); domain-wide `/**` patterns |

- Every flow uses the same callback: `signUp` (`emailRedirectTo`), `signInWithOAuth` (`redirectTo`),
  `resetPasswordForEmail` (`redirectTo`) all pass exactly `<origin>/auth/callback`, **without a query string**, so
  the exact allowlist entries match without relying on wildcard or query matching rules `[NEEDS VERIFICATION]` of
  Supabase's matching of query strings — this design avoids the question.
- The post-login target is stored **before** the flow starts in `sessionStorage` (`aerotrack:auth:next`) and read
  back on `/auth/callback`; it is validated with the same-host rule
  ([example 01](../../knowledge/supabase-auth-engineer/examples/01-safe-redirect.example.mjs), from the official
  Google sign-in sample `[VERIFIED]` a2-02 §3): parse with `new URL(next, location.origin)`; accept only
  `http:`/`https:`, the same `host`, a pathname not starting with `//`; return only `pathname + search + hash`;
  additionally reject targets under `/auth/` (no loops). Anything else → `/`. A `?next=` query on the callback is
  ignored.
- Callback page: `exchangeCodeForSession(code)` (PKCE) runs **only** on `/auth/callback`; the client is created with
  `flowType: 'pkce'` and `detectSessionInUrl: false` so no other route consumes codes `[SIENNA]`. A recovery link
  emits the `PASSWORD_RECOVERY` auth event and routes to the set-new-password page `[NEEDS VERIFICATION]`; fallback: a
  `sessionStorage` flag set when the reset was requested.
- Known PKCE limitation: a confirmation or reset link opened on a **different device/browser** cannot exchange the
  code (the verifier lives in the original browser) `[NEEDS VERIFICATION]`. The callback then shows "Link opened in
  another browser. Your email may be confirmed; please sign in here." (wording for Wren/Nina).
- The Google provider's Authorised redirect URI in Google Cloud is the Supabase callback
  `https://<project-ref>.supabase.co/auth/v1/callback` `[VERIFIED]` a2-02 §3; the app callback above is a Supabase
  setting, not a Google one.

### (e) Roles, tables and bootstrap `[DECIDED D-3, D-9, D-10, SD-11]` + `[SIENNA]`
Design for migration `supabase/migrations/0001_auth_roles_audit.sql` (WP3.1 writes it; this is the binding outline).

| Object | Decision | One-line reason |
|---|---|---|
| `public.app_role` | enum `('viewer','super_admin')` | Closed set; no free-text roles |
| `public.user_roles(user_id uuid pk → auth.users on delete cascade, role app_role not null default 'viewer', updated_at timestamptz)` | RLS on; policy `read own role` (select, `authenticated`, `(select auth.uid()) = user_id`); **no write policy**; `revoke insert, update, delete, truncate … from anon, authenticated, service_role` | Roles are written only by the trigger and the owner (D-9, D-10); functions only read |
| Unique partial index `one_super_admin on public.user_roles (role) where role = 'super_admin'` | At most one `super_admin` row | Single-owner project (A2-S-20); a second admin needs a deliberate, reviewed migration |
| Guard trigger `user_roles_writer_guard` (before insert/update/delete) | Raises unless `current_user` is `postgres` or `supabase_admin` `[NEEDS VERIFICATION]` of role names | Authoritative layer: even a leaked secret key (`service_role`) cannot promote anyone. `handle_new_user` is `security definer` owned by `postgres`, so sign-up still works; FK cascades run as the table owner `[ASSUMPTION]`, verified at P-A by deleting a synthetic test user |
| `public.profiles(id uuid pk → auth.users on delete cascade, display_name text check (char_length(display_name) <= 60), created_at, updated_at)` | RLS on; select and update own row; `revoke insert, update, delete, truncate … from anon, authenticated`; `grant update (display_name) … to authenticated` (column-level) | No role, no email column (role only in `user_roles`; no PII copy) |
| `public.handle_new_user()` + trigger `on_auth_user_created` (after insert on `auth.users`) | `security definer set search_path = ''`; inserts `user_roles(user_id)` (viewer) and `profiles(id)` | Every new account is `viewer` (D-10) without any client write path |
| `public.is_super_admin()` | `language sql stable security definer set search_path = ''`; `revoke execute … from public, anon`; `grant execute … to authenticated` | Helper for future policies; not used by v1 policies (deny by default) |
| `public.log_role_change()` + trigger on `user_roles` | `after update of role or delete`, plus `after insert when (new.role <> 'viewer')`; writes `audit_events(action 'role_changed', actor = auth.uid() or null for dashboard, detail {user_id, old_role, new_role})`; `security definer set search_path = ''` | Role changes, including the owner's bootstrap, are audited; no email; normal viewer sign-ups are not audited (A2-S-19 noise) |
| `public.agent_proposals` | RLS on, **no client policies**; `revoke insert, update, delete, truncate … from anon, authenticated` | All reads and writes via functions (secret key) with the ADR-0012 state machine. **Created in `supabase/migrations/0002_agent_proposals.sql` by WP5.2** (Diego; columns and state machine from ADR-0012/Arjun, schema review Tomasz, RLS/grant review Sienna), with its own SQL tests; run by the owner at P-B. Migration `0001` creates only `profiles`, `user_roles`, `audit_events`, `app_settings` |
| `public.audit_events(id bigint identity pk, at timestamptz default now(), actor uuid null, action text not null, outcome text, proposal_id uuid null, detail jsonb not null default '{}' check (pg_column_size(detail) <= 8192))`; `actor` and `proposal_id` have **no** foreign key (deleting a user never deletes history; `0001` does not depend on `0002`). ADR-0009 D6 mapping: `actor`, `action`, `outcome`, `proposal_id`, `at` are columns; `pr_number`, `base_sha`, `head_sha`, `class`, `trace_id` are named keys in `detail` (role changes use `user_id`, `old_role`, `new_role`); no other free text, no email, token or prompt | As in (b) | Append-only, small rows, no secrets or emails (ADR-0009 D6) |
| `public.app_settings(key text pk, value jsonb not null, updated_at timestamptz)` | RLS on, no policies; `revoke all … from anon, authenticated`; `revoke insert, update, delete, truncate … from service_role`; migration inserts `('agent_pipeline_enabled', 'false')` | Kill switch (SD-8, ADR-0009 D5): functions read only; only the owner flips it in the SQL editor. The pipeline is enabled **only** when `value = 'true'::jsonb` (the JSON boolean); any other value (including the string `"true"`), a missing row or a read error means disabled. Seeding `false` means P-B **updates** the row rather than inserting it (small difference from plan §5 P-B step 3) |
| Custom access-token hook | **Not used** in A2 | UI reads the role from `/me`; functions re-read the DB anyway (rule 5); one less moving part |

**Sign-up (SD-11).** Open sign-up as `viewer`, **email confirmation required**, minimum password length **10**,
anonymous sign-ins **off**, phone provider **off**, Google scopes `openid email profile` only. No audit rows for
unauthenticated `401`s (ADR-0009 D6). CAPTCHA optional, off by default. Supabase's built-in SMTP is heavily
rate-limited `[REPORTED]`; for grading, a custom SMTP is optional and owner-configured.

**Bootstrap (D-9).** After the owner signs up and confirms the email, the owner runs in the SQL editor, using the
user **UID** copied from Authentication → Users (preferred; keeps the email out of SQL history):
`update public.user_roles set role = 'super_admin' where user_id = '<owner-uid>';`
An email-based variant (email typed only in the dashboard, `and email_confirmed_at is not null`) is in the owner
guide. Verification: `select role, count(*) from public.user_roles group by role;` shows exactly one
`super_admin`, and the unique index makes a second one impossible. The `role_changed` audit row must appear. Then the
owner enrols TOTP **before** the pipeline is enabled (P-B). Nothing with the owner's email or UID is ever committed.

**Sessions.** supabase-js default storage (localStorage) with `storageKey: 'aerotrack:auth'` so the SW kill switch
and Diego's data layer can recognise and leave it alone (OD-11); `autoRefreshToken: true`, `persistSession: true`.
Sign-out calls `signOut()` (default scope `global`, ends all sessions of the user) `[NEEDS VERIFICATION]` of the
default. The strict CSP is the main defence against token theft by script (Viktor §2.2; A2-S-03 is fixed by
ADR-0014's self-hosting).

## Flows

```mermaid
sequenceDiagram
  participant B as Browser (production)
  participant S as Supabase Auth
  participant G as Google
  Note over B,S: Email/password sign-up
  B->>B: store next in sessionStorage
  B->>S: signUp(email, password, emailRedirectTo=/auth/callback)
  S-->>B: "check your email" (no session until confirmed)
  S->>B: link → /auth/callback?code=…
  B->>S: exchangeCodeForSession(code) → session aal1, role viewer (trigger)
  Note over B,G: Google sign-in
  B->>S: signInWithOAuth(google, redirectTo=/auth/callback)
  S->>G: consent (openid email profile)
  G->>S: /auth/v1/callback
  S->>B: /auth/callback?code=… → exchangeCodeForSession → aal1
  B->>B: safeNext(sessionStorage next) → navigate
```

```mermaid
sequenceDiagram
  participant B as Browser (super_admin, aal1)
  participant F as Function (proposals approve)
  participant S as Supabase Auth / DB
  B->>F: POST approve, Bearer token (aal1)
  F->>S: getUser(token) ✓, verified claims aal1
  F->>S: user_roles → super_admin
  F-->>B: 403 problem+json code aal2_required, mfa verify
  B->>S: mfa.challenge + mfa.verify(TOTP) → new token aal2
  B->>F: retry once, Bearer token (aal2)
  F->>S: getUser ✓, aal2 ✓, role ✓, kill switch, schema, rate limit
  F-->>B: 200 (audit rows written)
```

## Rationale
- TOTP is free, needs no provider and stops "stolen session alone can merge" (SD-6). Reading `aal` only from a token
  the Auth server has just verified keeps the client out of the decision; the fallback needs no new dependency.
- Triggers are the only layer that binds `service_role`; revokes are cheap extra depth. The same pattern stops a
  leaked secret key from writing `user_roles`, `app_settings` or audit history **directly**. It does **not** make a
  leaked key harmless: the key can still take over accounts through the Auth admin API (set a password or email,
  generate sign-in links, delete and re-enrol MFA factors) `[INDUSTRY PRACTICE]`, so **a leaked secret key is a full
  compromise of the `super_admin` account**. The kill switch stays effective because `service_role` cannot write
  `app_settings`. Incident order: owner guide step 15.5.
- Demo-mode previews turn OD-14 into configuration that PR code cannot change for the reviewed build, at the cost of
  not testing login on previews (tested locally and on production instead).
- Exact redirect entries with no query string avoid wildcard-matching ambiguity and keep previews and A1 out.
- No access-token hook and no client read policies on pipeline tables: fewer policies, fewer mistakes.

## Consequences
- Positive: the secret key cannot write `user_roles`, `app_settings` or audit history directly (but see Negative);
  audit history cannot be rewritten by functions;
  previews cannot host a reviewed sign-in; approve/commit/merge need a second factor.
- Negative: a leaked secret key is still a full compromise of the `super_admin` account via the Auth admin API
  (password, email, sign-in links, MFA factors); the key must be treated as a Critical asset (threat model B2) and
  rotated per owner guide step 15.5. Login cannot be demonstrated on previews; one extra TOTP prompt per session for approvals; a lost
  authenticator needs the owner's dashboard recovery (owner guide step 15.6); cross-device email links need a manual
  sign-in.
- Follow-up tasks: see "Decisions for implementation" below; owner steps in
  [`owner-setup-supabase-google.md`](../devops/owner-setup-supabase-google.md).

## Decisions for implementation

**WP3.1 (Sienna: SQL and client, mocked until P-A)**
1. Migration `0001_auth_roles_audit.sql` exactly as in (b) and (e); `set search_path = ''` on every
   `security definer` function; schema-qualified names throughout; forward-only.
2. SQL tests `supabase/tests/*.sql`: self-contained, one transaction each ending in `rollback`; synthetic users
   inserted into `auth.users` with `example.com` emails; `set local role authenticated` +
   `set local request.jwt.claims` to impersonate; `raise exception` on failure, `raise notice 'PASS …'` on success;
   no pgTAP dependency. Cases: viewer/anon insert or update `user_roles` (denied); viewer select `audit_events`,
   `app_settings` (0 rows or denied); (the `agent_proposals` cases live in WP5.2's tests for `0002`); `service_role` update/delete/truncate on `audit_events` and
   write on `user_roles`/`app_settings` (denied); second `super_admin` (unique violation); `profiles` update of a
   non-`display_name` column (denied); role change writes one `role_changed` row; deleting a synthetic user
   cascades through the guard (FK cascade check); `rowsecurity = true` for every `public` table (also covers `0002`
   once it runs). Marked "written, not executed" until P-A.
3. `web/src/auth/supabaseClient.ts`: created only when both public values are present (else demo mode, no import
   side effects); options `flowType 'pkce'`, `detectSessionInUrl false`, `storageKey 'aerotrack:auth'`.
4. `safeRedirect.ts`: example 01 rule + `/auth/` rejection + backslash, `javascript:`, `data:`, encoded `%2f%2f`
   cases in tests.
5. `mfa.ts`: wrappers for enrol, challenge/verify, AAL read, with the step-up handler for `aal2_required`
   (retry once). Tests mock supabase-js.
6. `package.json`: `@supabase/supabase-js` pinned to an exact version (no caret); lockfile resolved from
   registry.npmjs.org.

**WP3.2 (Diego: functions)**
1. `requireRole(req, 'super_admin', { needAal2 })` follows (a) steps 1–5 inside ADR-0009 D3; `verifiedAal(token,
   user)` isolates the getClaims-or-decode choice.
2. Server client: `createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false,
   autoRefreshToken: false } })`, created per request or module-level without user state.
3. Step-up code `aal2_required` with `mfa: 'enroll' | 'verify'`; viewers get `403 forbidden` first.
4. Tests (mocked): `401` no/invalid token; `401` `claims.sub ≠ user.id`; `403` viewer incl. forged `x-role`, body
   `role`/`aal`; `403 aal2_required` for `super_admin` `aal1` on approve/commit/merge; `200` with `aal2`; `200` for
   list with `aal1`; `403` immediately after demotion; `503` without secrets.
5. `me` returns `{ userId, role, aal, mfaEnrolled }`, never the email.

**Owen (WP1.7/WP2.5):** env table in ADR-0009 D2 (mirrored in the owner guide §10; production context only,
including the two `VITE_` names); CSP
`connect-src` adds exactly `https://<project-ref>.supabase.co` (no wildcard, no `wss:` because Realtime is unused).
**Viktor (WP3.0):** `openapi.yaml` uses `aal2_required` and the action/aal table in (a).

## Compliance/security notes
- Zara's High/Critical findings override this ADR. Addressed here: A2-S-09 (b), A2-S-10 (c), A2-S-19 (sign-up),
  SD-6, SD-7, SD-11; contributes to A2-S-03 (aal2 and short tokens; the fix itself is ADR-0014).
- No credentials, emails, project refs or real hostnames other than the public A2 URL. Placeholders only
  (`<project-ref>`, `<owner-uid>`).
- Aviation guardrails unaffected (no domain wording; roles are IT roles, not maintenance authorisations).
- Open `[NEEDS VERIFICATION]` items, all closed by the owner at P-A or by a session with `supabase.com` allowed:
  supabase-js MFA method names and `getClaims(jwt)` returning `aal`; `getAuthenticatorAssuranceLevel()` being local;
  `revoke … from service_role` holding; `current_user` names for the guard trigger and FK cascades; recovery event
  after PKCE exchange; cross-device PKCE behaviour; `signOut()` default scope; Netlify fork-preview setting.

## Sources
- Supabase API keys, redirect URLs, passwords, Google sign-in, RBAC, JWTs, getClaims — URLs and retrieval dates in
  [a2-02](../research/a2-02-supabase-auth-google-oauth.md) and
  [reference notes](../../knowledge/supabase-auth-engineer/reference-notes.md) (retrieved 2026-12-12) `[VERIFIED]`.
- Supabase MFA (https://supabase.com/docs/guides/auth/auth-mfa, …/auth-mfa/totp,
  https://supabase.com/docs/reference/javascript/auth-mfa-api) — **not reachable 2026-12-13** from this sandbox
  `[NEEDS VERIFICATION]`.
- PostgreSQL `CREATE TRIGGER` (TRUNCATE does not fire row-level triggers):
  https://www.postgresql.org/docs/current/sql-createtrigger.html (not re-fetched 2026-12-13).
- OWASP Top 10:2025 A01, A07, A09 — [a2-06](../research/a2-06-owasp-security.md) `[VERIFIED]`.
