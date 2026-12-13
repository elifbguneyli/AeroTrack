# ADR-0011: External data (Frankfurter, Nager.Date) and multi-currency transactions

Status: Proposed
Date: 2026-12-13   Deciders: owner (OD-3, OD-4, OD-5, OD-6 approved 2026-12-13; D-2); Viktor (Software Architect,
author), from Ines's interview. Reviewers (R1): Ines; schema detail in WP2.0 by Tomasz with Sofia, Kenji and Amara.
Supersedes in part: [ADR-0004](ADR-0004-v1-wave1-conflict-resolutions.md) **D3** (procurement spend definition), see D8.
Related: [ADR-0010](ADR-0010-pwa-caching-update-and-kill-switch.md), [ADR-0013](ADR-0013-local-data-safety-schema-evolution.md),
[overview](../architecture/overview.md).

Evidence tags as in `docs/README.md`; `[DECIDED OD-n]` = owner brief 2026-12-13. Interview sources:
`docs/interviews/2026-12-12-api-integration-engineer.md` (Ines §1–§8), `…-security-reviewer.md` (Zara §7, A2-S-12,
A2-S-14). Research: [a2-01](../research/a2-01-external-data-apis.md).

## Context
R2 requires a free external data API with real operational value. D-2 chose Frankfurter (reference exchange rates) and
Nager.Date (public holidays). Today every PO is `currency: 'USD'` (`web/src/domain/types.ts`), `procurementSpend`
sums `poTotal` blindly (`web/src/lib/kpi.ts`), and suppliers sit in DE, FR, GB, NL, SG, TR and US. Requirements that
apply: FR-RFQ-03 (normalised to base currency), FR-X-05 (base currency, deferred), NFR-03 (decimal + ISO 4217
currency, FX snapshot on conversion), BR-01/BR-06 (USD approval thresholds), docs/07 spend KPIs.

Owner decisions `[DECIDED]`:
- **OD-3** browser-direct calls, subject to live API and CORS verification; restricted proxy only if necessary.
- **OD-4** one validated application-level cache; not in the service worker.
- **OD-5** multi-currency procurement and repair; FX snapshots stored with committed transactions; a missing rate is
  **never** silently 1:1.
- **OD-6** public holidays are potential operational risks, never confirmed delay reasons.

## Options considered
1. **Browser-direct with a CORS probe gate and an allowlisted proxy contingency; one validated `localStorage` app
   cache; FX snapshot at the commitment point; USD base; holidays advisory.**
2. Netlify Function proxy for both APIs from the start.
3. Service-worker stale-while-revalidate as the cache (rejected by OD-4).
4. Re-convert history with today's rate on display (rejected by NFR-03 and OD-5).

## Decision
**Option 1.**

### D1. Access path (OD-3, A2-S-14)
- The browser calls `https://api.frankfurter.dev/v2/rates` and `https://nagerholidays.com/api/v4/Holidays/{CC}/{YYYY}`
  directly. Never `date.nager.at` (a cross-origin redirect would need CORS and CSP on both hops).
- CSP `connect-src` gains exactly `https://api.frankfurter.dev` and `https://nagerholidays.com` (Owen, WP2.5).
- **Gate (R1 change 3):** Nager states "CORS Enabled" `[VERIFIED]` (provider claim). Frankfurter CORS is
  `[NEEDS VERIFICATION]`. The deciding probe runs **in a browser** (not `curl`), from the A2 preview origin, using the
  production client's exact fetch options (D1 below) and **no custom request headers**, for both hosts. It records
  the `Access-Control-Allow-Origin` value and whether a preflight occurred. **Pass** = both hosts return a readable
  response with `Access-Control-Allow-Origin` equal to `*` or the requesting origin, and no preflight is needed. The
  result is recorded in `docs/research/a2-01` (Ines); merging the Phase 2 UI that depends on live data is blocked
  until it is recorded. `scripts/probe-external-apis.mjs` (opt-in, never in CI) remains a shape/contract helper and
  does not decide CORS. Owner runs the browser probe at P-C (or earlier).
- **Contingency WP2.6, only if the probe fails:** `fx-proxy` function with a fixed upstream host and path, only
  `base`, `quotes` and `date` accepted and regex-validated, GET only, `redirect: 'error'`, response size cap, no client
  headers forwarded, never cached by the SW (Zara §7). It needs no new CSP origin.
