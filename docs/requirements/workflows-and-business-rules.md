# AeroTrack v1 — Operational Workflows and Business Rules

Purpose: lifecycles, validation and business rules that the v1 app enforces as pure TypeScript functions in `web/src/domain`.
Status: DRAFT for peer review (T6/T7) · Date: 2026-11-30 · Owner: Lucas (BA) · Task T2
Scope: v1 per `docs/plans/2026-11-30-v1-build.md`: single user, no approvals, no RBAC, localStorage, USD only. Derived from docs/01, 03, 04, 05, 10, 11.
Educational prototype, synthetic data only. Status wording stays neutral (no airworthiness or eligibility determinations).
Tags: [ASSUMPTION] = invented here; [NEEDS PROFESSIONAL VERIFICATION] = regulatory, confirm with Harald.

## 0. Conventions and v1 simplifications vs docs/10

| Topic | v1 decision | Reason |
|---|---|---|
| Rule IDs | `V1-BR-nn` (rules), `V1-AL-nn` (alerts). Mapping to docs/10 BR-nn shown in "Source" column | Traceability |
| "Today" | All date rules take `today` (date, no time) as a parameter, never read the clock inside the rule | Testable; matches seed date 2026-11-30 |
| Dates | Business dates (`orderDate`, `promisedDate`, ...) are ISO `YYYY-MM-DD`. Event timestamps (`sentAt`, ...) are ISO UTC. Day arithmetic uses calendar-day difference | NFR-02 |
| Approvals | PO/RO "pending approval/approved" states dropped; quote approval is a single user action. BR-01, BR-06 (approver rules) not applicable in v1 | No RBAC |
| Timestamps | Every transition sets its `<event>_at` and appends a history entry `{from,to,at,note?}` (kept as order history; supports KPIs) | docs/10 FR-X-01 reduced |
| Transitions | One table per entity (data), unknown transition returns an error result, no throw. Terminal states are immutable except editing notes | state-machine-design |
| Currency | `USD` only; amounts are non-negative numbers with at most 2 decimals | v1 scope |
| Delete | Hard delete allowed in v1 after confirm dialog (localStorage prototype). Deviates from docs/10 BR-10 (no hard delete) [ASSUMPTION]; reason: requirement 2 asks for delete, no audit store | See V1-BR-60..63 |

## 1. Purchase Order (PO)

Fields touched: `status`, `priority` (AOG | CRITICAL | ROUTINE), `orderDate`, `promisedDate`, `submittedAt`, `acknowledgedAt`, `shippedAt`, `receivedAt`, `closedAt`, `cancelledAt`, `cancelReason`.

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> SUBMITTED
  SUBMITTED --> ACKNOWLEDGED
  ACKNOWLEDGED --> SHIPPED
  SUBMITTED --> SHIPPED
  SHIPPED --> RECEIVED
  RECEIVED --> CLOSED
  DRAFT --> CANCELLED
  SUBMITTED --> CANCELLED
  ACKNOWLEDGED --> CANCELLED
