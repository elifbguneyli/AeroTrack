# Reference notes — Amara — Logistics & Trade Compliance Specialist

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Customs and forwarders close on public holidays; an ETA the day before a holiday still risks a clearance delay (example 01: 28 Oct → Republic Day 29 Oct, TR).
- Nager.Date v4 returns holidayTypes (Public, Bank, School, Authorities, Optional, Observance); warn on Public only, list regional ones separately.
- Holiday data never sets a customs status and never informs export-control or dangerous-goods decisions.
- Terms: non-profit use is free; commercial use needs sponsorship.

## Research to read

- `docs/research/a2-01-external-data-apis.md`
- `docs/04-logistics-customs.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Nager.Holidays API (v4 Holidays/{CC}/{Year}) | https://nagerholidays.com/api | 2026-12-12 | `[VERIFIED]` |
| Nager.Holidays terms of service | https://nagerholidays.com/legal/termsofservice | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