- Requests carry only currency codes, dates and country codes; never PO numbers, amounts or user data. Options:
  `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, `cache: 'no-store'`; 8 s timeout per attempt; one retry
  only on network error, timeout, 5xx or 429 (honouring `Retry-After`), never on 4xx; concurrent identical requests
  deduplicated; JSON content type and response size required. Base URLs are one config constant in
  `web/src/integrations/config.ts` (WP2.1).

### D2. Strict parsing (Ines §5, Zara §7)
- Frankfurter: array only, capped length, no duplicates; each row a real calendar date not after today+1, `base` and
  `quote` equal to the request and matching `^[A-Z]{3}$`, finite `rate` inside a sanity band (1e-6 to 1e6); a
  requested quote that is missing is an error. Request `base=<quoteCurrency>&quotes=USD&providers=ecb`, so the served
  rate is USD per 1 unit and is **stored as served, never inverted or rounded**.
- Nager: array only, capped; `countryCode` equals the request (`^[A-Z]{2}$`); real dates; `holidayTypes` known strings
  (unknown types ignored, not trusted); `name` ≤ 120 characters with control, zero-width and bidi characters
  stripped, rendered only as React text. A v3-shaped body is rejected, not coerced.

### D3. One application-level cache (OD-4)
- A single validated cache in `localStorage` under its **own key** (name fixed in WP2.1), separate from `aerotrack:db`,
  so "Reset demo data" and data import/export do not touch it and it never enters `DbState`.
- Stores parsed payloads, not raw bodies, with `fetchedAt`; **re-validated on read** (storage is tamperable, like
  SEC-04/05); size cap with oldest-first eviction; any entry failing validation is dropped.
- Keys and TTLs (Ines §6) `[ASSUMPTION]` values, final in WP2.1:

| Entry | Key | Freshness |
|---|---|---|
| Rate for a date before today − 1 (UTC) | (base, quotes, requested date) | Immutable |
| Latest / today / yesterday | (base, quotes, "latest" or date) | 6 h TTL; "stale" badge when the row's rate date is older than 4 days |
| Holidays, past year | (country, year) | Immutable |
| Holidays, current and next year | (country, year) | 30-day TTL plus manual refresh |

- The service worker registers **no route** for these hosts (ADR-0010 D1). The cache is an optimisation; the
  authoritative record for history is the `FxSnapshot` on the transaction (D4).
- Offline or failure: show the last validated cached value with its date and source; otherwise "Unavailable". Never
  fabricate a value. Do not rely on `navigator.onLine`; try, then fall back.

### D4. Multi-currency model and FX snapshot (OD-5)
- **Base currency:** constant `BASE_CURRENCY = 'USD'` (FR-X-05 configurable base stays deferred). It is written into
  every snapshot so a later change cannot rewrite history.
- **Currency allowlist (v2):** two-decimal currencies published by the ECB reference set: USD, EUR, GBP, CHF, CAD,
  SGD, TRY (Ines decision 4). ECB coverage of each code is `[NEEDS VERIFICATION]` at the P-C probe; a code without a
  reference rate follows the missing-rate policy (D5). Zero-decimal currencies are out of scope `[ASSUMPTION]`.
- **Money representation:** `number` with at most 2 decimals and `round2`, as in `docs/data-model.md` §1; all
  conversion and rounding in one pure module `web/src/domain/money.ts`: `amountBase = round2(amountOriginal × fxRate)`.
  The PO total is converted once; per-line USD is labelled indicative.
- **Snapshot fields** (Ines §4; `quoteCurrency` excludes USD because USD needs no snapshot):

```ts
interface FxSnapshot {
  baseCurrency: 'USD';
  quoteCurrency: Exclude<CurrencyCode, 'USD'>;
  amountOriginal: number;      // total in quoteCurrency
  amountBase: number;          // round2(amountOriginal * fxRate)
  fxRate: number;              // USD per 1 quoteCurrency, as served
  fxRateDate: IsoDate;         // the row's date, not the requested date
  fxSource: 'FRANKFURTER_V2_ECB' | 'MANUAL';
  fxRetrievedAt: IsoDateTime;
  manualReason?: string;       // required when fxSource = 'MANUAL'
}
```
- **`MANUAL` semantics (R1 change 1):** `fxRateDate` is the entry date (UTC) and `fxRetrievedAt` the entry time;
  `manualReason` is required, trimmed, at most 200 characters, with control, zero-width and bidi characters stripped
  (same sanitiser as Nager names); the manual rate passes the same finite, > 0, sanity-band check as served rates.
- **Where snapshots live** (shape detail in WP2.0): PO `fx` at the commitment point; RO `quotedFx` at quote approval
  and `finalFx` at final cost, with the NTE comparison kept in the RO's own currency; shipments get
  `declaredValueCurrency` only, no snapshot (customs valuation is not determined by the system,
  `[NEEDS PROFESSIONAL VERIFICATION]`). `SparePart.unitCost` stays USD.
- **USD transactions** need no rate: USD→USD is the identity of the base currency, not an assumed rate.
- Snapshots are written only by workflow transitions (owned fields, like `currency` today in `store.ts`), are
  immutable afterwards, and history is **never** re-converted.
- Labels differ: "Indicative, reference rate (ECB via Frankfurter), <date>" for comparison views (latest rate, not
  stored) versus "Fixed at commitment, rate date <date>" for snapshots.

### D5. Rate policy at the commitment point (OD-5)
```mermaid
flowchart TD
  A[Commitment transition of a non-USD transaction] --> B{Validated rate for the currency<br/>with rate date ≤ 5 calendar days old?<br/>live or app cache}
  B -- yes --> S[Write FxSnapshot, source FRANKFURTER_V2_ECB]
  B -- no --> C{User enters a manual rate<br/>with a reason?}
  C -- yes --> M[Write FxSnapshot, source MANUAL,<br/>reason stored, labelled Manual rate]
  C -- no --> X[Transition blocked:<br/>No reference rate available]
