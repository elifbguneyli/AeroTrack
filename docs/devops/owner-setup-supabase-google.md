# Owner setup: Supabase Auth, Google sign-in, Netlify A2 variables (owner-only steps)

Status: Ready for the owner (pause P-A). Date: 2026-12-13. Author: Sienna (Supabase Auth Engineer).
Reviewers: Zara (security veto), Viktor. Decisions: [ADR-0008](../decisions/ADR-0008-auth-roles-mfa-and-previews.md)
(auth, roles, MFA, previews), [ADR-0009](../decisions/ADR-0009-netlify-functions-secrets-and-fail-closed.md)
(functions, secrets, kill switch). Plan: `docs/plans/2026-12-13-a2-implementation.md` §5.

**Who does this:** only you (the owner). The AI team never creates, sees, requests or handles a credential value.
**Which site:** only the Assignment 2 project `aerotrack-v2` (https://aerotrack-v2.netlify.app). The Assignment 1
project `aerotrack-mro` gets **nothing** from this guide, ever (D-12).

Dashboard menu names change often; where a label below might differ on your screen it is marked
`[NEEDS VERIFICATION]` — look for the nearest equivalent and note the difference in your report back.
Placeholders: `<project-ref>` = your Supabase project reference (shown in the project URL), `<owner-uid>` = your
user UID from Authentication → Users. Never type real values into any repository file.

## Quick checklist (reduced MVP scope, WP-3) — do these in order
Details for each item are in the numbered steps below. Placeholders only; type real values in the dashboards.
1. **Supabase project and keys** (steps 1–2). Note the project URL and the publishable key (`sb_publishable_…`).
2. **Email sign-in with confirmation** (step 3): Authentication → Sign In / Providers → Email **on**, **Confirm
   email on**, **Secure password change on** (a password change needs a recent sign-in), minimum password length
   **10**, anonymous sign-ins **off**.
3. **URLs** (step 4): Site URL `https://aerotrack-v2.netlify.app`; Redirect URLs exactly
   `https://aerotrack-v2.netlify.app/auth/callback` and `http://localhost:5173/auth/callback`.
4. **Google** (steps 5–6): Google Cloud → OAuth client type **Web application**; Authorised JavaScript origin
   `https://aerotrack-v2.netlify.app`; Authorised redirect URI = the Supabase callback
   `https://<project-ref>.supabase.co/auth/v1/callback` (copy it from the Supabase Google provider page). Paste
   Client ID and Client secret into Supabase → Google provider → **Enable**. The client secret never goes to Netlify.
5. **Run migration 0001:** SQL Editor → New query → paste all of `supabase/migrations/0001_profiles_roles_audit.sql`
   → **Run** (expect "Success"). Then paste `supabase/tests/0001_rls_checks.sql` → **Run** (expect only `PASS …`
   notices; it rolls back). Then run
   `select tablename, rowsecurity from pg_tables where schemaname = 'public';` — every row `true`.
6. **Netlify env vars** (project `aerotrack-v2` only; fill the **Production** context only):

   | Key | Scope | Secret? |
   |---|---|---|
   | `VITE_SUPABASE_URL` (`https://<project-ref>.supabase.co`) | Builds | No |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) | Builds | No |
   | `SUPABASE_URL` (same URL) | Functions | No |
   | `ALLOWED_ORIGIN` = `https://aerotrack-v2.netlify.app` | Functions | No |
   | `SUPABASE_SECRET_KEY` (`sb_secret_…`, pasted straight from Supabase) | **Functions only** | **Yes** |

   Without the three Functions values, `/.netlify/functions/me` answers `503 not_configured` (fail closed); without
   the two `VITE_` values the app runs in demo mode ("Sign-in is not configured (demo mode)"). Redeploy afterwards.
