# AeroTrack v1 — Data Model

Owner: Tomasz (Data Modeler) · Task T4 · Date: 2026-11-30 · Status: draft for Wave 2 review (T6, T7)
Binding inputs: [plans/2026-11-30-v1-build.md](plans/2026-11-30-v1-build.md), [10 §6](10-mvp-requirements.md),
[02](02-spare-parts-traceability.md), [03](03-mro-workflows.md), [04](04-logistics-customs.md),
[05](05-supplier-management.md), [07](07-kpis.md), [11](11-end-to-end-workflow-example.md).

> Educational prototype — synthetic data only — not for operational or airworthiness use. Document records hold
> **user-entered reference metadata**; AeroTrack never issues, validates or certifies any release document.

v1 is a single-user, client-only React app persisting to `localStorage` through a typed repository layer
(`web/src/data`); types, validators, rules and alerts live in `web/src/domain`. All money is USD. This document is
a deliberate **v1 simplification** of the docs/10 §6 conceptual model (no Requirement/RFQ/Quote/Receipt/Invoice
entities, documents embedded on parts, one header-level promised date per PO). See §8 for the v2 Postgres path.

## 1. Conventions

| Topic | Rule |
|---|---|
| Record ids | `string`, `<prefix>_<12 chars [a-z0-9]>`, generated client-side, immutable. Prefixes: `sup`, `po`, `pol` (PO line), `sp` (spare part), `doc`, `ro`, `sh`, `act`. Seed ids are deterministic (§7.1). |
| Business numbers | Separate from `id`, unique per collection, immutable after create. `SUP-NNNN`, `PO-YY-NNNN`, `RO-YY-NNNN`, `SH-YY-NNNN` (`YY` = 2-digit year of creation). Next number = highest existing sequence for that prefix+year + 1, zero-padded to 4. Regex: `^SUP-\d{4}$`, `^(PO|RO|SH)-\d{2}-\d{4}$`. |
| Calendar dates | `string` `'YYYY-MM-DD'` (type alias `IsoDate`). Business dates (order, promised, sent, completed…) are dates, not instants. Day differences are computed by parsing both as UTC midnight (DST-safe); "today" = the user's local calendar date. |
| Timestamps | `string` full ISO 8601 UTC `'YYYY-MM-DDTHH:mm:ss.sssZ'` (alias `IsoDateTime`) from `new Date().toISOString()`. Every stored record has `createdAt` and `updatedAt` (set by the repository, never by forms). |
| Money | `number` in USD, ≥ 0, ≤ 99,999,999.99, rounded to 2 decimals on write (`Math.round(x*100)/100`). PO also stores `currency: 'USD'` (literal) so v2 multi-currency is additive. |
| Enums | TypeScript string unions, values `UPPER_SNAKE`; display labels only via the label maps in §4. |
| Optional fields | `field?: T` — omitted (not `null`, not `''`) when empty. Validators trim strings; an empty string becomes `undefined`. |
| Text limits | Short text ≤ 120 chars; `description` ≤ 200; `notes`/long text ≤ 2,000. |
| Synthetic guard | Contact emails must end `@example.com` or `@example.org`; `aircraftRef` must match `^XX-SYN\d{2}$`. Seed P/Ns follow `SYN-` (§7). |

`BaseRecord = { id: string; createdAt: IsoDateTime; updatedAt: IsoDateTime }` — every entity below extends it.

## 2. Entities

### 2.1 Supplier (`suppliers[]`)
| Field | TS type | Req | Validation / constraint | Notes |
|---|---|---|---|---|
| number | string | Y | `SUP-NNNN`, unique | e.g. `SUP-0004` |
| name | string | Y | 2–120, unique (case-insensitive) | Seed names end "(fictional)" |
| type | SupplierType | Y | enum | DISTRIBUTOR / OEM / REPAIR_STATION / LOGISTICS |
| approvalStatus | SupplierApprovalStatus | Y | enum | ASL status (docs/05 §2) |
| approvalNotes | string | N | ≤ 2,000 | Restrictions, e.g. "Consumables only" |
| country | string | Y | ISO 3166-1 alpha-2, `^[A-Z]{2}$` | |
| city | string | N | ≤ 120 | |
| contactName | string | Y | 2–120 | Fictional person |
| contactEmail | string | Y | email; domain `example.com`/`example.org` | |
| contactPhone | string | N | ≤ 40 | Seed uses `+00 000 0000 NNN` |
| certifications | string | N | ≤ 2,000 | Free text, user-entered (e.g. "FAA Part 145; EASA Part-145 (synthetic)") |
| contractedTatDays | number | N | integer 1–730 | Repair TAT target; default for new ROs |
| qualityRating | number | Y | integer 1–5 | Buyer's subjective rating, shown on scorecard |
| notes | string | N | ≤ 2,000 | |

