# 10 — Functional Requirements, Data Requirements, Features and Proposed MVP Scope

> This file converts files 01–09 into buildable requirements for the AI development-agent team. Requirement IDs
> are stable references for later specs, tickets, and tests. Design choices here are `[ASSUMPTION]` unless tagged
> otherwise. Respect the guardrails in [06-regulatory-requirements.md §5](06-regulatory-requirements.md).

## 1. Product vision

**AeroTrack** gives a small aviation materials team (airline M&E materials, independent MRO purchasing, or a
parts distributor) one web application to manage **requirements → quotes → purchase/repair/exchange orders →
shipments → receipts → documents → KPIs**, replacing spreadsheets and email threads. It is an **educational
prototype** using **synthetic data only**.

## 2. Users and roles

| Role | Main tasks | Permissions (MVP) |
|---|---|---|
| **Requester** (maintenance controller / planner) | Raise requirements incl. AOG; record removals | Create requirements & unit removals; view status |
| **Buyer** (procurement) | RFQs, quotes, POs, exchanges | Create/edit RFQ, quotes, PO/EO; submit for approval |
| **Repair coordinator** | Repair orders, quote approvals ≤ NTE, cores | Create/edit RO; approve repair quotes ≤ NTE |
| **Logistics coordinator** | Shipments, customs info | Create/edit shipments; customs/DG fields |
| **Stores / receiving inspector** | Receive goods, attach docs, quarantine | Receive, inspect (pass/fail/quarantine), move stock |
| **Quality** | Supplier approval, quarantine release, overrides | Manage ASL, approve overrides, view audit |
| **Manager / approver** | Approve spend above thresholds; KPIs | Approve, view dashboards |
| **Admin** | Users, roles, master data, configuration | All config |

(Post-MVP: **Supplier portal user** who updates quotes and RO status directly.)

## 3. Proposed MVP scope

### In scope (MVP — "must have")
1. **Master data**: Parts, Suppliers (with ASL status & certificates), Locations, Aircraft (fictional registrations), Users/Roles, Currencies.
2. **Requirements** (incl. **AOG** priority & fast path).
3. **RFQ & quote comparison** (multi-supplier, normalised, compliance flag, landed-cost estimate).
4. **Purchase Orders** with approval workflow by threshold.
5. **Repair Orders** with full lifecycle & timestamps, teardown quote approval (NTE), outcomes (repaired/OH/NFF/BER/RAI/scrap/warranty).
6. **Exchange Orders** (core due date, core return, O&A, BER charge) — *could be MVP-lite: an RO flag "exchange" with core fields*.
7. **Serialized inventory units & stock** (status, condition, location, documents, history).
8. **Shipments** (inbound/outbound, carrier, AWB, Incoterm, customs status, DG flag, screening reference).
9. **Documents** (upload synthetic PDFs/images; typed metadata; P/N/S/N match check; completeness checklist).
10. **Receiving inspection** (pass / quarantine / reject; reason codes).
11. **KPI dashboard** (TAT, OTD, WIP aging, AOG, supplier scorecards, spend).
12. **Audit trail** (who/what/when/before/after for every change).
13. **Notifications** (in-app; email optional): approvals pending, quote approval waiting, core due, RO overdue, AOG.
14. **Synthetic seed data generator** and persistent "Educational prototype — synthetic data" banner.

### Should have (next)
- Supplier capability list (P/N ↔ vendor ↔ workscope ↔ flat price ↔ contracted TAT).
- Invoice capture & 3-way match.
- Warranty detection on repeat removals.
- CSV import/export; per-serial history PDF export.
- Barcode/QR label printing for internal unit IDs.

### Could have (later)
- Supplier portal; email ingestion of quotes; OCR of certificate metadata (synthetic only, human confirmation required).
- Engine shop visit module (modules & LLP sheets).
- Loans, consignment, pool/PBH contracts.
- Multi-currency FX feeds; landed-cost calculator with duty estimates (clearly "estimate").
- ATA Spec 2000-style data exchange.

### Won't have (explicitly out of scope)
- Airworthiness/eligibility determinations, maintenance release, issuing 8130-3/Form 1.
- Maintenance planning/AD tracking/CAMO functions.
- Real customs filing, export licensing, DG declaration generation.
- Accounting/general ledger, payments.
- Any real company, customer, or regulated data.

## 4. Functional requirements

