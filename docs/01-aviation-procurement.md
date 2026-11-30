# 01 — Aviation Procurement Processes and Workflows

> Scope: how airlines, MROs, lessors, and parts distributors buy aircraft spare parts, components, engines, and
> repair services. Evidence tags are defined in [README.md](README.md).

## 1. Who buys, who sells

| Actor | Role in procurement | Typical buying behaviour |
|---|---|---|
| Airline / operator (M&E or Materials department) | Buys parts and repair services to keep its fleet airworthy | Mix of contracted pool/PBH agreements, routine POs, AOG spot buys `[INDUSTRY PRACTICE]` |
| MRO / Part 145 repair station | Buys piece parts and materials to complete repairs; sells repair services | High volume of small piece-part POs tied to work orders `[INDUSTRY PRACTICE]` |
| OEM (airframe, engine, component manufacturer) | Sells new parts, often via catalog pricing and allocation | Published catalogs, long lead times for some items `[INDUSTRY PRACTICE]` |
| PMA manufacturer | Sells FAA-PMA approved replacement parts (alternative to OEM) | Lower price, eligibility must be checked against the product `[VERIFIED — AC 20-62E]` |
| Distributor / broker / stockist | Resells new and used serviceable parts | Accreditation (e.g., ASA-100 under FAA AC 00-56) is voluntary `[VERIFIED — FAA AC 00-56B]` |
| Lessor | Owns aircraft/engines; procures for transitions and redelivery | Heavy on records and back-to-birth traceability `[INDUSTRY PRACTICE]` |
| Logistics provider / freight forwarder / customs broker | Moves goods and clears customs | Contracted per shipment or under framework agreements `[INDUSTRY PRACTICE]` |

## 2. Procurement categories

| Category | Examples | Notes |
|---|---|---|
| **Expendables / consumables** | Seals, O-rings, filters, fasteners, sealants, lubricants | Bought by quantity; batch/lot traceable; shelf-life items need expiry tracking `[INDUSTRY PRACTICE]` |
| **Repairables / rotables** | Pumps, valves, actuators, avionics LRUs, starters, wheels and brakes | Serialized; repaired and reused many times; core of repair-order flow `[INDUSTRY PRACTICE]` |
| **Life-limited parts (LLPs)** | Engine discs, shafts, landing-gear components | Must have life records (cycles/hours); traceability expectations are strict `[VERIFIED — 14 CFR 43.10]` |
| **Engines / APUs / landing gear** | Whole modules | High value; often leased, exchanged, or sent for shop visits `[INDUSTRY PRACTICE]` |
| **Services** | Repair, overhaul, test, inspection, NDT, calibration, freight, customs brokerage | Procured via repair orders / service POs `[INDUSTRY PRACTICE]` |
| **Tooling & GSE** | Special tools, test equipment | Calibration certificates required `[INDUSTRY PRACTICE]` |

## 3. Procurement channels (acquisition methods)

| Method | How it works | When used |
|---|---|---|
| **Outright purchase** | Buy part, take ownership | New items, consumables, stock replenishment |
| **Exchange** | Receive a serviceable unit now; send your unserviceable unit ("core") back within a set period; pay an exchange fee plus repair cost of your core (or a flat exchange price) | Rotables when TAT of repair is too long; AOG `[INDUSTRY PRACTICE]` |
| **Repair / overhaul (repair order)** | Send your own unit to a repair shop; it returns repaired | Planned removals; cost-sensitive cases `[INDUSTRY PRACTICE]` |
| **Loan / lease** | Borrow a unit for a daily fee while yours is repaired | AOG, long repair TAT; engines often leased `[INDUSTRY PRACTICE]` |
| **Consignment** | Supplier's stock held at the buyer's site, invoiced on use | High-usage items `[INDUSTRY PRACTICE]` |
| **Pool / PBH (Power-by-the-Hour)** | Pay per flight hour for guaranteed access to components or engine maintenance | Large fleets; long-term contracts `[INDUSTRY PRACTICE]` |
| **Marketplace / spot buy** | Search online inventories (e.g., ILS, PartsBase, Aeroxchange — see file 09), request quotes | Urgent or one-off needs `[INDUSTRY PRACTICE]` |

## 4. Standard (routine) procurement workflow

```
Need identified ──► Purchase Requisition (PR) ──► Sourcing / RFQ ──► Quote comparison
   (min/max,              (approval)                (2–5 suppliers)     (price, lead time,
    work order,                                                          condition, certs)
    forecast)                                                                │
                                                                             ▼
Invoice match ◄── Receiving inspection ◄── Shipment tracking ◄── Purchase Order issued
(3-way: PO,        (docs + physical check;    (AWB, customs)       (approved per
 receipt, invoice)  quarantine if doubtful)                          authority matrix)
       │
       ▼
Close PO, update stock, record supplier performance
```

Step detail:

1. **Need identification** — triggered by a min/max reorder point, a maintenance work order (piece parts), a
   planned removal forecast, or an unscheduled removal. `[INDUSTRY PRACTICE]`
2. **Purchase requisition** — records part number (P/N), quantity, required condition, required certification
   (e.g., "FAA 8130-3 dual release with EASA Form 1"), need-by date, priority (AOG / Critical / Routine),
   cost centre, aircraft/work order reference. `[INDUSTRY PRACTICE]`
3. **Sourcing / RFQ** — buyer checks approved-supplier list, alternate/interchangeable P/Ns (per the IPC and
   service bulletins), and sends RFQs. `[INDUSTRY PRACTICE]`
4. **Quote evaluation** — compares unit price, condition code (NE/NS/OH/SV/AR), certification offered, trace
   (e.g., "trace to last operator"), lead time, Incoterm/ship-from location, warranty, minimum order, quote
   validity. `[INDUSTRY PRACTICE]`
