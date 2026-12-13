# Review R1: ADR-0011 External data and multi-currency (Ines, API Integration Engineer)

Reviewed: `docs/decisions/ADR-0011-external-data-and-multi-currency.md` and `docs/architecture/overview.md` §6.2 (plus §2/§3 rows
that mention external data), against my interview (Ines §1-§8) and OD-3..OD-6. Date: 2026-12-13. No live API access this session
(proxy blocked), so nothing below is newly live-verified; provider claims stay as tagged in the ADR.

## Verdict: ACCEPT WITH REQUIRED CHANGES

The ADR carries my interview faithfully. The items below are gaps that would produce ambiguous or unsafe implementations in
WP2.1/WP2.2, not disagreements.

## Conformance check

| Topic | Interview / OD | ADR-0011 | Result |
|---|---|---|---|
| Endpoints | `api.frankfurter.dev/v2/rates`, `nagerholidays.com/api/v4/Holidays/{CC}/{YYYY}`, never `date.nager.at` | D1 | Match |
| Our Frankfurter call | `base=<quote>&quotes=USD&providers=ecb`, stored as served | D2 | Match |
| Browser-direct, CORS gate, proxy contingency (OD-3) | Probe gate, allowlist proxy, no new CSP origin | D1, WP2.6 | Match (see R3) |
| Request options, retry, timeout, dedupe | 8 s, 1 retry on network/timeout/5xx/429, never 4xx | D1 | Match |
| Strict parsing, v3 shape rejected | Interview §5 | D2 | Match |
| One validated cache, own key, not in SW (OD-4) | §6 | D3 | Match |
| TTLs | 6 h latest, immutable < today-1, 30 d holidays | D3 table | Match |
| FxSnapshot fields | 8 fields + `manualReason` | D4 | Match, MANUAL semantics incomplete (R1) |
| Allowlist | USD, EUR, GBP, CHF, CAD, SGD, TRY | D4 | Match |
| Rate policy (OD-5) | <= 5 days, else manual with reason, else blocked, never 1:1 | D5, D8 | Match (see R2, R6) |
| Holidays advisory (OD-6) | Public only, "may" wording, separate column, no holiday-adjusted OTD | D6 | Match |
| Nager terms | Non-commercial gate, source on every warning | D6 | Match |
| AI rules | 4 data-queries, numberCheck exact mode, sanitised names | D7 | Partial (R4) |
| KNOWN_KEYS trap, version guard | Interview §4 | Consequences | Partial (R5) |
| Overview §6.2 flow | Cache, strict parse, 1 retry, no-store, never 1:1 | Match | |

## Required changes

1. **D4, `FxSnapshot` (MANUAL semantics).** Specify for `fxSource = 'MANUAL'`: what `fxRateDate` holds (proposal: the entry date, UTC),
   that `fxRetrievedAt` is the entry time, that `manualReason` is required, trimmed, length-capped (e.g. 200) and control/bidi-stripped
   like Nager names, and that the manual rate passes the same finite, > 0, sanity-band check as served rates. Also state that
   `quoteCurrency` in a snapshot excludes `'USD'` (type `Exclude<CurrencyCode,'USD'>`), since USD needs no snapshot.
2. **D5, manual-rate abuse.** A manual rate lets the requester choose the USD amount that is compared with BR-01/BR-06 thresholds. Add
   either (a) a deviation guard against the last cached rate for that currency (warn above a configured percentage, shown to the
   approver) or (b) an explicit statement that manual-rate transactions are flagged in the approval view and the activity log,
   with the residual risk marked `[ASSUMPTION]` and routed to Zara. Also state who may enter a manual rate (role).
3. **D1, CORS gate.** Define the probe so it can actually decide: it must run in a browser (not `curl`) from the A2 preview origin using
   the production client's exact fetch options, and record `Access-Control-Allow-Origin` and whether a preflight occurred for both hosts.
   State the pass criterion and that Phase 6 merge is blocked until the result is recorded in `docs/research/a2-01`. The client must send
   no custom request headers.
4. **D7, prompts.** Add the `prompts.ts` guardrail lines from my interview §7: never state or estimate a rate or conversion not in the
   computed data; no holiday-based delay reasons; say "Rate unavailable" when missing. D7 covers data-queries and numberCheck but not
   the prompt layer, which is where small models drift.
5. **Consequences (schema v2) / D4, KNOWN_KEYS.** Name the trap explicitly: add `fx`, `quotedFx`, `finalFx`, `declaredValueCurrency`,
   `originCountry`, `destinationCountry` and `homeCountry` to `KNOWN_KEYS` with validators, including nested `FxSnapshot` validation
   (unknown nested keys rejected, not silently kept). Add the acceptance test: a v2 state with snapshots survives save, load and
   migration unchanged, and the v1 to v2 migration is idempotent with spend unchanged.
6. **D3/D5, rate-age rule.** Make D5 deterministic: "rate age" = whole calendar days from `fxRateDate` to today (UTC); an entry whose
   6 h TTL has expired is still usable at commitment if the age is <= 5 (live fetch preferred, cache fallback), and a rate aged
   5 days is allowed even though D3 shows the "stale" badge from > 4 days. State both in one place so UI wording and the
   transition guard agree.

## Suggestions (not blocking)

- D2: the 1e-6 to 1e6 sanity band is deliberately loose; add a per-currency plausibility band in config for the seven allowlisted codes
  (an invented rate is the realistic failure, A2-S-12).
- D1: use `redirect: 'error'` in the client too, so a host move like the Nager one fails visibly rather than via a cross-origin hop.
- D3: do not cache error or empty responses; normalise the cache key (sorted `quotes`, include `providers`); the holiday client must
  fetch the adjacent year when a checked date or window crosses 31 December.
- D4: label cross rates honestly: for TRY, GBP, SGD the rate is derived by Frankfurter from ECB EUR rates, so the label "ECB via
  Frankfurter" is right and "ECB published" would not be.
- D4: money rounding. Centralise in `money.ts` and include half-cent edge tests (for example 1.005 style cases), since `number` plus
  `round2` can mis-round.
- D6: define weekend handling for the "last working day before three or more closure days" info rule (default Saturday/Sunday,
  per-country map deferred `[ASSUMPTION]`); weekends differ by country (interview §3).
- Compliance notes: list ECB reuse terms and Frankfurter limits as release-gate items next to the Nager terms, not only as
  `[NEEDS VERIFICATION]`.
- Follow-up: record the `pwa-offline` skill and `docs/research/a2-03-pwa.md` amendment (network-only for both hosts) as a named task
  (Mateo/Quinn), and the owner live-fixture capture (decision 11); `frankfurter-docs-sample.json` stays a documentation sample until then.
- Overview §6.2: add one note line for the CORS gate and the "Unavailable" state, and a pointer that the service worker has no route
  for these hosts, so the diagram matches D1 and D3.

## Open questions (for Maya to route)

- Sofia, Diego (WP2.0): commitment point (`SUBMITTED` or a new approval state) and edits after commitment: still open in D5, correctly.
- Zara: R2 (manual-rate threshold gaming) and the proxy allowlist if WP2.6 triggers.
- Owner: run the P-C browser probe (R3) and the live fixture capture.
