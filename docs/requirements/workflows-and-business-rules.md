# AeroTrack v1 — Operational Workflows and Business Rules

Purpose: lifecycles, validation and business rules that the v1 app enforces as pure TypeScript functions in `web/src/domain` (`workflows.ts`, `rules.ts`, `alerts.ts`, `validation.ts`, `constants.ts`, `labels.ts`).
Status: Aligned with v1 implementation (2026-11-30) · Owner: Lucas (BA) · Task T2b (supersedes T2 draft)
Scope: v1 per `docs/plans/2026-11-30-v1-build.md`: single user, no approvals, no RBAC, localStorage, USD only. Derived from docs/01, 03, 04, 05, 10, 11; decisions ADR-0004 D1–D11 and the domain reviews (FD-1..FD-8, D-xx).
Educational prototype, synthetic data only. Status wording is neutral (no airworthiness or eligibility determinations). Tags: [ASSUMPTION], [NEEDS PROFESSIONAL VERIFICATION].

## 0. Conventions and v1 simplifications vs docs/10

| Topic | v1 decision |
|---|---|
| Rule IDs | `V1-BR-nn` rules, `V1-AL-nn` alerts, transition refs `PO-Tn`, `RO-Tn`, `SH-Tn` (`D-12` = decline_quote). Source docs/10 BR-nn shown in §8 |
| "Today" | Every date rule takes `today` (local calendar date) as a parameter; rules never read the clock |
| Dates | PO, RO and shipment business dates are calendar dates `YYYY-MM-DD` (D11); PO/shipment event timestamps (`submittedAt`, `shippedAt`, `customsHeldAt`...) are ISO UTC. Day arithmetic = calendar-day difference |
| Approvals | No PO/RO approval states. `approve_quote` is one user action. docs/10 BR-01, BR-06 not applicable |
| Audit | Every transition, create, update and delete appends an activity-log entry (actor "Demo user", from/to status, summary), D2 |
| Transitions | One table per entity (data). Unknown event or wrong source status returns `INVALID_TRANSITION`; failed guard `GUARD_FAILED`; blocked supplier `SUPPLIER_BLOCKED`; checklist `CHECKLIST_INCOMPLETE`; inconsistent result `VALIDATION`. Never throws. Status and workflow-owned fields cannot be edited directly |
| Currency | USD only; money 0..99,999,999.99, at most 2 decimals |
| Delete | Hard delete after confirm (D2, deviates from docs/10 BR-10). Confirm dialog adds `HARD_DELETE_NOTICE`. Each delete is logged |
| Synthetic data | Part numbers must start `SYN-` (D-11); supplier names end "(fictional)"; aircraft ref `XX-SYN\d\d`; tracking `[A-Z0-9-]{3,40}` |

## 1. Purchase Order (PO)

Fields: `status`, `priority` (AOG | CRITICAL | ROUTINE), `orderDate`, `promisedDeliveryDate`, `originalPromisedDate`, `actualDeliveryDate`, `submittedAt`, `acknowledgedAt`, `shippedAt`, `receivedAt`, `closedAt`, `cancelledAt`, `cancelReason`, `shippingCost`, lines (P/N, qty 1..9999, unitPrice, condition).

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> SUBMITTED: submit
  SUBMITTED --> ACKNOWLEDGED: acknowledge
  SUBMITTED --> SHIPPED: ship
  ACKNOWLEDGED --> SHIPPED: ship
  SHIPPED --> RECEIVED: receive
  RECEIVED --> CLOSED: close
  DRAFT --> CANCELLED: cancel
  SUBMITTED --> CANCELLED: cancel
  ACKNOWLEDGED --> CANCELLED: cancel
