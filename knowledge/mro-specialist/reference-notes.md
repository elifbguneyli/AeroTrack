# Reference notes — Kenji — MRO Specialist

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- TAT KPIs stay calendar-day based (docs/07); a working-day view is an extra, labelled indicator.
- Supplier-country holidays (Nager.Date) explain repair slippage, e.g. Eid al-Adha 27-30 May 2026 in TR (fixture).
- Example 01: Wed 20 May 2026 + 5 working days in TR = 1 Jun 2026 (weekend and Eid excluded) — the first draft expected 2 Jun and the executable example caught the error.
- Warnings must not change RO status automatically; the planner decides.

## Research to read

- `docs/research/a2-01-external-data-apis.md`
- `docs/03-mro-workflows.md`
- `docs/07-kpis.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Nager.Holidays API (v4 Holidays/{CC}/{Year}) | https://nagerholidays.com/api | 2026-12-12 | `[VERIFIED]` |
| Nager.Holidays terms of service | https://nagerholidays.com/legal/termsofservice | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
