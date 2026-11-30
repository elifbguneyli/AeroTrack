# 07 — Operational KPIs: Supplier Performance, Repair TAT, Procurement Cost, Delivery

> Formulas are proposed definitions for AeroTrack `[ASSUMPTION]` aligned with common industry usage
> `[INDUSTRY PRACTICE]`. Companies define these differently (especially TAT clock start/stop), so every KPI in
> AeroTrack must state its definition in the UI tooltip.

## 1. Repair & MRO KPIs

| KPI | Formula | Notes |
|---|---|---|
| **Shop TAT** (repair turnaround) | `release_date − received_at_shop_date` (calendar days) | The usual contractual TAT; some contracts exclude quote-approval waiting time |
| **Shop TAT excl. customer delay** | `Shop TAT − (quote_approved_at − quote_sent_at)` | Fairer supplier metric |
| **Total (door-to-door) TAT** | `received_back_in_stock_date − removal_date` | What the operations team actually feels |
| **Logistics TAT** | `(shop_received − shipped_out) + (received_back − shipped_back)` | Exposes transit + customs |
| **Internal handling time** | `shipped_out − removal_date` and `in_stock − received_back` | Exposes internal bottlenecks |
| **% within contracted TAT** | `count(RO where Shop TAT ≤ contract_TAT) / count(RO closed)` | Supplier scorecard input |
| **Quote response time** | `quote_sent_at − received_at_shop` | T&E speed |
| **Quote approval time** | `quote_approved_at − quote_sent_at` | Customer-side bottleneck |
| **Average repair cost per P/N** | `Σ repair invoice / count(RO)` per P/N | Trend vs new price |
| **Repair cost ratio** | `repair_cost / new_unit_price` | Feeds BER decision |
| **BER rate** | `count(BER) / count(RO evaluated)` | |
| **NFF rate** | `count(NFF) / count(RO evaluated)` | High NFF → line troubleshooting issue |
| **Warranty recovery** | `Σ warranty credits` and `count(warranty RO)/count(repeat removals in warranty)` | |
| **O&A frequency** | `count(RO with O&A) / count(RO)` | |
| **Repairs in work (WIP) aging** | Count of open ROs bucketed by age (0–15, 16–30, 31–60, 60+ days) | Dashboard essential |

## 2. Procurement KPIs

| KPI | Formula |
|---|---|
| **PO cycle time** | `PO_sent_at − PR_created_at` |
| **RFQ response time** (per supplier) | `quote_received_at − rfq_sent_at` |
| **RFQ hit rate** | `count(RFQ lines with ≥1 compliant quote) / count(RFQ lines)` |
| **Procurement spend** | `Σ PO line value (base currency)` by period/supplier/ATA/P/N |
| **Price variance** | `(actual_unit_price − reference_price) / reference_price` (reference = last price, catalogue, or average) |
| **Cost avoidance / savings** | `Σ (highest_compliant_quote − awarded_quote) × qty` `[ASSUMPTION — simplistic]` |
| **Invoice match rate** | `count(invoices matched first time) / count(invoices)` |
| **Maverick (off-contract / unapproved-supplier) spend %** | `spend with non-approved or overridden suppliers / total spend` |
| **Post-facto PO rate** | `count(PO created after commitment/receipt) / count(PO)` |

## 3. Delivery & logistics KPIs

| KPI | Formula |
|---|---|
| **On-Time Delivery (OTD)** | `count(lines delivered ≤ promised_date [+ tolerance]) / count(lines delivered)` — tolerance `[ASSUMPTION: 0 days for AOG, 2 days routine]` |
| **On-Time In-Full (OTIF)** | OTD AND quantity = ordered |
| **Average days late** | `mean(max(0, actual − promised))` |
| **Lead time actual vs quoted** | `actual_delivery − PO_date` vs `quoted_lead_time` |
| **Customs clearance time** | `customs_released_at − arrived_at_customs` |
| **Shipment exception rate** | `count(shipments with exception: damage, hold, misroute) / count(shipments)` |