```

| # | From | Event | Guard | To | Sets |
|---|---|---|---|---|---|
| PO-T1 | DRAFT | submit | Supplier not SUSPENDED/DISQUALIFIED (V1-BR-20); >= 1 line; total (lines + shipping) > 0; record valid | SUBMITTED | `submittedAt`, `originalPromisedDate` = current `promisedDeliveryDate` (baseline for OTD) |
| PO-T2 | SUBMITTED | acknowledge | Promised date valid and >= `orderDate`; optional new `promisedDeliveryDate` (supplier revision) | ACKNOWLEDGED | `acknowledgedAt`, `promisedDeliveryDate` |
| PO-T3/T4 | SUBMITTED, ACKNOWLEDGED | ship | none (acknowledgement may be skipped [ASSUMPTION]) | SHIPPED | `shippedAt` |
| PO-T5 | SHIPPED | receive | Receipt `date` (default today) >= date of `submittedAt` | RECEIVED | `receivedAt`, `actualDeliveryDate` = date |
| PO-T6 | RECEIVED | close | none (no invoice matching in v1) | CLOSED | `closedAt` |
| PO-T7 | DRAFT, SUBMITTED, ACKNOWLEDGED | cancel | Reason required (<= 500) | CANCELLED | `cancelledAt`, `cancelReason` |

- V1-BR-04 editing: DRAFT all fields; SUBMITTED/ACKNOWLEDGED only `promisedDeliveryDate`, `priority`, `notes`; SHIPPED and later `notes` only. `originalPromisedDate` is never edited, so later revisions do not hide lateness.
- `actualDeliveryDate` only allowed from RECEIVED and required there; `originalPromisedDate` required from SUBMITTED on.
- V1-BR-02 Overdue: status in {SUBMITTED, ACKNOWLEDGED, SHIPPED} AND `promisedDeliveryDate < today`; days = `today - promisedDeliveryDate`. DRAFT never overdue.
- V1-BR-03 Upcoming: same statuses AND `today <= promisedDeliveryDate <= today + 7`.
- V1-BR-05 On time (supplier OTD): PO status RECEIVED/CLOSED with `actualDeliveryDate <= originalPromisedDate + tolerance`; tolerance by priority `OTD_TOLERANCE_DAYS`: AOG 0, CRITICAL 0, ROUTINE 2 days (constants, configurable). Legacy fallback: `originalPromisedDate` missing -> `promisedDeliveryDate`.
- Spend KPI (D3) = sum of PO totals in SUBMITTED, ACKNOWLEDGED, SHIPPED, RECEIVED, CLOSED. PO total = sum(qty x unitPrice) + shipping, computed, never typed.
- AOG: sorts first; overdue AOG/CRITICAL PO is a critical alert. No 24 h escalation in v1.

## 2. Repair Order (RO) — engines and components

Fields: `status`, `itemType` (ENGINE | COMPONENT), `vendorId`, `partNumber`, `serialNumber`, `workscope`, `estimatedCost` (NTE-like estimate, > 0 to send), `quotedCost`, `finalCost`, `removalDate`, `sentDate`, `vendorReceivedDate`, `quoteReceivedDate`, `quoteApprovedDate`, `expectedCompletionDate`, `completedDate`, `returnedDate`, `closedDate`, `closeReason`, `contractedTatDays` (defaults from vendor), `outcome`, `isWarrantyClaim`.
Mapping to docs/03: SENT_TO_VENDOR = SHIPPED_TO_VENDOR; COMPLETED = REPAIRED_RELEASED (vendor-reported, label "Repair completed (vendor-reported)", D-04/FD-5); RETURNED = RECEIVED ("Received back from vendor"). QUOTE_RECEIVED is not a status (derived: quote recorded while UNDER_EVALUATION). Approval and SHIPPED_BACK are folded away.

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> SENT_TO_VENDOR: send
  SENT_TO_VENDOR --> RECEIVED_BY_VENDOR: vendor_receive
  RECEIVED_BY_VENDOR --> UNDER_EVALUATION: begin_evaluation
  UNDER_EVALUATION --> UNDER_EVALUATION: record_quote
  UNDER_EVALUATION --> QUOTE_APPROVED: approve_quote
  UNDER_EVALUATION --> RETURNED_AS_IS: decline_quote
  UNDER_EVALUATION --> COMPLETED: complete (NFF / INSPECTED_TESTED)
  QUOTE_APPROVED --> IN_REPAIR: start_repair
  IN_REPAIR --> AWAITING_PARTS: hold_for_parts
  AWAITING_PARTS --> IN_REPAIR: resume
  IN_REPAIR --> COMPLETED: complete
  COMPLETED --> RETURNED: receive_back
  UNDER_EVALUATION --> BER: declare_ber
  IN_REPAIR --> BER: declare_ber
  UNDER_EVALUATION --> SCRAPPED: scrap
  IN_REPAIR --> SCRAPPED: scrap
  AWAITING_PARTS --> SCRAPPED: scrap
```
(cancel -> CANCELLED from DRAFT, SENT_TO_VENDOR, RECEIVED_BY_VENDOR, UNDER_EVALUATION, QUOTE_APPROVED, IN_REPAIR, AWAITING_PARTS is omitted from the diagram for legibility.)

