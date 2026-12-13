**Interview transcript: Ines (API Integration Engineer)**

- Expert: Ines (API Integration Engineer)
- Agent id: `api-integration-engineer`
- Conducted by: owner
- Date: 2026-12-12 (from the transcript content)
- Source: owner-supplied transcript
- Decisions: see docs/interviews/2026-12-13-owner-decisions.md and ADR-0008..0014
- Filing: WP1.1, Pip, 2026-12-13. Body copied verbatim from the source transcript; only this header was added.

---

# Ines (API Integration Engineer) — Assignment 2 interview answer

**No repository files were created, modified or deleted.** I wrote one scratch arithmetic script under `/tmp/claude-0/s/385112172712/scratchpad/r.mjs` and ran `node scripts/run-knowledge-examples.mjs --no-write`. All 28 knowledge examples pass. I did not write to `.claude/agent-memory`, commit or push.

**Live requests: blocked.** At 2026-12-12T19:04Z the agent proxy returned `HTTP 403 ... no rule or network setting allows this host` on all six requests: `api.frankfurter.dev` (`/v1/latest`, `/v2/rates`, `/v1/{date}`), `date.nager.at` (`/api/v3/PublicHolidays/2027/DE`, `/api/v3/AvailableCountries`) and `nagerholidays.com/api/v4/Holidays/DE/2027`. Because of this I have no live response and no CORS header evidence from this session, and I made no further attempts. Every sample below is a FIXTURE with its repo path, or documentation as recorded in `docs/research/a2-01`. Where I rely on memory of the older APIs, I tag it `[REPORTED]` and say it was not captured.

Evidence tags are `[VERIFIED]`, `[INDUSTRY PRACTICE]`, `[REPORTED]`, `[ASSUMPTION]` and `[NEEDS PROFESSIONAL VERIFICATION]`. `[DECIDED]` means it is in the repo. `[PROPOSAL]` is mine.

---

## 1. Contracts: endpoints, fields, samples

### Frankfurter

