# Reference notes — Harald — Aviation Domain & Regulatory Expert

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- External data is informational: a holiday warning or an FX rate never changes a document status, release certificate or airworthiness statement.
- Frankfurter publishes reference rates; label as 'Reference rate (ECB via Frankfurter), <date>' — not 'official' or 'invoice' rate.
- Holiday warnings use cautious wording ('may slip; confirm with the supplier'), never predictions stated as facts.
- AI-proposed text changes must pass the forbidden-wording scan (example 01) and human approval; 'airworthy', 'certified', 'approved for installation' stay banned.
- AI output is labelled as AI-generated; approval belongs to a named super_admin, not to the agent.

## Research to read

- `docs/research/a2-01-external-data-apis.md`
- `docs/06-regulatory-requirements.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Frankfurter — free exchange rate API (v2 /rates) | https://frankfurter.dev/ | 2026-12-12 | `[VERIFIED]` |
| Nager.Holidays API (v4 Holidays/{CC}/{Year}) | https://nagerholidays.com/api | 2026-12-12 | `[VERIFIED]` |
| OWASP Top 10:2025 | https://top10.owasp.org/2025/ | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
