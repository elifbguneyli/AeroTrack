# Reference notes — Diego — Backend Developer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Netlify function = default export `(req: Request, context) => Response`; validate method, auth, body (examples 01/02).
- Strict body schemas reject unknown fields so a client cannot smuggle a role or path.
- FX normalisation and holiday checks are domain services reused by the data-query layer (no model arithmetic).
- Secrets read from process env in functions only (Functions scope).

## Research to read

- `docs/research/a2-04-netlify-deployment.md`
- `docs/research/a2-02-supabase-auth-google-oauth.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Netlify — Get started with functions | https://docs.netlify.com/build/functions/get-started/ | 2026-12-12 | `[VERIFIED]` |
| Netlify — Environment variables overview (scopes) | https://docs.netlify.com/build/environment-variables/overview/ | 2026-12-12 | `[VERIFIED]` |
| Supabase — JWTs and verification | https://supabase.com/docs/guides/auth/jwts | 2026-12-12 | `[VERIFIED]` |
| OWASP Authorization Cheat Sheet | https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