### 2.2 PurchaseOrder (`purchaseOrders[]`) with embedded `lines[]`
| Field | TS type | Req | Validation / constraint | Notes |
|---|---|---|---|---|
| number | string | Y | `PO-YY-NNNN`, unique | |
| supplierId | string | Y | must reference existing Supplier | |
| status | PoStatus | Y | enum; status/date rules below | |
| priority | Priority | Y | enum | AOG / CRITICAL / ROUTINE |
| orderDate | IsoDate | Y | | Date PO raised |
| promisedDeliveryDate | IsoDate | Y | ≥ orderDate | Supplier promise (header level in v1) |
| actualDeliveryDate | IsoDate | N | ≥ orderDate; required when status ∈ {RECEIVED, CLOSED}; forbidden when DRAFT/PENDING_APPROVAL/APPROVED | Drives OTD |
| currency | `'USD'` | Y | literal | |
| lines | PurchaseOrderLine[] | Y | ≥ 1 line, ≤ 50 | |
| shippingCost | number | N | money | Freight/AOG premium, included in total |
| aircraftRef | string | N | `^XX-SYN\d{2}$` | |
| supplierOverrideReason | string | N | required (≥ 10 chars) to leave DRAFT if supplier approvalStatus ∉ {APPROVED, CONDITIONAL} (BR-02 light) | |
| notes | string | N | ≤ 2,000 | |
| *total* | number | derived | Σ line totals + (shippingCost ?? 0), 2 dp | **Never stored**; computed by `poTotal()` |

**PurchaseOrderLine** (embedded, no BaseRecord timestamps): `id` (`pol_…`), `partNumber` (Y, `^[A-Z0-9][A-Z0-9-]{2,39}$`,
stored upper-case), `description` (Y, 2–200), `quantity` (Y, integer 1–9,999), `unitPrice` (Y, money),
`condition` (Y, ConditionCode), `receivedQuantity` (N, integer 0..quantity; required = quantity when PO RECEIVED/CLOSED).
Derived `lineTotal = round2(quantity × unitPrice)`.

### 2.3 SparePart — inventory record (`spareParts[]`)
| Field | TS type | Req | Validation / constraint | Notes |
|---|---|---|---|---|
| partNumber | string | Y | `^[A-Z0-9][A-Z0-9-]{2,39}$`, upper-case | Search key `pnKey = upper(pn).replace(/[\s-]/g,'')` derived, not stored (FR-MD-02) |
| isSerialized | boolean | Y | | Rotables, engines: true; consumables: false |
| serialNumber | string | N | required if isSerialized; 2–40; (partNumber, serialNumber) unique | |
| batchNumber | string | N | ≤ 40; only when !isSerialized | Seed `LOT-SYN-YYYYMM-NN` |
| description | string | Y | 2–200 | |
| ataChapter | string | N | `^\d{2}$` | e.g. `'29'` |
| quantity | number | Y | integer ≥ 0; must be 1 if isSerialized | |
| unitOfMeasure | UnitOfMeasure | Y | enum | |
| condition | ConditionCode | Y | enum | Commercial label, not a regulatory status |
| location | string | Y | 2–60 | Station-zone-bin, e.g. `IST-R-04-B`; `XX-SYN07` style text allowed for INSTALLED |
| status | PartStatus | Y | enum; rules below | |
| documents | PartDocument[] | Y | may be empty; ≤ 20 | |
| unitCost | number | Y | money | Stock valuation (USD) |
| aircraftRef | string | N | `^XX-SYN\d{2}$`; required when INSTALLED | |
| notes | string | N | ≤ 2,000 | Quarantine reason goes here |
| *documentStatus* | DocumentStatus | derived | DOCUMENTS_COMPLETE if ≥ 1 document of type FAA_8130_3, EASA_FORM_1 or COC; else DOCUMENTS_MISSING | Data-completeness indicator only |

**PartDocument** (embedded): `id` (`doc_…`), `type` (Y, DocumentType), `reference` (Y, 2–60, e.g. `SYN-8130-55190`),
`issueDate` (N, IsoDate ≤ today), `notes` (N). Metadata only; no file upload in v1. UI shows "SYNTHETIC — NOT A
REAL CERTIFICATE" next to seed document references.

**Status rule (BR-03 light):** status IN_STOCK or RESERVED requires `documentStatus = DOCUMENTS_COMPLETE`; otherwise
the validator rejects with "Documents missing — keep in Quarantine". QUARANTINE requires `notes` (reason).
DATA_MISMATCH (P/N/S/N comparison against document metadata) is deferred to v2 when documents carry P/N/S/N.

