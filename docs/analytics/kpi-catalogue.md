# AeroTrack v1 KPI catalogue (implemented)

Owner: Ingrid. Code: `web/src/lib/kpi.ts` (pure functions, `today` passed in; tests in `kpi.test.ts`). All values are "calculated from app data" (synthetic). Educational prototype. Decisions: ADR-0004 D3, D5, D6, D10, D11; review F9. Definition strings are exported as `*_DEFINITION` and shown in tile tooltips.

| KPI | Definition and formula | Source fields | Seed value (today 2026-11-30) |
|---|---|---|---|
| Total POs | count(PO), all statuses; sub-line excludes Cancelled | `purchaseOrders.status` | 29 (28 excl. cancelled) |
| Open ROs | count(RO with status SENT_TO_VENDOR..COMPLETED); excludes DRAFT (not yet sent) and RETURNED/terminal (`isRoOpen` minus DRAFT, Kenji R13) | `repairOrders.status` | 9 |
| Overdue deliveries (D10) | overdue POs (SUBMITTED/ACKNOWLEDGED/SHIPPED, promised < today) + overdue shipments not linked to an overdue PO; breakdown `{pos, shipments}` | `promisedDeliveryDate`, `expectedDeliveryDate`, `purchaseOrderId`, status | 6 (4 POs + 2 shipments) |
| Procurement spend (D3) | sum(`poTotal` = lines + shipping) for SUBMITTED..CLOSED, USD. Monthly series: last 12 months by `orderDate` | `lines`, `shippingCost`, `orderDate`, status | 470,757.12 USD |
| Avg repair TAT (D6, D11) | mean(returnedDate - sentDate), calendar days, RETURNED ROs, 1 decimal; also by item type | `sentDate`, `returnedDate`, `itemType` | 35.4 d (7 ROs); engine 108.0 (1), component 23.3 (6) |
| Supplier OTD | on-time / delivered x 100 (RECEIVED/CLOSED POs); on time = actual <= originalPromisedDate + tolerance (AOG/CRITICAL 0 d, ROUTINE 2 d); overall pooled + per supplier. Open late POs not counted (review F8 not adopted in domain rules) | `actualDeliveryDate`, `originalPromisedDate`, `priority` | 85% (11 of 13) |
| RO status distribution | count per RO status (lifecycle order, zeros omitted) | `repairOrders.status` | chart |
| Supplier performance (D5, F9) | OTD score = OTD %; TAT score = min(100, contracted / avg shop TAT excl. customer delay x 100); quality score = (rating-1)/4 x 100. Score = weighted mean of available components, weights OTD 40 / TAT 30 / Quality 30 re-normalised. Grade A >= 90, B >= 75, C >= 60, else D. "Insufficient data" if completed orders < 3 or components < 2 | supplier `contractedTatDays`, `qualityRating`, RO dates, PO dates | see below |

Worked examples
- docs/11 RO-26-0127 (seed): shop TAT = 2026-04-01 - 2026-03-09 = 23 d; customer delay = 03-18 - 03-13 = 5 d; excl. delay 18 d; total = 04-07 - 03-02 = 36 d; sent to returned = 33 d (feeds Avg repair TAT). Asserted in `kpi.test.ts` (D11 calendar-day values).
- Score re-normalisation: OTD 80%, rating 5, no repairs: (80x40 + 100x30)/70 = 88.6, grade B (tested).
- All components: OTD 100, TAT 20/25 = 80, quality 3 = 50: (4000 + 2400 + 1500)/100 = 79 (tested).

Seed supplier scores (OTD %, completed orders, avg shop TAT vs contract, score, grade): Mainline Aero Parts 100, 4, n/a, 100.0, A; Atlantic Rotables 50, 4, n/a, 60.7, C; QuickParts Trading 100, 2, insufficient data; Bayou Fluid Power 3 orders, 15.3 d vs 21 d, 87.5, B; Kestrel Turbine 1 order, insufficient; Anatolia Avionics 3, 10.5 d vs 14 d, 100.0, A; Lumen Aerostructures 100, 3, 89.3, B; four suppliers with no orders: insufficient data.

Notes: grades are a commercial indicator, never a qualification or approval statement; quality is a manual buyer rating. Targets are not hard-coded (OTD chart accepts an optional `target`; none configured). Drill-down links: /procurement, /procurement?filter=overdue, /repairs, /suppliers, /alerts (query filter needs support in Nina's pages).