| # | From | Event | Guard | To | Sets |
|---|---|---|---|---|---|
| RO-T1 | DRAFT | send | Vendor not SUSPENDED/DISQUALIFIED; `estimatedCost` > 0; record valid | SENT_TO_VENDOR | `sentDate` |
| RO-T2 | SENT_TO_VENDOR | vendor_receive | date >= `sentDate` | RECEIVED_BY_VENDOR | `vendorReceivedDate` (shop TAT clock starts) |
| RO-T3 | RECEIVED_BY_VENDOR | begin_evaluation | none | UNDER_EVALUATION | none |
| RO-T4 | UNDER_EVALUATION | record_quote | `quotedCost` > 0; warning if > `estimatedCost` | UNDER_EVALUATION | `quoteReceivedDate`, `quotedCost` |
| RO-T5 | UNDER_EVALUATION | approve_quote | Quote recorded first; if quote > estimate: warning only (single user) | QUOTE_APPROVED | `quoteApprovedDate` |
| D-12 | UNDER_EVALUATION | decline_quote | Reason required | RETURNED_AS_IS (terminal) | `closedDate`, `closeReason`, `outcome=RETURNED_AS_IS` |
| RO-T6 | QUOTE_APPROVED | start_repair | none | IN_REPAIR | none |
| RO-T7 | IN_REPAIR | hold_for_parts | none | AWAITING_PARTS | none |
| RO-T8 | AWAITING_PARTS | resume | none | IN_REPAIR | none |
| RO-T9 | IN_REPAIR, UNDER_EVALUATION | complete | `outcome` in REPAIRED, OVERHAULED, INSPECTED_TESTED, MODIFIED, NFF; `finalCost` >= 0. **From UNDER_EVALUATION only NFF or INSPECTED_TESTED** (NFF / test-only completion without a repair quote) | COMPLETED | `completedDate`, `outcome`, `finalCost` |
| RO-T10 | COMPLETED | receive_back | none | RETURNED (terminal) | `returnedDate` |
| RO-T11 | UNDER_EVALUATION, IN_REPAIR | declare_ber | Reason required. BER suggestion (never automatic) shown if `quotedCost >= 70% x reference value (user-entered)`: "BER suggestion — the decision is yours" | BER (terminal) | `closedDate`, `closeReason`, `outcome=BER` |
| RO-T12 | UNDER_EVALUATION, IN_REPAIR, AWAITING_PARTS | scrap | Reason required | SCRAPPED (terminal) | `closedDate`, `closeReason`, `outcome=SCRAPPED` |
| RO-T13 | DRAFT, SENT_TO_VENDOR, RECEIVED_BY_VENDOR, UNDER_EVALUATION, QUOTE_APPROVED, IN_REPAIR, AWAITING_PARTS | cancel | Reason required | CANCELLED (terminal) | `closedDate`, `closeReason` |

- Terminal: RETURNED, RETURNED_AS_IS, BER, SCRAPPED, CANCELLED (only `notes` editable). Outcome labels: field "Outcome (vendor-reported)" (FD-5); values Repaired, Overhauled, Inspected/tested, Modified, No fault found, plus system-set BER, Returned as-is, Scrapped. Warranty = `isWarrantyClaim` flag, not an outcome (D-13).
- V1-BR-13 Date order enforced by validation: removal <= sent <= vendorReceived <= quoteReceived <= quoteApproved; sent <= expectedCompletion; vendorReceived <= completed <= returned. Required-by-status: sent from SENT_TO_VENDOR on; vendorReceived from RECEIVED_BY_VENDOR; quote dates and `quotedCost` while QUOTE_APPROVED/IN_REPAIR/AWAITING_PARTS; `completedDate`, `finalCost`, `outcome` from COMPLETED.
- V1-BR-11 `serialNumber` is required on every RO (engine or component) as implemented (2..40 chars).
- V1-BR-12 Delayed: status in {SENT_TO_VENDOR, RECEIVED_BY_VENDOR, UNDER_EVALUATION, QUOTE_APPROVED, IN_REPAIR, AWAITING_PARTS} AND `expectedCompletionDate < today`. DRAFT and COMPLETED are not delayed.
- Open RO (dashboard): not RETURNED, RETURNED_AS_IS, BER, SCRAPPED, CANCELLED (DRAFT and COMPLETED count as open).
- V1-BR-14 TAT (computed, never stored; calendar days, D11):