### 2.4 RepairOrder (`repairOrders[]`)
| Field | TS type | Req | Validation / constraint | Notes |
|---|---|---|---|---|
| number | string | Y | `RO-YY-NNNN`, unique | |
| itemType | RepairItemType | Y | enum ENGINE / COMPONENT | |
| partNumber | string | Y | P/N regex as 2.3 | |
| serialNumber | string | Y | 2–40 | ROs are always unit-specific |
| description | string | Y | 2–200 | |
| sparePartId | string | N | references SparePart with same P/N + S/N | Engines may have no inventory record |
| vendorId | string | Y | references Supplier (type REPAIR_STATION or OEM recommended) | |
| status | RoStatus | Y | enum; status/date rules below | |
| priority | Priority | Y | enum | |
| workscope | string | Y | 2–200 | e.g. "Repair/overhaul as required per CMM" |
| removalReason | string | Y | 2–200 | |
| removalDate | IsoDate | N | ≤ sentDate | Total-TAT start (docs/07) |
| sentDate | IsoDate | N | required from SHIPPED_TO_VENDOR on | |
| vendorReceivedDate | IsoDate | N | ≥ sentDate; required from RECEIVED_BY_VENDOR on | **Shop TAT start** |
| quoteReceivedDate | IsoDate | N | ≥ vendorReceivedDate; required from QUOTE_RECEIVED on (except BER/CANCELLED) | |
| quoteApprovedDate | IsoDate | N | ≥ quoteReceivedDate; required from QUOTE_APPROVED on | Customer-delay window |
| expectedCompletionDate | IsoDate | Y | ≥ sentDate if set | Default vendorReceivedDate (or today) + contractedTatDays |
| completedDate | IsoDate | N | ≥ vendorReceivedDate; required from REPAIRED_RELEASED on | **Shop TAT stop** (vendor release) |
| returnedDate | IsoDate | N | ≥ completedDate; required for RECEIVED/CLOSED | Unit back in owner stock (Total-TAT stop) |
| contractedTatDays | number | N | integer 1–730 | Snapshot of supplier value at create |
| estimatedCost | number | Y | money | Budget / NTE amount |
| quotedCost | number | N | money; required from QUOTE_RECEIVED on | > estimatedCost → UI warning "Quote exceeds NTE" |
| finalCost | number | N | money; required for CLOSED | Used in spend & cost ratio |
| outcome | RepairOutcome | N | required for CLOSED, BER, RETURNED_AS_IS, SCRAPPED | |
| aircraftRef | string | N | `^XX-SYN\d{2}$` | Aircraft the unit was removed from |
| supplierOverrideReason | string | N | as PO (BR-02 light) | |
| notes | string | N | ≤ 2,000 | |

Status order (for "required from … on"): DRAFT < APPROVED < SHIPPED_TO_VENDOR < RECEIVED_BY_VENDOR < UNDER_EVALUATION
< QUOTE_RECEIVED < QUOTE_APPROVED < IN_REPAIR ⇄ AWAITING_PARTS < REPAIRED_RELEASED < SHIPPED_BACK < RECEIVED < CLOSED.
Concluded (terminal) set: `CLOSED, BER, RETURNED_AS_IS, SCRAPPED, CANCELLED`. Transition rules are owned by T2
(Lucas); v1 validators enforce the status↔date consistency above, not the transition graph.

### 2.5 Shipment (`shipments[]`)
| Field | TS type | Req | Validation / constraint | Notes |
|---|---|---|---|---|
| number | string | Y | `SH-YY-NNNN`, unique | |
| direction | ShipmentDirection | Y | enum INBOUND / OUTBOUND | |
| mode | ShipmentMode | Y | enum | |
| reason | ShipmentReason | Y | enum | Reason for movement (FR-SH-01) |
| carrier | string | Y | 2–120 | Free text; seed uses LOGISTICS supplier names |
| trackingNumber | string | Y | `^[A-Z0-9-]{3,40}$` | Seed AWB `000-SYNNNNNN` |
| origin / destination | string | Y | 2–60 each; must differ | Format `City (IATA)`, e.g. `Istanbul (IST)` |
| isInternational | boolean | Y | | Enables compliance fields |
| status | ShipmentStatus | Y | enum | |
| customsStatus | CustomsStatus | Y | enum; NOT_REQUIRED allowed only if !isInternational | |
| customsHoldReason | string | N | required when customsStatus = HELD | |
| shipDate | IsoDate | Y | | Planned or actual dispatch |
| expectedDeliveryDate | IsoDate | Y | ≥ shipDate | |
| actualDeliveryDate | IsoDate | N | ≥ shipDate; required iff status = DELIVERED | |
| purchaseOrderId | string | N | references PO; **not both** with repairOrderId | |
| repairOrderId | string | N | references RO | |
| incoterm | Incoterm | N | enum | |
| incotermPlace | string | N | ≤ 60 | e.g. "Frankfurt" |
| declaredValue | number | N | money | Customs value (USD), user-entered |
| isDangerousGoods | boolean | Y | | User-entered flag; AeroTrack does not classify DG |
| dgDeclarationRef | string | N | required when isDangerousGoods and status ≠ BOOKED | Reference only |
| exportClassification | string | N | ≤ 60; required when isInternational and status ≠ BOOKED | "user-entered, informational" |
| screeningRef | string | N | ≤ 60; same requirement as above | Restricted-party screening reference (BR-05 light) |
| notes | string | N | ≤ 2,000 | |

