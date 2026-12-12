# Reference notes — Lucas — Business Analyst

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- New lifecycle: agent proposal (draft → validated → approved → pr_open → checks_passed/failed → merged/rejected); guards require super_admin and green checks (example 01).
- Sign-in flows: email/password (sign-up, confirm, sign-in, reset) and Google (redirect → callback → session).
- Role rules: default viewer; super_admin appointed by the owner; no self-escalation (D-9, D-10).
- Business rules for external data: store rate+date at PO approval; warnings when promised/ETA/expected-completion dates are public holidays.
- Write Gherkin for denial paths, not only happy paths (example 02).

## Research to read

- `docs/assignment-2-roadmap.md`
- `docs/research/a2-05-github-rest-api.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| GitHub REST — pull requests (create, merge) | https://docs.github.com/en/rest/pulls/pulls | 2026-12-12 | `[VERIFIED]` |
| Supabase — Custom claims and RBAC | https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
