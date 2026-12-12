# Reference notes — Viktor — Software Architect

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- A2 adds three trust boundaries: Supabase (auth/roles/audit), Netlify Functions (secrets, privileged calls), GitHub (write path). Local AI and business data stay in the browser.
- Configuration classes: public (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY) vs sensitive (SUPABASE_SECRET_KEY, GITHUB_TOKEN); example 01 encodes the rule.
- Legacy Supabase anon/service_role keys are deprecated in early 2027 — design on publishable/secret keys.
- Demo mode: without public config the app behaves exactly like Assignment 1 (protects tests and the A1 experience).
- ADR backlog: ADR-0008 auth/roles, ADR-0009 external data, ADR-0010 agent pipeline, ADR-0011 PWA caching.
- Netlify functions directory defaults to `netlify/functions/` relative to the base directory (`web/`).

## Research to read

- `docs/research/README.md`
- `docs/decisions/ADR-0006-local-ai-instead-of-claude-api.md`
- `docs/decisions/ADR-0007-assignment-1-preservation-and-deployment.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Supabase — API keys (publishable vs secret) | https://supabase.com/docs/guides/getting-started/api-keys | 2026-12-12 | `[VERIFIED]` |
| Supabase — migrating to publishable and secret keys (legacy keys deprecated early 2027) | https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys | 2026-12-12 | `[VERIFIED]` |
| Netlify — Get started with functions | https://docs.netlify.com/build/functions/get-started/ | 2026-12-12 | `[VERIFIED]` |
| Netlify — Environment variables overview (scopes) | https://docs.netlify.com/build/environment-variables/overview/ | 2026-12-12 | `[VERIFIED]` |
| GitHub — permissions for fine-grained tokens | https://docs.github.com/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