### 2.6 ActivityLogEntry (`activity[]`, append-only)
| Field | TS type | Req | Validation / constraint | Notes |
|---|---|---|---|---|
| id | string | Y | `act_…` | No updatedAt (immutable) |
| at | IsoDateTime | Y | | Event time |
| actor | string | Y | v1 constant `'Demo user'` | Forward-compatible with v2 auth |
| entity | EntityType | Y | enum | |
| entityId | string | Y | | May point to a deleted record |
| entityLabel | string | Y | | Business number or `P/N S/N` snapshot, survives delete |
| action | ActivityAction | Y | CREATE / UPDATE / DELETE / STATUS_CHANGE | STATUS_CHANGE wins if status changed in the same save |
| fromStatus / toStatus | string | N | required for STATUS_CHANGE | |
| summary | string | Y | ≤ 300 | e.g. "Status Quote received → Quote approved" |

Written only by the repository on every create/update/delete. Retention: newest 500 entries (oldest dropped) to
bound storage; v2 moves to an unbounded `audit_log` table.

### 2.7 Alert — DERIVED, never stored
`Alert = { id: string /* `${type}:${entityId}` (stable) */; type: AlertType; severity: AlertSeverity; entity: EntityType;
entityId: string; entityLabel: string; title: string; dueDate: IsoDate; daysOverdue?: number; daysUntil?: number }` —
exactly one of `daysOverdue` (> 0) or `daysUntil` (≥ 0) is set. Computed by `deriveAlerts(state, today)`; sorted
severity desc, then daysOverdue desc, then dueDate asc. Window and threshold constants: `DUE_SOON_DAYS = 7`,
`QUOTE_PENDING_DAYS = 2` (docs/11 B10, 48 h).

| AlertType | Condition | dueDate | Severity |
|---|---|---|---|
| PO_OVERDUE | PO status ∈ {APPROVED, SENT, ACKNOWLEDGED, PARTIALLY_RECEIVED}, no actualDeliveryDate, promised < today | promised | CRITICAL if AOG or > 7 d late, else WARNING |
| PO_DUE_SOON | same statuses, today ≤ promised ≤ today + 7 | promised | WARNING if AOG, else INFO |
| RO_OVERDUE | RO not concluded, no completedDate, expectedCompletionDate < today | expected | as PO_OVERDUE |
| RO_DUE_SOON | RO not concluded, no completedDate, due within 7 d | expected | as PO_DUE_SOON |
| RO_QUOTE_PENDING | status QUOTE_RECEIVED and quoteReceivedDate + 2 ≤ today | quoteReceived + 2 | WARNING (CRITICAL if AOG) |
| SHIPMENT_OVERDUE | status ∉ {DELIVERED, CANCELLED}, expectedDeliveryDate < today | expected | as PO_OVERDUE, priority from linked PO/RO (else ROUTINE) |
| SHIPMENT_DUE_SOON | status ∉ {DELIVERED, CANCELLED}, due within 7 d | expected | as PO_DUE_SOON |
| CUSTOMS_HOLD | customsStatus = HELD | expectedDeliveryDate | WARNING (CRITICAL if linked AOG) |

## 3. Relationships and referential rules

```mermaid
erDiagram
    SUPPLIER ||--o{ PURCHASE_ORDER : "supplierId"
    SUPPLIER ||--o{ REPAIR_ORDER : "vendorId"
    PURCHASE_ORDER ||--|{ PURCHASE_ORDER_LINE : "embeds lines[]"
    SPARE_PART ||--o{ PART_DOCUMENT : "embeds documents[]"
    SPARE_PART |o--o{ REPAIR_ORDER : "sparePartId (optional)"
    PURCHASE_ORDER |o--o{ SHIPMENT : "purchaseOrderId (optional)"
    REPAIR_ORDER |o--o{ SHIPMENT : "repairOrderId (optional)"
    ACTIVITY_LOG_ENTRY }o--|| ANY_ENTITY : "entity + entityId (polymorphic, soft)"
    ALERT }o--|| ANY_ENTITY : "derived at read time"
```