7. **Bootstrap `super_admin`** (step 12): sign up on the production site, confirm the email, copy your **User UID**
   (Authentication → Users), then in the SQL editor only:
   `update public.user_roles set role = 'super_admin', updated_at = now() where user_id = '<owner-uid>';`
   Check: `select role, count(*) from public.user_roles group by role;` shows one `super_admin`. Sign out and in
   again: the top bar shows "Account (super_admin)".
8. **TOTP MFA:** Authentication → Multi-Factor → **TOTP (App authenticator) enabled**, Phone disabled. Then, signed in
   as `super_admin`: Account → **Set up authenticator** → scan → enter the code. Treat the QR code and setup key like
   a password (rule 2): no screenshot, no copy anywhere. Approve, commit and merge then ask for a 6-digit code.
   **Lockout recovery:** Authentication → Users → you → delete the MFA factor (or
   `delete from auth.mfa_factors where user_id = '<owner-uid>';`), then enrol again at once.
9. **Deferred in this scope:** the agent-pipeline variables (`AGENT_PIPELINE_ENABLED`, `GITHUB_TOKEN`, P-B).

## Rules for every step
1. **Secrets go from one dashboard straight into another dashboard.** Never paste a secret into a terminal, a file
   (including `.env`), a chat (including Claude Code), an issue, a commit or a screenshot. Never download the Google
   client secret as a JSON file (a file in Downloads is readable by local tools and agents, A2-S-13).
2. Secrets in this guide: the Supabase **secret key** (`sb_secret_…`), the Supabase **database password**, the
   **Google client secret**, your **TOTP setup secret/QR**. Public values: the project URL and the **publishable
   key** (`sb_publishable_…`).
3. Do not use the legacy `anon` / `service_role` keys at all (deprecated early 2027, a2-02 §1 `[VERIFIED]`).
4. Never sign in on a `deploy-preview-*` URL. Previews run in demo mode by design (ADR-0008 (c)); a sign-in form on
   a preview is a warning sign: close it and tell the team.
5. When you report back to the team, send only pass/fail results and error *messages* — no keys, no emails, no UIDs.

## When to do which steps
| Steps | When |
|---|---|
| 1–6 (Supabase project, auth settings, Google) | Any time after review wave R1 accepts ADR-0008 |
| 7–9 (run migration, SQL tests, audit check) | After WP3.1 has added `supabase/migrations/0001_profiles_roles_audit.sql` and `supabase/tests/` to the working branch |
| 10–14 (Netlify variables, deploy, bootstrap, MFA, live checks) | Pause **P-A** (after commit group C4) |
| Migration `0002` (agent proposals, WP5.2) and its tests | Pause **P-B**, before P-B step 3 (kill-switch row); instructions in `docs/devops/runbook.md` |
| 15 (emergency) | Only if needed; keep it bookmarked |

---

## 1. Create the Supabase project
1. https://supabase.com/dashboard → **New project**. Organisation: your personal one.
2. Name `aerotrack-v2`. Region: one close to you. Plan: Free.
3. **Database password:** click *Generate*, store it in your password manager only. The team never needs it.
4. Wait until the project is ready. Note: free projects can pause when idle `[REPORTED]`; before grading, open the
   dashboard once to wake it.

## 2. API keys
1. **Project Settings → API Keys** `[NEEDS VERIFICATION]` of the label.
2. Publishable key (`sb_publishable_…`): public, needed in step 10.
3. Secret keys: create a **new** secret key named `netlify-functions-prod` (so it can be rotated alone). Do not
   copy it yet; you will copy it directly into Netlify in step 10.
4. **Legacy API keys** tab: disable the JWT-based legacy keys (`anon`, `service_role`) `[NEEDS VERIFICATION]` of the
   option name. AeroTrack never uses them, so nothing breaks.
5. Project URL (`https://<project-ref>.supabase.co`): **Project Settings → Data API** (or the Connect dialog)
   `[NEEDS VERIFICATION]`. Public.

## 3. Authentication settings
Under **Authentication** (sub-pages *Sign In / Providers*, *Multi-Factor*, *Sessions* or *Settings*;
`[NEEDS VERIFICATION]` of the exact grouping):

