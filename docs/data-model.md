# AeroTrack v1 — Data Model

Owner: Tomasz (Data Modeler) · Tasks T4 → **T4b** (aligned to implementation) · Date: 2026-11-30 · Status: as-built v1
Implemented truth: `web/src/domain/{types,labels,validation,rules,constants,ids,workflows,alerts}.ts`,
`web/src/data/{store,persistence,storage,seed}.ts`, `web/src/lib/kpi.ts`. Decisions: [ADR-0004](decisions/ADR-0004-v1-wave1-conflict-resolutions.md)
D1–D11, domain reviews [FD-1..FD-8, C1–C4](reviews/domain/v1-domain-review.md), [procurement](reviews/domain/v1-procurement-review.md),
[repair](reviews/domain/v1-repair-review.md), [logistics](reviews/domain/v1-logistics-review.md); API: [T10 handoff](handoffs/T10-data-layer-api.md).
Research: [10 §6](10-mvp-requirements.md), [02](02-spare-parts-traceability.md), [03](03-mro-workflows.md), [04](04-logistics-customs.md), [07](07-kpis.md), [11](11-end-to-end-workflow-example.md).

> Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for
> operational use. Document records hold **user-entered reference metadata**; AeroTrack never issues, verifies or
> certifies any release document.

v1 is a single-user, client-only React app persisting to `localStorage` through a typed store (`web/src/data`); types,
validators, rules and alerts live in `web/src/domain` (no React). All money is USD. This is a deliberate **v1
simplification** of the docs/10 §6 model (no Requirement/RFQ/Quote/Receipt/Invoice entities, documents embedded on
parts, header-level promised date per PO). Statuses and transitions follow the BA document (ADR-0004 D1); this
document owns field shapes and collection names (D9). §8 gives the v2 Postgres path; §9 lists changes since review.

## 1. Conventions
| Topic | Rule (as implemented) |
|---|---|
| Record ids | `<prefix>_<12 chars [a-z0-9]>` from `crypto.getRandomValues` (`ids.ts newId`), immutable. Prefixes `sup`, `po`, `pol` (PO line), `sp`, `doc`, `ro`, `sh`, `act`. Seed ids are fixed (§7.1). Load rejects ids > 60 chars or duplicated across collections. |
| Business numbers | Separate from `id`, set by the store on create, immutable. `SUP-NNNN`; `PO-YY-NNNN`, `RO-YY-NNNN`, `SH-YY-NNNN` (`YY` = year of *today* at create). Next = highest sequence for prefix+year + 1, zero-padded 4. Unique per collection (validator). |
| Calendar dates | `IsoDate` `'YYYY-MM-DD'`. Business dates (order, promised, sent, completed…) are dates; day differences via UTC midnight (`daysBetween`), whole calendar days (D11). "Today" = browser local date. |
| Timestamps | `IsoDateTime` UTC `'…THH:mm:ss.sssZ'`. Every record has `createdAt`/`updatedAt` set by the store. Workflow `…At` timestamps are set only by transitions (§2.2, §2.5). |
| Money | `number` USD, 0 ≤ x ≤ 99,999,999.99, ≤ 2 decimals; normaliser rounds with `round2`. PO stores `currency: 'USD'` (literal) so multi-currency is additive in v2. |
| Enums | `as const` arrays + string unions, `UPPER_SNAKE`; UI text only via `labels.ts` maps (§4). |
| Optional fields | `field?: T`, omitted when empty. `normalizeRecord` keeps known keys only, trims strings, drops `''`/`null`, upper-cases `partNumber` and `trackingNumber`. |
| Text limits | Short text ≤ 120; `description`/`workscope`/`removalReason` ≤ 200; reasons/notes on transitions ≤ 500; `notes` ≤ 2,000; references ≤ 60. |
| Synthetic guard | P/N must match `^[A-Z0-9][A-Z0-9-]{2,39}$` **and** `pnKey` start with `SYN` (spare part, PO line, RO; FD-8). `aircraftRef` `^XX-SYN\d{2}$`. Supplier `name` must end `(fictional)` (D-07). Contact email: format only (see §10). S/N, batch, doc ref, tracking: helper text "Synthetic values only, e.g. SYN-HP-1187". |
| Workflow-owned fields | Listed per entity as **[WF]**: ignored on create, rejected on update ("This field changes only through workflow actions"). Edit locks per status: `editableFields()` (§2.2–2.5). |

`BaseRecord = { id; createdAt; updatedAt }` — every entity except embedded rows and activity entries extends it.

## 2. Entities
### 2.1 Supplier (`suppliers[]`)
| Field | Type | Req | Validation | Notes |
|---|---|---|---|---|
| number | string | Y | `^SUP-\d{4}$`, unique | store-assigned |
| name | string | Y | 2–120, ends `(fictional)`, unique case-insensitive | shown in full everywhere (D-07) |
| type / approvalStatus | SupplierType / SupplierApprovalStatus | Y | enum | approval = internal ASL status, not a regulatory approval (FD-7) |
| approvalNotes | string | N | ≤ 2,000 | e.g. "Consumables only" (shown in CONDITIONAL warning) |
| country | string | Y | `^[A-Z]{2}$` | ISO 3166-1 alpha-2 |
| contactName | string | Y | 2–120 | fictional |
| contactEmail | string | Y | email format, ≤ 120 | seed uses `@example.com` |
| city / contactPhone | string | N | ≤ 120 / ≤ 40 | seed phone `+00 000 0000 NNN` |
| certifications / notes | string | N | ≤ 2,000 | label "Certifications (user-entered, not verified)" |
| contractedTatDays | number | N | integer 1–730 | default for new ROs of this vendor |
| qualityRating | number | N | integer 1–5 | optional (procurement F9) |

Rules: SUSPENDED/DISQUALIFIED **block** PO/RO create, re-pointing and DRAFT saves, PO `submit`, RO `send` (V1-BR-20,
no override). PENDING/CONDITIONAL return a warning text only.

### 2.2 PurchaseOrder (`purchaseOrders[]`) with embedded `lines[]`
| Field | Type | Req | Validation | Notes |
|---|---|---|---|---|
| number | string | Y | `^PO-\d{2}-\d{4}$`, unique | |
| supplierId | string | Y | existing Supplier | |
| status | PoStatus | Y | enum **[WF]** | create = DRAFT |
| priority / orderDate | Priority / IsoDate | Y | enum / date | priority drives OTD tolerance and alert severity |
| promisedDeliveryDate | IsoDate | Y | ≥ orderDate | current promise; editable in SUBMITTED/ACKNOWLEDGED, revisable on `acknowledge` |
| originalPromisedDate | IsoDate | cond | required from SUBMITTED on **[WF]** | promise at `submit`, never changes; **OTD basis** |
| actualDeliveryDate | IsoDate | cond | ≥ orderDate; forbidden before RECEIVED; required RECEIVED/CLOSED **[WF]** | set by `receive` |
| currency | `'USD'` | Y | literal **[WF]** | |
| lines | PurchaseOrderLine[] | Y | 1–50 | |
| shippingCost | number | N | money | included in total (F3) |
| aircraftRef / notes | string | N | `^XX-SYN\d{2}$` / ≤ 2,000 | |
| submittedAt, acknowledgedAt, shippedAt, receivedAt, closedAt, cancelledAt | IsoDateTime | N | ISO timestamp **[WF]** | one per transition |
| cancelReason | string | cond | ≤ 500; required when CANCELLED **[WF]** | |
| *total* | number | derived | `poTotal()` = Σ round2(qty × unitPrice) + shippingCost | never stored |