| On delete of | Rule | Reason |
|---|---|---|
| Supplier | **Blocked** while any PO or RO references it ("Supplier has N orders") | Preserves order history and scorecards |
| PurchaseOrder | Allowed (user requirement); linked shipments get `purchaseOrderId` removed; DELETE activity written | Shipment remains a valid logistics record |
| RepairOrder | Allowed; linked shipments get `repairOrderId` removed; linked SparePart unchanged | |
| SparePart | Allowed; ROs referencing it get `sparePartId` removed (P/N + S/N text remain) | |
| Shipment | Allowed; nothing references it | |
| ActivityLogEntry | Never deleted by users (only by retention cap or "Reset demo data") | Audit integrity |

All cascades run in one repository write (single `localStorage.setItem`), so state is never half-updated.
v1 uses hard delete + audit entry; this deviates from BR-10 (soft delete) — see Open points.

## 4. Enumerations and display labels

| Enum | Values → label |
|---|---|
| SupplierType | DISTRIBUTOR Distributor · OEM OEM / manufacturer · REPAIR_STATION Repair station · LOGISTICS Logistics provider |
| SupplierApprovalStatus | PENDING Pending · APPROVED Approved · CONDITIONAL Conditional · SUSPENDED Suspended · DISQUALIFIED Disqualified |
| Priority | AOG AOG (aircraft on ground) · CRITICAL Critical · ROUTINE Routine |
| PoStatus | DRAFT Draft · PENDING_APPROVAL Pending approval · APPROVED Approved · SENT Sent to supplier · ACKNOWLEDGED Acknowledged · PARTIALLY_RECEIVED Partially received · RECEIVED Received · CLOSED Closed · CANCELLED Cancelled |
| ConditionCode | NE New · NS New surplus · FN Factory new · OH Overhauled · SV Serviceable (commercial code) · RP Repaired · IT Inspected/tested · AR As removed · US Unserviceable · BER Beyond economical repair · SCR Scrap |
| UnitOfMeasure | EA Each · SET Set · KIT Kit · L Litre · KG Kilogram · M Metre |
| PartStatus | IN_STOCK In stock · RESERVED Reserved · INSTALLED Installed · AT_REPAIR At repair vendor · QUARANTINE Quarantine · SCRAPPED Scrapped |
| DocumentType | FAA_8130_3 FAA 8130-3 (reference) · EASA_FORM_1 EASA Form 1 (reference) · COC Certificate of conformity (reference) · WORK_ORDER Work order / shop report · TRACE_STATEMENT Trace statement · OTHER Other |
| DocumentStatus (derived) | DOCUMENTS_COMPLETE Documents complete · DOCUMENTS_MISSING Documents missing |
| RepairItemType | ENGINE Engine · COMPONENT Component |
| RoStatus | DRAFT Draft · APPROVED Approved · SHIPPED_TO_VENDOR Shipped to vendor · RECEIVED_BY_VENDOR Received by vendor · UNDER_EVALUATION Under evaluation · QUOTE_RECEIVED Quote received · QUOTE_APPROVED Quote approved · IN_REPAIR In repair · AWAITING_PARTS Awaiting parts · REPAIRED_RELEASED Released by vendor · SHIPPED_BACK Shipped back · RECEIVED Received back · CLOSED Closed · BER Beyond economical repair · RETURNED_AS_IS Returned as-is · SCRAPPED Scrapped · CANCELLED Cancelled |
| RepairOutcome | REPAIRED Repaired · OVERHAULED Overhauled · INSPECTED_TESTED Inspected/tested · NFF No fault found · BER Beyond economical repair · RETURNED_AS_IS Returned as-is · SCRAPPED Scrapped · WARRANTY Warranty repair |
| ShipmentDirection | INBOUND Inbound · OUTBOUND Outbound |
| ShipmentMode | AIR_EXPRESS Air express (courier) · AIR_NFO Airline counter-to-counter / NFO · AIR_FREIGHT Air freight · ON_BOARD_COURIER On-board courier · ROAD Road · SEA Sea |
| ShipmentReason | PURCHASE Purchase · REPAIR Repair and return · RETURN_AFTER_REPAIR Return after repair · EXCHANGE_CORE Exchange core · WARRANTY Warranty · LOAN Loan · OTHER Other |
| ShipmentStatus | BOOKED Booked · PICKED_UP Picked up · IN_TRANSIT In transit · ARRIVED Arrived · DELIVERED Delivered · EXCEPTION Exception · CANCELLED Cancelled |
| CustomsStatus | NOT_REQUIRED Not required · PENDING Pending · HELD Held · RELEASED Released |
| Incoterm | EXW · FCA · CPT · CIP · DAP · DPU · DDP · FAS · FOB · CFR · CIF (Incoterms® 2020 codes as labels) |
| EntityType | SUPPLIER Supplier · PURCHASE_ORDER Purchase order · SPARE_PART Spare part · REPAIR_ORDER Repair order · SHIPMENT Shipment |
| ActivityAction | CREATE Created · UPDATE Updated · DELETE Deleted · STATUS_CHANGE Status changed |
| AlertSeverity | CRITICAL Critical · WARNING Warning · INFO Info |
| AlertType | PO_OVERDUE PO delivery overdue · PO_DUE_SOON PO delivery due soon · RO_OVERDUE Repair overdue · RO_DUE_SOON Repair due soon · RO_QUOTE_PENDING Repair quote awaiting approval · SHIPMENT_OVERDUE Shipment overdue · SHIPMENT_DUE_SOON Shipment due soon · CUSTOMS_HOLD Customs hold |

