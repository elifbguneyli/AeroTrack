# Reference notes — Ines — API Integration Engineer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Frankfurter v2: `GET https://api.frankfurter.dev/v2/rates` → `[{date, base, quote, rate}]`; default base EUR; params base, quotes, date, from/to, group, providers (ecb), expand=providers; blended by default.
- Rows can carry different dates; keep the per-row date.
- Nager.Date moved: date.nager.at → nagerholidays.com; v4 `GET /api/v4/Holidays/{CC}/{Year}`; CORS enabled, no rate limits (provider's claims); non-profit use free.
- GitHub: PUT contents needs Contents write (+ Workflows for workflow files); create PR needs Pull requests write; merge needs Contents write; contents writes must be serial.
- Sandbox note: the proxy blocks both API hosts; fixtures are a live Nager capture (via Firecrawl) and Frankfurter's documented sample.

## Research to read

- `docs/research/a2-01-external-data-apis.md`
- `docs/research/a2-05-github-rest-api.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Frankfurter — free exchange rate API (v2 /rates) | https://frankfurter.dev/ | 2026-12-12 | `[VERIFIED]` |
| Nager.Holidays API (v4 Holidays/{CC}/{Year}) | https://nagerholidays.com/api | 2026-12-12 | `[VERIFIED]` |
| Nager.Holidays terms of service (free for private/non-profit only; commercial use needs sponsorship — AeroTrack is a non-commercial educational prototype) | https://nagerholidays.com/legal/termsofservice | 2026-12-12 | `[VERIFIED]` |
| GitHub REST — repository contents | https://docs.github.com/rest/repos/contents | 2026-12-12 | `[VERIFIED]` |
| GitHub — permissions for fine-grained tokens | https://docs.github.com/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens | 2026-12-12 | `[VERIFIED]` |
| GitHub REST — pull requests (create, merge) | https://docs.github.com/en/rest/pulls/pulls | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