```

| # | From | Event | Guard | To | Timestamp set |
|---|---|---|---|---|---|
| PO-T1 | DRAFT | submit | Required fields valid (§6); supplier not SUSPENDED (V1-BR-20); at least one line, total > 0 | SUBMITTED | `submittedAt` |
| PO-T2 | SUBMITTED | acknowledge | `promisedDate` present and >= `orderDate` (supplier may revise it here) | ACKNOWLEDGED | `acknowledgedAt` |
| PO-T3 | SUBMITTED | ship | Skips acknowledgement when supplier does not confirm [ASSUMPTION] | SHIPPED | `shippedAt` |
| PO-T4 | ACKNOWLEDGED | ship | none | SHIPPED | `shippedAt` |
| PO-T5 | SHIPPED | receive | Receipt date >= `submittedAt` date | RECEIVED | `receivedAt` |
| PO-T6 | RECEIVED | close | none (v1 has no invoice matching) | CLOSED | `closedAt` |
| PO-T7 | DRAFT, SUBMITTED, ACKNOWLEDGED | cancel | Reason text required; not allowed once SHIPPED (use receive/reject outside v1) | CANCELLED | `cancelledAt` |

Editing: DRAFT fully editable; SUBMITTED/ACKNOWLEDGED allow only `promisedDate`, `priority`, notes; SHIPPED and later read-only except notes (V1-BR-04).
Overdue (V1-BR-02): `promisedDate < today` AND status not in {RECEIVED, CLOSED, CANCELLED}. Overdue days = `today - promisedDate`. DRAFT POs are overdue-eligible only if `promisedDate` is set [ASSUMPTION: DRAFT excluded from alerts, see V1-AL-01].
Upcoming (V1-BR-03): `today <= promisedDate <= today + 7` AND status not in {RECEIVED, CLOSED, CANCELLED}.
On time (for supplier OTD): `receivedAt` date <= `promisedDate`. Spend KPI counts POs in status SUBMITTED..CLOSED (not DRAFT/CANCELLED) [ASSUMPTION].
Priority AOG: sorts first in lists; AOG PO that is overdue is a critical alert. No 24 h escalation in v1 (no requirement entity).

## 2. Repair Order (RO) — engines and components

Fields touched: `status`, `repairType` (COMPONENT | ENGINE), `vendorId`, `partNumber`, `serialNumber`, `estimatedCost` (USD, NTE-like estimate), `quoteAmount`, `actualCost`, `orderDate`, `expectedCompletionDate`, `contractedTatDays`, `sentAt`, `receivedByVendorAt`, `quoteReceivedAt`, `quoteApprovedAt`, `completedAt`, `returnedAt`, `outcome`, `closeReason`.
Mapping to docs/03/10: SENT_TO_VENDOR = SHIPPED_TO_VENDOR; COMPLETED = REPAIRED_RELEASED (vendor-reported, not a system determination); RETURNED = RECEIVED. Approval states and SHIPPED_BACK are folded away in v1.

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> SENT_TO_VENDOR
  SENT_TO_VENDOR --> RECEIVED_BY_VENDOR
  RECEIVED_BY_VENDOR --> UNDER_EVALUATION
  UNDER_EVALUATION --> QUOTE_APPROVED
  QUOTE_APPROVED --> IN_REPAIR
  IN_REPAIR --> AWAITING_PARTS
  AWAITING_PARTS --> IN_REPAIR
  IN_REPAIR --> COMPLETED
  COMPLETED --> RETURNED
  UNDER_EVALUATION --> BER
  IN_REPAIR --> SCRAPPED
```

| # | From | Event | Guard | To | Timestamp / fields set |
|---|---|---|---|---|---|
| RO-T1 | DRAFT | send | Required fields valid; vendor not SUSPENDED (V1-BR-20) | SENT_TO_VENDOR | `sentAt` |
| RO-T2 | SENT_TO_VENDOR | vendor_receive | date >= `sentAt` | RECEIVED_BY_VENDOR | `receivedByVendorAt` (shop TAT clock starts) |
| RO-T3 | RECEIVED_BY_VENDOR | begin_evaluation | none | UNDER_EVALUATION | none |
| RO-T4 | UNDER_EVALUATION | record_quote | (no status change) `quoteAmount` > 0 | UNDER_EVALUATION | `quoteReceivedAt`, `quoteAmount` |
| RO-T5 | UNDER_EVALUATION | approve_quote | `quoteAmount` recorded. If `quoteAmount > estimatedCost`: UI confirm "exceeds estimate", still allowed (single user) | QUOTE_APPROVED | `quoteApprovedAt` |
| RO-T6 | QUOTE_APPROVED | start_repair | none | IN_REPAIR | none |
| RO-T7 | IN_REPAIR | hold_for_parts | note recommended | AWAITING_PARTS | none |
| RO-T8 | AWAITING_PARTS | resume | none | IN_REPAIR | none |
| RO-T9 | IN_REPAIR | complete | `outcome` chosen (REPAIRED, OVERHAULED, INSPECTED_TESTED, MODIFIED, NFF); `actualCost` >= 0 | COMPLETED | `completedAt` |
| RO-T10 | COMPLETED | receive_back | none | RETURNED | `returnedAt` |
| RO-T11 | UNDER_EVALUATION, IN_REPAIR | declare_ber | Reason required; BER suggestion shown if `quoteAmount >= berPercent x referenceValue` (default 70%, config) | BER | `closedAt`, `outcome=BER` |
| RO-T12 | UNDER_EVALUATION, IN_REPAIR, AWAITING_PARTS | scrap | Reason required | SCRAPPED | `closedAt`, `outcome=SCRAP` |
| RO-T13 | DRAFT, SENT_TO_VENDOR, RECEIVED_BY_VENDOR | cancel | Reason required | CANCELLED | `closedAt` |