Wording check: no label states or implies airworthiness, eligibility or release for flight; release-document types
are labelled "(reference)" because AeroTrack only records their numbers.

## 5. Persistence layout and migration

Single key **`aerotrack:v1`**, value `JSON.stringify(PersistedState)`:
```ts
interface PersistedState {
  schemaVersion: number;      // 1 for this document
  seededAt: IsoDateTime;      // when seed was generated; "today" anchor for relative seed dates
  suppliers: Supplier[]; purchaseOrders: PurchaseOrder[]; spareParts: SparePart[];
  repairOrders: RepairOrder[]; shipments: Shipment[]; activity: ActivityLogEntry[];
}
```
- **Load:** key missing → generate seed (§7) and save. Parse error, failed validation, or `schemaVersion` > current →
  copy raw value to `aerotrack:v1:backup` and show a "Data could not be loaded — Reset demo data" notice (never
  silently discard). `schemaVersion` < current → apply `migrations[n]` (pure `(s) => s`, n → n+1) in order, then save.
- **Write:** repository mutates an in-memory copy, validates, appends activity, then writes the whole object once.
- **Reset demo data:** removes the key and re-seeds with a fresh `today` anchor.
- Theme preference is UI state, stored separately under `aerotrack:theme` (not part of the domain state).
- Size: ~100 records + 500 activity entries ≈ < 300 KB, well under the ~5 MB browser quota.
- Migration rules: forward-only; every enum change bumps `schemaVersion` and updates the seed; key name stays
  `aerotrack:v1` for the whole v1 line.

## 6. KPI field mapping (dashboard)

| KPI | Computation (fields) | Notes |
|---|---|---|
| Total purchase orders | count(purchaseOrders where status ≠ CANCELLED) | Filterable by orderDate range |
| Open repair orders | count(repairOrders where status ∉ concluded set §2.4 and ≠ DRAFT) | DRAFT shown separately |
| Overdue deliveries | count(PO_OVERDUE alerts) — PO status open, no actualDeliveryDate, promisedDeliveryDate < today | Shipments overdue shown in Alerts, not double-counted |
| Procurement spend (USD) | Σ poTotal(po) for status ∈ {APPROVED … CLOSED}, by orderDate month/supplier | Committed spend incl. shippingCost; repair spend = Σ RO finalCost (separate series) |
| Average repair TAT (days) | mean(completedDate − vendorReceivedDate) over ROs with both dates; split ENGINE/COMPONENT | docs/07 Shop TAT. Secondary: excl. customer delay = − (quoteApprovedDate − quoteReceivedDate); Total TAT = returnedDate − removalDate |
| Supplier on-time delivery % | per supplier: count(POs with actualDeliveryDate ≤ promisedDeliveryDate + tol) / count(POs with actualDeliveryDate); tol = 0 d AOG, 2 d otherwise | docs/07 OTD at PO (not line) level in v1 |
| Supplier scorecard extras | % ROs within contracted TAT (shop TAT excl. delay ≤ contractedTatDays), avg days late, qualityRating | Inputs for Ingrid's performance page |

docs/11 check (date granularity): Shop TAT 2026-03-09 → 04-01 = **23 d** ✔; Total TAT 03-02 → 04-07 = **36 d** ✔;
quote delay 03-13 → 03-18 = 5 d (docs/11: 4.7 d with times), so Shop TAT excl. delay = 18 d (docs/11: 18.3 d) —
accepted v1 rounding `[ASSUMPTION]`; still "within contract 21 d".

## 7. Synthetic seed-data specification

### 7.1 Generation rules
- Deterministic: PRNG `mulberry32(20260302)`; ids `<prefix>_seed<NNNN>` (scenario records use fixed ids, e.g.
  `ro_scn0127`). Same `today` ⇒ byte-identical seed.
- Dates: **relative records** use `today ± offset` (offsets below) so overdue, due-soon and completed items always
  exist. **docs/11 scenario records keep their absolute 2026 dates** (exact reproduction; they are history).
- Generated numbers start at `-0001` per prefix with YY of their orderDate/sentDate/shipDate; scenario numbers
  (PO-26-0318, RO-26-0127, SH-26-0101/0109/0144) are fixed and never collide.
