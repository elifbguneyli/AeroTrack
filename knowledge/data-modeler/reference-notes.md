# Reference notes — Tomasz — Data Modeler

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Supabase tables in scope: profiles, user_roles, agent_proposals, audit_events (example 02); business entities stay in localStorage.
- localStorage schema needs a forward-only migration for FX fields (quoteCurrency, amountOriginal, fxRate, fxRateDate, fxSource) — example 01.
- audit_events is append-only: no update/delete policies; inserts from functions with the secret key.
- All timestamps UTC; ids for proposals are opaque strings (p-NNNN), never user-supplied paths.

## Research to read

- `docs/research/a2-02-supabase-auth-google-oauth.md`
- `docs/data-model.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Supabase — Custom claims and RBAC | https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac | 2026-12-12 | `[VERIFIED]` |
| Supabase — API keys (publishable vs secret) | https://supabase.com/docs/guides/getting-started/api-keys | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
