---
name: supabase-auth-rls
description: "AeroTrack Supabase Auth conventions: email/password and Google sign-in, publishable vs secret keys, roles (viewer, super_admin), RLS policies, role bootstrap and safe redirects. Use when designing, building, testing or reviewing authentication, roles or Supabase tables."
---
# Supabase Auth and RLS

Research: `docs/research/a2-02-supabase-auth-google-oauth.md` (sources, retrieved 2026-12-12).

## Rules
1. **Keys.** Browser: project URL + publishable key (`sb_publishable_…`) only. Server: secret key (`sb_secret_…`) only in
   Netlify Functions scope. Never use or add legacy `anon`/`service_role` keys (deprecated early 2027).
2. **Scope (D-3).** Supabase holds `profiles`, `user_roles`, `agent_proposals`, `audit_events`. Business data stays in
   localStorage.
3. **RLS on every table**, deny by default. No policy may let a user insert/update/delete `user_roles`.
   `audit_events`: insert by server only, no update/delete policy (append-only).
4. **Roles.** New users are `viewer`. `super_admin` is appointed by the owner with SQL in the dashboard (D-9). The
   owner's email is never committed.
5. **Claims.** Optional custom-access-token hook adds `user_role`; privileged functions still re-read the role from the
   database (demotion takes effect immediately).
6. **Redirects.** Allow-list production, deploy-preview and localhost URLs in Supabase; validate any `next` parameter
   is same-host, http(s), and not `//`-prefixed.
7. **Google.** OAuth client type Web application; Supabase callback as the redirect URI; client secret stored only in
   Supabase; consent screen Testing mode limits users and expires refresh tokens after 7 days.
8. **Demo mode.** When the public config is absent the app runs exactly as Assignment 1 (no auth features).

## Tests required
Guard and role helpers (unit); function returns 401 without token, 403 for `viewer`, 200 for `super_admin`;
RLS policy tests (SQL) for self-escalation attempts; redirect validation cases.