**PurchaseOrderLine** (embedded): `id` (`pol_…`), `partNumber` (Y, SYN P/N), `description` (Y, 2–200), `quantity`
(Y, integer 1–9,999), `unitPrice` (Y, money), `condition` (Y, ConditionCode). `submit` requires total > 0.
Edit locks: DRAFT all fields; SUBMITTED/ACKNOWLEDGED `promisedDeliveryDate`, `priority`, `notes`; later `notes` only.

### 2.3 SparePart — inventory record (`spareParts[]`)
| Field | Type | Req | Validation | Notes |
|---|---|---|---|---|
| partNumber | string | Y | SYN P/N, upper-case | `pnKey = upper(pn) − spaces/dashes` derived |
| isSerialized | boolean | Y | | |
| serialNumber | string | cond | required if serialized; 2–40; unique per (pnKey, snKey) | |
| batchNumber | string | N | ≤ 40; forbidden if serialized | seed `LOT-SYN-YYYYMM-NN` |
| description / ataChapter | string | Y / N | 2–200 / `^\d{2}$` | |
| quantity / unitOfMeasure | number / UnitOfMeasure | Y | serialized: exactly 1, else integer 0–999,999 / enum | |
| condition | ConditionCode | Y | enum | commercial, user-entered (FD-4) |
| location | string | Y | 2–60 | non-serialized: (pnKey, condition, location) unique |
| status | PartStatus | Y | enum; rules below | user-edited (no part workflow in v1) |
| documents / unitCost | PartDocument[] / number | Y | ≤ 20, may be empty / money | unitCost = stock valuation |
| aircraftRef | string | cond | `^XX-SYN\d{2}$`; required when INSTALLED | |
| notes | string | cond | ≤ 2,000; required for QUARANTINE / QUARANTINE_SUSPECT | quarantine reason |
| *documentStatus* | DocumentStatus | derived | `partDocumentStatus()` | not stored |

**PartDocument** (embedded): `id` (`doc_…`), `type` (Y), `reference` (Y, 2–60), `issuer` (N, ≤ 120), `issueDate`
(N, ≤ today), `notes` (N, ≤ 2,000). Metadata only; no file upload. UI shows "SYNTHETIC — NOT A REAL CERTIFICATE" next
to every FAA_8130_3 / EASA_FORM_1 / OTHER_CAA_RELEASE / COC reference (D-18).

**Documents indicator (FD-3):** DOCUMENTS_COMPLETE iff ≥ 1 document with non-empty reference of type FAA_8130_3,
EASA_FORM_1 or OTHER_CAA_RELEASE, or also COC when `isSerialized = false`; else DOCUMENTS_MISSING. Data-completeness
only; no P/N–S/N match and no DATA_MISMATCH in v1 (D-03).
**Status rules (FD-6):** IN_STOCK/RESERVED require condition ∈ {NE, NS, FN, OH, SV, RP, IT} *and* DOCUMENTS_COMPLETE
(message "Documents missing — keep in Quarantine"); QUARANTINE* require notes; INSTALLED requires aircraftRef.

### 2.4 RepairOrder (`repairOrders[]`)
| Field | Type | Req | Validation | Notes |
|---|---|---|---|---|
| number | string | Y | `^RO-\d{2}-\d{4}$`, unique | |
| itemType | RepairItemType | Y | enum | same lifecycle for both |
| partNumber / serialNumber / description | string | Y | SYN P/N / 2–40 / 2–200 | ROs are unit-specific |
| sparePartId | string | N | existing SparePart | engines may have none |
| vendorId | string | Y | existing Supplier | create default `contractedTatDays` from vendor |
| status / priority | RoStatus / Priority | Y | enum (status **[WF]**) | create = DRAFT |
| workscope / removalReason | string | Y / N | 2–200 / ≤ 200 | |
| removalDate | IsoDate | N | ≤ sentDate | Total-TAT start when present |
| sentDate | IsoDate | cond | ≥ removalDate; required from SENT_TO_VENDOR **[WF]** | |
| vendorReceivedDate | IsoDate | cond | ≥ sentDate; required from RECEIVED_BY_VENDOR **[WF]** | **Shop-TAT start** |
| quoteReceivedDate | IsoDate | cond | ≥ vendorReceived; required in QUOTE_APPROVED/IN_REPAIR/AWAITING_PARTS **[WF]** | set by `record_quote` |
| quoteApprovedDate | IsoDate | cond | ≥ quoteReceived; same requirement **[WF]** | customer-delay end |
| expectedCompletionDate | IsoDate | Y | ≥ sentDate | drives delayed/due-soon |
| completedDate | IsoDate | cond | ≥ vendorReceived; required COMPLETED/RETURNED **[WF]** | **Shop-TAT stop** (vendor-reported) |
| returnedDate | IsoDate | cond | ≥ completedDate; required RETURNED **[WF]** | received back; TAT stop |
| closedDate / closeReason | IsoDate / string | cond | required BER/SCRAPPED/RETURNED_AS_IS/CANCELLED; reason ≤ 500 **[WF]** | |
| contractedTatDays | number | N | integer 1–730 | snapshot of vendor value |
| estimatedCost | number | Y | money; > 0 to `send` | estimate / NTE |
| quotedCost | number | cond | money; required with quote dates **[WF]** | > estimate → warning only |
| finalCost | number | cond | money; required COMPLETED/RETURNED **[WF]** | |
| outcome | RepairOutcome | cond | required COMPLETED/RETURNED; = BER / SCRAPPED / RETURNED_AS_IS for those statuses **[WF]** | "Outcome (vendor-reported)" |
| isWarrantyClaim | boolean | N | | commercial basis, not an outcome (D-13) |
| aircraftRef / notes | string | N | `^XX-SYN\d{2}$` / ≤ 2,000 | |

Rank order for "required from": DRAFT 0 < SENT_TO_VENDOR 1 < RECEIVED_BY_VENDOR 2 < UNDER_EVALUATION 3 <
QUOTE_APPROVED 4 < IN_REPAIR = AWAITING_PARTS 5 < COMPLETED 6 < RETURNED 7. Terminal: RETURNED, RETURNED_AS_IS, BER,
SCRAPPED, CANCELLED (`RO_TERMINAL_STATUSES`). "Quote received" is a derived flag (UNDER_EVALUATION + quoteReceivedDate),
not a status. `complete` from UNDER_EVALUATION allows only NFF / INSPECTED_TESTED (quote dates then optional).
Edit locks: terminal ROs `notes` only; otherwise all non-[WF] fields.

### 2.5 Shipment (`shipments[]`)
| Field | Type | Req | Validation | Notes |
|---|---|---|---|---|
| number | string | Y | `^SH-\d{2}-\d{4}$`, unique | |
| direction / mode / reason | ShipmentDirection / ShipmentMode / ShipmentReason | Y | enum | reason is a hint only, constrains nothing |
| carrier | string | Y | 2–120 | free text; seed = LOGISTICS supplier name |
| trackingNumber | string | cond | `^[A-Z0-9-]{3,40}$` after trim/upper; required outside BOOKED/CANCELLED | no carrier check |
| origin / destination | string | Y | 2–60 each; must differ (case-insensitive) | `City (IATA)` |
| isInternational | boolean | Y | | user-entered |
| status | ShipmentStatus | Y | enum **[WF]** | create = BOOKED |
| customsStatus | CustomsStatus | Y | enum **[WF]**; invariants below | create: PENDING if international else NOT_REQUIRED (re-derived while BOOKED) |
| customsHoldReason | string | cond | ≤ 500; required when HELD **[WF]** | kept after release |
| shipDate | IsoDate | Y | | planned dispatch |
| expectedDeliveryDate | IsoDate | Y | ≥ shipDate | overdue basis |
| actualDeliveryDate | IsoDate | cond | ≥ shipDate; required iff DELIVERED **[WF]** | |
| purchaseOrderId | string | N | existing PO; INBOUND only; not with repairOrderId | |
| repairOrderId | string | N | existing RO; either direction | |
| incoterm / incotermPlace / declaredValue | Incoterm / string / number | N | enum / ≤ 60 / money | user-entered |
| isDangerousGoods | boolean | Y | | "DG flag (user-entered)"; no classification |
| dgDeclarationRef, exportClassification, screeningRef, invoiceRef; notes | string | N | ≤ 60 each; notes ≤ 2,000 | checklist items (below) |
| shippedAt, arrivedAt, customsHeldAt, customsReleasedAt, exceptionAt, cancelledAt | IsoDateTime | N | **[WF]** | `customsHeldAt` drives AL-08 |
| exceptionNote / cancelReason | string | cond | ≤ 500; required for EXCEPTION / CANCELLED **[WF]** | |