- Naming: P/N `SYN-<FAM>-NNNNN-NN`, S/N `SYN-<FAM>-NNNN`, lots `LOT-SYN-YYYYMM-NN`, aircraft `XX-SYN01…XX-SYN12`,
  docs `SYN-8130-NNNNN` / `SYN-F1-NNNNN` / `SYN-COC-NNNNN` / `SYN-WO-NNNNN` / `SYN-TS-NNNNN`, AWB `000-SYNNNNNN`,
  emails `first.l@example.com`, company names end "(fictional)". Real IATA codes allowed (IST, FRA, MIA, IAH, LHR,
  CDG, SIN, AMS). Families: HP hydraulics, FCV valves, AVN avionics, LG landing gear, ENG engines, APU, BRK brakes, SEAL
  consumables. Prices plausible, invented (consumables 15–900; rotables 4,000–90,000; engine repairs 0.8–4.5 M).

### 7.2 docs/11 scenario records (must match exactly)
| Record | Key values |
|---|---|
| SUP-0001 Mainline Aero Parts GmbH (fictional) | DISTRIBUTOR, DE, APPROVED, "ASA-100; AS9120 (synthetic)", contact Lena Vogt `lena.v@example.com` |
| SUP-0002 Atlantic Rotables Exchange Inc. (fictional) | DISTRIBUTOR, US, APPROVED |
| SUP-0003 QuickParts Trading (fictional) | DISTRIBUTOR, GB, CONDITIONAL, approvalNotes "Consumables only" |
| SUP-0004 Gulf Coast Hydraulics Repair LLC (fictional) | REPAIR_STATION, US, APPROVED, "FAA Part 145; EASA Part-145 (synthetic)", contractedTatDays 21 |
| PO-26-0318 | SUP-0001, AOG, RECEIVED, order 2026-03-02, promised 2026-03-03, actual 2026-03-03, 1 × SYN-HP-30421-03 "Engine-driven hydraulic pump" OH @ 36,900.00, shippingCost 1,450.00 (total 38,350.00), aircraftRef XX-SYN07 |
| RO-26-0127 | COMPONENT, SYN-HP-30421-03 / SYN-HP-1187, vendor SUP-0004, CLOSED, priority ROUTINE (the AOG was resolved by the purchase), workscope "Repair/overhaul as required per CMM", removalReason "Low output pressure — fault confirmed", removal 03-02, sent 03-05, vendorReceived 03-09, quoteReceived 03-13, quoteApproved 03-18, expected 03-30, completed 04-01, returned 04-07, contractedTat 21, estimated 16,000.00, quoted 14,700.00, final 14,700.00, outcome OVERHAULED, aircraftRef XX-SYN07 |
| SH-26-0101 | INBOUND, AIR_NFO, PURCHASE, Frankfurt (FRA) → Istanbul (IST), AWB 000-SYN00101, ship 03-02, expected 03-03, actual 03-03, DELIVERED, customs RELEASED, FCA Frankfurt, declared 36,900.00, DG no, → PO-26-0318 |
| SH-26-0109 | OUTBOUND, AIR_FREIGHT, REPAIR, Istanbul (IST) → Houston (IAH), ship 03-05, expected 03-08, actual 03-09, DELIVERED, customs RELEASED (notes: hold 03-07 → 03-09 "civil aircraft certification statement missing on commercial invoice"), declared 12,000.00, exportClassification "ECCN 9A991 (user-entered)", screeningRef SCR-26-0451, DG no, → RO-26-0127 |
| SH-26-0144 | INBOUND, AIR_FREIGHT, RETURN_AFTER_REPAIR, Houston (IAH) → Istanbul (IST), ship 04-02, expected 04-06, actual 04-06, DELIVERED, RELEASED, → RO-26-0127 |
| Spare part SYN-HP-1187 | SYN-HP-30421-03, serialized, ATA 29, OH, IN_STOCK, IST-R-04-B, docs FAA_8130_3 SYN-8130-55190 (2026-04-01) + WORK_ORDER SYN-WO-55190, unitCost 14,700.00 |
| Spare part SYN-HP-2290 | SYN-HP-30421-03, serialized, ATA 29, OH, INSTALLED, aircraftRef XX-SYN07, doc EASA_FORM_1 SYN-F1-77812, unitCost 36,900.00 |

Activity seed includes the docs/11 §6 audit lines as STATUS_CHANGE entries with their exact timestamps.

### 7.3 Other suppliers (6)
SUP-0005 Kestrel Turbine Services Ltd (fictional) REPAIR_STATION GB, engines, TAT 90 · SUP-0006 Anatolia Avionics
Repair A.Ş. (fictional) REPAIR_STATION TR, TAT 14 · SUP-0007 Lumen Aerostructures SAS (fictional) OEM FR, TAT 30 ·
SUP-0008 Tidewater Aero Supply Pte. Ltd. (fictional) DISTRIBUTOR SG, **PENDING** · SUP-0009 Bluewing Air Logistics BV
(fictional) LOGISTICS NL · SUP-0010 Cobalt Precision Bearings Inc. (fictional) OEM US, **SUSPENDED** (demonstrates
BR-02 override). qualityRating spread 2–5.