### 4.1 Master data
- **FR-MD-01** Create/edit Parts with: P/N, manufacturer code, description, ATA chapter, part class (consumable/rotable/LLP/engine/tool), serialized flag, shelf-life flag, hazmat flag + UN number (informational), ECCN (user-entered), unit of measure, reference price.
- **FR-MD-02** P/N normalisation for search (case-insensitive, ignore spaces and dashes) while preserving the exact P/N string.
- **FR-MD-03** Alternate P/N links (two-way/one-way) labelled "for sourcing reference only — not an eligibility determination".
- **FR-MD-04** Suppliers with type, addresses, contacts, ASL status (Pending/Approved/Conditional/Suspended/Disqualified), certificates (type, number, authority, scope, expiry), restrictions, contract SLA fields (TAT target, warranty days).
- **FR-MD-05** Locations (warehouse, bin, station; ISO country; UN/LOCODE optional).
- **FR-MD-06** Aircraft (fictional registration, type, operator — synthetic).

### 4.2 Requirements & AOG
- **FR-RQ-01** Create requirement: P/N, qty, priority (AOG / CRITICAL / ROUTINE), need-by, required condition(s), required certification(s), aircraft/work-order ref, delivery location.
- **FR-RQ-02** AOG requirements appear on a dedicated AOG board, sorted by elapsed time, with timers.
- **FR-RQ-03** Requirement status: OPEN → SOURCING → ORDERED → FULFILLED / CANCELLED.
- **FR-RQ-04** Check stock availability (serviceable, documents complete) before sourcing.

### 4.3 RFQ & quotes
- **FR-RFQ-01** Create RFQ from requirement(s), select multiple suppliers (only ASL-approved by default).
- **FR-RFQ-02** Record quotes per supplier (fields in file 05 §3) manually or via CSV.
- **FR-RFQ-03** Comparison view: normalised to base currency; compliance flag (certification/condition match); weighted score (configurable weights); estimated landed cost.
- **FR-RFQ-04** Convert selected quote line(s) into PO / RO / EO, carrying terms.

### 4.4 Purchase orders
- **FR-PO-01** PO header (supplier, currency, Incoterm + place, ship-to, payment terms) and lines (P/N, qty, unit price, condition, required docs, promised date).
- **FR-PO-02** Approval workflow by configurable thresholds; requester ≠ approver.
- **FR-PO-03** Status machine (file 05 §4) with timestamps; acknowledgement records promised date.
- **FR-PO-04** Revisions are versioned; increase beyond tolerance requires re-approval.
- **FR-PO-05** Block issue to suppliers not Approved/Conditional or with expired key certificate; Quality override with reason.
- **FR-PO-06** Post-facto PO flag for AOG commitments.

### 4.5 Repair orders
- **FR-RO-01** Create RO from an unserviceable unit: supplier (repair shop), workscope requested, reason for removal, NTE, required release docs, contracted TAT, warranty claim flag.
- **FR-RO-02** Status machine: `DRAFT → APPROVED → SHIPPED_TO_VENDOR → RECEIVED_BY_VENDOR → UNDER_EVALUATION → QUOTE_RECEIVED → QUOTE_APPROVED | QUOTE_REJECTED → IN_REPAIR → AWAITING_PARTS (optional loop) → REPAIRED_RELEASED → SHIPPED_BACK → RECEIVED → CLOSED`; terminal alternatives `BER`, `RETURNED_AS_IS`, `SCRAPPED`, `CANCELLED`.
- **FR-RO-03** Teardown quote capture: labour, parts, O&A, total, quoted TAT, findings, recommended outcome. Auto-approve allowed if total ≤ NTE and user has authority; otherwise route to approver.
- **FR-RO-04** Outcome recording: REPAIRED / OVERHAULED / INSPECTED_TESTED / MODIFIED / NFF / BER / RAI / SCRAP / WARRANTY.
- **FR-RO-05** BER suggestion banner when quote ≥ BER% × reference price (configurable, default 70%) — suggestion only.
- **FR-RO-06** TAT clocks computed live (shop, total, logistics) with overdue highlighting vs contracted TAT.
- **FR-RO-07** Exchange mode: core due date, core shipment link, core received date, O&A approval, BER charge.

### 4.6 Inventory
- **FR-INV-01** Inventory units: P/N, S/N or batch, qty, condition code, status (`SERVICEABLE`, `UNSERVICEABLE`, `QUARANTINE`, `QUARANTINE_SUSPECT`, `AT_VENDOR`, `IN_TRANSIT`, `INSTALLED`, `SCRAPPED`), location, owner, usage counters (TSN/CSN/TSO/CSO, user-entered), expiry.
- **FR-INV-02** Unit event history (immutable).
- **FR-INV-03** Move to `SERVICEABLE` requires: receiving inspection passed **and** at least one release/conformity document whose metadata P/N (and S/N for serialized) matches the unit — otherwise remains `QUARANTINE` with reason "Documents incomplete/mismatch". Wording must be "Documents complete", never "Airworthy".
- **FR-INV-04** Block issue of expired shelf-life items.
- **FR-INV-05** Unserviceable backlog view (units UNSERVICEABLE without open RO), aging.

