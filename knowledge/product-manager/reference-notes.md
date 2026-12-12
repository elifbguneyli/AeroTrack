# Reference notes — Priya — Product Manager

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- A2 scope = 16 requirements (R1-R16) from the owner's brief; the instructor's written assignment allows any application and requires a working Netlify URL.
- External data must deliver operational value (D-2): USD-normalised quotes/spend (Frankfurter) and supplier-country holiday warnings (Nager.Date).
- Supabase is for auth, roles and audit only (D-3); business data stays local. Do not write stories that need shared business data.
- Ordinary users (viewer) must not chat with privileged agents, propose/approve code or change roles (D-10).
- The Claude-API-based guide is not followed for AI (ADR-0006); stories describe local AI behaviour honestly (WebGPU needed for Gemma).
- Every story needs Gherkin criteria and a traceable requirement id (requirements-engineering skill).

## Research to read

- `docs/assignment-2-gap-analysis.md`
- `docs/assignment-2-roadmap.md`
- `docs/research/a2-01-external-data-apis.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Frankfurter — free exchange rate API (v2 /rates) | https://frankfurter.dev/ | 2026-12-12 | `[VERIFIED]` |
| Nager.Holidays API (v4 Holidays/{CC}/{Year}) | https://nagerholidays.com/api | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
