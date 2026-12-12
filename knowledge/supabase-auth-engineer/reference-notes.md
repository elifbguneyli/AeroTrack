# Reference notes — Sienna — Supabase Auth Engineer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Keys: publishable (safe online) vs secret (backend only); anon/service_role deprecated early 2027.
- Email/password: signUp (with emailRedirectTo) and signInWithPassword; redirect URLs must be allow-listed.
- Google: signInWithOAuth → callback with code → exchangeCodeForSession; validate `next` (example 01).
- RBAC: user_roles + optional access-token hook + authorize() in RLS (security definer, empty search_path).
- Server: getClaims verifies via JWKS with asymmetric keys; getUser asks the Auth server and catches revoked sessions — use getUser + DB role for privileged functions (example 02).
- Google consent screen in Testing: only test users; refresh tokens expire after 7 days.

## Research to read

- `docs/research/a2-02-supabase-auth-google-oauth.md`
- `docs/research/a2-06-owasp-security.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Supabase — API keys (publishable vs secret) | https://supabase.com/docs/guides/getting-started/api-keys | 2026-12-12 | `[VERIFIED]` |
| Supabase — migrating to publishable and secret keys (legacy keys deprecated early 2027) | https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys | 2026-12-12 | `[VERIFIED]` |
| Supabase — password-based auth | https://supabase.com/docs/guides/auth/passwords | 2026-12-12 | `[VERIFIED]` |
| Supabase — Sign in with Google | https://supabase.com/docs/guides/auth/social-sign-in/auth-google | 2026-12-12 | `[VERIFIED]` |
| Supabase — Redirect URLs | https://supabase.com/docs/guides/auth/redirect-urls | 2026-12-12 | `[VERIFIED]` |
| Supabase — Custom claims and RBAC | https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac | 2026-12-12 | `[VERIFIED]` |
| Supabase — JWTs and verification | https://supabase.com/docs/guides/auth/jwts | 2026-12-12 | `[VERIFIED]` |
| Supabase JS — getClaims | https://supabase.com/docs/reference/javascript/auth-getclaims | 2026-12-12 | `[VERIFIED]` |
| Google — Using OAuth 2.0 (testing-mode refresh tokens) | https://developers.google.com/identity/protocols/oauth2 | 2026-12-12 | `[VERIFIED]` |
| Google — Configure the OAuth consent screen | https://developers.google.com/workspace/guides/configure-oauth-consent | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
