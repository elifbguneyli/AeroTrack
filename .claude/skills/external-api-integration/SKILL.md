---
name: external-api-integration
description: "AeroTrack conventions for no-key external data APIs (Frankfurter exchange rates, Nager.Date public holidays): typed clients, timeouts, caching, labelling, offline fallback, fixtures and terms of use. Use when adding, testing or reviewing any external data source."
---
# External API integration

Research: `docs/research/a2-01-external-data-apis.md`.

- Only approved sources (D-2): Frankfurter v2 (`api.frankfurter.dev`, `providers=ecb`) and Nager.Date v4
  (`nagerholidays.com/api/v4/Holidays/{CC}/{YYYY}`).
- Client: 8 s timeout, one retry, parse into typed objects, reject unexpected shapes, no credentials.
- Persist conversions with rate, rate date and source; never re-convert history silently.
- Label every external value: "<source>, retrieved <timestamp>"; reference rates are not invoice rates.
- Offline/failure: last cached value with its date, else "Unavailable" — never a fabricated value.
- AI Experts use external data only via deterministic data-queries; the model never computes conversions.
- CI uses recorded fixtures only; fixture provenance documented.
- Respect terms: Nager.Date is free for private/non-profit use; commercial use needs sponsorship. AeroTrack uses it
  only as a non-commercial educational prototype; any move to commercial or production use must first re-approve the
  source (sponsorship or a replacement). Show the source on every holiday warning (`docs/research/a2-01` §2).
