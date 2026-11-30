# 09 — Existing Aviation Procurement and MRO Software, Standards and Best Practices

> Purpose: understand the market so AeroTrack borrows proven concepts and positions itself as a lightweight,
> educational prototype — not a competitor to certified M&E systems. Product descriptions are based on vendor
> pages and third-party comparisons and are `[REPORTED]`; features change frequently. No endorsement implied.

## 1. Categories of systems

| Category | What it does | Examples (non-exhaustive) |
|---|---|---|
| **M&E / MRO enterprise suites** (airlines, large MROs) | Maintenance planning, engineering, airworthiness, materials, procurement, finance | AMOS (Swiss AviationSoftware), TRAX, Ramco Aviation, IFS Cloud / IFS Maintenix, Lufthansa Technik AVIATAR (digital ops), SAP S/4HANA with aviation add-ons, Oracle-based solutions `[REPORTED]` |
| **Repair-station / distributor ERP** | Work orders, serialized inventory, quotes, sales, purchasing, invoicing | Quantum Control (Component Control), CORRIDOR, Pentagon 2000SQL, Impresa MRO, ProMRO (on Acumatica / Dynamics 365) `[REPORTED]` |
| **Maintenance tracking (business/GA aviation)** | Due-list, AD tracking, logbooks | Veryon Tracking, Quantum MX `[REPORTED]` |
| **Parts marketplaces / inventory locators** | Search global inventories, send RFQs | ILS (Inventory Locator Service), PartsBase, Aeroxchange (aviation e-procurement / Spec 2000 messaging network) `[REPORTED]` |
| **Records digitisation** | Scanning, indexing back-to-birth records | Various records-management vendors; AircraftCloud for CAMO records `[REPORTED]` |
| **General procurement / P2P suites** | Requisition-to-pay, supplier management | SAP Ariba, Coupa — not aviation-specific `[REPORTED]` |

### Short profiles (from third-party comparisons) `[REPORTED]`
- **AMOS** — positioned for airlines and large fleet MRO; integrated maintenance, engineering, logistics,
  regulatory compliance support, mobile task execution.
- **Ramco Aviation** — line, hangar, engine and component MRO plus commercial workflows (contracts, estimates,
  invoicing), supply chain and finance.
- **IFS Cloud / Maintenix** — aviation maintenance combined with ERP/EAM; used by large airlines and defence.
- **TRAX** — M&E for airlines; frequently compared with AMOS.
- **Quantum Control** — ERP for Part 145 repair stations and parts distributors: work orders, serialized inventory,
  quotes, purchasing, invoicing.
- **CORRIDOR** — aviation ERP linking maintenance to purchasing, billing, accounting.
- **Impresa MRO** — configurable shop-floor control, traceability, barcode/RFID, open APIs.

## 2. Common capability patterns to borrow

| Pattern | Why AeroTrack should adopt it |
|---|---|
| **Serialized unit as first-class entity** with full event history | Enables TAT, traceability, warranty |
| **Order types: PO, RO, EO (exchange), loan, consignment** under one "order" framework | Matches real business |
| **Quote → Order conversion** (one click, carries lines and terms) | Reduces re-keying |
| **Required-document checklists per order line** | Prevents receiving surprises |
| **Status boards / kanban for ROs** with aging colours | Daily operational control |
| **Capability lists for repair vendors** (P/N ↔ vendor ↔ workscope ↔ price ↔ TAT) | Faster vendor selection |
| **Barcode labels** (P/N, S/N, internal unit ID) | Faster, accurate receiving `[INDUSTRY PRACTICE — ATA Spec 2000 Ch. 9 AIDC]` |
| **Email/EDI integration** with suppliers | Long-term (post-MVP) |
| **Dashboards with drill-down** | KPI transparency |
| **Audit trail on every record** | Regulatory culture expectation |

## 3. Industry standards relevant to data design

| Standard | Owner | Relevance | Evidence |
|---|---|---|---|
| **ATA Spec 2000** — e-business specification for materiel management (procurement, order administration, invoicing, repair order administration, AIDC/barcoding, reliability data, inventory redistribution) | Airlines for America (A4A) / ATA e-Business Program | Field names & codes (priority codes, condition codes, order messages) to align with | `[VERIFIED — ataebiz.org; A4A publications]` |
| **ATA iSpec 2200** | A4A | ATA chapter numbering for technical data | `[INDUSTRY PRACTICE]` |
| **ATA Spec 300** | A4A | Packaging of airline supplies | `[INDUSTRY PRACTICE]` |
| **ASA-100** | Aviation Suppliers Association | Distributor quality system under FAA AC 00-56 | `[VERIFIED]` |
| **AS9100 / AS9110 / AS9120** | IAQG / SAE | QMS for aerospace manufacturing / MRO / distributors | `[INDUSTRY PRACTICE]` |
| **ISO 4217 / ISO 3166 / UN/LOCODE** | ISO / UNECE | Currency, country and location codes | `[INDUSTRY PRACTICE]` |
| **Incoterms® 2020** | ICC | Delivery terms | `[VERIFIED]` |

AeroTrack should use Spec 2000-*inspired* naming where convenient but need not implement Spec 2000 messages in the MVP.
(Spec 2000 is a paid publication; agents must not copy its proprietary content.)

## 4. Best practices (synthesised)

1. **Master data first** — clean P/N master, supplier master, and location master before transactions.
2. **Never separate a part from its documents** — documents attach to the unit and travel with it through
   every order.
3. **Timestamp every status change** with user and reason — this is what turns a tracker into a KPI engine.
4. **Configure, don't hard-code** — approval thresholds, TAT targets, BER %, scorecard weights.
5. **Exception-based management** — dashboards show only what is late, missing or at risk.
6. **Segregation of duties** — requester, approver, receiver should be different users for high-value orders.
7. **Supplier collaboration** — let suppliers update status/quotes directly (post-MVP supplier portal).
8. **Due diligence on used parts** — check trace, tag age, non-incident statements, and verify suspicious
   certificates with the issuer (AC 20-62E, AC 21-29D guidance). `[VERIFIED]`
9. **Close the loop with reliability** — feed NFF/BER/repeat removal data back to engineering.
10. **Design for audit** — exportable per-serial-number history bundles.

## 5. Gap / positioning for AeroTrack

| Enterprise systems | AeroTrack (educational prototype) |
|---|---|
| Certified-process support, regulatory functions | Explicitly none; operations tracking only |
| Months-long implementations, high cost | Runs locally/in browser with synthetic seed data |
| Broad scope (planning, engineering, flight ops) | Narrow: procurement + repair orders + logistics + KPIs |
| Complex UIs | Simple, role-focused screens |

## Sources

- ATA e-Business Program — Spec 2000 — https://ataebiz.org/spec-2000/
- A4A Publications — Spec 2000 Materiel Management — https://publications.airlines.org/products/spec-2000-materiel-management-ch-3-4-6-revision-2014-1
- Guideflow, *7 best aviation MRO software platforms for 2026* — https://www.guideflow.com/blog/aviation-mro-software
- G2, TRAX alternatives (category listing) — https://www.g2.com/products/trax-maintenance/competitors/alternatives
- Alpha Apex Group, *Top 10 ERP Software for Aviation MRO* — https://www.alphaapexgroup.com/blog/best-erp-software-for-aviation-mro
- Aero NextGen, *Engine MRO software systems* — https://www.aero-nextgen.com/top-10-software-systems-for-engine-mros/
- ASA-100 — https://www.aviationsuppliers.org/asa-100
- FAA AC 20-62E; AC 21-29D (see file 06)
