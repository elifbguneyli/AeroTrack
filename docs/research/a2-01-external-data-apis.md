# A2 Research 01 — External data APIs: Frankfurter and Nager.Date

Status: Research (no implementation) · Retrieved: 2026-12-12 · Owner: Ines (api-integration-engineer) · Reviewers: Sofia, Amara, Zara
Decision context: D-2 (approved) — Frankfurter for exchange rates, Nager.Date for supplier-country public holidays.

Evidence tags: `[VERIFIED]` read in the official source on the retrieval date · `[ASSUMPTION]` team judgement ·
`[NEEDS VERIFICATION]` confirm in Phase 6 before relying on it.

## 1. Frankfurter (exchange rates)

| Item | Finding | Tag |
|---|---|---|
| Access | Public API at `api.frankfurter.dev`; "You don't need an API key"; open source, can be self-hosted | `[VERIFIED]` https://frankfurter.dev/ |
| Coverage | "219 currencies and 39 other assets from 112 central banks and other official sources"; daily history back to 1948 | `[VERIFIED]` |
| Nature of data | "Reference rates, published once or a few times a day by each source" — not dealable quotes | `[VERIFIED]` |
| v2 endpoint | `GET /v2/rates` returns an array of `{date, base, quote, rate}`; default base **EUR** | `[VERIFIED]` |
| Parameters | `base`, `quotes` (comma list), `date` (historical), `from`/`to` (time series), `group=week|month`, `providers`, `expand=providers` | `[VERIFIED]` |
| Blending | By default rates are **blended across providers**; `providers=ecb` restricts to the European Central Bank | `[VERIFIED]` |
| Per-row dates | Rows can carry different dates (e.g. a quote last published the day before) | `[VERIFIED]` (docs example shows `2026-12-11` next to `2026-12-12`) |
| v1 | Legacy v1 API serves ECB data and is superseded by v2 | `[VERIFIED]` https://frankfurter.dev/v1/ |
| CORS / limits / terms | Not stated on the page read | `[NEEDS VERIFICATION]` |

**Operational value for AeroTrack.** Suppliers in the seed data are in DE, FR, GB, NL, SG, TR and US
(`web/src/data/seed.ts`), but every PO is fixed to `currency: 'USD'` (`web/src/domain/types.ts:169`). Real AOG and
repair quotes arrive in EUR, GBP and others; buyers must compare them in one currency (docs/01 quote
normalisation, docs/07 spend KPIs). Frankfurter enables:
1. Quote comparison in USD with the rate date shown.
2. Spend KPI in USD with an auditable conversion (rate + date stored on the record when the PO is approved).
3. Exposure view: open committed spend by original currency.

**Design rules (for Phase 6)**
- Store `quoteCurrency`, `amountOriginal`, `fxRate`, `fxRateDate`, `fxSource` ("Frankfurter v2, ECB") on approval;
  never silently re-convert history with today's rate. `[ASSUMPTION]`
- Use `providers=ecb` for reproducibility and a single, citable source. `[ASSUMPTION]`
- Label UI values "Reference rate (ECB via Frankfurter), <date>" — reference rates are not invoice rates.
- Cache per (base, quotes, date); offline shows last cached rate with its date, or "Rate unavailable".

## 2. Nager.Date / Nager.Holidays (public holidays)

| Item | Finding | Tag |
|---|---|---|
| Home | `date.nager.at/Api` now redirects to **nagerholidays.com/api** | `[VERIFIED]` |
| Endpoint (v4) | `GET https://nagerholidays.com/api/v4/Holidays/{CountryCode}/{Year}` (ISO 3166-1 alpha-2) | `[VERIFIED]` live response captured for TR/2026 |
| Response | Array of `{date, name, countryCode, nationalHoliday, subdivisionCodes, holidayTypes[]}`; types: Public, Bank, School, Authorities, Optional, Observance | `[VERIFIED]` |
| Access | No key; "No Rate Limits"; "CORS Enabled"; 200+ countries | `[VERIFIED]` (provider's claims) |
| Terms | "Can be used for private or non-profit projects. For commercial purposes we require active sponsorship"; must not be used to operate a holiday portal | `[VERIFIED]` https://nagerholidays.com/legal/termsofservice (last updated 2023-09-15) |
| Legacy v3 | `date.nager.at/api/v3/PublicHolidays/{Year}/{CountryCode}` widely documented; status after the move | `[NEEDS VERIFICATION]` |

**Usage restriction (owner-confirmed 2026-12-12).** Nager.Date / Nager.Holidays may be used free of charge only for
private or non-profit projects; commercial use requires active sponsorship of the provider. AeroTrack qualifies today
because it is a **non-commercial educational prototype** (assignment work, synthetic data, no customers, no revenue).
Consequences:
- The holiday feature must show its source ("Public holidays: Nager.Date") and stay advisory (a warning, never a
  block on a PO or repair order).
- If AeroTrack ever becomes a commercial or production application, the holiday source must be re-approved first:
  sponsor Nager.Date, or replace it with a source whose terms permit commercial use. This is recorded as a
  release-gate item in the roadmap and in the `external-api-integration` skill.
- Frankfurter has no comparable restriction in its documentation; its data comes from central-bank reference rates
  and must still be labelled as reference rates, not transaction rates.

**Operational value for AeroTrack.** Supplier records already carry an ISO-2 `country` (`web/src/domain/types.ts:138`),
so no model change is needed. Value:
1. Warn when a PO promised date, a shipment ETA or an RO expected completion falls on a public holiday in the
   supplier's country (likely slip or closed customs broker).
2. Count working days for vendor TAT expectations (docs/07 TAT definitions remain calendar days; the working-day
   view is an additional, labelled indicator).
3. AOG planning: show upcoming supplier-country holidays in the next 14 days on supplier and AOG views.

**Design rules**
- Use only `holidayTypes` containing `Public` for warnings; show `nationalHoliday=false` ones as regional (subdivision).
- Cache per country-year (data rarely changes); works offline after first fetch.
- Educational, non-profit use is within the terms; a commercial deployment would need sponsorship.

## 3. Shared integration pattern
- One `externalData` module, typed parsers that reject unexpected shapes, 8 s timeout, one retry, no secrets.
- CSP `connect-src` must add `https://api.frankfurter.dev` and `https://nagerholidays.com` (Phase 6).
- Tests use recorded fixtures only (no live network in CI). Fixtures live in
  `knowledge/api-integration-engineer/examples/fixtures/`.
- Every external value is labelled with source and retrieval time; AI Experts receive it only through deterministic
  data-queries, never computed by the model.

## 4. Fixture provenance
| Fixture | Source | How obtained |
|---|---|---|
| `nager-tr-2026.json` | `nagerholidays.com/api/v4/Holidays/TR/2026` | Live response captured 2026-12-12 via Firecrawl (sandbox proxy blocks the host) |
| `frankfurter-docs-sample.json` | Example rows printed in the official docs (https://frankfurter.dev/, `?quotes=usd,gbp`, 2026-12-12) | Copied from documentation; a live capture was not possible from this session → re-capture in Phase 6 `[NEEDS VERIFICATION]` |