| Setting | Value | Why |
|---|---|---|
| Allow new users to sign up | **On** | Open sign-up as `viewer` (SD-11) |
| Email provider | **On** | Email/password (OD-8) |
| Confirm email | **On** | No session before confirmation (SD-11, A2-S-19) |
| Secure email change | **On** | Both addresses confirm a change |
| Secure password change / require recent sign-in | **On** if offered | Password change needs a fresh session |
| Minimum password length | **10** | ADR-0008 (e) |
| Password requirements | letters and digits (or stronger) | Basic strength |
| Leaked password protection | On if your plan offers it (may be paid only `[REPORTED]`) | Optional |
| Anonymous sign-ins | **Off** | No anonymous sessions |
| Manual identity linking | **Off** | Not needed |
| Phone provider | **Off** | Not used |
| MFA → TOTP (App authenticator) | **Enabled** | OD-9 step-up |
| MFA → Phone | **Disabled** | Not used |
| Access token (JWT) expiry | **900** seconds | Shorter replay window (ADR-0008 (a)); may sit under Project Settings → JWT `[NEEDS VERIFICATION]` |
| CAPTCHA | Off (optional later if bots appear) | A2-S-19 |

Email templates: optional — add the line "AeroTrack V2 — educational prototype, synthetic data only." to the
Confirm signup and Reset password templates. Keep the default link placeholder unchanged.
Built-in email sending is rate-limited `[REPORTED]`; if confirmation mails stop arriving during grading, either wait
or configure your own SMTP in Supabase (owner-only, credentials stay in Supabase).

## 4. URL configuration
**Authentication → URL Configuration:**
1. **Site URL:** `https://aerotrack-v2.netlify.app`
2. **Redirect URLs:** add exactly these two entries, nothing else:
   - `https://aerotrack-v2.netlify.app/auth/callback`
   - `http://localhost:5173/auth/callback`
3. Do **not** add any `aerotrack-mro` URL, any `deploy-preview-*` URL or any `/**` wildcard (ADR-0008 (d)).

## 5. Google Cloud: consent screen and OAuth client
1. https://console.cloud.google.com → create a project `aerotrack-v2-auth`.
2. **Google Auth Platform → Branding** (older consoles: *APIs & Services → OAuth consent screen*)
   `[NEEDS VERIFICATION]`:
   - App name `AeroTrack V2 (educational prototype)`; user support email and developer contact: choose from the
     dropdown / type in the console only. No logo (a logo can trigger verification `[REPORTED]`).
3. **Audience:** User type **External**; publishing status **Testing**. **Test users:** add your own Google account
   and, if known, the grader's Google account (typed in the console only). In Testing mode only listed users can sign
   in, and Google refresh tokens expire after 7 days `[VERIFIED]` (a2-02 §3); AeroTrack uses Supabase sessions after
   sign-in, so the 7-day limit is not expected to matter `[ASSUMPTION]`. Graders who are not test users sign up with
   email and password instead. Publishing the app is optional and may need verification `[NEEDS VERIFICATION]`.
4. **Data access (scopes):** only `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
5. In Supabase, open **Authentication → Sign In / Providers → Google** and copy the shown **Callback URL**
   (`https://<project-ref>.supabase.co/auth/v1/callback`). Keep that Supabase tab open.
6. Google: **Clients → Create client** → type **Web application**, name `AeroTrack V2 Supabase`:
   - Authorised JavaScript origins: `https://aerotrack-v2.netlify.app` (and `http://localhost:5173` if you test
     locally).
   - Authorised redirect URIs: the Supabase Callback URL from 5.5 — exactly one entry.
   - **Create.** Do **not** click "Download JSON".
7. Copy the **Client ID** into the Supabase Google provider's *Client IDs* field. Copy the **Client secret** into its
   *Client Secret (for OAuth)* field — directly, browser tab to browser tab. Then clear your clipboard (copy any
   harmless text).