| Metric | Formula | Applies to |
|---|---|---|
| Shop TAT | `completedDate - vendorReceivedDate` | COMPLETED, RETURNED |
| Customer delay | `quoteApprovedDate - quoteReceivedDate` | when both set |
| Shop TAT excl. customer delay | Shop TAT - customer delay (equals Shop TAT if no quote dates) | COMPLETED, RETURNED |
| Repair TAT (dashboard "Avg repair TAT", D6) | `returnedDate - sentDate` | RETURNED |
| Total TAT | `returnedDate - removalDate` when `removalDate` set, else `returnedDate - sentDate` (UI shows which basis) | RETURNED |

Reference (D11, docs/11, QA): shop TAT 23 d, customer delay 5 d, excl. delay 18 d, total 36 d (docs/11 hours-based 4.7 d / 18.3 d are not reproduced in v1).

## 3. Shipment (logistics)

Fields: `direction` (INBOUND | OUTBOUND), `mode`, `reason`, `status`, `customsStatus`, `carrier` (must equal a LOGISTICS supplier name in seed), `trackingNumber`, `origin`, `destination` (must differ), `shipDate`, `expectedDeliveryDate`, `actualDeliveryDate`, `isInternational`, `isDangerousGoods`, `incoterm`, `incotermPlace`, `declaredValue`, checklist references `exportClassification`, `screeningRef`, `dgDeclarationRef`, `invoiceRef`, `customsHoldReason`, `exceptionNote`, `cancelReason`, `purchaseOrderId` xor `repairOrderId`.
Link rules: PO only on INBOUND shipments; never both PO and RO. Delivering does not auto-receive a PO or RO.

| # | From | Event | Guard | To | Customs status effect | Sets |
|---|---|---|---|---|---|---|
| SH-T1 | BOOKED | depart | Tracking number valid (normalised upper-case; given on event or already stored). **If OUTBOUND and international: checklist complete (V1-BR-34), no override** | IN_TRANSIT | PENDING if international, else NOT_REQUIRED | `trackingNumber`, `shippedAt` |
| SH-T2 | IN_TRANSIT | arrive_customs | `isInternational` | AT_CUSTOMS | PENDING | `arrivedAt` |
| SH-T3 | AT_CUSTOMS | hold | `customsHoldReason` required | CUSTOMS_HOLD | HELD | `customsHeldAt`, `customsHoldReason` |
| SH-T4 | CUSTOMS_HOLD | release | none | AT_CUSTOMS | RELEASED | `customsReleasedAt` |
| SH-T5 | AT_CUSTOMS | release | none | IN_TRANSIT (last mile) | RELEASED | `customsReleasedAt` |
| SH-T6 | IN_TRANSIT | deliver | Domestic, or international with customs RELEASED (V1-BR-33); date >= `shipDate` | DELIVERED (terminal) | unchanged | `actualDeliveryDate` |
| SH-T7 | BOOKED, IN_TRANSIT, AT_CUSTOMS, CUSTOMS_HOLD | flag_exception | Note required | EXCEPTION | unchanged (HELD is kept) | `exceptionAt`, `exceptionNote` |
| SH-T8 | EXCEPTION | resume | Customs HELD -> returns to CUSTOMS_HOLD automatically; else `target` IN_TRANSIT (default) or AT_CUSTOMS (international only) | IN_TRANSIT / AT_CUSTOMS / CUSTOMS_HOLD | unchanged | none |
| SH-T9 | BOOKED, IN_TRANSIT, EXCEPTION | cancel | Reason required | CANCELLED (terminal) | NOT_REQUIRED | `cancelledAt`, `cancelReason` |