Terminal: RETURNED, BER, SCRAPPED, CANCELLED. Every timestamp must be >= the previous one in the chain (V1-BR-13).
Delayed (V1-BR-12): `expectedCompletionDate < today` AND status not in {COMPLETED, RETURNED, BER, SCRAPPED, CANCELLED}; DRAFT excluded.
Open RO (dashboard "open repair orders"): status not in {RETURNED, BER, SCRAPPED, CANCELLED} [ASSUMPTION: COMPLETED still open until it is back].
TAT (V1-BR-14), computed not stored, in calendar days with fractions (docs/11 method):

| Metric | Formula | Applies to |
|---|---|---|
| Shop TAT | `completedAt - receivedByVendorAt` | RO with both set (COMPLETED, RETURNED) |
| Shop TAT excl. customer delay | Shop TAT - (`quoteApprovedAt - quoteReceivedAt`) | same, if quote dates set |
| Total TAT | `returnedAt - sentAt` (docs/11 uses removal date; v1 has no removal date) [ASSUMPTION] | RETURNED |
| Average repair TAT (dashboard, supplier) | mean of Shop TAT excl. customer delay over completed ROs of the vendor | RO completed or returned |
Check value (docs/11): 2026-03-09 15:00 to 2026-04-01 15:00 = 23.0 d; delay 4.7 d; excl. = 18.3 d.

## 3. Shipment (logistics)

Fields touched: `direction` (INBOUND | OUTBOUND), `status`, `customsStatus`, `carrier`, `trackingNumber`, `origin`, `destination`, `shipDate`, `estimatedDeliveryDate`, `deliveredAt`, `customsHoldReason`, `isInternational`, `linkedOrderId?` (PO or RO), `declaredValue`, compliance checklist references (user-entered).

| # | From | Event | Guard | To | Customs status effect | Timestamp |
|---|---|---|---|---|---|---|
| SH-T1 | BOOKED | depart | tracking number present; if `isInternational`, checklist complete (V1-BR-34) | IN_TRANSIT | NOT_REQUIRED if domestic, else PENDING | `shippedAt` |
| SH-T2 | IN_TRANSIT | arrive_customs | `isInternational` | AT_CUSTOMS | PENDING | `arrivedAt` |
| SH-T3 | AT_CUSTOMS | hold | `customsHoldReason` required | CUSTOMS_HOLD | HELD | `customsHeldAt` |
| SH-T4 | CUSTOMS_HOLD | release | none | AT_CUSTOMS | RELEASED | `customsReleasedAt` |
| SH-T5 | AT_CUSTOMS | release | none | IN_TRANSIT (last mile) | RELEASED | `customsReleasedAt` |
| SH-T6 | IN_TRANSIT | deliver | domestic, or customs RELEASED (V1-BR-33) | DELIVERED | unchanged | `deliveredAt` (date >= `shippedAt`) |
| SH-T7 | BOOKED, IN_TRANSIT, AT_CUSTOMS, CUSTOMS_HOLD | flag_exception | note required (damage, loss, delay) | EXCEPTION | unchanged | `exceptionAt` |
| SH-T8 | EXCEPTION | resume | choose target IN_TRANSIT or AT_CUSTOMS | IN_TRANSIT / AT_CUSTOMS | unchanged | none |
| SH-T9 | BOOKED, IN_TRANSIT, EXCEPTION | cancel | reason required | CANCELLED | NOT_REQUIRED | `cancelledAt` |

