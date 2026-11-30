# 11 — End-to-End Workflow Example (Synthetic): AOG Purchase + Component Repair

> **All companies, people, part numbers, serial numbers, registrations, document numbers and prices below are
> fictional and synthetic.** Locations use real airport codes for realism only. Customs and export statements are
> illustrative and `[NEEDS PROFESSIONAL VERIFICATION]` for any real shipment. This scenario is the reference
> acceptance test for the MVP (see file 10 §9). All times are UTC.

## 1. Cast (synthetic)

| Entity | Synthetic name | Notes |
|---|---|---|
| Operator (AeroTrack tenant) | **Skyline Regional Airways (fictional)** | Main base IST (Istanbul), narrow-body fleet |
| Aircraft | **XX-SYN07** | Fictional registration |
| Part | **Engine-driven hydraulic pump, P/N `SYN-HP-30421-03`**, ATA 29, rotable, serialized | Reference new price USD 52,000 |
| Removed unit | S/N **`SYN-HP-1187`**, TSN 21,450 FH / CSN 12,980 / TSO 6,120 FH (user-entered) | |
| Distributor (Supplier A) | **Mainline Aero Parts GmbH (fictional)**, Frankfurt (FRA) | ASL: Approved; ASA-100 & AS9120 (synthetic certs) |
| Exchange provider (Supplier B) | **Atlantic Rotables Exchange Inc. (fictional)**, Miami (MIA) | ASL: Approved |
| Broker (Supplier C) | **QuickParts Trading (fictional)** | ASL: Conditional — "consumables only" |
| Repair shop (Supplier D) | **Gulf Coast Hydraulics Repair LLC (fictional)**, Houston (IAH) | ASL: Approved; FAA Part 145 + EASA Part-145 (synthetic); contracted TAT 21 days; warranty 12 months |
| Users | Deniz (Requester, line maintenance control), Mert (Buyer/AOG desk), Aylin (Materials Manager/approver), Can (Repair coordinator), Ece (Logistics), Okan (Receiving inspector), Selin (Quality) | Fictional |

## 2. Timeline overview

```
Day 0  09:15  Pump removed (XX-SYN07)            ─┐
Day 0  09:30  AOG raised                          │ AOG purchase path (Part A)
Day 0  10:40  First compliant quote               │
Day 0  11:45  PO-26-0318 sent                     │
Day 1  02:15  Part delivered to IST line station  │
Day 1  06:10  AOG resolved                       ─┘
Day 2  10:00  RO-26-0127 created for S/N SYN-HP-1187 ─┐
Day 3  08:00  Shipped IST → IAH                       │ Repair path (Part B)
Day 5–7       US customs hold (documentation)         │
Day 7  15:00  Received by vendor — shop TAT clock starts
Day 11 16:00  Teardown quote received                 │
Day 16 09:00  Quote approved (4.7 days waiting!)      │
Day 18–25     Awaiting parts (seal kit)               │
Day 30 15:00  Released: 8130-3 dual release "Overhauled"
Day 36 09:10  Unit back in serviceable stock          │
Day 38        Invoice matched, RO closed             ─┘
```
(Day 0 = Monday 2026-03-02.)

## 3. Part A — AOG purchase