Customs invariants: status CUSTOMS_HOLD ⇒ customsStatus HELD; HELD only in CUSTOMS_HOLD or EXCEPTION; international and
not CANCELLED ⇒ customsStatus ≠ NOT_REQUIRED; international DELIVERED ⇒ RELEASED.
**Checklist (V1-BR-34, D-06):** four user-entered references (exportClassification, screeningRef, dgDeclarationRef if DG,
invoiceRef; "N/A – reason" counts). Gates `depart` only for **OUTBOUND + international**; no override. Badge "Compliance
references recorded" / "Compliance references missing" — a record-keeping check, not a compliance decision
`[NEEDS PROFESSIONAL VERIFICATION]` for any customs/export/DG content. Edit locks: DELIVERED/CANCELLED `notes` only.

### 2.6 ActivityLogEntry (`activity[]`, append-only)
Fields (all required unless marked): `id` (`act_…`, no updatedAt) · `at` IsoDateTime · `actor` ≤ 120 (v1 constant
`'Demo user'`) · `entity` EntityType · `entityId` ≤ 60 (may point to a deleted record) · `entityLabel` ≤ 120 (business
number or `P/N S/N|batch` snapshot) · `action` ActivityAction · `fromStatus?` / `toStatus?` (set on STATUS_CHANGE) ·
`summary` ≤ 300 (e.g. "RO-26-0127: Status In repair → Repair completed (vendor-reported)").
Written only by the store: CREATE on create, UPDATE on edit (summary lists changed fields), STATUS_CHANGE on a
transition that changes status (UPDATE when `from = to`, e.g. `record_quote`), DELETE on delete. Never stores a full
record. Retention: newest **500** (`ACTIVITY_LIMIT`), oldest dropped; users cannot delete entries, only Reset can.

### 2.7 Alert — derived, never stored
`Alert = { id: '<TYPE>:<entityId>', rule: 'V1-AL-0n', type, severity, entity, entityId, entityLabel, title, dueDate,
daysOverdue? | daysUntil? }` from `computeAlerts(db, today)`; sorted severity, daysOverdue desc, dueDate, id.
DRAFT and terminal records never alert.

| Rule | Type | Condition | Severity |
|---|---|---|---|
| AL-01/02 | PO_OVERDUE | status ∈ {SUBMITTED, ACKNOWLEDGED, SHIPPED}, promised < today | CRITICAL if AOG/CRITICAL, else WARNING |
| AL-04 | PO_DUE_SOON | same statuses, today ≤ promised ≤ today + 7 | WARNING if AOG/CRITICAL, else INFO |
| AL-03 | RO_OVERDUE | status ∈ SENT_TO_VENDOR … AWAITING_PARTS, expected < today | CRITICAL if > 7 d late, else WARNING |
| AL-05 | RO_DUE_SOON | same statuses, expected within 7 d | INFO |
| AL-09 | RO_QUOTE_PENDING | UNDER_EVALUATION with quoteReceivedDate ≥ 2 d ago | WARNING |
| AL-06 | SHIPMENT_OVERDUE | not DELIVERED/CANCELLED, expected < today | CRITICAL if CUSTOMS_HOLD/EXCEPTION, else WARNING |
| AL-07 | SHIPMENT_DUE_SOON | open, expected within 7 d | INFO |
| AL-08 | CUSTOMS_HOLD | status CUSTOMS_HOLD | CRITICAL if held > 3 d (from customsHeldAt), else WARNING |

Constants (`constants.ts`): `DUE_SOON_DAYS 7`, `QUOTE_PENDING_DAYS 2`, `CUSTOMS_HOLD_CRITICAL_DAYS 3`,
`RO_CRITICAL_DAYS_LATE 7`, `BER_THRESHOLD_PERCENT 70`, `OTD_TOLERANCE_DAYS {AOG 0, CRITICAL 0, ROUTINE 2}`,
`MIN_COMPLETED_ORDERS_FOR_SCORE 3`, `REQUIRED_CHECKLIST_ITEMS 4`.

## 3. Relationships, ER diagram and delete rules
```mermaid
erDiagram
    SUPPLIER ||--o{ PURCHASE_ORDER : "supplierId"
    SUPPLIER ||--o{ REPAIR_ORDER : "vendorId"
    SUPPLIER |o..o{ SHIPMENT : "carrier = name (soft, delete guard only)"
    PURCHASE_ORDER ||--|{ PURCHASE_ORDER_LINE : "embeds lines[1..50]"
    SPARE_PART ||--o{ PART_DOCUMENT : "embeds documents[0..20]"
    SPARE_PART |o--o{ REPAIR_ORDER : "sparePartId (optional)"
    PURCHASE_ORDER |o--o{ SHIPMENT : "purchaseOrderId (INBOUND, xor RO)"
    REPAIR_ORDER |o--o{ SHIPMENT : "repairOrderId (xor PO)"
    ACTIVITY_LOG_ENTRY }o..|| ANY_ENTITY : "entity + entityId (soft, survives delete)"
```
Attributes per entity: §2 tables. Alerts are computed from PO, RO and shipment rows at read time (not an entity).

