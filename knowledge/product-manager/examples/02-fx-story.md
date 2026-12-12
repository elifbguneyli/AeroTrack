# Worked example 2 (Priya): user story with acceptance criteria (D-2, Frankfurter)

**Story A2-FR-06.1** — As an AOG buyer comparing quotes in EUR, GBP and USD, I want each quote shown in USD with the
reference rate and its date, so that I can pick the cheapest compliant offer quickly.

```gherkin
Scenario: Quote in EUR is normalised with a dated reference rate
  Given a quote of 4,200 EUR and a cached ECB reference rate EUR/USD 1.0822 dated 2026-12-12
  When I open the quote comparison
  Then the quote shows "4,545.24 USD" and "Reference rate (ECB via Frankfurter), 2026-12-12"
Scenario: Rates unavailable offline
  Given no cached rate and no connection
  Then the USD column shows "Rate unavailable" and no value is invented
```
Value: removes manual spreadsheet conversion during AOG events (docs/01 quote normalisation).