| # | Time (UTC) | Actor | Action in AeroTrack | Record / status |
|---|---|---|---|---|
| A1 | 03-02 06:40 | — (outside system) | Crew reports HYD system low pressure on XX-SYN07 at IST; troubleshooting confirms pump fault | — |
| A2 | 03-02 09:15 | Deniz | Records **removal** of S/N SYN-HP-1187 from XX-SYN07, position "ENG 1 EDP", reason "Low output pressure — fault confirmed" | UnitEvent REMOVED; unit status `UNSERVICEABLE` |
| A3 | 03-02 09:30 | Deniz | Raises **REQ-26-0912**: P/N SYN-HP-30421-03 qty 1, priority **AOG**, required condition OH/SV/NE, required cert "EASA Form 1 or 8130-3 with EASA dual release", deliver to IST line | Requirement `OPEN`; AOG board timer starts |
| A4 | 03-02 09:35 | System | Stock check: 0 serviceable units with complete documents at any location | — |
| A5 | 03-02 09:50 | Mert | Creates **RFQ-26-0377** to Suppliers A, B, C | Requirement `SOURCING` |
| A6 | 03-02 10:40 | Mert | Logs **Quote A**: OH, EASA Form 1 (tag 4 months old), USD 36,900, in stock FRA, FCA Frankfurt, ship today | Compliant ✅ — *first compliant quote* |
| A7 | 03-02 11:05 | Mert | Logs **Quote B**: exchange, SV, 8130-3 dual release; exchange fee USD 9,800 + flat core repair USD 14,500 (= USD 24,300), core due 15 days; ships MIA tomorrow, ETA IST Day 3 | Compliant ✅ |
| A8 | 03-02 11:20 | Mert | Logs **Quote C**: AR condition, no release certificate, USD 18,000 | **Non-compliant ❌** (certification & condition) and supplier restricted to consumables |
| A9 | 03-02 11:25 | Mert | Comparison view: for AOG, lead time dominates. Quote A ETA Day 1 vs Quote B ETA Day 3 (2 extra AOG days). Awards Quote A, converts to **PO-26-0318** (USD 36,900 + est. AOG freight USD 1,450) | PO `PENDING_APPROVAL` |
| A10 | 03-02 11:40 | Aylin | Approves PO (USD 38,350 > buyer limit 5,000; ≤ manager limit 50,000; approver ≠ buyer ✔ BR-01) | PO `APPROVED` |
| A11 | 03-02 11:45 | Mert | Sends PO | PO `SENT` |
| A12 | 03-02 12:10 | Supplier A (logged by Mert) | Acknowledges: ship 14:00, promised delivery IST 03-03 06:00 | PO `ACKNOWLEDGED` |
| A13 | 03-02 14:20 | Ece | Creates inbound **SH-26-0101**: airline cargo counter-to-counter FRA→IST, AWB `000-SYN00101`, reason "purchase", Incoterm FCA Frankfurt, declared value USD 36,900, HS code entered by broker (user field), DG: no | Shipment `PICKED_UP` |
| A14 | 03-02 17:35 / 21:50 | Ece | Milestones: departed / arrived IST | `IN_TRANSIT` → `ARRIVED` |
| A15 | 03-03 01:30 | Ece | Customs released (civil-aircraft-parts treatment claimed by broker — `[NEEDS PROFESSIONAL VERIFICATION]`) | `CUSTOMS_RELEASED` |
| A16 | 03-03 02:15 | Ece | Delivered to IST line stores | `DELIVERED`; PO `RECEIVED` pending inspection |
| A17 | 03-03 02:45 | Okan | **Receiving inspection**: P/N SYN-HP-30421-03 ✔, S/N SYN-HP-2290 ✔, packaging OK, document **SYN-F1-77812** (type: EASA Form 1, status/work "Overhauled", issuer "Synthetic Overhaul Works (fictional)", approval no. "XX.145.SYN01") metadata matches unit ✔ | Inspection PASS → unit `SERVICEABLE` ("Documents complete") — BR-03 satisfied |
| A18 | 03-03 03:00 | Okan | Issues unit to work order for XX-SYN07 | UnitEvent ISSUED |
| A19 | 03-03 05:40 | Deniz | Records **installation** of S/N SYN-HP-2290 on XX-SYN07 (the maintenance release itself happens outside AeroTrack) | UnitEvent INSTALLED; unit `INSTALLED` |
| A20 | 03-03 06:10 | Deniz | Marks **AOG resolved** | REQ `FULFILLED`; AOG timer stops |

### Part A KPIs
| KPI | Calculation | Value |
|---|---|---|
| AOG response time | 10:40 − 09:30 | **1 h 10 min** |
| AOG resolution time | 03-03 06:10 − 03-02 09:30 | **20 h 40 min** |
| PO cycle time | 11:45 − 09:30 | **2 h 15 min** |
| OTD (PO-26-0318) | delivered 03-03 02:15 ≤ promised 03-03 06:00 | **On time** |
| Customs clearance time (SH-26-0101) | 01:30 − 21:50 | **3 h 40 min** |
| AOG cost premium (illustrative) | Freight USD 1,450 vs routine freight est. USD 380 | **USD 1,070** |
| Rejected alternative | Exchange (Quote B) would have saved USD 12,600 in parts cost but cost ~2 more AOG days | Decision documented on RFQ |

## 4. Part B — Repair of the removed unit (international repair-and-return)