**Delete (ADR-0004 D2, hard delete, accepted with C1–C4):** confirm dialog shows `HARD_DELETE_NOTICE` ("A production
system would retain this record (soft delete); this prototype deletes it permanently."). Guards (`canDelete*`):

| Entity | Allowed when | Side effect |
|---|---|---|
| Supplier | no PO, no RO, no shipment with `carrier` = its name (any status) — message lists numbers, suggests Suspended (C3, F14) | — |
| PurchaseOrder | status DRAFT or CANCELLED **and** no linked shipment (C1, V1-BR-62) | — |
| RepairOrder | status DRAFT or CANCELLED **and** no linked shipment (C1) | — |
| SparePart | always (warning if serialized with documents) | ROs lose `sparePartId` (P/N + S/N text stay), `updatedAt` bumped |
| Shipment | always | — |
| ActivityLogEntry | never by users (retention cap or Reset only) | — |

Every delete writes one DELETE entry with the business-number or `P/N S/N` snapshot (C2) in the same single write.

## 4. Enumerations and display labels (`labels.ts`, verbatim)
| Enum | Values → label |
|---|---|
| SupplierType | DISTRIBUTOR Distributor · OEM OEM / manufacturer · REPAIR_STATION Repair shop (MRO) · LOGISTICS Logistics provider |
| SupplierApprovalStatus | PENDING Pending · APPROVED Approved · CONDITIONAL Conditional · SUSPENDED Suspended · DISQUALIFIED Disqualified |
| Priority | AOG AOG (aircraft on ground) · CRITICAL Critical · ROUTINE Routine |
| PoStatus | DRAFT Draft · SUBMITTED Submitted · ACKNOWLEDGED Acknowledged · SHIPPED Shipped · RECEIVED Received · CLOSED Closed · CANCELLED Cancelled |
| ConditionCode ("CODE — Label") | NE New · NS New surplus · FN Factory new · OH Overhauled · SV Serviceable · RP Repaired · IT Inspected/tested · AR As removed · US Unserviceable · BER Beyond economical repair · SCR Scrap |
| UnitOfMeasure | EA Each · SET Set · KIT Kit · L Litre · KG Kilogram · M Metre |
| PartStatus | IN_STOCK In stock · RESERVED Reserved · INSTALLED Installed · UNSERVICEABLE Unserviceable stock · AT_REPAIR At repair vendor · QUARANTINE Quarantine · QUARANTINE_SUSPECT Quarantine – suspect · SCRAPPED Scrapped |
| DocumentType | FAA_8130_3 FAA Form 8130-3 (reference) · EASA_FORM_1 EASA Form 1 (reference) · OTHER_CAA_RELEASE Other authority release certificate (reference) · COC Certificate of conformity (reference) · WORK_ORDER Work order / shop report · TRACE_STATEMENT Trace statement · OTHER Other |
| DocumentStatus (derived) | DOCUMENTS_COMPLETE Documents complete · DOCUMENTS_MISSING Documents missing |
| RepairItemType | ENGINE Engine · COMPONENT Component |
| RoStatus | DRAFT Draft · SENT_TO_VENDOR Sent to vendor · RECEIVED_BY_VENDOR Received by vendor · UNDER_EVALUATION Under evaluation · QUOTE_APPROVED Quote approved · IN_REPAIR In repair · AWAITING_PARTS Awaiting parts · COMPLETED Repair completed (vendor-reported) · RETURNED Received back from vendor · RETURNED_AS_IS Returned as-is (not repaired) · BER Beyond economical repair · SCRAPPED Scrapped · CANCELLED Cancelled |
| RepairOutcome | REPAIRED Repaired · OVERHAULED Overhauled · INSPECTED_TESTED Inspected/tested · MODIFIED Modified · NFF No fault found · BER Beyond economical repair · RETURNED_AS_IS Returned as-is · SCRAPPED Scrapped |
| ShipmentDirection | INBOUND Inbound · OUTBOUND Outbound |
| ShipmentMode | AIR_EXPRESS Air express (courier) · AIR_NFO Airline counter-to-counter / NFO · AIR_FREIGHT Air freight · ON_BOARD_COURIER On-board courier · ROAD Road · SEA Sea |
| ShipmentReason | PURCHASE Purchase · REPAIR Repair and return · RETURN_AFTER_REPAIR Return after repair · EXCHANGE_CORE Exchange core · WARRANTY Warranty · LOAN Loan · OTHER Other |
| ShipmentStatus | BOOKED Booked · IN_TRANSIT In transit · AT_CUSTOMS At customs · CUSTOMS_HOLD Customs hold · EXCEPTION Exception · DELIVERED Delivered · CANCELLED Cancelled |
| CustomsStatus | NOT_REQUIRED Not required · PENDING Pending · HELD Held · RELEASED Released by customs |
| Incoterm | EXW · FCA · CPT · CIP · DAP · DPU · DDP · FAS · FOB · CFR · CIF (code = label) |
| EntityType | SUPPLIER Supplier · PURCHASE_ORDER Purchase order · SPARE_PART Spare part · REPAIR_ORDER Repair order · SHIPMENT Shipment |
| ActivityAction | CREATE Created · UPDATE Updated · DELETE Deleted · STATUS_CHANGE Status changed |
| AlertSeverity | CRITICAL Critical · WARNING Warning · INFO Info |
| AlertType | PO_OVERDUE PO delivery overdue · PO_DUE_SOON PO delivery due soon · RO_OVERDUE Repair overdue · RO_DUE_SOON Repair due soon · RO_QUOTE_PENDING Repair quote awaiting decision · SHIPMENT_OVERDUE Shipment overdue · SHIPMENT_DUE_SOON Shipment due soon · CUSTOMS_HOLD Customs hold |

Fixed strings (FD-1..FD-8) live in `labels.ts` (`DISCLAIMER_TEXT`, `DOCUMENT_STATUS_TOOLTIP`, `CONDITION_HELPER_TEXT`,
`SUPPLIER_APPROVAL_TOOLTIP`, `VERIFICATION_HINT`, …); `FORBIDDEN_WORDING` is the guardrail scan list. No label states
or implies airworthiness, eligibility or a release; release-document types carry "(reference)".

## 5. Persistence layout, load validation and migration
Keys: **`aerotrack:db`** = `JSON.stringify(DbState)`; **`aerotrack:db:backup`** = raw previous value, written before an
overwrite caused by corruption or dropped records; `aerotrack:theme` = UI theme (`lib/theme.ts`, not domain data, kept on Reset).
`DbState = { schemaVersion: number (SCHEMA_VERSION = 1); seededAt: IsoDateTime; suppliers[]; purchaseOrders[]; spareParts[]; repairOrders[]; shipments[]; activity[] }`.
**Load (`loadState`, SEC-04/05):**
1. Key missing → `generateSeed(today)`, save, no notice.
2. JSON parse error, non-object, non-integer `schemaVersion`, `schemaVersion` < 1 or > current, invalid `seededAt`, or a
   missing collection array → backup raw, reseed, notice **DATA_RESET**.
3. `schemaVersion` < current → apply `MIGRATIONS[n]` (n → n+1; empty in v1); missing or throwing migration → as step 2.
4. Per record, in dependency order suppliers → spareParts → purchaseOrders → repairOrders → shipments:
   `normalizeRecord` (known keys only, so prototype-polluting or unknown keys are dropped) → base check (id string
   1–60, unique across all collections; ISO `createdAt`/`updatedAt`) → full validator with references checked against
   already-accepted records. Activity entries: `pickActivityEntry` + `validateActivityEntry`; kept newest 500.
5. Any record dropped → backup raw, save repaired state, notice **RECORDS_DROPPED** with `droppedCount`.

localStorage unavailable → in-memory store, notice **STORAGE_UNAVAILABLE**. **Write:** build next state immutably,
validate, append activity, one `setItem`; on failure `StorageError` and in-memory state unchanged. Other tabs: `storage`
event reloads through the same path. **Reset demo data** reseeds with the current date (activity reset).
**Export:** JSON download `{ notice, exportedAt, …state }`; no import in v1 (SEC-11).
Migration rules: forward-only; any enum or field change bumps `SCHEMA_VERSION`, adds `MIGRATIONS[n]` and updates the
seed; key name stays `aerotrack:db`. Size ≈ 115 records + ≤ 500 activity ≈ < 300 KB.

## 6. KPI field mapping (`lib/kpi.ts`, `domain/rules.ts`)
| KPI | Computation (fields) | Source |
|---|---|---|
| Total purchase orders | count(all POs); sub-line excl. CANCELLED | dashboard |
| Open repair orders | count(RO status ∈ DRAFT … COMPLETED) (`isRoOpen`) | COMPLETED stays open (unit not back) |
| Overdue deliveries | overdue POs (open delivery statuses, promisedDeliveryDate < today) + overdue shipments not linked to an overdue PO | D10 |
| Procurement spend (USD) | Σ `poTotal` (lines + shippingCost) for SUBMITTED, ACKNOWLEDGED, SHIPPED, RECEIVED, CLOSED; monthly by `orderDate` | D3, F3 |
| Avg repair TAT (dashboard) | mean(returnedDate − sentDate) over RETURNED ROs, 1 dp; split ENGINE / COMPONENT | D6, D11 |
| Shop TAT / customer delay / excl. delay | completedDate − vendorReceivedDate / quoteApprovedDate − quoteReceivedDate / difference of the two (supplier panel: mean over COMPLETED/RETURNED) | docs/07 |
| Total TAT | returnedDate − (removalDate, else sentDate; label names which) | repair R-answer |
| Supplier OTD % | RECEIVED/CLOSED POs with actualDeliveryDate ≤ originalPromisedDate + tolerance (AOG 0, CRITICAL 0, ROUTINE 2) / those POs | F6, F7 |
| Supplier score | weighted OTD 40 / TAT 30 / quality 30, re-normalised; TAT score = min(100, contracted / avg shop TAT excl. delay × 100); quality = (rating − 1)/4 × 100; grades A ≥ 90, B ≥ 75, C ≥ 60; "Insufficient data" < 3 completed orders (RECEIVED/CLOSED POs + RETURNED ROs) or < 2 components | D5, F9 |
| BER suggestion | quotedCost ≥ 70 % of a user-entered reference value — suggestion only | D-20 |

docs/11 check (D11 calendar days, unit-tested): Shop TAT 03-09 → 04-01 = **23 d**; customer delay 03-13 → 03-18 =
**5 d**; excl. delay **18 d** (≤ contract 21 d); Total TAT 03-02 → 04-07 = **36 d**; door-to-door 03-05 → 04-07 =
**33 d**; PO-26-0318 total **38,350.00**. Not computable in v1 (no entity): AOG response, PO cycle time from requirement,
receiving rejection and documentation error rates, OTIF — see §8.

## 7. Synthetic seed-data specification (`generateSeed(today, nowIso?)`)
### 7.1 Generation rules
- Deterministic: PRNG `mulberry32(20260302)`; same `today` ⇒ identical output. Requires `today ≥ 2026-04-07`
  (`SEED_MIN_TODAY`). `seededAt` = `nowIso` or `today T08:00Z`.
- Ids: generated `<prefix>_seed<NNNN>`; scenario ids fixed (`po_scn0318`, `pol_scn0318a`, `ro_scn0127`, `sp_scn1187`,
  `sp_scn2290`, `sh_scn0101/0109/0144`, `doc_scn0001…0003`).
- Dates: relative records use `today ± offset` (overdue, due-soon and history always exist); docs/11 scenario records
  keep absolute 2026 dates. Generated numbers skip PO-26-0318, RO-26-0127 and SH-26-0101/0109/0144.
- Naming: P/N `SYN-<FAM>-NNNNN-NN` (HP, FCV, AVN, LG, BRK, APU, SEAL, ENG), S/N `SYN-<FAM>-NNNN`, lots
  `LOT-SYN-YYYYMM-NN`, aircraft `XX-SYN03/07/11`, docs `SYN-8130-` / `SYN-F1-` / `SYN-COC-` / `SYN-WO-`, AWB
  `000-SYNNNNNN`, emails `first.l@example.com`, supplier and carrier names end "(fictional)". Real IATA codes only for
  places. Scrapped records note "mutilation reference (user-entered)" (D-23). Seed text passes `FORBIDDEN_WORDING`.
  Carriers: only Bluewing Air Logistics BV (fictional) (SUP-0009) and Skyline Express Cargo Ltd (fictional) (SUP-0011).

### 7.2 docs/11 scenario records
| Record | Key values |
|---|---|
| SUP-0001 Mainline Aero Parts GmbH (fictional) | DISTRIBUTOR, DE, APPROVED, "ASA-100; AS9120 (synthetic)", Lena Vogt `lena.v@example.com` |
| SUP-0004 Bayou Fluid Power Overhaul LLC (fictional) | REPAIR_STATION, US Houston, APPROVED, "FAA Part 145; EASA Part-145 (synthetic)", TAT 21 — renamed from docs/11 per D-07 |
| PO-26-0318 | SUP-0001, AOG, RECEIVED, order 03-02, promised = original = actual 03-03, 1 × SYN-HP-30421-03 OH @ 36,900.00, shipping 1,450.00 (total 38,350.00), XX-SYN07, submitted/acknowledged/shipped/received timestamps |
| RO-26-0127 | COMPONENT SYN-HP-30421-03 / SYN-HP-1187, vendor SUP-0004, **RETURNED**, ROUTINE, removal 03-02, sent 03-05, vendorReceived 03-09, quoteReceived 03-13, quoteApproved 03-18, expected 03-30, completed 04-01, returned 04-07, TAT 21, est 16,000 / quoted 14,700 / final 14,700, OVERHAULED, XX-SYN07, linked `sp_scn1187` |
| SH-26-0101 | INBOUND AIR_NFO PURCHASE FRA → IST, 000-SYN00101, 03-02 → 03-03, DELIVERED, RELEASED, FCA Frankfurt, 36,900, → PO-26-0318 |
| SH-26-0109 | OUTBOUND AIR_FREIGHT REPAIR IST → IAH, 03-05 → expected 03-08, actual 03-09, DELIVERED, RELEASED; hold reason + `customsHeldAt` 03-07, `customsReleasedAt` 03-09; "ECCN 9A991 (user-entered)", SCR-26-0451, INV-SYN-0109, DAP Houston, 12,000, → RO-26-0127 |
| SH-26-0144 | INBOUND AIR_FREIGHT RETURN_AFTER_REPAIR IAH → IST, 04-02 → 04-06, DELIVERED, RELEASED, DAP Istanbul, → RO-26-0127 |
| Part SYN-HP-1187 | serialized, ATA 29, OH, IN_STOCK, IST-R-04-B, FAA_8130_3 SYN-8130-55190 (04-01) + WORK_ORDER SYN-WO-55190, 14,700 |
| Part SYN-HP-2290 | serialized, ATA 29, OH, INSTALLED XX-SYN07, EASA_FORM_1 SYN-F1-77812 (03-03), 36,900 |

### 7.3 Actual counts (verified by running `generateSeed('2026-11-30')`)
| Collection | Count | Mix |
|---|---|---|
| Suppliers | **11** | APPROVED 8 · CONDITIONAL 1 (SUP-0003 "Consumables only") · PENDING 1 (SUP-0008) · SUSPENDED 1 (SUP-0010) · DISQUALIFIED 0. DISTRIBUTOR 4 · REPAIR_STATION 3 · OEM 2 · LOGISTICS 2 |
| Purchase orders | **29** | DRAFT 3 · SUBMITTED 4 · ACKNOWLEDGED 5 (overdue d−3 AOG, d−9, d−15; due d+2, d+6) · SHIPPED 3 (d−5 overdue, d+1 AOG, d+12) · RECEIVED 6 (incl. scenario; 2 late +4/+6) · CLOSED 7 · CANCELLED 1. AOG 3 · CRITICAL 5 · ROUTINE 21 |
| Spare parts | **32** | IN_STOCK 12 · RESERVED 3 · INSTALLED 3 · UNSERVICEABLE 2 · AT_REPAIR 6 · QUARANTINE 3 · QUARANTINE_SUSPECT 1 · SCRAPPED 2. Serialized 24, lots 8 |
| Repair orders | **21** | 17 COMPONENT + 4 ENGINE; DRAFT 1 · SENT_TO_VENDOR 1 · RECEIVED_BY_VENDOR 1 · UNDER_EVALUATION 2 (one with quote d−4 → AL-09) · QUOTE_APPROVED 1 · IN_REPAIR 2 (AOG d−6 overdue; engine d+5) · AWAITING_PARTS 1 (engine, overdue) · COMPLETED 1 · RETURNED 7 · BER 1 · SCRAPPED 1 · RETURNED_AS_IS 1 · CANCELLED 1. Vendors SUP-0004/5/6 only |
| Shipments | **16** | BOOKED 2 · IN_TRANSIT 3 (1 overdue) · AT_CUSTOMS 1 · CUSTOMS_HOLD 2 (> 3 d critical, < 3 d warning) · EXCEPTION 1 · DELIVERED 6 (incl. 3 scenario) · CANCELLED 1. INBOUND 10 / OUTBOUND 6; international 14; 6 PO-linked, 8 RO-linked; DG 2 (engine ROAD, "SYN-DGD-00012 (user-entered)") |
| Activity | **175** | CREATE 109 + STATUS_CHANGE 66 (DRAFT/BOOKED → current per record + 7-step RO-26-0127 trail with docs/11 times) |
| Alerts at that date | 25 | every AlertType and all three severities occur |

Seed invariants (`seed.test.ts`): every record passes its validator with uniqueness and references (also for other
dates); deterministic; ids unique; every PO, RO, shipment and part status and every approval status except DISQUALIFIED
appears; every alert type appears; docs/11 values 23 / 18 / 36 d and 38,350.00; synthetic naming and forbidden-word
scan; ≥ 4 suppliers with a score basis and ≥ 1 insufficient; carrier suppliers are delete-blocked; activity ≤ 500, sorted.

## 8. Future Postgres mapping (v2, Supabase)
| v1 | v2 table / column |
|---|---|
| `purchaseOrders` + `lines[]` | `purchase_orders`, `purchase_order_lines` (+ `received_quantity`, `promised_date` per line) |
| `spareParts` | `inventory_units` + `unit_events` (append-only history) |
| `documents[]` | `documents` + polymorphic `document_links(document_id, entity, entity_id)`; add P/N, S/N, qty for match check (DATA_MISMATCH) |
| `suppliers`, `repairOrders`, `shipments` | `suppliers` (+ `approval_events`); `repair_orders` (or `orders(type)` + `repair_details`, Viktor's ADR); `shipments` + `shipment_events`, `compliance_checklist_items` |
| `activity` | append-only `audit_log(entity, entity_id, action, actor_id, at, diff jsonb)`, unbounded |
| new | `requirements`, `rfqs`, `quotes`, `receipts`, `invoices` → AOG response, PO cycle time, OTIF, receiving KPIs |

Types: PK `uuid id` (v1 id kept in `legacy_id`); `IsoDate` → `date`; `IsoDateTime` → `timestamptz` UTC; money →
`numeric(14,2)` + `currency` (+ `fx_rate`, `fx_rate_at`); enums → check constraints, values unchanged; column names
snake_case of v1 fields (`promised_delivery_date`, `vendor_received_date`, `customs_held_at`). Add `organization_id`,
`created_by`, `updated_by`, `deleted_at`, `deleted_by` (soft delete, BR-10 replaces v1 hard delete); business numbers
unique per organization; settings table for thresholds and weights (`settings(organization_id, key, value jsonb)`);
transitions in one DB transaction (guard → status → `<event>_at` → audit); RLS per organization.

## 9. Changes since review (T4 draft → as-built)
| Area | Change | Driver |
|---|---|---|
| Storage | key `aerotrack:v1` → `aerotrack:db`, backup `aerotrack:db:backup`; per-record load validation and three notices | D9, SEC-04/05 |
| PO | statuses → BA set (PENDING_APPROVAL, APPROVED, SENT, PARTIALLY_RECEIVED removed; SUBMITTED, SHIPPED added); `receivedQuantity`, `supplierOverrideReason` removed; `originalPromisedDate`, six `…At` timestamps, `cancelReason` added | D1, F1, F6, F11 |
| RO | statuses → BA set + RETURNED_AS_IS (old release-wording status → COMPLETED; SHIPPED_BACK, RECEIVED, CLOSED, APPROVED, QUOTE_RECEIVED removed); `closedDate`, `closeReason`, `isWarrantyClaim` added; WARRANTY outcome → flag; MODIFIED outcome added; `removalReason` optional | D1, D-04, D-12, D-13, R1 |
| Shipment | statuses → BA set (PICKED_UP, ARRIVED removed; AT_CUSTOMS, CUSTOMS_HOLD added); `invoiceRef`, six `…At`, `exceptionNote`, `cancelReason` added; checklist gates `depart` for OUTBOUND international only; tracking optional while BOOKED | D-06, logistics 1–7 |
| Part | `UNSERVICEABLE`, `QUARANTINE_SUSPECT` statuses; stockable-condition rule; `issuer` on documents; `OTHER_CAA_RELEASE` type; COC counts only for non-serialized | FD-2, FD-3, FD-6, D-08–D-10 |
| Supplier, guardrails | `qualityRating` optional; name must end "(fictional)"; DISQUALIFIED blocks like SUSPENDED; SYN- P/N enforced; all labels per FD-1..FD-8 ("Repair shop (MRO)", "Released by customs") | F9, F11, D-07, FD-7, FD-8, D-19 |
| Delete | unlink cascade for PO/RO replaced by guards (DRAFT/CANCELLED, no linked shipment); supplier also blocked by carrier name | C1–C3, logistics 17 |
| KPIs | spend statuses D3; avg TAT = returned − sent (D6); overdue = POs + unlinked shipments (D10); OTD on `originalPromisedDate`; score per D5 | ADR-0004 |
| Seed | 11 suppliers (SUP-0004 renamed, SUP-0011 carrier), 29 POs, 32 parts, 21 ROs, 16 shipments, 175 activity; scenario hold has real timestamps | D-07, R3, logistics 14–15 |

## 10. Open points
- **Contact email domain not enforced** by `validateSupplier` (format only), although FD-8 states `@example.com|org`
  "stay enforced". Seed complies; user input does not. → Diego (fix) / Harald (confirm).
- Review MUSTs not applied by orchestrator decision (T10 handoff §11) but not yet recorded in an ADR: F2
  PARTIALLY_RECEIVED + `receivedQuantity`; F13 BROKER / EXCHANGE_PROVIDER types; F6 "OTD on the date confirmed at
  acknowledgement / revised n times" (v1 uses the promise at submit); R2 QUOTE_RECEIVED as a status. → Maya (ADR-0005).
- F5: `incoterm` is not on the PO (shipment only). → Sofia/Priya.
- Open-RO count includes DRAFT (repair review R13 suggested excluding it). → Ingrid/Kenji.

## 11. Schema v2 (Assignment 2)
Owner: Tomasz · WP2.0 · 2026-12-13 · Status: **specification** (implemented by Diego in WP2.2; not as-built).
Authoritative: [ADR-0011](decisions/ADR-0011-external-data-and-multi-currency.md) D4–D8 (OD-5, OD-6),
[ADR-0013](decisions/ADR-0013-local-data-safety-schema-evolution.md) (release ordering, backups, read-only modes).
Code read: `domain/{types,validation,workflows,rules}.ts`, `data/persistence.ts`, `lib/kpi.ts`. Reviewers: Sofia (PO),
Kenji (RO), Amara (shipment), Ines (FX fields). Where this section and §1–§10 differ, this section wins for v2.

### 11.1 Types
| Type | Definition |
|---|---|
| `BASE_CURRENCY` | constant `'USD'` (FR-X-05 configurable base stays deferred) |
| `CURRENCY_CODES` | `['USD','EUR','GBP','CHF','CAD','SGD','TRY'] as const`; `CurrencyCode` = its union. Two-decimal only. ECB coverage per code `[NEEDS VERIFICATION]` at P-C; a code without a reference rate follows §11.3 (manual or blocked), it is not removed from the list. |
| `CountryCode` | string `^[A-Z]{2}$` (ISO 3166-1 alpha-2), same rule as `Supplier.country`; no list check (Nager decides support) |
| `FxSource` | `'FRANKFURTER_V2_ECB' \| 'MANUAL'` |
| `FxSnapshot` | fields below; **[WF]**, written once by a transition, immutable, never re-converted |

| FxSnapshot field | Type | Req | Validation (on write **and** on load) |
|---|---|---|---|
| baseCurrency | `'USD'` | Y | literal |
| quoteCurrency | `Exclude<CurrencyCode,'USD'>` | Y | in allowlist, ≠ USD, **= owning record's currency** |
| amountOriginal | number | Y | money (0 … 99,999,999.99, ≤ 2 dp, **not** re-rounded); = the source amount (§11.2) |
| amountBase | number | Y | `=== round2(amountOriginal × fxRate)` (computed in `domain/money.ts`, never taken from input) |
| fxRate | number | Y | finite, 1e-6 ≤ x ≤ 1e6; USD per 1 quoteCurrency **as served**, never inverted or rounded |
| fxRateDate | IsoDate | Y | real calendar date ≤ `fxRetrievedAt` date + 1; the served row's date, not the requested date |
| fxSource | FxSource | Y | enum |
| fxRetrievedAt | IsoDateTime | Y | ISO timestamp |
| manualReason | string | cond | **required iff MANUAL**, forbidden otherwise; trimmed, 1–200 chars after the shared sanitiser (control, zero-width, bidi stripped) |

`MANUAL` semantics (ADR-0011 D4): `fxRateDate` = UTC date of entry, `fxRetrievedAt` = entry time (so
`fxRateDate === fxRetrievedAt.slice(0,10)` is validated); the rate passes the same finite/positive/sanity-band check;
the record, approval view and activity entry show "Manual rate". The deviation-from-last-cached-rate warning (default
5 % `[ASSUMPTION]`) is computed at entry and written into the activity summary; it is not a snapshot field.
Rate age is **not** checked on load (old records stay valid); it is a transition guard only (§11.3).

### 11.2 Fields per entity (changes only)
| Entity | Field | Type | Req | Rule |
|---|---|---|---|---|
| PurchaseOrder | currency | CurrencyCode | Y | was literal `'USD'` **[WF]**; now user-chosen on create, editable in DRAFT only (existing `editableFields`); default `'USD'` |
| PurchaseOrder | fx | FxSnapshot | cond | **[WF]**; forbidden in DRAFT and when currency = USD; written by `submit` when currency ≠ USD; source amount = `poTotal(po)` (lines + shippingCost, all in `po.currency`; shipping in PO currency is an `[ASSUMPTION]`); kept on CANCELLED |
| PurchaseOrder | replacesPoId | string | N | set on create only, then immutable; must reference an existing CANCELLED PO with the same `supplierId` with `submittedAt` set (cancel is only possible from DRAFT/SUBMITTED/ACKNOWLEDGED, so this means cancelled after submit); at most one PO may replace a given PO (§11.4) |
| PurchaseOrderLine | — | — | — | unchanged; `unitPrice` is in `po.currency`; per-line USD is display-only "indicative" |
| RepairOrder | currency | CurrencyCode | Y | covers `estimatedCost`, `quotedCost`, `finalCost`; default `'USD'`; editable while no quote is recorded; `record_quote` may set it **atomically with `quotedCost`** (payload `currency`); locked after that, "Currency is fixed once a quote is recorded" |
| RepairOrder | quotedFx | FxSnapshot | cond | **[WF]**; written by `approve_quote` when currency ≠ USD; source = `quotedCost`; forbidden unless `quoteApprovedDate` is set |
| RepairOrder | finalFx | FxSnapshot | cond | **[WF]**; written by `complete` when currency ≠ USD **and** `finalCost > 0` (0 needs no rate); source = `finalCost`; forbidden unless `finalCost` is set |
| Shipment | declaredValueCurrency | CurrencyCode | cond | required when `declaredValue` is present; may be set alone; **no snapshot** (customs valuation is not determined by the system `[NEEDS PROFESSIONAL VERIFICATION]`) |
| Shipment | originCountry / destinationCountry | CountryCode | N | holiday inputs only; may be equal (domestic); not checked against `isInternational` (advisory) |
| DbState | settings | `{ homeCountry?: CountryCode }` | Y (may be `{}`) | new top-level object (not a collection); travels with export/import; Reset demo data reseeds it; seed `homeCountry: 'TR'` (docs/11 operator base IST) |
| SparePart | unitCost | number | — | unchanged, USD stock valuation (out of scope) |

NTE: `quoteExceedsEstimate` compares only within `ro.currency`. If `record_quote` changes the currency and an
`estimatedCost` exists, the domain **clears `estimatedCost`** and the activity entry says "Estimate cleared: it was in
<old> and the quote is in <new>"; the NTE check is then skipped. NTE is never compared across currencies and never
converted. **Revised or additional-work quote after `approve_quote`: blocked in v2.** `record_quote` and `approve_quote`
are allowed only in UNDER_EVALUATION, so after QUOTE_APPROVED they fail with the stable code **`INVALID_TRANSITION`**,
and `quotedCost`/`quotedFx` are [WF] (`update` rejected). The user records the extra work in `notes` or opens a new RO;
`finalFx` captures the final amount. Later idea: a second snapshot (`revisedQuotedFx` or a snapshot list). USD records need no
snapshot: USD→USD is the identity of the base, not an assumed rate.

### 11.3 Commitment points and rate policy
**PO decision: the commitment point is `PO-T1 submit` (DRAFT → SUBMITTED).** Justification: (1) v1 has no approval
state (`PO_STATUSES`); `submit` is the only transition out of DRAFT and runs once (no way back to DRAFT); (2) SUBMITTED is
the first status in `SPEND_STATUSES` (ADR-0004 D3), so it is exactly "the first transition after which the PO counts as
committed spend" (ADR-0011 D5); (3) `submit` already freezes the commercial content (`editableFields` allows only
`promisedDeliveryDate`, `priority`, `notes` afterwards) and the OTD baseline (`originalPromisedDate`), so amount,
currency and snapshot are frozen together; (4) v1 implements no BR-01/BR-06 threshold check, so none precedes it.
Forward rule: any USD-threshold check added later (BR-01, BR-06) must read `poTotalUsd` and therefore sit **at or after**
the snapshot; if a `PENDING_APPROVAL` state is introduced, the snapshot moves to the transition into it (new ADR, schema bump).
**RO:** `RO-T5 approve_quote` → `quotedFx` (the customer commits to the quote; customer-delay end); `RO-T9 complete` →
`finalFx` (the vendor's final cost becomes known). `record_quote` may repeat before approval and writes no snapshot.

Guard at each commitment transition when currency ≠ USD (`TransitionPayload.fx` = candidate
`{fxRate, fxRateDate, fxSource, fxRetrievedAt, manualReason?}`; amounts are computed by the domain, never accepted):
1. `FRANKFURTER_V2_ECB` candidate (live, or app cache even past its 6 h TTL) with age = whole UTC calendar days from
   `fxRateDate` to today (UTC) **≤ 5** → write snapshot. Age > 4 shows the "stale" badge (same function).
2. else `MANUAL` candidate with a valid `manualReason` → write snapshot, warning "Manual rate".
3. else fail `GUARD_FAILED` "No reference rate available — enter a manual rate with a reason". **Never 1:1, never a
   default, never a model-computed rate.** A candidate on a USD record is rejected.
The transition's activity summary carries rate, rate date, source (and manual reason/deviation).

### 11.4 Locks after commitment and re-snapshot path
| Record | Locked after commitment | Still editable |
|---|---|---|
| PO (SUBMITTED onward) | `currency`, `lines`, `shippingCost`, `fx` | `promisedDeliveryDate`, `priority`, `notes` (unchanged v1 locks) |
| RO (from `record_quote`) | `currency`; `quotedCost` stays [WF]; `quotedFx`, `finalFx` [WF] once written | `estimatedCost` and other non-[WF] fields per v1 locks |
| Shipment | nothing new (no snapshot) | `declaredValue` + currency until DELIVERED/CANCELLED |

**No in-place re-snapshot in v2.** The explicit, audited path is cancel and replace, valid only from
SUBMITTED/ACKNOWLEDGED: `cancel` the PO (reason required), then create a new PO with `replacesPoId` set. It is submitted
normally and gets a **new OTD baseline** (`originalPromisedDate` at its own `submit`) and its own `fx`. The cancelled PO
keeps its `fx` (audit) and is excluded from spend because CANCELLED is not in `SPEND_STATUSES`. A PO cancelled and
replaced is **not counted as an OTD miss** `[ASSUMPTION]` (Ingrid to confirm; CANCELLED POs already have no
`actualDeliveryDate`, so v1 OTD skips them). Price correction after SHIPPED is out of scope for v2. Later idea: a
"Copy as new PO" UI action (not in v2). RO amounts after approval change only through transitions. A rate is never
refreshed on a committed record, and history is never re-converted.

### 11.5 Spend semantics (`lib/kpi.ts`, supersedes ADR-0004 D3 value per ADR-0011 D8)
- `poTotalUsd(po): number | null` = `poTotal(po)` if USD; `po.fx.amountBase` if present; else **`null`**.
- `procurementSpend` / monthly spend: Σ non-null `poTotalUsd` over `SPEND_STATUSES` (unchanged), plus
  `excludedCount` = POs in those statuses with `null` → UI note "n POs without a stored rate are not included".
- `SPEND_DEFINITION` text: "Sum of PO totals in USD (USD POs at face value; other currencies at the rate fixed at
  submit) for Submitted … Closed. POs without a stored rate are excluded and counted. Formula: sum(poTotalUsd)."
- `roCostUsd(ro)`: face value if USD; `0` if `finalCost === 0`; `finalFx.amountBase` if present; else `null`
  (excluded and counted). Never mixes quoted and final.
- `roCommittedUsd(ro)` (exposure, approved and not yet complete, `finalCost` absent): `quotedCost` if USD, else
  `quotedFx.amountBase`, else `null`. After `complete`, use `roCostUsd`.

### 11.6 Validation and `KNOWN_KEYS`
- Replace `if (v.currency !== 'USD')` (`validatePurchaseOrder`) with allowlist membership; same check for RO
  `currency` and shipment `declaredValueCurrency`. No upper-casing coercion: invalid codes fail.
- `KNOWN_KEYS` additions: `purchaseOrders` + `fx`, `replacesPoId`; `repairOrders` + `currency`, `quotedFx`, `finalFx`; `shipments` +
  `declaredValueCurrency`, `originCountry`, `destinationCountry`. `MONEY_KEYS` unchanged (nested amounts are validated,
  never rounded). New `SETTINGS_KEYS = ['homeCountry']`.
- `validateFxSnapshot(v, owner, sourceAmount)`: plain object (not array, not null); `Object.keys` ⊆ `FX_KEYS` (**unknown
  nested keys, including `__proto__`/`constructor`, make the record invalid** → dropped on load with backup and
  `RECORDS_DROPPED`, rejected on write); all field rules of §11.1; placement rules of §11.2.
- Load does **not** require `fx` on a committed non-USD PO (would drop records); spend treats it per §11.5.
- `settings`: missing or non-object → `{}`; unknown keys dropped; invalid `homeCountry` removed (counted in
  `droppedCount`). Envelope check does not require `settings` (v1 exports stay importable).

### 11.7 Migration v1 → v2 (`MIGRATIONS[1]`, `SCHEMA_VERSION = 2`)
Pure, total (never throws on malformed rows: non-objects passed through for validation to drop), idempotent:
`purchaseOrders[*].currency ??= 'USD'`; `repairOrders[*].currency ??= 'USD'`; `shipments[*]`: if `declaredValue` is
present and `declaredValueCurrency` absent → `'USD'`; `settings ??= {}` (no `homeCountry` guessed for user data).
No snapshots are created (all v1 money is USD); no amount changes, so total and monthly spend are identical before and
after. Release only after the ADR-0013 floor is live (D2), with `minClientCommit` ≥ floor (ADR-0010 D3). Seed v2:
docs/11 records stay USD (worked values unchanged); add ≥ 1 EUR PO and 1 GBP RO with `MANUAL` snapshots,
`manualReason: "Synthetic seed rate (demo data)"`, so no invented rate is labelled as ECB.

### 11.8 Holiday data: derived, not stored
Holiday warnings are computed at render from stored inputs (supplier `country`, shipment `originCountry` /
`destinationCountry`, `settings.homeCountry`, PO/RO/shipment dates) plus the ADR-0011 D3 cache. Nothing holiday-related
is stored on records because: the cache is deliberately outside `DbState` (reset/import must not touch it); provider
data and TTLs change, so a stored copy would go stale; and OD-6 forbids holiday context from becoming a recorded delay
reason (kept apart from `documentedReasons`). OTD/TAT stay calendar-day (docs/07).

### 11.9 Tests WP2.2 must have
1. v2 state with `fx`, `quotedFx`, `finalFx`, `declaredValueCurrency`, countries, `settings` survives save → load →
   export → import unchanged (deep-equal), `fxRate` bit-identical.
2. `normalizeRecord` keeps every new key; snapshot with an extra / `__proto__` key is rejected (record dropped on load).
3. Validator table: each §11.1 field rule (bad currency, USD quote, rate 0/NaN/1e7, amountBase ≠ round2, MANUAL without
   or with 201-char reason, reason on ECB source, MANUAL date ≠ entry date, fx in DRAFT, fx on USD PO, quotedFx without
   approval, finalFx without finalCost, currency ≠ owner currency).
4. Migration: v1 seed → v2 sets defaults; `M(M(s))` deep-equals `M(s)`; total and monthly spend equal before/after;
   malformed rows do not throw; v1 export file imports and migrates.
5. Commitment guards: `submit` / `approve_quote` / `complete` with fresh ECB (age 0, 5 → ok; 6 → blocked), stale cache
   past TTL but ≤ 5 days → ok, manual with reason → ok + flagged, none → `GUARD_FAILED`; USD needs no candidate;
   `finalCost = 0` needs none; payload amounts are ignored (domain computes).
6. Locks: PO currency/lines/shippingCost rejected from SUBMITTED; `record_quote` with a new currency sets it, clears a
   different-currency `estimatedCost` with an activity note, skips NTE; RO currency rejected afterwards; snapshots
   rejected on `update`; `record_quote`/`approve_quote` after QUOTE_APPROVED → `INVALID_TRANSITION`.
7. Replacement: `replacesPoId` survives save/load; rejected if the target is missing, not CANCELLED, cancelled from
   DRAFT, another supplier, already replaced, or changed after create; the cancelled PO keeps `fx`, is out of spend
   and is not an OTD miss; the new PO has its own `originalPromisedDate` and `fx`.
8. KPI: `poTotalUsd` for USD, snapshot, missing → `null`; `roCostUsd` 0 for `finalCost = 0`; `roCommittedUsd` = `quotedFx.amountBase`; spend excludes and counts; docs/11 values unchanged
   (PO-26-0318 38,350.00).
9. Activity summary of a committing transition contains rate, rate date, source (and "Manual rate").
10. Newer-schema guard regression: a v1 build (`currentVersion: 1`) opens v2 data read-only, byte-identical (ADR-0013).