## 4. AOG KPIs

| KPI | Formula |
|---|---|
| **AOG response time** | `first_compliant_quote_at − aog_raised_at` |
| **AOG resolution time** | `part_received_at_station − aog_raised_at` |
| **AOG events by cause** | Count by root cause (no stock, repair TAT, logistics, documentation) |
| **AOG cost premium** | `AOG price − routine reference price` + expedited freight |

## 5. Quality & documentation KPIs

| KPI | Formula |
|---|---|
| **Receiving rejection rate** | `count(receipts quarantined/rejected) / count(receipts)` |
| **Documentation error rate** | `count(receipts with doc discrepancy: P/N/S/N mismatch, missing cert, wrong block) / count(receipts)` |
| **Documents-complete rate (inventory)** | `count(serviceable units with release doc attached) / count(serviceable units)` |
| **Suspect-part events** | Count of units placed in "Quarantine – Suspect" |

## 6. Inventory KPIs

| KPI | Formula |
|---|---|
| **Fill rate / service level** | `count(demands satisfied from stock immediately) / count(demands)` |
| **Inventory turns** | `annual consumption value / average inventory value` |
| **Stock value by condition** | Σ value grouped by serviceable / unserviceable / quarantine |
| **Unserviceable backlog** | Count & value of repairable units not yet on an RO (aging) |
| **Shelf-life write-offs** | Value of expired stock scrapped |

## 7. Supplier scorecard (composite)

See file 05 §6. Normalisation proposal `[ASSUMPTION]`:
- OTD% → points = OTD% × 100
- Quality → `100 − 1000 × rejection_rate` (floored at 0)
- TAT → `% within contracted TAT × 100`
- Cost → `100 − 200 × |mean quote-to-invoice variance|`
- Responsiveness → 100 if median RFQ response ≤ 4 h (AOG) / 24 h (routine), linear decay to 0 at 5×

## 8. Industry benchmarks (context only)

| Benchmark | Value | Evidence |
|---|---|---|
| Engine shop visit TAT for some new-gen engines | up to ~300 days | `[REPORTED — IATA]` |
| Supply-chain cost to airlines in 2025 | > USD 11 bn (incl. ~USD 1.4 bn surplus inventory holding, ~USD 2.6 bn extra engine leasing) | `[REPORTED — IATA via trade press]` |
| 2025 engine maintenance demand | ~USD 59.5 bn | `[REPORTED — Aviation Week]` |

Benchmarks should **not** be hard-coded as targets; targets are configurable per tenant.

## 9. Required timestamps (data requirements derived from KPIs)

To compute the KPIs above, AeroTrack must capture these events with timestamps and actor:
`PR created, PR approved, RFQ sent (per supplier), quote received, PO approved, PO sent, PO acknowledged (promised
date), shipped, arrived at customs, customs released, delivered, receiving inspection completed (pass/fail), invoice
received, invoice matched; unit removed, RO created, shipped to shop, received at shop, quote sent, quote approved,
repair completed/released, shipped back, received back, back in stock; AOG raised, AOG resolved.`

## Sources

- IATA single-aisle engine MRO paper — https://www.iata.org/contentassets/85b59d951fc04c1c83fa2aab47824300/single-aisle-aircraft-engines-mro.pdf
- Trade press on IATA supply-chain costs — https://www.ttnworldwide.com/ArticleTA/329216/supply-chain-challenges-could-cost-airlines-over-$11bn-in-2025_colon-iata
- Aviation Week 2025 MRO Market Summary — https://aviationweek.com/sites/default/files/2024-11/2025%20Commercial%20Fleet%20and%20MRO%20Market%20Summary%20Report.pdf
- ATA Spec 2000 (performance reporting chapters) — https://ataebiz.org/spec-2000/