- V1-BR-33 Customs invariants (validated on every transition and save): CUSTOMS_HOLD <=> customsStatus HELD (an EXCEPTION raised during a hold may keep HELD); HELD needs a hold reason; an international shipment cannot have customsStatus NOT_REQUIRED unless CANCELLED; an international shipment cannot be DELIVERED unless customs is RELEASED. Customs status is set only by transitions (BOOKED shipments derive PENDING/NOT_REQUIRED from `isInternational`).
- V1-BR-34 Checklist (4 items, user-entered references; "N/A - reason" counts as entered): export classification, restricted-party screening reference, DG declaration reference (only required when `isDangerousGoods`), invoice reference. **Gates departure only for OUTBOUND international shipments**; for INBOUND international it is optional and informational (D-06). Summary wording: "Compliance references recorded" / "Compliance references missing" (FD-7); never "export approved", "cleared" or "DG compliant". Fields carry `[NEEDS PROFESSIONAL VERIFICATION]`. The app makes no HS, duty, licence, screening or DG decision (guardrail 4).
- V1-BR-31 `trackingNumber` required once the shipment leaves BOOKED.
- V1-BR-32 Overdue: not DELIVERED/CANCELLED AND `expectedDeliveryDate < today`. Upcoming: same, due within 7 days.
- Customs hold days = `today - date(customsHeldAt)`; critical when > 3 (`CUSTOMS_HOLD_CRITICAL_DAYS`).
- Editing: DELIVERED/CANCELLED allow `notes` only.

## 4. Spare part / inventory record

Fields: `partNumber` (SYN-), `isSerialized`, `serialNumber`, `batchNumber`, `description`, `quantity`, `unitOfMeasure`, `condition`, `location`, `status`, `documents[]` {type, reference, issuer, issueDate, notes}, `unitCost`, `aircraftRef`, `notes`.

| ID | Rule |
|---|---|
| V1-BR-40 | P/N required, 3..40 chars `[A-Z0-9-]`, must start `SYN` (normalised); compared ignoring case, spaces, dashes |
| V1-BR-41 | Serialized => serial number required and quantity 1; batch number only for non-serialized |
| V1-BR-42 | Unique (P/N, S/N) among serialized records; non-serialized unique by (P/N, condition, location), duplicate rejected with "edit its quantity" hint |
| V1-BR-43 | Quantity integer >= 0 (non-serialized) |
| V1-BR-44 | Condition code from 11-code list (FD-4): NE, NS, FN, OH, SV, RP, IT, AR, US, BER, SCR. Field label "Condition code (commercial, user-entered)"; not an airworthiness status |
| V1-BR-45 | Document reference = {type, reference non-empty, optional issuer/issue date not in future}; types FAA_8130_3, EASA_FORM_1, OTHER_CAA_RELEASE, COC, WORK_ORDER, TRACE_STATEMENT, OTHER; max 20. Metadata only; watermark "SYNTHETIC — NOT A REAL CERTIFICATE" beside release-type and COC references |
| V1-BR-46 | Indicator (FD-3): "Documents complete" if a numbered FAA_8130_3, EASA_FORM_1 or OTHER_CAA_RELEASE reference exists, or (non-serialized only) a COC; else "Documents missing". Data-completeness only; no P/N-S/N match check, no DATA_MISMATCH in v1 |
| V1-BR-47 | Stock status (IN_STOCK, RESERVED, INSTALLED, UNSERVICEABLE, AT_REPAIR, QUARANTINE, QUARANTINE_SUSPECT, SCRAPPED). IN_STOCK/RESERVED require a stockable condition (NE, NS, FN, OH, SV, RP, IT) AND Documents complete, else "Documents missing — keep in Quarantine". QUARANTINE* need a reason in notes; INSTALLED needs an aircraft ref |

## 5. Supplier rules

Fields: `number` (SUP-nnnn), `name` (ends "(fictional)"), `type` (DISTRIBUTOR | OEM | REPAIR_STATION "Repair shop (MRO)" | LOGISTICS), `country` (2 letters), `approvalStatus`, `approvalNotes`, `contactName`, `contactEmail`, `certifications` ("user-entered, not verified"), `contractedTatDays`, `qualityRating` (1..5).
Approval status (internal approved-supplier-list, user-maintained, "not a regulatory approval", FD-7): PENDING (warn), APPROVED, CONDITIONAL (warn with notes), SUSPENDED (block), DISQUALIFIED (block).