5. **Approval** — spend approval per delegation-of-authority thresholds. `[ASSUMPTION]` for AeroTrack: configurable
   thresholds, e.g., ≤ USD 5,000 buyer; ≤ 50,000 materials manager; > 50,000 director.
6. **Purchase order** — PO with lines, required documents, delivery terms (Incoterms 2020), ship-to, quality
   clauses (e.g., "certificate must accompany part", "no parts from incident aircraft unless declared").
   `[INDUSTRY PRACTICE]`
7. **Order acknowledgement** — supplier confirms price and ship date. `[INDUSTRY PRACTICE]`
8. **Shipping and tracking** — AWB / tracking number, commercial invoice, packing list. (See file 04.)
9. **Receiving inspection** — verifies P/N, S/N, quantity, condition, packaging damage, shelf life, and that the
   certificate matches the physical part; non-conforming or doubtful parts are quarantined. Receiving inspection
   is a regulated quality function at repair stations/operators. `[VERIFIED — AC 20-62E guidance on identifying
   acceptable parts]` `[NEEDS PROFESSIONAL VERIFICATION — exact receiving procedure is defined by each
   organisation's approved manual]`
10. **Invoice matching** — 3-way match (PO ↔ receipt ↔ invoice) and payment. `[INDUSTRY PRACTICE]`
11. **Close-out & performance** — record actual delivery date vs promised, quality escapes, documentation errors.

## 5. AOG (Aircraft On Ground) workflow — the urgent path

AOG means an aircraft cannot fly until a part is obtained. Industry convention uses priority levels similar to
`AOG` (aircraft grounded), `Critical` / `WSP` (work stoppage / will be AOG soon), and `Routine`.
`[INDUSTRY PRACTICE]` (ATA Spec 2000 defines order priority codes for e-commerce — see file 09.)

Typical AOG flow (compressed, often hours):
1. Line maintenance raises AOG requirement (P/N, aircraft reg, station, required certification).
2. AOG desk (24/7) broadcasts RFQ to multiple suppliers / marketplace simultaneously.
3. Quotes evaluated primarily on **availability + location + certification**, price second.
4. Verbal / email PO, formal PO raised afterwards (risk: undocumented commitment). `[INDUSTRY PRACTICE]`
5. Courier / next-flight-out (NFO) / hand-carry shipping; customs pre-clearance where possible.
6. Receiving inspection at the outstation; part installed; removed unit becomes a **core** to be returned (if
   exchange) or sent to repair.

**Software implications:** AOG requests need a one-screen fast path, timestamping of every step (for AOG response
KPIs), and a "post-facto PO" control that flags any AOG commitment without a formal PO within N hours
`[ASSUMPTION: N = 24]`.

## 6. Exchange workflow (core management)

1. Buyer orders exchange unit → supplier ships serviceable unit with release certificate.
2. Buyer installs it; removed unit becomes the **core**.
3. Core must be returned within the agreed window (commonly 10–30 days) `[INDUSTRY PRACTICE]`; late cores incur
   penalties or outright-sale charges.
4. Supplier inspects the core: if repairable within normal scope, the flat exchange fee applies; if it needs extra
   work, **over-and-above (O&A)** charges are billed; if **BER (Beyond Economical Repair)**, the buyer may be
   charged a BER/core charge. `[INDUSTRY PRACTICE]`
5. Exchange closes when core received and final invoice settled.

**Software implications:** track core due date, core shipment, core receipt, O&A approval, and BER outcome on the
exchange order.

## 7. Repair-order procurement (overview — detailed in file 03)

Repair is procured as a service: the buyer issues a **Repair Order (RO)** to an approved repair station with the
unit's P/N, S/N, reason for removal, requested workscope (test/inspect, repair, overhaul, modification to a given
service bulletin), not-to-exceed (NTE) price, and required release documents.

## 8. Key procurement documents

| Document | Purpose |
|---|---|
| Purchase Requisition (PR) | Internal request & approval |
| Request for Quotation (RFQ) | Ask suppliers for price/availability |
| Quotation | Supplier offer (price, condition, cert, lead time, validity) |
| Purchase Order (PO) / Repair Order (RO) / Exchange Order (EO) | Contractual order |
| Order acknowledgement | Supplier confirmation |
| Release certificate (8130-3 / EASA Form 1 / CoC) | Airworthiness/conformity evidence (see 02, 06) |
| Commercial invoice, packing list, AWB/BOL | Shipping and customs (see 04) |
| Goods Received Note (GRN) / receiving inspection record | Receipt evidence |
| Supplier invoice | Payment |
| Non-conformance / quarantine report | Rejected or suspect items |

## 9. Implications for AeroTrack

- Model **PR → RFQ → Quote → PO/RO/EO → Shipment → Receipt → Invoice** as linked records.
- Store **priority**, **required certification**, **condition**, and **need-by date** on every requirement.
- Support **multi-supplier RFQ** with side-by-side quote comparison.
- Provide an **AOG fast path** with timestamps.
- Track **core returns** for exchanges.

## Sources

- FAA AC 20-62E, *Eligibility, Quality, and Identification of Aeronautical Replacement Parts* —
  https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentid/780198
- FAA AC 00-56B, *Voluntary Industry Distributor Accreditation Program* —
  https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentID/1027607
- FAA AC 00-56 program page (ASA-100) — https://www.faa.gov/aircraft/safety/programs/AC00-56
- 14 CFR 43.10 (life-limited parts) — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-C/part-43/section-43.10
- ATA e-Business Program, Spec 2000 — https://ataebiz.org/spec-2000/
- ICC Incoterms® rules — https://iccwbo.org/business-solutions/incoterms-rules/