Customs: customs status is derived by the transition (not freely editable) except NOT_REQUIRED/PENDING set at creation. Customs is recorded only; no HS, duty or licence decisions (guardrail 4). Terminal: DELIVERED, CANCELLED.
Overdue (V1-BR-32): `estimatedDeliveryDate < today` AND status not in {DELIVERED, CANCELLED}. Upcoming: `today <= estimatedDeliveryDate <= today+7` and not terminal. Customs hold older than 3 days is a warning [ASSUMPTION, configurable].
Direction effect: INBOUND may link a PO; OUTBOUND may link an RO. Delivering an INBOUND shipment linked to a PO does not auto-receive the PO (user action, avoids hidden side effects).

## 4. Spare part / inventory record

Fields touched: `partNumber`, `serialNumber?`, `description`, `quantity`, `isSerialized`, `conditionCode`, `location`, `docs[]` `{type, number}`, `supplierId?`.

| ID | Rule |
|---|---|
| V1-BR-40 | `partNumber` required, trimmed, <= 40 chars, compared case-insensitively ignoring spaces and dashes for duplicates (FR-MD-02); original string preserved |
| V1-BR-41 | `isSerialized = true` requires `serialNumber` (non-empty) and `quantity === 1` |
| V1-BR-42 | Uniqueness: (normalised P/N, normalised S/N) unique across serialized records. Non-serialized: unique by (P/N, condition, location); duplicate attempt is rejected with hint to edit quantity [ASSUMPTION] |
| V1-BR-43 | `quantity` integer >= 0. Quantity 0 allowed for non-serialized (shows "Out of stock") |
| V1-BR-44 | `conditionCode` must be in the configurable list (below); default `NE` not assumed, user selects |
| V1-BR-45 | Documentation reference = `{type, number}`; type from list (8130-3, EASA Form 1, CoC, Work Order/Shop Report, Packing List, Other); number non-empty; max 10 refs. Metadata only, no file, no certificate content |
| V1-BR-46 | Documents indicator (UI display): "Documents complete" if at least one reference of type 8130-3 / EASA Form 1 / CoC with a number exists; otherwise "Documents missing". Never expressed as airworthy/eligible. Not a validity check; S/N match check is out of v1 scope |
| V1-BR-47 | Condition code `BER`/`SCR` records show chip "Quarantine"-style grey and are excluded from "available stock" counts [ASSUMPTION] |

Condition code list (configurable constant, commercial codes, not a release statement): NE New, NS New Surplus, OH Overhauled, SV Serviceable (commercial code), AR As Removed, US Unserviceable, BER Beyond Economical Repair, SCR Scrap [INDUSTRY PRACTICE, docs/02, NEEDS PROFESSIONAL VERIFICATION for exact definitions].
Part status in v1 is just condition code plus docs indicator; no unit state machine. Serialized deletion: see V1-BR-61.

## 5. Supplier rules

Fields: `name`, `type` (DISTRIBUTOR | OEM | MRO_REPAIR_SHOP | BROKER | EXCHANGE_PROVIDER | FREIGHT_FORWARDER) [ASSUMPTION list], `country`, `approvalStatus`, `contractedTatDays?`, `qualityRating?` (1..5 integer, manual), `contactEmail?` (example.com in seed), `notes`.
Approval status: APPROVED, CONDITIONAL (warn, show restriction note), PENDING (warn), SUSPENDED (block). Status changes are free edits in v1 (no workflow); change date `statusChangedAt` stored.

