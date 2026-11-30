# 05 — Supplier Management, Purchase Orders, Quotations and Lead Times

> Evidence tags are defined in [README.md](README.md).

## 1. Supplier types

| Type | Examples (generic) | Typical evidence of approval |
|---|---|---|
| OEM / production approval holder | Airframe, engine, component manufacturers | Production certificate / EASA Part-21G POA, PMA, TSOA `[VERIFIED — AC 20-62E]` |
| PMA manufacturer | Alternative parts makers | FAA PMA; EASA acceptance varies `[NEEDS PROFESSIONAL VERIFICATION]` |
| Repair station / MRO | Component & engine shops | FAA Part 145 certificate & ops specs (ratings/capability list); EASA Part-145 approval & capability list `[VERIFIED — 14 CFR 145; EU 1321/2014]` |
| Distributor / broker | Stockists of new & used parts | Optional accreditation: ASA-100 / AC 00-56, AS9120 (aerospace distributor QMS) `[VERIFIED — AC 00-56B]` `[INDUSTRY PRACTICE — AS9120]` |
| Logistics / customs broker | Forwarders, couriers, brokers | Customs licences, IATA DG certification for staff |
| Calibration / NDT / test labs | Service providers | ISO/IEC 17025, NADCAP (special processes) `[INDUSTRY PRACTICE]` |

## 2. Approved Supplier List (ASL) / Approved Vendor List (AVL)

Operators and repair stations maintain controlled supplier lists as part of their quality system; the content and
audit requirements come from their approved manuals. `[INDUSTRY PRACTICE]` `[NEEDS PROFESSIONAL VERIFICATION]`

Typical supplier qualification record:
- Legal entity, addresses, contacts, banking (synthetic only in AeroTrack)
- Supplier type & scope (P/N families, ATA chapters, capability list for repair shops)
- Certificates held (number, authority, scope, expiry) + uploaded copies
- Quality questionnaire / audit date / audit result / next audit due
- Approval status: `Pending`, `Approved`, `Conditional`, `Suspended`, `Disqualified`
- Restrictions (e.g., "consumables only", "no LLPs")
- Performance scorecard (see §6)

**System rule (`[ASSUMPTION]`):** block PO/RO issuance to suppliers whose approval is not `Approved`/`Conditional`
or whose key certificate has expired; allow override with a reason by a Quality role, logged in the audit trail.

## 3. RFQ and quotation management

### RFQ content
P/N (+ alternates), description, quantity, required condition(s), required certification (e.g., "8130-3 dual
release", "EASA Form 1", "OEM CoC"), trace requirements (e.g., "non-incident; trace to last operator"), need-by
date, priority, ship-to, preferred Incoterm, quote-by deadline.

### Quote fields to capture (normalise for comparison)
| Field | Why it matters |
|---|---|
| Supplier, quote ref, quote date, validity | Commercial control |
| P/N quoted (may be alternate), condition code | Equivalence check |
| Unit price, currency, quantity, MOQ | Cost |
| Certification offered, trace description, tag date | Quality / acceptability |
| Lead time (days) or stock availability, ship-from location | Delivery |
| Incoterm + place | Landed cost |
| Warranty | Risk |
| Exchange terms (exchange fee, core due days, O&A caps, BER charge) | For exchanges |
| Repair terms (flat rate, NTE, TAT) | For repairs |

**Tag date** (age of the release certificate) matters commercially; many buyers prefer recent tags (e.g., within 12
months) for used parts. `[INDUSTRY PRACTICE]`

### Quote comparison
A weighted score helps buyers compare quotes. `[ASSUMPTION — default weights, configurable]`
`Score = 0.40·Price + 0.30·LeadTime + 0.20·SupplierScore + 0.10·DocumentQuality`, with any quote failing the
required certification flagged **non-compliant** (not merely low-scored). Landed cost should add estimated freight,
duty and fees.

## 4. Purchase order management

### PO lifecycle (state machine) `[ASSUMPTION — derived from common ERP practice]`
```
DRAFT → PENDING_APPROVAL → APPROVED → SENT → ACKNOWLEDGED → PARTIALLY_SHIPPED → SHIPPED
      → PARTIALLY_RECEIVED → RECEIVED → INVOICED → CLOSED
(any pre-receipt state) → CANCELLED ; (approval) → REJECTED → DRAFT
```

### PO quality clauses (typical, `[INDUSTRY PRACTICE]`)
- Certificate requirements per line (e.g., 8130-3 / Form 1 / CoC).
- Non-incident / no-accident statement for used parts.
- No parts from government/military surplus unless declared.
- Shelf life remaining ≥ X% at delivery.
- Counterfeit-part prevention and right of return.
- Notification of escapes / SUP findings.

### Change control
PO revisions (quantity, price, date) must be versioned and re-approved if the value increases beyond tolerance.
`[ASSUMPTION: +5% or +USD 1,000]`

## 5. Lead times

| Item type | Typical lead time behaviour | Evidence |
|---|---|---|
| Common stock items at distributors | Same-day to days | `[INDUSTRY PRACTICE]` |
| OEM new parts, non-stock | Weeks to many months; some engine parts > 1 year in current market | `[REPORTED — Aviation Week, IATA]` |
| Component repairs | Contracted TATs commonly ~7–30 days for many rotables, but real TATs frequently exceed contract | `[INDUSTRY PRACTICE]` `[ASSUMPTION for ranges]` |
| Engine shop visits | ~60–120 days historically; up to ~300 days reported for some new-gen engines | `[REPORTED — IATA]` |

**Lead-time components** AeroTrack should separate: supplier processing time, transit time, customs time,
receiving-inspection time. This lets KPIs show *where* delay occurs (see 07).

## 6. Supplier performance scorecard

| Dimension | Metric (see 07 for formulas) | Default weight `[ASSUMPTION]` |
|---|---|---|
| Delivery | On-time delivery %, average days late | 30% |
| Quality | Receiving rejection rate, documentation error rate, warranty returns | 30% |
| Repair TAT | Actual vs contracted TAT, % within TAT | 20% |
| Cost | Quote-to-invoice variance, O&A frequency | 10% |
| Responsiveness | RFQ response time, AOG response time | 10% |

Grade bands `[ASSUMPTION]`: A ≥ 90, B 80–89, C 70–79, D < 70 (triggers corrective action request — CAR).

## 7. Contracts and agreements `[INDUSTRY PRACTICE]`

- **General Terms Agreements (GTA)** with OEMs / large suppliers.
- **Repair agreements** (fixed TAT, flat rates, caps, warranty).
- **Pool / PBH** agreements (service levels, e.g., "AOG fill within 24 h").
- **Consignment** agreements.
- **Quality agreements** (flow-down of regulatory requirements).
AeroTrack MVP may store contract reference + key SLA parameters (TAT target, warranty days, price caps) on the
supplier-P/N relationship.

## Sources

- FAA AC 00-56B and ASA-100 — https://www.faa.gov/aircraft/safety/programs/AC00-56 ; https://www.aviationsuppliers.org/asa-100
- FAA AC 20-62E — https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentid/780198
- 14 CFR Part 145 — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-H/part-145
- EASA Continuing Airworthiness (Part-145 within Reg. 1321/2014) — https://www.easa.europa.eu/en/regulations/continuing-airworthiness
- A4A Spec 2000 materiel management (order administration messages) — https://publications.airlines.org/products/spec-2000-materiel-management-ch-3-4-6-revision-2014-1
- IATA single-aisle engine MRO paper — https://www.iata.org/contentassets/85b59d951fc04c1c83fa2aab47824300/single-aisle-aircraft-engines-mro.pdf
