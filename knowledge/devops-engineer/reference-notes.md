# Reference notes — Owen — Netlify Engineer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Verified 2026-12-12: no GitHub deployment records or commit statuses from Netlify; `main` unprotected; only GitHub Actions `build` reports on commits.
- Live site https://aerotrack-mro.netlify.app could not be inspected from the sandbox; owner checklist in research 04 §4.
- Locked deploys keep production on A1 while `main` changes; rollback = publish an earlier deploy.
- Env vars: public → Builds; secrets → Functions + production (example 01).
- `release/assignment-1` pushed at 2eecc76; tag v1.0-assignment-1 created locally (tag push refused by the session proxy).

## Research to read

- `docs/research/a2-04-netlify-deployment.md`
- `docs/decisions/ADR-0007-assignment-1-preservation-and-deployment.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Netlify — Manage deploys (locked deploys) | https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/ | 2026-12-12 | `[VERIFIED]` |
| Netlify — Environment variables overview (scopes) | https://docs.netlify.com/build/environment-variables/overview/ | 2026-12-12 | `[VERIFIED]` |
| Netlify — Secrets Controller | https://docs.netlify.com/build/environment-variables/secrets-controller/ | 2026-12-12 | `[VERIFIED]` |
| Netlify — Deploy Previews | https://docs.netlify.com/deploy/deploy-types/deploy-previews/ | 2026-12-12 | `[VERIFIED]` |
| Netlify — Branch deploys | https://docs.netlify.com/deploy/deploy-types/branch-deploys/ | 2026-12-12 | `[VERIFIED]` |
| Netlify — Get started with functions | https://docs.netlify.com/build/functions/get-started/ | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