**Decision (V1-BR-20): creating or submitting a PO/RO for a SUSPENDED supplier is blocked; PENDING and CONDITIONAL only warn.** Justification: docs/05 and docs/10 BR-02 state non-approved suppliers are blocked unless a Quality override; v1 has no Quality role, so the only safe equivalent is a hard block on SUSPENDED (explicit "do not buy") while warning on PENDING/CONDITIONAL keeps the demo usable. Suspended suppliers stay selectable in filters and history. Saving an existing DRAFT remains possible only after changing supplier.

Performance (V1-BR-21, computed, never stored; period = all time in v1, optional date range later):

| Metric | Definition | Missing data |
|---|---|---|
| On-time delivery % (OTD) | POs of supplier with `receivedAt` set: share where `receivedAt` date <= `promisedDate`. Excludes CANCELLED | n/a if 0 delivered POs |
| Avg repair TAT | mean Shop TAT excl. customer delay (§2) of supplier ROs COMPLETED/RETURNED, versus `contractedTatDays`. TAT variance = avg - contracted | n/a if no completed RO |
| TAT score | `min(100, contractedTatDays / avgTat x 100)`; if no contract value, TAT score n/a | n/a |
| Quality score | `(qualityRating - 1) / 4 x 100` | n/a if unrated |
| Overall score (0-100) | Weighted mean of available components, weights re-normalised over those available: OTD 40, TAT 30, Quality 30 [ASSUMPTION, configurable; docs/05 default is Delivery 30 etc.] | n/a if no component |
Grade bands [ASSUMPTION]: A >= 90, B >= 75, C >= 60, D < 60. Display "Insufficient data" when fewer than 3 delivered POs and ROs combined [ASSUMPTION].
Dashboard supplier OTD = overall OTD across all suppliers (same formula, pooled).

## 6. Cross-entity rules, validation and delete behaviour

| ID | Rule | Enforcement |
|---|---|---|
| V1-BR-01 | PO status changes only via PO transition table (§1) | domain function |
| V1-BR-04 | Edit permissions by status as in §1 (locked fields rejected) | domain function + form disables |
| V1-BR-10 | RO status changes only via RO transition table (§2); RO-specific required fields before `send`: vendor, P/N, description, repairType, estimatedCost > 0, `expectedCompletionDate` | domain function |
| V1-BR-11 | RO serialized: `serialNumber` required for repairType ENGINE; for COMPONENT required if the linked part record is serialized | form validation |
| V1-BR-30 | Shipment status changes only via §3 table | domain function |
| V1-BR-31 | `trackingNumber` required to leave BOOKED, max 40 chars, alphanumeric plus `-` | form validation |
| V1-BR-34 | International shipment cannot depart until checklist complete: export classification noted, screening reference noted, DG declaration reference (if `isDg`), invoice reference noted. All free-text references entered by user; app decides nothing (docs/10 BR-05) | domain function |
| V1-BR-50 | Number formats: PO `PO-yy-nnnn`, RO `RO-yy-nnnn`, SH `SH-yy-nnnn`, unique, generated, not editable | domain function |
| V1-BR-51 | Required fields. PO: supplier, orderDate, promisedDate, priority, >= 1 line (P/N, qty integer >= 1, unitPrice >= 0). RO: see V1-BR-10. Shipment: direction, carrier, origin, destination, shipDate. Part: V1-BR-40..44. Supplier: name, type, country, approvalStatus | form validation + domain |
| V1-BR-52 | Date order: PO `promisedDate >= orderDate`; RO `expectedCompletionDate >= orderDate`; shipment `estimatedDeliveryDate >= shipDate`; `deliveredAt >= shipDate`. Violations show field-level error | form validation + domain |
| V1-BR-53 | Amounts: `unitPrice`, `estimatedCost`, `quoteAmount`, `actualCost`, `declaredValue` finite, >= 0 (estimatedCost, quote > 0); max 2 decimals; PO total = sum(qty x unitPrice) computed, not typed; currency fixed `USD` (disabled field) | form validation |
| V1-BR-54 | Text hygiene: trim, max lengths (names 80, notes 1000), no HTML rendering (React escapes); synthetic-only hint on forms | form validation |
| V1-BR-60 | Referential integrity: PO/RO/shipment/part reference supplier or order by id; dangling references are rejected on save | domain function |
| V1-BR-61 | Cannot delete a supplier referenced by any order in a non-terminal status; if only terminal orders reference it, deletion is blocked too unless user chooses "Delete supplier and keep orders with 'deleted supplier' label" [ASSUMPTION: simpler: block whenever any order references it, suggest setting status SUSPENDED] | domain function + UI message |
| V1-BR-62 | Cannot delete a PO/RO in SHIPPED, RECEIVED, COMPLETED, RETURNED, CLOSED; DRAFT and CANCELLED may be deleted; SUBMITTED..IN_REPAIR must be cancelled first. A shipment linked to the order blocks deletion until unlinked | domain function |
| V1-BR-63 | Every delete requires a confirm dialog naming the record number; the Delete button is the secondary-destructive style; no undo (reset demo data restores seed) | UI |
| V1-BR-64 | Deleting an inventory record is allowed after confirm; serialized records with docs references show an extra warning line | UI |