## 6. Enable Google in Supabase
In the same Supabase Google provider page: **Enable**; leave "Skip nonce checks" off and "Allow users without an
email" off `[NEEDS VERIFICATION]` of labels; **Save**. The Google client secret now exists only in Supabase and in
Google — never in Netlify, the repository or the browser.

## 7. Run the migration (after WP3.1)
1. Supabase → **SQL Editor → New query**.
2. Open `supabase/migrations/0001_profiles_roles_audit.sql` from the repository (GitHub web view of the working branch
   or PR), copy the whole file, paste, **Run**. Expect "Success". It contains no secrets.
3. Do not edit the SQL. If it fails, copy only the **error message** (not your data) to the team.

## 8. Run the SQL tests and the advisor (after WP3.1)
1. For each file in `supabase/tests/` (in name order): new query → paste → **Run**. Each file ends with `rollback`,
   so it leaves no data behind. Expected: `PASS …` notices and no error. Any `FAIL`/exception = stop and report
   the message.
2. RLS check — run and expect every row to show `true`:
   ```sql
   select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
   ```
3. **Advisors → Security Advisor** `[NEEDS VERIFICATION]` of menu: expect 0 errors. Report warnings by title only.

## 9. Check that the audit log is append-only (A2-S-09)
Run each block as a separate query. Each block must end with an **error**; nothing is saved because the transaction
is rolled back.
```sql
-- 9a: the secret-key role tries to change history
begin;
insert into public.audit_events (action, outcome, detail) values ('owner_verification', 'test', '{"note":"synthetic"}');
set local role service_role;
update public.audit_events set outcome = 'tampered' where action = 'owner_verification';
rollback;
```
```sql
-- 9b: delete
begin;
insert into public.audit_events (action, outcome, detail) values ('owner_verification', 'test', '{"note":"synthetic"}');
set local role service_role;
delete from public.audit_events where action = 'owner_verification';
rollback;
```
```sql
-- 9c: truncate
begin;
set local role service_role;
truncate public.audit_events;
rollback;
```
```sql
-- 9d: even the owner role is stopped by the trigger
begin;
insert into public.audit_events (action, outcome, detail) values ('owner_verification', 'test', '{"note":"synthetic"}');
update public.audit_events set outcome = 'tampered' where action = 'owner_verification';
rollback;
```
If `set local role service_role` itself fails (`permission denied to set role`), stop and report that message: the
SQL editor role then needs a different test route, which the team will provide `[NEEDS VERIFICATION]`.

Report for 9a–9c which message appeared: **`permission denied …`** (the revoke held) or **`audit_events is
append-only`** (the trigger stopped it). Both are a pass. 9d must show `audit_events is append-only`. If any block
ends **without** an error, stop: that is a release blocker — tell the team (Zara) immediately.

## 10. Netlify A2 environment variables (P-A)
Netlify → project **aerotrack-v2** → **Project configuration → Environment variables → Add a variable → Add a single
variable**. For each row: set the scope, choose **"Different value for each deploy context"** (wording
`[NEEDS VERIFICATION]`), fill **only Production**, leave Deploy Previews, Branch deploys and Local development empty.

| Key | Value comes from | Scope | Context | "Contains secret values" |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Step 2.5 project URL | Builds | **Production only** | No |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Step 2.2 (`sb_publishable_…`) | Builds | **Production only** | No |
| `SUPABASE_URL` | Same project URL | Functions | Production only | No |
| `ALLOWED_ORIGIN` | `https://aerotrack-v2.netlify.app` | Functions | Production only | No |
| `AGENT_PIPELINE_ENABLED` | `false` (switched to `true` only at P-B) | Functions | Production only | No |
| `SUPABASE_SECRET_KEY` | Step 2.3: reveal/copy in Supabase, paste here directly | **Functions only** | **Production only** | **Yes** |
| `GITHUB_TOKEN` | **Not now** — pause P-B, see `docs/devops/runbook.md` | Functions only | Production only | Yes |