### 7.4 Counts and status/date mix (offsets in days from today; d = today)
| Collection | Count | Mix (status × date offset) |
|---|---|---|
| Suppliers | 10 | 7 APPROVED, 1 CONDITIONAL, 1 PENDING, 1 SUSPENDED |
| Purchase orders | 25 (24 + PO-26-0318) | DRAFT 2 · PENDING_APPROVAL 2 · APPROVED 2 (promised d+20/d+30) · SENT 3 (d+10, d+14, **d+5**) · ACKNOWLEDGED 5 (**overdue d−3 AOG, d−9, d−15**; **due d+2, d+6**) · PARTIALLY_RECEIVED 1 (**d−5**, received 1 of 4) · RECEIVED 6 (incl. scenario; 2 late: actual = promised +4/+6) · CLOSED 3 · CANCELLED 1. Priority: 3 AOG, 5 CRITICAL, 17 ROUTINE. orderDate d−120…d−1; 1–4 lines each; ≥ 1 PO per non-LOGISTICS supplier except SUP-0010 (only a DRAFT with override reason) |
| Spare parts | 30 | IN_STOCK 13 · RESERVED 3 · INSTALLED 3 (XX-SYN03/07/11) · AT_REPAIR 6 (= open component ROs) · QUARANTINE 3 (2 "Documents missing", 1 "Suspect — paperwork inconsistent, referred to Quality") · SCRAPPED 2. 8 non-serialized consumables with lots, qty 5–200. All IN_STOCK/RESERVED have a release/CoC reference |
| Repair orders | 15 (11 COMPONENT + 4 ENGINE) | DRAFT 1 · APPROVED 1 · SHIPPED_TO_VENDOR 1 · RECEIVED_BY_VENDOR 1 · UNDER_EVALUATION 1 (ENGINE) · QUOTE_RECEIVED 1 (quoteReceived **d−4** → quote-pending alert) · IN_REPAIR 2 (ENGINE expected **d+5**; COMPONENT **d−6** overdue) · AWAITING_PARTS 1 (ENGINE, **d−12** overdue) · REPAIRED_RELEASED 1 · SHIPPED_BACK 1 · CLOSED 3 (scenario; ENGINE shop TAT 96 d vs 90; COMPONENT 12 d vs 14) · BER 1 (quoted ≥ 70 % of unitCost, outcome BER). One COMPONENT RO **due d+3** |
| Shipments | 15 (12 + 3 scenario) | BOOKED 2 (ship d+1, **due d+4**) · PICKED_UP 1 · IN_TRANSIT 3 (1 **overdue d−2**) · ARRIVED 2 (1 customs **HELD** "Commercial invoice value query", 1 PENDING) · DELIVERED 3 (1 late) + 3 scenario · EXCEPTION 1 ("Packaging damage reported"). 7 linked to POs, 5 to ROs; 1 ENGINE shipment ROAD, isDangerousGoods true, dgDeclarationRef "SYN-DGD-00012 (user-entered)"; 9 international |
| Activity | ~120 | 1 CREATE per record at its createdAt + STATUS_CHANGE trail for the scenario RO and 10 other records |

Seed invariants (unit-tested): every alert type in §2.7 occurs ≥ 1×; every enum value of PoStatus, RoStatus,
ShipmentStatus, PartStatus appears ≥ 1×; all records pass validators; KPI functions return the docs/11 values for
the scenario records.

## 8. Future Postgres mapping (v2, Supabase)

Tables plural snake_case (`suppliers`, `purchase_orders`, `purchase_order_lines`, `spare_parts` → `inventory_units`,
`documents` + `document_links`, `repair_orders`, `shipments`, `audit_log`); PK `uuid` (`id`), v1 ids kept in
`legacy_id` for import; `IsoDate` → `date`, `IsoDateTime` → `timestamptz` UTC; money → `numeric(14,2)` + `currency`
(+ `fx_rate`, `fx_rate_at`); enums → check constraints; add `organization_id`, `created_by`, `updated_by`,
`deleted_at` (soft delete, BR-10); per-status `<event>_at` timestamps and `unit_events` per docs/10 §6; RLS per
organization. RO may fold into `orders(type)` + `repair_details` — decision for Viktor's ADR.

## 9. Open points
- BR-10: v1 hard delete (user requirement "delete POs") vs no-hard-delete rule → Priya/Harald to confirm.
- Should user-entered P/Ns be forced to the `SYN-` prefix (guardrail) or only recommended? → Harald.
- "Overdue deliveries" KPI scope (POs only vs POs + shipments) → Ingrid/Priya.