## 7. Alerts (computed on read, not stored; Alerts module and dashboard badge)

| ID | Condition | Severity | Text sample |
|---|---|---|---|
| V1-AL-01 | PO overdue (V1-BR-02), priority AOG or CRITICAL | critical | "PO-26-0318 is 3 days past promised date" |
| V1-AL-02 | PO overdue, priority ROUTINE | warning | same |
| V1-AL-03 | RO delayed (V1-BR-12) | critical if > 7 days late, else warning [ASSUMPTION threshold] | "RO-26-0127 is 2 days past expected completion" |
| V1-AL-04 | PO upcoming within 7 days (V1-BR-03) | info (warning if AOG/CRITICAL) | "Due in 4 days" |
| V1-AL-05 | RO expected completion within 7 days, not terminal/COMPLETED | info | "Expected in 5 days" |
| V1-AL-06 | Shipment overdue (V1-BR-32) | warning (critical if CUSTOMS_HOLD or EXCEPTION) | |
| V1-AL-07 | Shipment estimated delivery within 7 days | info | |
| V1-AL-08 | Shipment in CUSTOMS_HOLD | warning; critical if > 3 days | |
| V1-AL-09 | RO in UNDER_EVALUATION with `quoteReceivedAt` > 2 days ago (quote awaiting decision) | warning (docs/10 48 h notification) | |
| V1-AL-10 | Supplier SUSPENDED with non-terminal PO/RO | warning | |
Sorting: severity (critical, warning, info), then days overdue desc, then due date. One alert per (rule, record). Alert rows link to the record. Upcoming window = 7 days inclusive, `UPCOMING_DAYS` configurable constant.

## 8. Rule index with enforcement and Gherkin for key rules

| Rule | Topic | Enforcement | Source |
|---|---|---|---|
| V1-BR-02/03 | PO overdue / upcoming | domain function (`isPoOverdue`), UI chip | user req 7; docs/05 §4 |
| V1-BR-12 | RO delayed | domain function, UI chip | docs/10 FR-RO-06 |
| V1-BR-14 | TAT formulas | domain function | docs/11 §4 |
| V1-BR-20 | Suspended supplier block | domain function + form error | docs/10 BR-02 (adapted) |
| V1-BR-21 | Supplier score | domain function | docs/05 §6 |
| V1-BR-32/33/34 | Shipment overdue/customs/checklist | domain function | docs/10 BR-05, docs/04 |
| V1-BR-41/42 | Serial rules | form validation + domain | FR-INV-01 |
| V1-BR-46 | Documents indicator | UI display | FR-INV-03, guardrails |
| V1-BR-61/62/63 | Delete behaviour | domain function + UI confirm | BR-10 (adapted) |
| V1-BR-13 | Timestamp order | domain function | state-machine-design |