Why production only (also for the two public `VITE_` names): Deploy Previews then build without auth config and
run in demo mode, so no `super_admin` can sign in on unreviewed code (OD-14). This intentionally differs from the
older "all contexts" row in [`netlify-two-site-setup.md`](netlify-two-site-setup.md) §3.5 and Zara §3; ADR-0008 (c)
and ADR-0009 D2 explain it.

Also check, same project: **Build & deploy → Continuous deployment → Deploy Previews → sensitive variable policy /
forked pull requests** `[NEEDS VERIFICATION]` of the label: choose **Require approval** for Deploy Previews from
forked repositories. This is the only accepted setting ("deploy without sensitive variables" still publishes fork
code at a `deploy-preview-*` URL, the phishing host ADR-0008 (c) warns about). Do not approve a fork preview without
reading the PR first. The A1 project `aerotrack-mro`: open its Environment variables page and confirm it is **empty**.

## 11. Deploy
1. Variable changes apply to the **next** deploy `[NEEDS VERIFICATION]`. The auth code reaches production when **you**
   merge the reviewed working-branch PR into `main` (plan §5 P-A step 7; the team never merges).
2. After the deploy: open https://aerotrack-v2.netlify.app — a **Sign in** entry should be visible. Open any
   `deploy-preview-*` URL — **no** Sign in entry (demo mode).

## 12. Sign up, bootstrap `super_admin`, verify (D-9)
1. On https://aerotrack-v2.netlify.app sign up with your own email and password (≥ 10 characters). Confirm via the
   email link. You are now a `viewer`.
2. Supabase → **Authentication → Users** → your user → copy the **User UID**.
3. SQL Editor → new query → paste and replace the placeholder with your UID **in the editor only**:
   ```sql
   update public.user_roles set role = 'super_admin' where user_id = '<owner-uid>';
   ```
   (Alternative if you prefer the email: `... where user_id = (select id from auth.users where email =
   '<typed here only>' and email_confirmed_at is not null);` — the email then stays in your Supabase SQL history,
   never in the repository.)
4. Verify:
   ```sql
   select role, count(*) from public.user_roles group by role;
   select action, detail->>'old_role' as old_role, detail->>'new_role' as new_role, at
     from public.audit_events where action = 'role_changed' order by at desc limit 5;
   ```
   Expect exactly **one** `super_admin`, and one `role_changed` row `viewer → super_admin`. A second promotion attempt
   fails by design (unique index).
5. (Reduced scope, WP-3) There is no writer-guard trigger: the secret-key role (`service_role`) and you can write
   roles; signed-in users cannot (checked by `supabase/tests/0001_rls_checks.sql`). Keep the secret key in the
   Netlify Functions scope only.
6. Sign out and back in on the site; the account menu should show `super_admin`.
7. Deletion check (guard trigger vs. FK cascade): sign up and confirm a second, viewer-only test account (an address
   of yours), copy its UID (`<test-uid>`), then delete it in **Authentication → Users**. Expect success, and:
   ```sql
   select (select count(*) from public.user_roles where user_id = '<test-uid>') as roles,
          (select count(*) from public.profiles   where id = '<test-uid>') as profiles;
   ```
   Both counts must be **0**.

## 13. Enrol TOTP MFA (before the pipeline is enabled at P-B)
1. Signed in as `super_admin` on production → **Account** → **Two-step verification → Set up authenticator**.
2. Scan the QR code with your authenticator app; enter the 6-digit code. Never screenshot the QR or copy the setup
   secret anywhere.
3. Optional but recommended: enrol a second authenticator (another device) as a backup factor.
4. Sign out, sign in again: the app asks for the code when you first approve something (step-up to `aal2`).