| ID | Rule |
|---|---|
| V1-BR-20 | **SUSPENDED and DISQUALIFIED block** creating, re-pointing, saving as DRAFT, submitting (PO `submit`) and sending (RO `send`); message "Supplier <name> is suspended/disqualified; orders cannot be created or submitted." No override in v1 (no Quality role). PENDING and CONDITIONAL warn only. Blocked suppliers stay visible in filters and history; existing in-flight orders continue |
| V1-BR-21 | Score and OTD are computed, never stored (all-time period). Components: OTD % (see below), TAT score `min(100, contractedTatDays / avgShopTatExclDelay x 100)`, Quality `(rating - 1) / 4 x 100`. Overall 0..100 = weighted mean of available components, weights OTD 40 / TAT 30 / Quality 30 re-normalised over available ones (D5). Grade A >= 90, B >= 75, C >= 60, D below |
| V1-BR-22 | **Insufficient data**: score and grade are not shown when completed orders < 3 (`MIN_COMPLETED_ORDERS_FOR_SCORE`); completed = PO RECEIVED/CLOSED + RO RETURNED of that supplier (`completedOrderCount`) |
| V1-BR-23 | **OTD** = share of the supplier's RECEIVED/CLOSED POs with `actualDeliveryDate <= originalPromisedDate + tolerance`; tolerance AOG 0, CRITICAL 0, ROUTINE 2 days. Uses `originalPromisedDate`, so supplier-revised dates do not improve the rate. CANCELLED excluded. n/a with 0 received POs. Dashboard OTD = pooled across suppliers |
| V1-BR-24 | Avg repair TAT for scoring = mean Shop TAT excl. customer delay over the vendor's COMPLETED/RETURNED ROs vs `contractedTatDays` |

Example: OTD 80 %, rating 5, no completed ROs, 3+ completed orders => (80 x 40 + 100 x 30) / 70 = 88.6, grade B.
Implementation note: `lib/kpi.ts` (score, grade, OTD aggregation) is not yet in the code base at this date; `isPoOnTime`, `completedOrderCount`, constants and TAT helpers exist.

## 6. Cross-entity rules, validation and delete behaviour

| ID | Rule | Enforcement |
|---|---|---|
| V1-BR-01 | PO, RO, shipment status and workflow-owned fields change only through the transition tables (§1–3); direct updates reject with "This field changes only through workflow actions" | domain + repository |
| V1-BR-04 | Edit locks by status (§1; RO/shipment terminal => `notes` only) | `editableFields` |
| V1-BR-10 | RO send requires vendor, P/N, serial, description, workscope, `estimatedCost` > 0, `expectedCompletionDate` | validation + workflow |
| V1-BR-50 | Numbers `SUP-nnnn`, `PO-yy-nnnn`, `RO-yy-nnnn`, `SH-yy-nnnn`: generated (highest + 1 per prefix and year), unique, not editable | repository |
| V1-BR-51 | Required: PO supplier, priority, order date, promised date, >= 1 line (max 50); RO item type, P/N, S/N, description, vendor, priority, workscope, estimate, expected completion; shipment direction, mode, reason, carrier, origin, destination, ship date, expected delivery, international and DG flags | validation |
| V1-BR-52 | Date order: PO promised >= order, actual >= order; RO per V1-BR-13; shipment expected >= ship, actual >= ship; delivery only on DELIVERED | validation |
| V1-BR-53 | Money finite, >= 0, <= 99,999,999.99, 2 decimals; RO estimate and quote > 0 at their steps; currency fixed USD | validation |
| V1-BR-54 | Text trimmed, max lengths (short 120, description 200, notes 2000); unknown keys dropped on load/save; no HTML rendering | `normalizeRecord` |
| V1-BR-60 | Referential integrity: supplier, vendor, linked part, PO or RO must exist | validation |
| V1-BR-61 | Supplier delete blocked while any PO, RO or shipment (carrier name) references it, any status; message lists the records and suggests Suspended | `canDeleteSupplier` |
| V1-BR-62 | PO/RO deletable only in DRAFT or CANCELLED and only with no linked shipment; SUBMITTED..IN_REPAIR must be cancelled first; shipped/received/closed/completed/terminal ones never. Shipment delete always allowed. Spare part delete allowed (ROs keep text P/N and S/N, link dropped); serialized part with documents shows an extra warning | `canDelete*` |
| V1-BR-63 | Every delete needs a confirm dialog naming the record number plus `HARD_DELETE_NOTICE`; no undo (reset demo data restores seed) | UI |

## 7. Alerts (computed on read, never stored; `computeAlerts(db, today)`)

Only non-DRAFT, non-terminal records alert. One alert per (type, record). Sort: severity, days overdue desc, due date, id. Window `DUE_SOON_DAYS` = 7 inclusive.