| Item | Contract |
|---|---|
| Endpoint [DECIDED, D-2] | `GET https://api.frankfurter.dev/v2/rates` |
| Parameters [VERIFIED, `docs/research/a2-01` §1, https://frankfurter.dev/] | `base` (default EUR), `quotes` (comma list), `date`, `from`/`to`, `group`, `providers`, `expand=providers` |
| Response | Array of `{date, base, quote, rate}`. Rows can carry different dates. |
| Our call [PROPOSAL] | `/v2/rates?base=EUR&quotes=USD&providers=ecb` for latest, and `&date=YYYY-MM-DD` for history. I request `base=<quoteCurrency>&quotes=USD`, so the served rate is already USD per 1 unit. We store it and never invert it. |
| Terms and limits | Key not needed [VERIFIED]. CORS, rate limits and licence are not stated on the page read. `[NEEDS VERIFICATION]` |

**FIXTURE** `knowledge/api-integration-engineer/examples/fixtures/frankfurter-docs-sample.json`. This is a documentation sample, not a live capture:
```json
[{"date":"2026-12-12","base":"EUR","quote":"GBP","rate":0.83396},
 {"date":"2026-12-12","base":"EUR","quote":"USD","rate":1.0822}]
```
Worked example 1 (`examples/01-frankfurter-quote-normalisation.example.mjs`) uses these rows:
- 4,200 EUR becomes 4,545.24 USD (4200 × 1.0822).
- 3,700 GBP becomes 4,801.36 USD (3700 × 1.0822 ÷ 0.83396). This is a derived cross rate, which is another reason to request `base=GBP&quotes=USD` directly.
- 4,650 USD stays as is.

The v1 shape (`{amount, base, date, rates:{EUR:…}}` on `/v1/latest`, `/v1/{date}`) is `[REPORTED]` from memory of the legacy docs. It was not captured, and the repo notes v1 is superseded. I would not call v1 at all.

### Nager.Date / Nager.Holidays

| Item | Contract |
|---|---|
| Endpoint [DECIDED] | `GET https://nagerholidays.com/api/v4/Holidays/{CC}/{YYYY}` |
| Fields [VERIFIED, from the live capture in the fixture] | `date`, `name`, `countryCode`, `nationalHoliday`, `subdivisionCodes` (null or array), `holidayTypes[]`. Types are Public, Bank, School, Authorities, Optional and Observance. |
| Claims [VERIFIED as provider claims] | No key, "No Rate Limits", "CORS Enabled", 200+ countries |
| Host move [VERIFIED] | `date.nager.at/Api` redirects to `nagerholidays.com/api` |
| v3 | `date.nager.at/api/v3/PublicHolidays/{Year}/{CC}` and `/api/v3/AvailableCountries` are `[REPORTED]` and their status after the move is `[NEEDS VERIFICATION]`. The v3 object had `localName`, `fixed`, `global`, `counties`, `launchYear` and `types`. That differs from v4, so the parser must not silently accept both shapes. |
| AvailableCountries on v4 | I did not verify the v4 path. `[NEEDS VERIFICATION]`. We do not need it, because we derive countries from `supplier.country`. |

**FIXTURE** `.../fixtures/nager-tr-2026.json`. Its provenance file records a live capture of `https://nagerholidays.com/api/v4/Holidays/TR/2026` on 2026-12-12 via Firecrawl. I could not re-verify it. It has 14 Public rows, for example:
```json
{"date":"2026-05-27","name":"Eid al-Adha First Day","countryCode":"TR","nationalHoliday":true,"subdivisionCodes":null,"holidayTypes":["Public"]}
```
No DE/2027 sample exists, so I did not invent one.

---

## 2. How exchange-rate data helps

Today every PO has `currency: 'USD'` (`web/src/domain/types.ts:169`), and `procurementSpend` sums `poTotal` blindly (`web/src/lib/kpi.ts:76`). Our suppliers sit in DE, FR, NL, GB, TR, SG and US (`web/src/data/seed.ts`). Real quotes from them arrive in EUR, GBP, TRY and SGD `[INDUSTRY PRACTICE]`.

| Use | Value | Tie to docs |
|---|---|---|
| Quote comparison | One currency, rate date shown. For AOG, lead time dominates (docs/11 A9), but the buyer still sees the price gap. | FR-RFQ-03 "normalised to base currency"; docs/05 "unit price, currency"; docs/11 Quote A/B |
| Spend and outstanding spend in USD | Auditable USD spend from stored rate and date | docs/07 "Procurement spend Σ PO line value (base currency)"; NFR-03 "FX rate snapshot on conversion"; FR-X-05 base currency |
| Approval thresholds | BR-01 and BR-06 compare against USD limits (docs/11: 38,350 against 5,000 and 50,000). A EUR PO must be tested on its USD value, so the snapshot decides the approval tier. | BR-01, BR-06, FR-PO-02 |
| Repair cost analysis | The BER suggestion (quote ÷ reference price, default 70%, FR-RO-05) and "repair cost ratio" (docs/07) need both figures in one currency. NTE checks stay in the RO's own currency. | FR-RO-03/05, docs/07 |
| Price variance and quote-to-invoice variance | Compute in original currency first, so there is no FX noise. Show the FX effect separately as amount × (rateFinal − rateQuote). The scorecard cost formula `100 − 200×|mean variance|` must be currency-neutral. | docs/07 "Price variance", scorecard |
| Exposure | Open committed spend by original currency. This needs no rate at all. | docs/07 |

Limits:
- Reference rates are not dealable invoice rates. The label must read "Reference rate (ECB via Frankfurter), <date>". [DECIDED, `docs/research/a2-01` §1]
- v1 has no payment or invoice date, so realised FX gain or loss is out of scope `[ASSUMPTION]`.
- Frankfurter rates are not customs valuation rates. For `declaredValue` (FR-SH-02) I store currency only. Customs value rules are `[NEEDS PROFESSIONAL VERIFICATION]` and the system makes no determination.

---

## 3. How public-holiday data helps, and its limits

Use is advisory only [DECIDED]. We warn when a date falls on a `Public` holiday in the relevant country.

| Date checked | Country | Why |
|---|---|---|
| PO `promisedDeliveryDate`, `originalPromisedDate` | Supplier `country` (exists, no model change) | Ship-from closure risk |
| RO `expectedCompletionDate` | Vendor `country` | Shop closure inside the TAT window |
| Shipment `expectedDeliveryDate` | Destination country, and origin for `shipDate` | Receiving dock and customs broker closure |

Worked example with the TR fixture, run through example 2:
- 2026-05-27 is a hit ("Eid al-Adha First Day").
- 2026-05-26 returns null.
- The closure run is 05-27 to 05-30. By my calendar that is Wednesday to Saturday, so three weekday working days are affected.

[PROPOSAL] Three severities:
- **Warning** when the date is a holiday.
- **Info** when the date is the last working day before a run of three or more closure days. Example 2 would return nothing for 05-26 today.
- **Info** with a count and names of holidays inside an RO or shipment window.

Limits:
- A holiday is a calendar risk signal, not a delay cause. The text says "may", names the date and holiday, and never says "delayed because". The existing `documentedReasons` in `web/src/ai/dataQuery.ts:108` only reads recorded notes and shows "Reason not recorded" otherwise. Holiday context goes in a separate column and is never merged into reasons.
- OTD and TAT definitions stay calendar-day (docs/07, a2-01). I create no "holiday-adjusted OTD" that excuses lateness. A working-day view would be a separate labelled indicator.
- Nager lists no weekends, half-days or bridge days. Examples are Turkish half-day eves, which I recall from memory (`[REPORTED]`, not in the fixture).
- Supplier summer or plant shutdowns are not covered.
- Weekends differ by country.
- Carrier and customs calendars differ from the public calendar.
- Regional holidays have `nationalHoliday=false` and `subdivisionCodes`, but suppliers only carry `city`. These show as "regional, may apply", at info level.
- For AOG-priority orders, suppliers often run 24/7 desks `[INDUSTRY PRACTICE]`. The wording should be "confirm AOG desk availability", not an alarm.
- The destination country needs a configured home country. It is not modelled today, and I treat that as an open item (decision 7).
- Retrospective "late and holiday in window" statistics are descriptive only, with counts and no causal wording.

---

## 4. Data model changes (v1 to v2)

### Representation [PROPOSAL]
- Keep money as `number` with at most 2 decimals and `round2`. This matches `docs/data-model.md` §1 and the whole domain. Minor-unit integers are safer but touch every validator and screen; see decision 3.
- Put all conversion in one `domain/money.ts`: `amountBase = round2(amountOriginal × fxRate)`.
- Convert the PO total once, not per line. Per-line USD is shown as indicative, and the total is authoritative.
- Store the rate exactly as served, with no rounding and no inversion.
- The v2 currency allowlist is 2-decimal currencies only, for example USD, EUR, GBP, CHF, CAD, SGD and TRY. JPY-type currencies are excluded `[ASSUMPTION]`.
- With `providers=ecb`, only currencies that ECB publishes are available. A missing quote becomes "No reference rate", so a manual path is needed (decision 2).
- Base currency is the constant `BASE_CURRENCY = 'USD'` (FR-X-05 is deferred). It is also written into each snapshot so a later change cannot rewrite history.

### Types
```ts
type CurrencyCode = 'USD'|'EUR'|'GBP'|'CHF'|'CAD'|'SGD'|'TRY';
interface FxSnapshot {            // [WF]: set only by the transition
  baseCurrency: 'USD';
  quoteCurrency: CurrencyCode;
  amountOriginal: number;         // total in quoteCurrency
  amountBase: number;             // round2(amountOriginal*fxRate)
  fxRate: number;                 // USD per 1 quoteCurrency, as served
  fxRateDate: IsoDate;            // the row's date, not the requested date
  fxSource: 'FRANKFURTER_V2_ECB' | 'MANUAL';
  fxRetrievedAt: IsoDateTime;
}
```
This adds amountBase, fxRetrievedAt and MANUAL to Viktor's five fields.

| Entity | Change |
|---|---|
| PurchaseOrder | `currency: CurrencyCode` (was the literal `'USD'`); `fx?: FxSnapshot`, set at commitment. Locked after submit; changing `currency` in DRAFT clears `fx`. |
| PurchaseOrderLine | No change. `unitPrice` is in `po.currency`. |
| RepairOrder | `currency?: CurrencyCode`, covering `estimatedCost`, `quotedCost` and `finalCost`; `quotedFx?` at quote approval; `finalFx?` at final cost. The NTE comparison stays in RO currency. |
| Shipment | `declaredValueCurrency?`; optional `originCountry?` and `destinationCountry?` (ISO-2) for holiday checks. No FX snapshot. |
| SparePart.unitCost | Stays USD (stock valuation). Out of scope. |
| Settings | `homeCountry` for the destination holiday check (open question) |

**Approval point.** The docs describe "PO approved" (docs/11 A10, `PENDING_APPROVAL → APPROVED`). The v1 app has `DRAFT → SUBMITTED → …` (`PO_STATUSES`, `types.ts:27`) and no approval state. The snapshot should therefore be written on the `SUBMITTED` transition (the commitment point). Diego and Sofia must confirm.

Spend KPI:
- Add `poTotalUsd(po)`. For USD it equals `poTotal`. Otherwise it is `fx.amountBase`.
- A non-USD PO without a snapshot is excluded and counted. It is never treated as 1:1.
- `SPEND_DEFINITION` in `kpi.ts:31` (ADR-0004 D3) needs amending.
- `usd()` in `dataQuery.ts:95` rounds to whole USD and appends "USD". It would mislabel foreign amounts and must change.

### Migration in `persistence.ts`
This is a proposal, not implemented:
```ts
export const SCHEMA_VERSION = 2; // types.ts
export const MIGRATIONS = { 1: (s) => ({ ...s,
  purchaseOrders: (s.purchaseOrders as Rec[]).map(p => ({ ...p, currency: 'USD' })),
  repairOrders:   (s.repairOrders   as Rec[]).map(r => ({ ...r, currency: 'USD' })),
  shipments: (s.shipments as Rec[]).map(h => h.declaredValue !== undefined ? { ...h, declaredValueCurrency: 'USD' } : h),
})};
```
Traps I found in the current code:
1. **`KNOWN_KEYS` (`validation.ts:496`)** is a whitelist, and `normalizeRecord` drops unknown keys. Every new field must be added there, together with a validator. Otherwise `fx` silently vanishes on load. I would write a migration test for this.
2. **Version guard.** `loadState` resets to seed if `schemaVersion > SCHEMA_VERSION`, with a backup. Rolling the site back to a v1 build would therefore reset users' data. The A1 site is separate, and a separate origin means separate localStorage (D-12), so A1 is safe.
3. **Activity log.** The approval entry should carry the rate, its date and its source in `summary`.
4. **Rate cache.** It must not live inside `DbState`, because "Reset demo data" would wipe it (section 6).

---

## 5. Browser direct versus Netlify Functions: Viktor's recommendation

**I agree, with conditions.**

- Direct is right for two secret-free GET APIs. There is no credential to protect, a function adds cold start and usage, and it adds nothing to the security boundary. Our requests carry only currency codes, dates and country codes, never PO numbers or amounts.
- CORS is untested by me. Nager's "CORS Enabled" is a provider claim [VERIFIED as a claim]. Frankfurter's is unknown. **Gate [PROPOSAL]:** before merging Phase 6, run a one-off CORS probe from the A2 preview origin or `curl -sI -H "Origin: https://<preview>"`, and record the `Access-Control-Allow-Origin` result. I could not do this because of the proxy.
- Always call `nagerholidays.com` directly, never `date.nager.at`. A cross-origin redirect must pass CORS and CSP on both hops `[INDUSTRY PRACTICE]`, and the redirect target must also be in `connect-src`.
- **CSP.** Add exactly `https://api.frankfurter.dev https://nagerholidays.com` to `connect-src` in `netlify.toml`. That file is on the Agent Console denylist (`.claude/skills/agent-change-pipeline`), so Owen edits it by a human PR.
- **Retry.** 8 s timeout with `AbortController` per attempt. Retry once only on a network error, timeout, 5xx or 429, honouring `Retry-After`, with about 500 ms of jitter. Never retry a 4xx. Worst case is about 16.5 s, so the form must stay usable with a Cancel control. Dedupe concurrent identical requests.
- **Request options.** `credentials:'omit'`, `referrerPolicy:'no-referrer'`, `cache:'no-store'`. Our own cache is the only cache, otherwise `retrievedAt` becomes ambiguous. Cap the response size and require a JSON content type.
- **Strict parse.**
  - Frankfurter: array only. Each row needs a real calendar date, `base` and `quote` matching what was requested, and a finite `rate > 0`. A requested quote that is missing is an error.
  - Nager: array only. The `countryCode` must match the request, the date must be real, `holidayTypes` must be an array of known strings, and `name` is limited to 120 characters with control characters stripped (it later reaches an LLM prompt).
- **Proxy fallback.** Agreed, but it must be an allowlist: fixed host, fixed path, regex-validated parameters, no pass-through of other headers or URLs, to avoid an open proxy or SSRF (Zara to review). It would need no CSP origin because `connect-src 'self'` already exists. It must never be cached by the service worker.

---

## 6. Caching, offline and stale data: Viktor's proposal

| Viktor's proposal | My view |
|---|---|
| One app-level cache keyed by request with `retrievedAt` | **Agree.** One cache, localStorage via the existing wrapper in `data/storage.ts`. Payloads are tiny: a rate is under 1 KB, and a country-year of holidays is about 3 KB `[ASSUMPTION]`. IndexedDB is unnecessary. Use a separate key, not `DbState`. Store the parsed payload, not the raw body. Re-validate on read, since localStorage is tamperable (same stance as the persistence load path, SEC-04/05). Add a size cap with oldest-first eviction. |
| "Authoritative" | **Refine.** The authoritative record for history is the `FxSnapshot` on the PO, RO or quote. The cache is only an optimisation. |
| Historic rates cached indefinitely | **Agree with one guard.** Only treat as immutable when the requested date is before today (UTC) minus 1 day. A request for today or yesterday may return an earlier row's date because publication happens once a day, so use a short TTL. The cache key uses the requested date, and the stored `fxRateDate` is the row's date. |
| Latest rates short TTL | Agree. TTL of 6 h. Show a "stale" badge when the rate date is older than 4 days `[ASSUMPTION]`. |
| Country-year holidays cached indefinitely | **Mostly agree.** Past years are immutable. For the current and next year, use a 30-day TTL plus a manual refresh, because dates can change and religious holiday dates can shift by a day `[REPORTED]`. |
| Service worker network-only for both hosts | **Agree, and I support deviating from the `pwa-offline` skill line and the table row in `docs/research/a2-03-pwa.md`.** Stale-while-revalidate would add a second cache. It would hide `retrievedAt` and could serve a value the app has not labelled. That breaks the labelling rule. Amend the skill via Mateo or Quinn and record it in ADR-0010 and ADR-0011. With vite-plugin-pwa, add an explicit `NetworkOnly` runtimeCaching entry for the two hosts to document intent. |
| Offline: last cached value with date and source, else "Unavailable" | **Agree.** Do not rely on `navigator.onLine`. Try the fetch, then fall back. |
| Store the five fields on approval, never re-convert | **Agree** (my fields are in section 4). |

Two additions:
- Distinguish **indicative** conversions in comparison views, which use the latest rate and are not stored, from **fixed** ones: "Fixed at approval, rate date …". The labels must differ.
- Offline approval of a non-USD PO is allowed only if a cached rate is at most 5 calendar days old. Otherwise it needs a manual rate (`fxSource: 'MANUAL'`, reason, labelled) or is blocked (decision 2).

---

## 7. AI agents and external data

[DECIDED] AI Experts use external data only through deterministic data-queries. The model never computes conversions (skill `external-api-integration`).

[PROPOSAL] New queries in `web/src/ai/dataQuery.ts` (the roadmap already lists `fx_normalised_spend`):
- `fx_normalised_spend`
- `fx_exposure`
- `holiday_context`
- `quote_compare_usd`

Each returns precomputed rows with source, retrieval time, rate and rate date, plus these notes:
- Reference rates are not invoice rates.
- Holidays are calendar context, not documented reasons.
- Unavailable items are listed as "Rate unavailable", never filled in.

Gaps I found in `web/src/ai/numberCheck.ts`:
1. `ignoreBelow = 10` skips numbers of 10 or less, and FX rates are about 0.8 to 1.3, so an invented rate such as 1.12 is never checked.
2. Matching rounds to 2 decimals, so 0.83396 and an invented 0.831 both reduce to 0.83 and pass.
3. Dates parse as small integers.

Fix: an "external figures" mode that matches exact rendered tokens. Rates and dates are compared as strings, and any token next to a currency code or a month is checked at `ignoreBelow = 0`. The same corpus is built from rows plus notes.

Prompts: add guardrail lines to `prompts.ts`. Do not state or estimate an exchange rate or a conversion that is not in the computed data; do not give holiday-based reasons for delays; say "Rate unavailable" when it is missing.

Nager `name` strings are third-party text entering the prompt (LLM01/LLM05). Pass them through `ai/sanitize.ts`, cap their length, and treat them as data.

---

## 8. Costs, authentication and terms

| Item | Finding | Source / tag |
|---|---|---|
| Cost | $0 for both. No account, no key. Nothing to put in `.env`. No credential reaches the browser. | Frankfurter: https://frankfurter.dev/ [VERIFIED]. Nager: https://nagerholidays.com/api [VERIFIED claim] |
| Frankfurter terms, limits, CORS | Not stated on the page read. It is open source and self-hostable. I could not verify live. | [NEEDS VERIFICATION] |
| ECB data reuse | Data origin is the ECB (`providers=ecb`). I did not read ECB's reuse terms this session. The usual rule is to cite the source, which our label does. | https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/ [NEEDS VERIFICATION] |
| Nager terms | "Private or non-profit" is free. Commercial use requires active sponsorship. Must not be used to run a holiday portal. Last updated 2023-09-15. | https://nagerholidays.com/legal/termsofservice [VERIFIED, retrieved 2026-12-12] |
| Application to AeroTrack | A non-commercial educational prototype is within terms. It is not a holiday portal. Commercial use triggers the release gate in the roadmap and the skill. | [DECIDED] |
| Our traffic | Tiny because of caching: a few requests per user per day, plus one per country-year. | [PROPOSAL] |

---

## Implementation recommendations
1. `web/src/integrations/` with `frankfurter.ts`, `nager.ts`, `cache.ts`, `http.ts` (timeout, retry, parse limits) and `types.ts`. Base URLs live in one config constant.
2. `domain/money.ts` for conversion and rounding. A `holidays.ts` service that takes a holiday list, a date and a country and returns warnings. It is pure and has no network access.
3. Schema v2, migration, `KNOWN_KEYS` and validators; `poTotalUsd`; dataQuery `usd()` fix; new queries; `numberCheck` external mode.
4. UI: labels ("Reference rate (ECB via Frankfurter), <date>", "Public holidays: Nager.Date, retrieved <time>"), the stale and offline badges, and the "Unavailable" state.
5. A day-0 CORS probe and a live fixture capture by the owner (decision 11).

## Technical risks
- Unverified Frankfurter CORS, limits and terms (R1). Mitigation: the CORS gate and the allowlist proxy.
- API churn, shown by the Nager host and version move (R2). Mitigation: a pinned config constant, contract tests and a parser that rejects unexpected shapes.
- Silent field loss from `KNOWN_KEYS` (R3), and data reset when the app is rolled back (R4).
- Misleading USD figures from legacy `usd()` or an unconverted non-USD PO (R5).
- Currency coverage and gaps in ECB's set (R6).
- Holiday data read as a delay cause (R7).
- Prompt injection through provider strings (R8).
- Small models inventing rates that `numberCheck` cannot catch (R9).
- Fixture staleness: `frankfurter-docs-sample.json` is not a live capture (R10).

## Testing strategy
| Level | What |
|---|---|
| Unit | `money.ts` (rounding edges, round-trip, currency allowlist); parsers with bad shapes (non-array, NaN or negative rate, wrong currency, missing quote, impossible date, v3-shaped Nager body, oversize); holiday logic (hit, miss, adjacent run, regional, wrong country); cache TTL and immutability rules; retry policy (4xx not retried) |
| Fixtures | The two existing fixtures plus new ones (weekend date, missing currency, error body, v3 shape, DE/2027); provenance recorded in `fixtures/README.md`; CI never touches the network |
| Offline | Cache hit, stale hit with badge, no cache gives "Unavailable"; approval path with stale, manual and blocked rates; Playwright offline reload with both hosts blocked |
| Contract | A manually run, opt-in script (not in CI) that fetches live and diffs shapes against the parsers; also performs the CORS probe from the preview origin |
| Migration | v1 envelope to v2; idempotent; spend equals before and after; unknown keys survive via `KNOWN_KEYS`; version guard |
| KPI and AI | Non-USD spend uses the snapshot; missing snapshot is excluded and counted; `usd()` labels; `numberCheck` catches an invented 0.831 or 1.12 |
| e2e | docs/11 flow plus a EUR PO and a TR holiday warning; axe checks for the new labels; CSP header present and tested |
| Guardrails | No "airworthy" or similar wording; the holiday text never contains "caused" |

---

## Decisions for owner approval

1. **Browser direct for both APIs, with a CORS probe gate and a proxy-by-allowlist fallback for Frankfurter only.**
   - Alternatives: functions for both, or no gate.
   - Consequence: simplest and cheapest. If the probe fails, a small function is added and costs function usage.
2. **FX policy at commitment** (snapshot on `SUBMITTED`): block if no rate, or allow a manual rate (`MANUAL`, with reason, labelled), or accept cached rates up to 5 days old.
   - Recommend: cached rate within 5 days, else manual with reason.
   - Consequence: manual rates weaken auditability but keep AOG work moving.
3. **Money as `number` 2 dp** versus integer minor units. Recommend `number` for now.
   - Consequence: minimal migration. Rounding is centralised in `money.ts` and must be tested.
4. **Currency allowlist** (USD, EUR, GBP, CHF, CAD, SGD, TRY) and a fixed USD base.
   - Alternative: any ECB currency, or a configurable base now.
   - Consequence: less UI and fewer edge cases.
5. **Service worker network-only for both hosts**, amending the `pwa-offline` skill and a2-03 via ADR-0010 and ADR-0011.
   - Alternative: stale-while-revalidate.
   - Consequence: one cache and clear labels. No extra offline help from the service worker.
6. **Cache in localStorage under a separate key.** Rates: 6 h TTL for latest, immutable for dates before yesterday. Holidays: 30 days for current and next year, immutable for past years.
   - Alternative: IndexedDB, or indefinite caching.
   - Consequence: small and simple. Quota is shared with business data, so a cap and eviction are needed.
7. **Holiday scope.** Warn on the supplier country and the shipment destination. Add a `homeCountry` setting and optional shipment country fields. Severity levels as in section 3. Advisory only, never blocking.
   - Consequence: a small model addition. Ask Amara and Sofia to confirm the AOG wording.
8. **Nager terms gate.** Confirm the prototype remains non-commercial. Show source and attribution on every warning. Commercial use needs sponsorship or a replacement source.
9. **Frankfurter pinned to `providers=ecb`**, with ECB reuse terms and Frankfurter limits to be read and recorded before release.
   - Alternative: blended rates.
   - Consequence: one citable source, but a narrower currency set.
10. **AI changes.** New data-queries, `numberCheck` external mode, prompt guardrails and sanitising of provider text.
    - Consequence: touches Arjun's area. Needs his review and Zara's.
11. **Live fixture capture.** The owner either allows `api.frankfurter.dev` and `nagerholidays.com` in a session, or runs the capture and CORS probe from their own machine. I then record provenance. Until then, `frankfurter-docs-sample.json` stays a documentation sample.
12. **KPI wording change.** Amend `SPEND_DEFINITION` (ADR-0004 D3) to "USD-normalised by the rate stored at commitment; POs without a rate are excluded and counted".

## Open questions (for the Orchestrator to route)
- Diego, Sofia: is `SUBMITTED` the correct commit point, or is an approval state coming? Are line or price edits allowed after submit (snapshot invalidation)?
- Ingrid: confirm the variance, BER-ratio and scorecard handling across currencies.
- Mateo, Viktor: amend the `pwa-offline` skill and a2-03 for network-only external hosts.
- Owen: edit `netlify.toml` CSP by a human PR; the file is on the pipeline denylist.
- Zara: SSRF review of the fallback proxy; prompt-injection review of provider strings.
- Harald: wording for holiday warnings and the customs-value caveat.
- Amara: holiday scope for shipments (origin, destination, transit hubs).
- Pip: file this answer if wanted. I produced no new documents.