## 14. Live verification checks (P-A) — browser only, no tokens copied anywhere
| # | Check | Expected |
|---|---|---|
| 1 | Deploy Preview of any open PR | Demo mode; no Sign in |
| 2 | Production: sign up with a new address of yours | "Check your email"; no session before confirming |
| 3 | Confirm and sign in | Account menu shows `viewer` |
| 4 | Google sign-in (as a test user) | Signed in as `viewer` (or `super_admin` if it is your already-promoted address — Supabase links identities with the same verified email `[NEEDS VERIFICATION]`) |
| 5 | Address bar: `https://aerotrack-v2.netlify.app/.netlify/functions/me` | `403` JSON with `code: origin_rejected`, no user data (a typed address sends no `Origin`; the Origin check runs before auth, ADR-0009 D3). The sign-in-free `401` path is covered by the mocked authz matrix (WP3.2) and the live matrix (WP6.1) |
| 6 | Address bar: `https://aerotrack-v2.netlify.app/auth/callback` with no code | Friendly message, then home; no error page |
| 7 | Sign-in link with `?next=https://example.com/` appended (exact route from WP3.3) | After sign-in you land on an AeroTrack page, never on example.com |
| 8 | Forgot password → email link → set new password | Works in the same browser; another browser shows "please sign in here" |
| 9 | Signed in as `super_admin`, password only | Account panel shows `aal1`; after TOTP `aal2` |
| 10 | Sign out, reload | Still signed out; no privileged UI |
| 11 | Viewer account | No Agent Console write controls (server-side 403s are covered by the mocked authz matrix now and re-checked live at P-B) |

Send the team the table with pass/fail only.

## 15. Emergency actions (fastest first)
1. **Stop the agent pipeline (no redeploy):**
   ```sql
   update public.app_settings set value = 'false'::jsonb, updated_at = now() where key = 'agent_pipeline_enabled';
   ```
2. **Demote a user** (takes effect on their next request, the functions re-read the role):
   ```sql
   update public.user_roles set role = 'viewer' where user_id = '<user-uid>';
   ```
3. **End their sessions:** Authentication → Users → user → sign out / ban `[NEEDS VERIFICATION]` of labels; SQL
   alternative `delete from auth.sessions where user_id = '<user-uid>';` (server checks fail at once; access tokens
   expire within 900 s anyway).
4. **Bots:** turn off "Allow new users to sign up" and/or the Google provider.
5. **Secret key leaked or suspected.** Treat it as a **full compromise of your `super_admin` account**: the key
   cannot write roles, the kill switch or audit rows directly (ADR-0008 triggers), but through the Auth admin API it
   can change your password or email, create sign-in links and replace your MFA factors. In this order:
   1. Kill switch off (15.1).
   2. Supabase → API Keys → create a new secret key → paste it into Netlify `SUPABASE_SECRET_KEY` (production,
      secret) → trigger a deploy → **delete** the old key in Supabase.
   3. End all sessions of every user (15.3).
   4. Check that your account's email and MFA factors are unchanged (Authentication → Users → you); if not, restore
      the email, remove unknown factors and re-enrol (step 13).
   5. Review the Auth audit log and `role_changed` rows in `audit_events`.
   6. Tell the team (Zara) before the pipeline is re-enabled. If token forgery is suspected, also rotate the JWT
      signing keys (signs everyone out).
6. **Lost authenticator (your own account):** Authentication → Users → you → remove the MFA factor
   `[NEEDS VERIFICATION]`, or SQL `delete from auth.mfa_factors where user_id = '<owner-uid>';` — then enrol a new
   factor immediately (step 13). Until then approve/commit/merge are blocked, which is the intended safe state.
7. **Afterwards:** review `audit_events` (`role_changed`, denied calls), export them, and tell the team (Zara) so the
   go/no-go gate is re-run before the pipeline is turned back on. The A1 site needs no action (no variables, no
   builds).

## What the team needs back from you (non-secret only)
- Steps 7–9: success / error messages, and for 9a–9c which message appeared.
- Step 10: the fork-preview setting you chose (should be "Require approval").
- Step 12: "one super_admin row, role_changed audited" (yes/no); 12.5 message text; 12.7 delete result and counts.
- Step 14: the pass/fail table.
- Any dashboard label that differed from this guide.
