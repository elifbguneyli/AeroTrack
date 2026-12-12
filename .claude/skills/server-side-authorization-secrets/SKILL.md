---
name: server-side-authorization-secrets
description: "AeroTrack rules for server-side authorization and secret handling in Netlify Functions: requireRole, deny-by-default, public vs sensitive configuration, env var scopes, secret scanning and CSP changes. Use for any function, credential, configuration or security-gate task."
---
# Server-side authorization and secrets

Research: `docs/research/a2-04-netlify-deployment.md`, `docs/research/a2-06-owasp-security.md`.

## Authorization
- Every privileged function starts with `requireRole(req, 'super_admin')`: read `Authorization: Bearer`, verify with
  Supabase (`getUser`), read role from `user_roles` with the secret key, return 401/403 JSON errors. Deny by default.
- Never trust role, user id, path or status sent by the browser; re-derive them on the server.
- Validate request bodies with explicit schemas; reject unknown fields; cap sizes.
- Rate-limit privileged endpoints per user; log decisions to `audit_events` (no secrets, no emails).

## Configuration classes
| Class | Examples | Where |
|---|---|---|
| Public | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, API base URLs, repo owner/name | Netlify **Builds** scope; may appear in the bundle |
| Sensitive | `SUPABASE_SECRET_KEY`, `GITHUB_TOKEN`, Google client secret | Netlify **Functions** scope, production context / Supabase dashboard only |

## Gates (D-8)
- CI "no `VITE_`" rule becomes an allowlist: only the two public Supabase names.
- Secret scan keeps failing on `sb_secret_`, legacy service-role JWTs, GitHub tokens, private keys, cloud keys.
- `.env.example` holds dummy values only. The AI team never creates, requests or handles credential values.
- CSP `connect-src` gains only exact origins (Supabase project, `api.frankfurter.dev`, `nagerholidays.com`).