| ID | Condition | Severity | Implemented |
|---|---|---|---|
| V1-AL-01 | PO overdue, priority AOG or CRITICAL | critical | yes |
| V1-AL-02 | PO overdue, ROUTINE | warning | yes |
| V1-AL-03 | RO delayed (V1-BR-12) | critical if > 7 days late, else warning (`RO_CRITICAL_DAYS_LATE`) | yes |
| V1-AL-04 | PO due within 7 days (not overdue) | info; warning if AOG/CRITICAL | yes |
| V1-AL-05 | RO expected within 7 days (not delayed) | info | yes |
| V1-AL-06 | Shipment overdue | warning; critical if CUSTOMS_HOLD or EXCEPTION | yes |
| V1-AL-07 | Shipment due within 7 days (not overdue) | info | yes |
| V1-AL-08 | Shipment in CUSTOMS_HOLD | warning; critical if held > 3 days | yes (a held, overdue shipment raises both AL-06 and AL-08) |
| V1-AL-09 | RO UNDER_EVALUATION with quote recorded and waiting >= 2 days (`QUOTE_PENDING_DAYS`, docs/10 48 h) | warning | yes |
| V1-AL-10 | Supplier SUSPENDED/DISQUALIFIED with open PO/RO | warning | **not implemented in v1** (deferred; the block V1-BR-20 and the supplier badge are the only signals) |

## 8. Rule index and Gherkin

| Rule | Topic | Enforcement | Source |
|---|---|---|---|
| V1-BR-01/04/10 | Transition tables, edit locks | `workflows.ts` | state-machine-design, D1 |
| V1-BR-02/03/05 | PO overdue, upcoming, on time | `rules.ts` | docs/05 §4; D5 |
| V1-BR-11/12/13/14 | RO serial, delayed, date order, TAT | `rules.ts`, `validation.ts` | FR-RO-06; docs/11; D6, D11 |
| V1-BR-20..24 | Supplier block, score, insufficient data, OTD, repair TAT | `rules.ts` (+ `lib/kpi.ts` pending) | docs/10 BR-02 (adapted); docs/05 §6 |
| V1-BR-31..34 | Tracking, overdue, customs invariant, outbound checklist | `rules.ts`, `validation.ts` | docs/10 BR-05; docs/04; D-06 |
| V1-BR-40..47 | Parts, documents indicator, stock status | `validation.ts`, `rules.ts` | FR-INV; FD-3, FD-4 |
| V1-BR-61/62/63 | Delete | `rules.ts` + UI | BR-10 (adapted), D2 |