| # | Time (UTC) | Actor | Action | Record / status |
|---|---|---|---|---|
| B1 | 03-02 13:00 | Okan | Removed unit SYN-HP-1187 received in IST stores with unserviceable tag | `UNSERVICEABLE`; appears in **Unserviceable backlog** |
| B2 | 03-04 10:00 | Can | Creates **RO-26-0127** to Supplier D: workscope "Repair/overhaul as required per CMM", reason for removal copied from A2, **NTE USD 16,000**, contracted TAT 21 days, required release "8130-3 with EASA dual release", warranty claim: no (last repair > 12 months ago) | RO `DRAFT` |
| B3 | 03-04 11:30 | Aylin | Approves RO (NTE 16,000 > coordinator limit 10,000) | RO `APPROVED` |
| B4 | 03-04 14:00 | Ece | Creates outbound **SH-26-0109** IST→IAH, standard air freight, reason **"repair and return"**, pro-forma invoice value USD 12,000 (illustrative), export classification "ECCN 9A991 (user-entered)", restricted-party screening ref **SCR-26-0451**, DG: no (pump drained; residual-fluid status confirmed by DG-trained staff — `[NEEDS PROFESSIONAL VERIFICATION]`) | Compliance checklist complete ✔ (BR-05) |
| B5 | 03-05 08:00 | Ece | Shipped | Shipment `SHIPPED`; RO `SHIPPED_TO_VENDOR`; unit `IN_TRANSIT` |
| B6 | 03-07 10:00 | Ece | Arrived US; **customs HOLD**: "civil aircraft certification statement missing on commercial invoice" | `HELD` (hold reason captured) |
| B7 | 03-09 12:00 | Ece | Broker submits corrected documents; customs released | `CUSTOMS_RELEASED` |
| B8 | 03-09 15:00 | Can (from vendor email) | Vendor confirms receipt/induction | RO `RECEIVED_BY_VENDOR`; unit `AT_VENDOR`; **shop TAT clock starts** |
| B9 | 03-13 16:00 | Can | Logs **teardown quote**: labour USD 4,200, parts USD 7,900, O&A USD 2,600 (corroded housing bushing), **total USD 14,700**, quoted TAT 12 days from approval, findings "Worn piston shoes; bushing corrosion" | RO `QUOTE_RECEIVED`; BER check 14,700 / 52,000 = 28% < 70% → no BER suggestion |
| B10 | 03-15 16:00 | System | Notification: "Quote awaiting approval > 48 h" to Can & Aylin | — |
| B11 | 03-18 09:00 | Can | Approves quote (14,700 ≤ NTE 16,000, within Can's authority for NTE-covered quotes) | RO `QUOTE_APPROVED` |
| B12 | 03-20 → 03-27 | Can | Vendor reports seal kit backorder | RO `AWAITING_PARTS` (03-20) → `IN_REPAIR` (03-27) |
| B13 | 04-01 15:00 | Can | Vendor releases unit: **SYN-8130-55190**, FAA Form 8130-3 (synthetic) with EASA dual-release statement, status/work "Overhauled"; shop findings report uploaded | RO `REPAIRED_RELEASED`; **shop TAT clock stops** |
| B14 | 04-02 10:00 | Ece | Return shipment **SH-26-0144** IAH→IST created & shipped, reason "return after repair" | `SHIPPED`; RO `SHIPPED_BACK` |
| B15 | 04-06 10:00 | Ece | Turkish customs released (re-import after repair; duty treatment per broker — `[NEEDS PROFESSIONAL VERIFICATION]`) | `CUSTOMS_RELEASED` |
| B16 | 04-06 15:00 | Ece | Delivered to IST stores | `DELIVERED`; RO `RECEIVED` |
| B17 | 04-07 09:00 | Okan | Receiving inspection: P/N ✔, S/N SYN-HP-1187 ✔, doc SYN-8130-55190 metadata ✔; usage counters updated (TSO → 0, user-entered) | PASS |
| B18 | 04-07 09:10 | Okan | Moves unit to bin IST-R-04-B | `SERVICEABLE` ("Documents complete") |
| B19 | 04-08 | Finance (outside MVP) | Invoice USD 14,700 matches approved quote | Matched |
| B20 | 04-09 | Can | Closes RO | RO `CLOSED` |

### Part B KPIs (all derivable from recorded timestamps)
| KPI | Calculation | Value |
|---|---|---|
| **Shop TAT** | 04-01 15:00 − 03-09 15:00 | **23.0 days** (contract 21 → **2 days late**) |
| Customer quote-approval delay | 03-18 09:00 − 03-13 16:00 | **4.7 days** |
| **Shop TAT excl. customer delay** | 23.0 − 4.7 | **18.3 days** (within contract ✔) |
| Quote response time (T&E) | 03-13 16:00 − 03-09 15:00 | **4.0 days** |
| Awaiting-parts time | 03-27 − 03-20 | **7 days** |
| Internal handling out | 03-05 08:00 − 03-02 09:15 | **2.95 days** |
| Logistics out (incl. customs hold 2.1 days) | 03-09 15:00 − 03-05 08:00 | **4.29 days** |
| Vendor dispatch delay | 04-02 10:00 − 04-01 15:00 | **0.79 days** |
| Logistics back | 04-06 15:00 − 04-02 10:00 | **4.21 days** |
| Internal handling in | 04-07 09:10 − 04-06 15:00 | **0.76 days** |
| **Total (door-to-door) TAT** | 04-07 09:10 − 03-02 09:15 | **36.0 days** (= 2.95 + 4.29 + 23.0 + 0.79 + 4.21 + 0.76) |
| Repair cost ratio | 14,700 / 52,000 | **28%** |
| Quote vs NTE | 14,700 / 16,000 | 92% |
| Invoice variance | 14,700 − 14,700 | **0** |

### What the KPIs reveal (the "so what")
- The shop missed its contract TAT by 2 days, but **4.7 days of the 23 were caused by Skyline's own quote-approval
  delay** — the supplier scorecard should use "Shop TAT excl. customer delay" (18.3 d → within TAT).
- **Internal handling (2.95 d) + customs hold (2.1 d)** were ~14% of total TAT and are within Skyline's control
  (faster RO creation; complete commercial-invoice wording for civil-aircraft treatment).
- Awaiting parts (7 d) is the external bottleneck — consistent with industry reporting (file 03).

## 5. Data objects created by the scenario (for seed data and tests)

| Type | IDs |
|---|---|
| Requirement | REQ-26-0912 |
| RFQ / Quotes | RFQ-26-0377; QT-A, QT-B, QT-C |
| Orders | PO-26-0318; RO-26-0127 |
| Shipments | SH-26-0101 (inbound purchase), SH-26-0109 (outbound repair), SH-26-0144 (return after repair) |
| Units | SYN-HP-2290 (purchased, installed), SYN-HP-1187 (removed, repaired, serviceable) |
| Documents | SYN-F1-77812 (synthetic EASA Form 1), SYN-8130-55190 (synthetic 8130-3), pro-forma & commercial invoices, AWBs, shop findings report, screening record SCR-26-0451 |
| Approvals | PO-26-0318 by Aylin; RO-26-0127 NTE by Aylin; quote by Can |
| Notifications | Quote approval > 48 h (03-15) |

## 6. Audit-trail excerpt (illustrative)

```
2026-03-18T09:00:12Z  can.k   RO-26-0127  status QUOTE_RECEIVED → QUOTE_APPROVED  quote_total=14700 nte=16000
2026-04-01T15:04:51Z  can.k   RO-26-0127  status IN_REPAIR → REPAIRED_RELEASED   doc=SYN-8130-55190
2026-04-07T09:10:03Z  okan.y  UNIT SYN-HP-1187  status QUARANTINE → SERVICEABLE  inspection=PASS docs_complete=true
```

## 7. Same scenario, as-is (spreadsheet/email) — for contrast

| Step | As-is | Typical failure mode |
|---|---|---|
| AOG RFQ | 3 separate emails, quotes in inbox | Quote C's missing certificate noticed late |
| PO | Word template, emailed | No link to quote; approval by phone, not recorded |
| Customs hold | Broker email thread | Nobody knows why the RO is late |
| Quote approval | Quote PDF sits in coordinator's inbox | 4.7 days lost; shop blamed |
| Certificate | Scanned to `\\share\certs\pump new.pdf` | S/N typo undiscovered until audit |
| KPIs | Monthly manual spreadsheet | TAT disputes with supplier |
