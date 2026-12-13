# A2 Research 02 — Supabase Auth, roles and Google OAuth

Status: Research (no implementation) · Retrieved: 2026-12-12 · Owner: Sienna (supabase-auth-engineer) · Reviewers: Viktor, Tomasz, Zara
Decision context: D-3 (Supabase for authentication, user roles and audit only), D-8, D-9, D-10.

## 1. API keys — public vs secret
| Key | Format | Privilege | Where | Source |
|---|---|---|---|---|
| Publishable | `sb_publishable_...` | Low; "safe to expose online: web page, mobile or desktop app, GitHub actions, CLIs, source code" | Browser bundle | https://supabase.com/docs/guides/getting-started/api-keys `[VERIFIED]` |
| Secret | `sb_secret_...` | Elevated; bypasses RLS; "only use in backend components" | Netlify Functions env (Functions scope) | same `[VERIFIED]` |
| Legacy `anon` / `service_role` | JWTs | Being **deprecated in early 2027** | Do not start new work on them | https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys `[VERIFIED]` |

The publishable key is only safe because **Row Level Security** protects every table. A table without RLS is
readable/writable by anyone holding the publishable key.

## 2. Email and password
- `supabase.auth.signUp({ email, password, options: { emailRedirectTo } })` and
  `supabase.auth.signInWithPassword({ email, password })` — https://supabase.com/docs/guides/auth/passwords `[VERIFIED]`.
- Email confirmation can be required; confirmation links go to the **Site URL** / allowed redirect URLs.
- Password reset sends a link to an allowed redirect URL; the app then calls `updateUser({ password })`.
- Redirect URLs must be allow-listed (wildcards supported) — https://supabase.com/docs/guides/auth/redirect-urls `[VERIFIED]`.

## 3. Google sign-in
- Guide: https://supabase.com/docs/guides/auth/social-sign-in/auth-google `[VERIFIED]`.
- Client call: `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })`; with PKCE the
  callback receives `?code=` and the client exchanges it with `exchangeCodeForSession(code)`.
- Open-redirect protection from the official sample: keep `next` only when it resolves to the same host and
  protocol is http/https and the path does not start with `//` `[VERIFIED]` (reused in our examples).
- Google Cloud side (owner action): create an OAuth client of type **Web application**; add the Supabase callback
  (`https://<project-ref>.supabase.co/auth/v1/callback`) as an authorised redirect URI; configure the consent screen.
- Consent screen publishing status **Testing**: only listed test users can sign in and refresh tokens expire after
  7 days — https://developers.google.com/health/setup ("Token behavior during testing"),
  https://developers.google.com/identity/protocols/oauth2 `[VERIFIED]`. For grading, either publish the app (basic
  scopes `openid email profile`) or add the grader as a test user `[NEEDS VERIFICATION]` of verification needs.
- The **client secret** is entered only in the Supabase dashboard (Auth → Providers → Google). It never enters the
  repository, the browser or Netlify.

## 4. Roles and authorization
- Official RBAC pattern: `user_roles` table + custom access-token **Auth Hook** that adds a `user_role` claim + an
  `authorize()` SQL function used in RLS policies, declared `security definer set search_path = ''` —
  https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac `[VERIFIED]`.
- Hooks run before a token is issued — https://supabase.com/docs/guides/auth/auth-hooks `[VERIFIED]`.
- AeroTrack roles (D-10): `viewer` (default on sign-up) and `super_admin` (appointed manually by the owner, D-9).
  Ordinary users must not chat with privileged agents, propose/approve code changes or change their own role.
- Rules: no RLS policy lets a user update `user_roles`; the role claim is read **server-side** for every privileged
  call; the UI hides controls only for convenience.

## 5. Verifying users on the server (Netlify Functions)
- `supabase.auth.getClaims()` verifies the access token against the project JWKS
  (`/.well-known/jwks.json`) when asymmetric signing keys are enabled; with a symmetric secret it calls the Auth
  server each time — https://supabase.com/docs/reference/javascript/auth-getclaims,
  https://supabase.com/blog/jwt-signing-keys `[VERIFIED]`.
- `getUser()` always asks the Auth server (also detects revoked sessions) — https://supabase.com/docs/guides/auth/jwts `[VERIFIED]`.
- Recommendation: privileged functions (commit/merge) call `getUser()` and then read the role from the database
  with the secret key, so a demoted or deleted user loses access immediately `[ASSUMPTION]`.

## 6. Data in scope (D-3)
`profiles`, `user_roles`, `agent_proposals`, `audit_events` only. Business records stay in localStorage
(ADR-0002 remains valid for business data). Audit rows are append-only (no UPDATE/DELETE policy).

## 7. Risks
Free projects can pause when idle `[REPORTED]` (ADR-0002) → check before grading; email rate limits on the built-in
SMTP for confirmation mails `[NEEDS VERIFICATION]`; redirect URL mismatches between production, deploy previews
and localhost.