```
- **Rate age (R1 change 6), one rule for the guard and the UI:** age = whole calendar days from `fxRateDate` to today
  (UTC). At commitment a live fetch is preferred; if it fails, a cached entry is usable **even after its 6 h TTL**,
  provided its age is ≤ 5 days. The UI shows the "stale" badge from age > 4 days (D3), so a 5-day-old rate is
  allowed and badged at the same time; age ≥ 6 days requires a manual rate or blocks.
- **Manual-rate control (R1 change 2):** a manual rate lets the requester choose the USD amount compared with BR-01/
  BR-06 thresholds. Therefore: (a) a deviation guard compares the manual rate with the last validated cached rate for
  that currency (if any) and shows a warning above a configurable percentage (default 5 % `[ASSUMPTION]`) to the user
  and in the approval view; (b) every manual-rate transaction is flagged "Manual rate" in the approval view, the
  record and the activity log, and is counted in KPI notes. Who may enter one: in the local app any user of the
  business screens (business data and roles stay local, D-3, SEC-20), so the control is visibility, not authorisation.
  Residual risk `[ASSUMPTION]`: threshold gaming by a manual rate is detectable, not prevented; routed to Zara for the
  register (RR-3 covers local editability).
- Never a silent 1:1, never a default rate, never a model-computed rate.
- **Commitment-point constraint** (the answer is WP2.0's, Tomasz with Sofia's review): the snapshot must be written at
  the first transition after which the transaction counts as committed spend, and no later than any check that
  compares the amount with a USD threshold (BR-01, BR-06). After that point, currency and amounts that feed the
  snapshot cannot change without an explicit, audited re-snapshot path defined in WP2.0. Today v1 has
  `DRAFT → SUBMITTED` and no approval state (`PO_STATUSES`); whether the point is `SUBMITTED` or a new approval state
  is **not** decided here.
- The activity-log entry for that transition carries rate, rate date and source in its summary.

### D6. Holidays are advisory (OD-6)
- Countries: supplier `country` for PO promised dates and RO expected completion; shipment destination (and origin
  for ship date) through optional ISO-2 fields; a `homeCountry` setting for the receiving side (WP2.0).
- Only `holidayTypes` containing `Public` produce warnings; `nationalHoliday = false` rows show as "regional, may
  apply" at info level. Severities (Ines §3): warning when the date is a public holiday; info for the last working day
  before a run of three or more closure days; info with count and names inside an RO or shipment window.
- Wording says "may", names the date and holiday, and never says "delayed because" or "caused". Holiday context is a
  **separate** column and is never merged into recorded delay reasons (`documentedReasons` in `ai/dataQuery.ts`).
  AOG-priority wording: "confirm AOG desk availability". Never blocking.
- OTD and TAT stay calendar-day (docs/07); no "holiday-adjusted OTD". A working-day view, if ever added, is a separate
  labelled indicator. Harald reviews the wording (WP6.3).
- **Terms gate:** Nager is free for private or non-profit use; commercial use needs sponsorship `[VERIFIED]`
  (https://nagerholidays.com/legal/termsofservice, retrieved 2026-12-12). Every warning shows "Public holidays:
  Nager.Date, retrieved <time>". Any commercial use re-opens this decision (release-gate item).

### D7. AI use of external data
- The model never computes or states a rate; AI Experts see external values only through deterministic data-queries
  (`fx_normalised_spend`, `fx_exposure`, `holiday_context`, `quote_compare_usd`; WP2.3, Arjun). Missing values appear
  as "Rate unavailable".
- `numberCheck` gains an exact-match mode for external figures and dates (A2-S-12: catches invented 0.831 or 1.12).
- Provider strings (holiday names) are sanitised, length-capped and quoted as data (LLM01). External data is never
  placed in code-proposal prompts (ADR-0012).
- **Prompt guardrails (R1 change 4)** in `web/src/ai/prompts.ts` (WP2.3): "Do not state or estimate any exchange rate
  or currency conversion that is not in the computed data." "Do not give public holidays as reasons for delays." "If a
  rate is missing, say: Rate unavailable." They are restated after any quoted external data.

### D8. KPI change (supersedes ADR-0004 D3 in part)
ADR-0004 D3 keeps its **status set** (SUBMITTED, ACKNOWLEDGED, SHIPPED, RECEIVED, CLOSED). Its **value** changes from
`sum(poTotal)` to `sum(poTotalUsd)`: USD POs contribute `poTotal`; non-USD POs contribute `fx.amountBase`; a non-USD PO
without a snapshot is **excluded and counted** ("n POs without a stored rate are not included"), never treated as
1:1. `SPEND_DEFINITION` in `web/src/lib/kpi.ts` is updated in WP2.2. Variance and scorecard maths are computed in the
original currency first (Ingrid to confirm). `usd()` in `ai/dataQuery.ts` is fixed in WP2.3.

## Rationale
- Two secret-free GET APIs gain nothing from a proxy: no credential to protect, and a function adds cold starts and
  usage. The probe gate plus a narrowly specified contingency keeps the decision reversible without inventing
  architecture now.
- One validated cache gives one "retrieved at" truth and testable labels; the snapshot, not the cache, carries
  auditability (NFR-03).
- The rate policy keeps AOG work moving (cached ≤ 5 days, else manual with reason) while making every non-reference
  value visible and attributable.

## Consequences
- Positive: auditable USD spend and approvals for foreign-currency POs; deterministic offline behaviour; holiday
  signals that cannot be misread as causes.
- Negative: manual rates weaken comparability (labelled and counted); ECB coverage limits the currency list;
  `localStorage` quota is shared with business data (cap + eviction).
- Data model (R1 change 5): schema v2 with a forward-only `MIGRATIONS[1]`; the `currency !== 'USD'` rule replaced
  by the allowlist. **`KNOWN_KEYS` trap:** `normalizeRecord` keeps only `KNOWN_KEYS`, so `fx`, `quotedFx`, `finalFx`,
  `declaredValueCurrency`, `originCountry`, `destinationCountry` and the `homeCountry` setting must be added with
  validators, including nested `FxSnapshot` validation where unknown nested keys are **rejected**, not silently kept.
  Acceptance tests (WP2.2): a v2 state with snapshots survives save, load and migration unchanged; the v1→v2
  migration is idempotent; total spend is unchanged by the migration. The schema bump **must not ship before** the
  ADR-0013 guard is deployed (and is released per ADR-0010 D3 ordering).
- Follow-up: WP2.0 (schema v2, commitment point), WP2.1 (integrations), WP2.2 (domain, migration, KPI), WP2.3 (AI
  queries), WP2.4 (labels), WP2.5 (CSP), WP2.6 (contingency).

## Compliance/security notes
- R1 review: `docs/reviews/a2/WP1.2-ADR-0011-api-integration-engineer.md` (changes 1–6 applied in D1, D4, D5, D7 and
  Consequences). Threat coverage (`docs/security/threat-model.md` §7.5.7–7.5.8): TA-EXT-01 (D2), TA-EXT-02 (D5),
  TA-EXT-03 (D1 contingency), TA-EXT-04 (D1 request options), TA-EXT-05 (D6), TA-AI-04 (D7), TA-LD-05 (RR-3).
- Reference rates are not invoice, dealable or customs-valuation rates; the label says so.
- Holiday output is advisory wording reviewed by Harald; no causal statements.
- No keys or credentials exist for either API; nothing for `.env`.
- `[NEEDS VERIFICATION]` kept: Frankfurter CORS, limits and terms; ECB reuse terms and currency coverage; Nager v4
  country list endpoint (not needed).
