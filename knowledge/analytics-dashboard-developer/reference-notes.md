# Reference notes — Ingrid — Analytics & Dashboard Developer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Exposure by original currency + USD total at stored rates; show the oldest rate date (example 01).
- Never recompute historic USD with today's rate; KPI formulas in docs/07 stay authoritative.
- Label external data and its date on tiles and in drill-downs.

## Research to read

- `docs/research/a2-01-external-data-apis.md`
- `docs/07-kpis.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Frankfurter — free exchange rate API (v2 /rates) | https://frankfurter.dev/ | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
