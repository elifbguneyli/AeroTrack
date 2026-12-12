# Reference notes — Sofia — Procurement Specialist

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Seed suppliers sit in DE, FR, GB, NL, SG, TR and US, yet every PO is USD-only today (`web/src/domain/types.ts:169`).
- Frankfurter v2 default base is EUR; cross rates give USD per GBP (1.0822/0.83396 ≈ 1.2977 in the docs sample).
- Quote comparison = price in USD + lead time + document completeness; incomplete trace documents exclude a quote (example 01).
- Store the rate used at approval; a later rate change must not rewrite history.
- Reference rates are indicative; suppliers invoice at their own rates — keep the label visible.

## Research to read

- `docs/research/a2-01-external-data-apis.md`
- `docs/01-aviation-procurement.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Frankfurter — free exchange rate API (v2 /rates) | https://frankfurter.dev/ | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