### 4.7 Shipments & customs (record-keeping)
- **FR-SH-01** Shipments linked to PO/RO/EO lines or units; direction; mode; carrier; tracking; Incoterm; reason for movement (purchase, repair, return after repair, exchange core, warranty, loan).
- **FR-SH-02** Customs fields: HS code (user-entered), declared value & currency, country of origin, customs status (NOT_REQUIRED / PENDING / HELD / RELEASED), hold reason, entry reference.
- **FR-SH-03** Compliance checklist for international shipments: export classification recorded, restricted-party screening reference, DG declaration reference if any hazmat item, commercial/pro-forma invoice attached. Shipment cannot be marked SHIPPED until checklist is complete (or Quality override).
- **FR-SH-04** Milestones with timestamps: booked, picked up, departed, arrived, customs released, delivered.

### 4.8 Documents
- **FR-DOC-01** Upload files (PDF/image) with type (8130-3, EASA Form 1, CoC, Work Order/Shop Report, Commercial Invoice, Packing List, AWB, DG Declaration, Trace Statement, Other) and metadata (doc number, issuer, approval number, date, P/N, S/N/batch, qty, status/work).
- **FR-DOC-02** Link a document to many entities (unit, PO line, RO, shipment).
- **FR-DOC-03** Required-document checklist per order line; completeness indicator.
- **FR-DOC-04** Versioning; no hard delete.
- **FR-DOC-05** Watermark/label all seed documents "SYNTHETIC — NOT A REAL CERTIFICATE".

### 4.9 KPIs & dashboards
- **FR-KPI-01** Dashboard tiles: open AOGs, RO WIP aging buckets, overdue ROs, quote approvals waiting, cores due, POs late, receiving quarantines.
- **FR-KPI-02** KPI pages (definitions from file 07) filterable by date range, supplier, P/N, ATA chapter, priority.
- **FR-KPI-03** Supplier scorecard with configurable weights and grade bands.
- **FR-KPI-04** Each KPI shows its definition (tooltip) and a drill-down list of underlying records.

### 4.10 Cross-cutting
- **FR-X-01** Audit log for every create/update/state change (actor, timestamp, old/new values).
- **FR-X-02** Role-based access control.
- **FR-X-03** Global search by P/N, S/N, PO/RO number, AWB.
- **FR-X-04** Notifications (in-app) for approvals, overdue items, AOG updates.
- **FR-X-05** Configuration screen: thresholds, BER %, TAT tolerances, scorecard weights, base currency.
- **FR-X-06** Persistent disclaimer banner; seed-data generator; "reset demo data" action.

## 5. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-01 | Web app, responsive (desktop first; tablet usable in stores) |
| NFR-02 | All timestamps stored in UTC; displayed in user time zone |
| NFR-03 | Money stored as decimal + ISO 4217 currency; FX rate snapshot on conversion |
| NFR-04 | Immutable audit log; soft deletes only |
| NFR-05 | Authentication with hashed passwords or OIDC; RBAC enforced server-side |
| NFR-06 | Input validation on all forms; OWASP Top-10 aware |
| NFR-07 | Seed data contains only synthetic entities (`SYN-` P/Ns, `example.com` emails) |
| NFR-08 | Accessible (WCAG 2.1 AA target) |
| NFR-09 | Automated tests for state machines and KPI calculations |
| NFR-10 | p95 page load < 2 s with 10k units / 5k orders seed |

## 6. Conceptual data model

```
Organization 1─* User *─* Role
Supplier 1─* SupplierCertificate
Supplier 1─* SupplierCapability *─1 Part            (should-have)
Part 1─* PartAlternate
Part 1─* InventoryUnit *─1 Location
InventoryUnit 1─* UnitEvent
Aircraft 1─* UnitEvent (install/remove)
Requirement *─1 Part ; Requirement 1─* RFQLine
RFQ 1─* RFQLine ; RFQ *─* Supplier (RFQRecipient)
Quote *─1 Supplier ; Quote 1─* QuoteLine *─1 RFQLine
Order (type: PO | RO | EO) *─1 Supplier ; Order 1─* OrderLine
OrderLine *─1 Part ; OrderLine 0..1─1 InventoryUnit (RO/EO lines are unit-specific)
RepairDetail 1─1 OrderLine (RO/EO): workscope, NTE, quote, outcome, TAT dates, core fields
Approval *─1 (Order | RepairQuote)
Shipment 1─* ShipmentLine *─1 (OrderLine | InventoryUnit) ; Shipment 1─* ShipmentMilestone
Receipt 1─* ReceiptLine (inspection result, reason)
Document *─* (InventoryUnit | OrderLine | Shipment | Supplier) via DocumentLink
Invoice 1─* InvoiceLine *─1 OrderLine             (should-have)
AuditLog (entity, entity_id, action, actor, at, diff)
Notification
Setting (key/value per organization)
```