```gherkin
Scenario: PO is overdue when promised date has passed (V1-BR-02)
  Given today is 2026-11-30
  And PO "PO-26-0001" status ACKNOWLEDGED with promisedDate 2026-11-27
  Then the PO is overdue by 3 days and alert V1-AL-02 is raised
Scenario: Received PO is never overdue
  Given PO status RECEIVED with promisedDate 2026-11-01
  Then the PO is not overdue
Scenario: Suspended supplier blocks submission (V1-BR-20)
  Given supplier "Example Hydraulics (fictional)" is SUSPENDED
  When the user submits a DRAFT PO for that supplier
  Then the transition is rejected with "Supplier is suspended"
  And the PO remains DRAFT
Scenario: Illegal PO transition rejected (V1-BR-01)
  Given PO status DRAFT
  When event "receive" is applied
  Then the result is an error and no timestamp is set
Scenario: Repair TAT matches reference scenario (V1-BR-14)
  Given RO receivedByVendorAt 2026-03-09T15:00Z, quoteReceivedAt 2026-03-13T16:00Z, quoteApprovedAt 2026-03-18T09:00Z, completedAt 2026-04-01T15:00Z
  Then shop TAT is 23.0 days and shop TAT excluding customer delay is 18.3 days
Scenario: RO delayed (V1-BR-12)
  Given today is 2026-11-30 and RO status IN_REPAIR with expectedCompletionDate 2026-11-20
  Then the RO is delayed by 10 days with critical alert V1-AL-03
Scenario: Customs hold prevents delivery (V1-BR-33)
  Given international shipment in CUSTOMS_HOLD
  When event "deliver" is applied
  Then it is rejected; after "release" the shipment can be delivered
Scenario: Serialized part needs serial and quantity 1 (V1-BR-41)
  When the user saves a serialized part with quantity 2 and no serial number
  Then the form shows "Serial number required" and "Quantity must be 1 for serialized items"
Scenario: Duplicate serial rejected (V1-BR-42)
  Given part "SYN-HP-30421-03" serial "SYN-HP-1187" exists
  When the user saves "syn hp 30421 03" serial "syn-hp-1187"
  Then save is rejected as duplicate
Scenario: Supplier delete blocked (V1-BR-61)
  Given supplier referenced by PO "PO-26-0002"
  When the user clicks Delete
  Then deletion is blocked and the message lists the referencing orders
Scenario: Delete requires confirmation (V1-BR-63)
  When the user clicks Delete on a DRAFT PO and cancels the dialog
  Then the PO still exists
Scenario: Supplier score re-normalises weights (V1-BR-21)
  Given a supplier with OTD 80% and quality rating 5 and no completed ROs
  Then overall score is (80 x 40 + 100 x 30) / 70 = 88.6, grade B
```

## Open questions
| # | Question | For |
|---|---|---|
| 1 | Confirm hard delete is acceptable in v1 given docs/10 BR-10 (soft delete)? | Maya / Harald |
| 2 | Is condition code "SV" label acceptable next to guardrail 2 (commercial code, not a status)? | Harald |
| 3 | Confirm weights 40/30/30 and grade bands; docs/05 default differs | Sofia |
| 4 | RO "Total TAT" start: sentAt vs removal date; add optional `removedAt`? | Kenji |
| 5 | Customs-hold warning threshold 3 days and shipment overdue severity | Amara |