```gherkin
Scenario: PO is overdue when promised date has passed (V1-BR-02)
  Given today is 2026-11-30
  And PO "PO-26-0001" status ACKNOWLEDGED priority ROUTINE with promisedDeliveryDate 2026-11-27
  Then the PO is overdue by 3 days and alert V1-AL-02 (warning) is raised
Scenario: Received PO is never overdue
  Given PO status RECEIVED with promisedDeliveryDate 2026-11-01
  Then the PO is not overdue
Scenario: Suspended or disqualified supplier blocks submission (V1-BR-20)
  Given supplier "Example Hydraulics (fictional)" is SUSPENDED
  When the user submits a DRAFT PO for that supplier
  Then the transition is rejected with code SUPPLIER_BLOCKED and the PO remains DRAFT
  And the same applies to status DISQUALIFIED and to sending an RO
Scenario: Pending supplier only warns (V1-BR-20)
  Given supplier status PENDING
  When the user submits a DRAFT PO
  Then the PO becomes SUBMITTED and a warning is returned
Scenario: Illegal PO transition rejected (V1-BR-01)
  Given PO status DRAFT
  When event "receive" is applied
  Then the result is INVALID_TRANSITION and no timestamp is set
Scenario: Submit records the original promised date (V1-BR-05)
  Given a DRAFT PO with promisedDeliveryDate 2026-12-10
  When the PO is submitted and later acknowledged with promisedDeliveryDate 2026-12-20
  Then originalPromisedDate stays 2026-12-10
Scenario: On-time uses original date and priority tolerance (V1-BR-05, V1-BR-23)
  Given RECEIVED POs with originalPromisedDate 2026-12-10 and actualDeliveryDate 2026-12-12
  Then a ROUTINE PO is on time and an AOG or CRITICAL PO is late
Scenario: Decline quote returns the unit as-is (D-12)
  Given RO status UNDER_EVALUATION
  When the user applies "decline_quote" without a reason
  Then it is rejected with "Reason is required"
  When a reason is given
  Then status becomes RETURNED_AS_IS, outcome RETURNED_AS_IS and closedDate is set
Scenario: NFF completion from evaluation (RO-T9)
  Given RO status UNDER_EVALUATION
  When "complete" is applied with outcome NFF and finalCost 350
  Then status becomes COMPLETED
  But outcome REPAIRED from UNDER_EVALUATION is rejected
Scenario: Cancel an RO in progress (RO-T13)
  Given RO status AWAITING_PARTS
  When "cancel" is applied with a reason
  Then status becomes CANCELLED; without a reason it is rejected
Scenario: Repair TAT matches reference scenario (V1-BR-14, D11)
  Given RO vendorReceivedDate 2026-03-09, quoteReceivedDate 2026-03-13, quoteApprovedDate 2026-03-18, completedDate 2026-04-01
  Then shop TAT is 23 days, customer delay 5 days and shop TAT excluding customer delay 18 days
Scenario: RO delayed (V1-BR-12)
  Given today is 2026-11-30 and RO status IN_REPAIR with expectedCompletionDate 2026-11-20
  Then the RO is delayed by 10 days with critical alert V1-AL-03
Scenario: Outbound international shipment needs checklist to depart (V1-BR-34)
  Given an OUTBOUND international shipment in BOOKED with empty export classification
  When event "depart" is applied
  Then it is rejected with CHECKLIST_INCOMPLETE and status stays BOOKED
  When all four references are entered ("N/A - reason" accepted)
  Then it departs, status IN_TRANSIT and customsStatus PENDING
Scenario: Inbound international shipment is not gated (V1-BR-34)
  Given an INBOUND international shipment in BOOKED with a tracking number and no checklist references
  When "depart" is applied
  Then status becomes IN_TRANSIT
Scenario: Customs hold prevents delivery (V1-BR-33)
  Given international shipment in CUSTOMS_HOLD
  When event "deliver" is applied
  Then it is rejected as INVALID_TRANSITION; after "release" (AT_CUSTOMS) and "release" (IN_TRANSIT) it can be delivered
Scenario: Exception during hold resumes to hold (SH-T8)
  Given a shipment in CUSTOMS_HOLD flagged EXCEPTION with customsStatus HELD
  When "resume" is applied
  Then status returns to CUSTOMS_HOLD
Scenario: Serialized part needs serial and quantity 1 (V1-BR-41)
  When the user saves a serialized part with quantity 2 and no serial number
  Then the form shows "Serial number required" and "Quantity must be 1 for serialized items"
Scenario: Duplicate serial rejected (V1-BR-42)
  Given part "SYN-HP-30421-03" serial "SYN-HP-1187" exists
  When the user saves "syn hp 30421 03" serial "syn-hp-1187" as serialized
  Then save is rejected as duplicate
Scenario: Documents indicator is neutral (V1-BR-46)
  Given a serialized part with only a COC reference
  Then the indicator reads "Documents missing"
  And a status IN_STOCK is rejected with "Documents missing — keep in Quarantine"
Scenario: Supplier delete blocked (V1-BR-61)
  Given supplier referenced by PO "PO-26-0002"
  When the user clicks Delete
  Then deletion is blocked and the message lists the referencing orders
Scenario: Delete requires confirmation (V1-BR-63)
  When the user clicks Delete on a DRAFT PO and cancels the dialog
  Then the PO still exists
Scenario: Submitted PO cannot be deleted (V1-BR-62)
  Given PO status SUBMITTED
  Then deletion is blocked with "Cancel the purchase order before deleting it."
Scenario: Supplier score needs enough data (V1-BR-21, V1-BR-22)
  Given a supplier with 2 completed orders
  Then the score shows "Insufficient data"
  Given OTD 80% and quality rating 5, no completed ROs, 3 completed orders
  Then overall score is 88.6, grade B
Scenario: Quote waiting alert (V1-AL-09)
  Given RO UNDER_EVALUATION with quoteReceivedDate 2026-11-27 and today 2026-11-30
  Then a warning alert V1-AL-09 is raised
```

## Open questions
| # | Question | For |
|---|---|---|
| 1 | Supplier score/grade and pooled OTD live in `lib/kpi.ts` (not present yet): confirm owner and delivery before QA tests V1-BR-21..24 | Maya / Ingrid |
| 2 | V1-AL-10 deferred: accept for v1 or add (suppliers already visible as blocked)? | Sofia |
| 3 | Total TAT uses `removalDate` when present, else `sentDate`: confirm label wording in UI | Kenji |
| 4 | Is the RO serial-number requirement for all items (not only engines/serialized) acceptable? | Kenji |