### Key entity fields (MVP)

**Part**: id, pn, pn_normalized, manufacturer_code, description, ata_chapter, part_class, is_serialized,
has_shelf_life, is_hazmat, un_number, eccn, uom, reference_price, reference_currency.

**Supplier**: id, name, type, country, asl_status, asl_status_reason, next_audit_due, contacts[], default_currency,
default_incoterm, contracted_tat_days, warranty_days.

**SupplierCertificate**: id, supplier_id, cert_type (FAA_145, EASA_145, ASA_100, AS9120, ISO9001, OTHER),
number, authority, scope, issued_on, expires_on, document_id.

**InventoryUnit**: id, part_id, serial_number, batch_number, quantity, condition_code, status, location_id,
owner, tsn, csn, tso, cso, shelf_life_expiry, docs_complete (derived), created_at.

**UnitEvent**: id, unit_id, event_type, at, actor_id, ref_entity, ref_id, aircraft_id, notes.

**Requirement**: id, number, part_id, qty, priority, need_by, required_conditions[], required_certs[],
aircraft_id, work_order_ref, location_id, status, raised_at, resolved_at.

**Order**: id, number, type (PO/RO/EO), supplier_id, status, currency, incoterm, incoterm_place, ship_to_id,
total, created_by, approved_by, approved_at, sent_at, acknowledged_at, is_post_facto, version.

**OrderLine**: id, order_id, part_id, unit_id, qty, unit_price, condition_required, certs_required[],
promised_date, received_qty, status.

**RepairDetail**: order_line_id, workscope_requested, removal_reason, nte_amount, contracted_tat_days,
shipped_to_vendor_at, received_by_vendor_at, quote_received_at, quote_labour, quote_parts, quote_oa, quote_total,
quote_tat_days, findings, quote_approved_at, quote_decision, repaired_released_at, shipped_back_at, received_at,
outcome, is_warranty_claim, is_exchange, core_due_date, core_shipped_at, core_received_at, ber_charge.

**Shipment**: id, number, direction, mode, carrier, tracking_number, incoterm, reason, origin_location,
destination_location, declared_value, currency, hs_codes[], country_of_origin, customs_status, customs_hold_reason,
customs_entry_ref, is_dg, dg_declaration_ref, screening_ref, export_classification, status, booked_at, shipped_at,
arrived_at, customs_released_at, delivered_at.

**Document**: id, doc_type, doc_number, issuer_name, issuer_approval_no, issue_date, pn, serial_or_batch, qty,
status_work, file_uri, version, is_synthetic (always true in this project), uploaded_by, uploaded_at.

## 7. Key business rules (summary)

| ID | Rule |
|---|---|
| BR-01 | Requester and approver of the same order must differ when total > threshold T1 |
| BR-02 | Orders to non-approved suppliers blocked unless Quality override (reason required, audited) |
| BR-03 | Unit cannot become SERVICEABLE without passed inspection + matching release/conformity document metadata |
| BR-04 | Expired shelf-life units cannot be issued |
| BR-05 | International shipment cannot be SHIPPED without completed compliance checklist |
| BR-06 | RO quote > NTE requires approver with authority ≥ quote total |
| BR-07 | AOG requirement without linked approved order after 24 h → escalation notification |
| BR-08 | Exchange core not received by due date → "core overdue" flag daily |
| BR-09 | Units in QUARANTINE_SUSPECT can only be released by Quality, with reason |
| BR-10 | No hard deletes; all changes audited |

## 8. Suggested technical approach (non-binding, for the agent team to decide)

- Monorepo; TypeScript end-to-end (e.g., Next.js or React + Node/NestJS API) **or** Python (Django/FastAPI) + React.
- PostgreSQL; migrations; seed script generating synthetic data with deterministic random seed.
- State machines implemented explicitly (e.g., XState or a transition table) with unit tests.
- Object storage (local disk in dev) for documents.
- KPI calculations in SQL views or a service layer with tests against fixtures.
- CI: lint, type-check, unit + integration tests; e2e smoke tests with Playwright.

## 9. MVP acceptance criteria (high level)

1. Run the full end-to-end scenario in [11-end-to-end-workflow-example.md](11-end-to-end-workflow-example.md) in
   the UI with seed data, producing the KPI values shown there (within rounding).
2. All BR-01…BR-10 enforced and covered by automated tests.
3. Disclaimer visible on every page; no screen uses the words "airworthy" or "approved for return to service" for system-derived status.
4. Audit trail shows every state change for the scenario.

## Sources

Derived from files 01–09 of this knowledge base; see [13-sources.md](13-sources.md).
