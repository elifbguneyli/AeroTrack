# T10 — v1 domain and data layer: API reference

Owner: Diego (backend-developer) · For: Nina (UI), Ingrid (KPIs), Rafael (QA) · Educational prototype, synthetic data only.
Binding inputs applied: ADR-0004 D1-D11, docs/data-model.md (shapes), BA workflows doc (statuses, rules), and the orchestrator decisions
from the logistics, procurement, repair, domain/guardrail (Harald FD-1..FD-8) reviews and the threat model.

## 1. Import paths
| Need | Import |
|---|---|
| Types, enums (`PO_STATUSES`...), collection names | `../domain/types` |
| **All labels, tooltips, helper strings** (verbatim) | `../domain/labels` |
| Validators, `normalizeRecord`, `FieldErrors` | `../domain/validation` |
| Derived rules, delete guards, TAT, checklist | `../domain/rules` |
| Constants (windows, OTD tolerance, thresholds) | `../domain/constants` |
| Workflows (`availableActions`, `applyTransition`, tables, `editableFields`) | `../domain/workflows` |
| Alerts (`computeAlerts`) | `../domain/alerts` |
| Dates (`daysBetween`, `addDays`, `localToday`, `isIsoDate`) | `../domain/dates` |
| `safeHref(url)` | `../domain/safeHref` |
| Store, errors, seed, storage | `../data` (index) or `../data/store` |
| Hooks | `../hooks` |

`@` aliases are not configured; use relative imports. `src/domain` and `src/lib` must not import React.

## 2. Hooks (`src/hooks`)
```ts
useStore(): Store                                   // writes: store.purchaseOrders.create(...)
useDb(): DbState                                    // whole immutable snapshot
useCollection<K extends CollectionName>(name: K): readonly EntityOf<K>[]   // stable ref until that collection changes
useRecord<K>(name: K, id: string | undefined): EntityOf<K> | undefined
useAlerts(): Alert[]                                // V1-AL-01..09, sorted; stable ref per snapshot
useStoreNotice(): { notice: StoreNotice | null; dismiss(): void }
useToday(): IsoDate                                 // local calendar date used by the store
<StoreProvider store={store}>                       // OPTIONAL
```
Collections: `'suppliers' | 'purchaseOrders' | 'spareParts' | 'repairOrders' | 'shipments'`. The activity log is `useDb().activity`
(chronological, oldest first, max 500; sort descending in the UI).

**StoreProvider is not required.** Without it the hooks use `getDefaultStore()` (localStorage `aerotrack:db`, local date).
Mount `<StoreProvider store={...}>` in `main.tsx` only for tests or an injected store. Nina: surface the load notice with
`useStoreNotice()` in the shell (toast / banner; `notice.kind`: `DATA_RESET` | `RECORDS_DROPPED` | `STORAGE_UNAVAILABLE`, plus `message`, `droppedCount?`).

## 3. Store methods (`Store`)
```ts
store.<collection>.list() / get(id)                 // sync
store.<collection>.create(input): Promise<Entity>   // rejects ValidationError
store.<collection>.update(id, patch): Promise<Entity>   // undefined value clears an optional field; no-op returns existing
store.<collection>.remove(id): Promise<void>        // rejects BlockedError | NotFoundError (hard delete, D2)
store.<collection>.canRemove(id): DeleteGuard       // { allowed, reason?, blockers[] } (spareParts also has `warning`)
store.transition(kind, id, event, payload?): Promise<{ entity, warnings: string[] }>   // kind: 'PURCHASE_ORDER' | 'REPAIR_ORDER' | 'SHIPMENT'
store.getSnapshot() / subscribe(fn) / getNotice() / dismissNotice() / today() / getAlerts()
store.resetDemoData(): Promise<void>                // fresh seed, activity reset; theme key untouched
store.exportJson(): string                          // { notice, exportedAt, ...state }; export only, NO import (SEC-11)
createStore({ storage?, today?, now?, listenToStorageEvents? })   // tests / custom storage
```
Create/update inputs (`InputOf<K>`, from `data/repository.ts`) never contain `id`, `createdAt`, `updatedAt`, `number`.
The repository sets: ids (`sup_`, `po_`, `pol_`, `sp_`, `doc_`, `ro_`, `sh_`, `act_` + 12 chars), business numbers
(`SUP-NNNN`, `PO-YY-NNNN`, `RO-YY-NNNN`, `SH-YY-NNNN`; next = highest for prefix+year + 1), `createdAt/updatedAt`, initial status
(PO `DRAFT`, RO `DRAFT`, shipment `BOOKED`), PO `currency: 'USD'`, shipment `customsStatus` (`PENDING` if `isInternational` else
`NOT_REQUIRED`, re-derived on update while `BOOKED`), RO `contractedTatDays` from the vendor when omitted, P/N and tracking upper-casing,
string trimming (empty -> omitted), money rounding to 2 dp.

**Workflow-owned fields** (status, timestamps/dates set by events, customsStatus, outcome, closeReason...) are ignored on create and rejected on
update with `fieldErrors[field] = 'This field changes only through workflow actions'`. Edit locks (V1-BR-04) via `editableFields(collection, status)`:
PO DRAFT all; SUBMITTED/ACKNOWLEDGED only `promisedDeliveryDate`, `priority`, `notes`; later `notes`. Concluded RO and DELIVERED/CANCELLED shipment: `notes`.
Locked fields reject with "This field is locked at the current status". A PO/RO whose supplier is SUSPENDED/DISQUALIFIED cannot be created, re-pointed,
or saved while DRAFT (`fieldErrors.supplierId` / `vendorId`).

## 4. Error shapes (all thrown as rejected Promises, `instanceof` works)
| Class | Fields | When |
|---|---|---|
| `ValidationError` | `fieldErrors: Record<string,string>` (`lines.0.quantity` for rows) | invalid create/update |
| `TransitionError` | `code`, `message`, `fieldErrors?` | `INVALID_TRANSITION`, `GUARD_FAILED`, `SUPPLIER_BLOCKED`, `CHECKLIST_INCOMPLETE`, `VALIDATION` |
| `BlockedError` | `guard: DeleteGuard`, `message` | delete blocked (V1-BR-61/62) |
| `NotFoundError` | `message` | unknown id |
| `StorageError` | `message` | `setItem` failed (quota); in-memory state rolled back |

```ts
try { await store.purchaseOrders.create(input); }
catch (e) { if (e instanceof ValidationError) setErrors(e.fieldErrors); else throw e; }
```

## 5. Workflows
`availableActions(kind, entity, { supplier? }): ActionInfo[]` returns the buttons for the current status:
`{ event, label, to[], requires: PayloadField[], optional: PayloadField[], destructive, blockedReason? }`. Show `blockedReason` as disabled-button text.
Payload (`TransitionPayload`): `date?` (default today), `reason?`, `note?`, `quotedCost?`, `finalCost?`, `outcome?`, `target?`, `customsHoldReason?`,
`promisedDeliveryDate?`, `trackingNumber?`. Pure variant: `applyTransition(kind, entity, event, payload, today, { supplier?, now?, db? })` -> `{ok:true, entity, from, to, warnings, summary} | {ok:false, error}`.

| PO | event: from -> to (payload) |
|---|---|
| submit | DRAFT -> SUBMITTED (sets `submittedAt`, `originalPromisedDate`; blocked supplier; total > 0) |
| acknowledge | SUBMITTED -> ACKNOWLEDGED (opt `promisedDeliveryDate`) |
| ship | SUBMITTED / ACKNOWLEDGED -> SHIPPED |
| receive | SHIPPED -> RECEIVED (opt `date` -> `actualDeliveryDate`) |
| close | RECEIVED -> CLOSED |
| cancel | DRAFT / SUBMITTED / ACKNOWLEDGED -> CANCELLED (`reason`) |

| RO | event: from -> to (payload) |
|---|---|
| send | DRAFT -> SENT_TO_VENDOR (`sentDate`; estimate > 0; blocked vendor) |
| vendor_receive | SENT_TO_VENDOR -> RECEIVED_BY_VENDOR |
| begin_evaluation | RECEIVED_BY_VENDOR -> UNDER_EVALUATION |
| record_quote | UNDER_EVALUATION -> same (`quotedCost` > 0, `date` -> `quoteReceivedDate`; warning if > estimate) |
| approve_quote | UNDER_EVALUATION -> QUOTE_APPROVED |
| decline_quote | UNDER_EVALUATION -> RETURNED_AS_IS (`reason`) |
| start_repair / hold_for_parts / resume | QUOTE_APPROVED -> IN_REPAIR; IN_REPAIR <-> AWAITING_PARTS |
| complete | IN_REPAIR -> COMPLETED (`outcome` in REPAIRED, OVERHAULED, INSPECTED_TESTED, MODIFIED, NFF; `finalCost`); from UNDER_EVALUATION only NFF / INSPECTED_TESTED |
| receive_back | COMPLETED -> RETURNED |
| declare_ber / scrap | UNDER_EVALUATION, IN_REPAIR (scrap also AWAITING_PARTS) -> BER / SCRAPPED (`reason`) |
| cancel | DRAFT .. AWAITING_PARTS -> CANCELLED (`reason`) |

| Shipment | event: from -> to (payload) |
|---|---|
| depart | BOOKED -> IN_TRANSIT (tracking number; **OUTBOUND international** needs the 4-item checklist, no override; sets `shippedAt`, customs PENDING/NOT_REQUIRED) |
| arrive_customs | IN_TRANSIT -> AT_CUSTOMS (international only) |
| hold | AT_CUSTOMS -> CUSTOMS_HOLD (`customsHoldReason`; customs HELD, `customsHeldAt`) |
| release | CUSTOMS_HOLD -> AT_CUSTOMS; AT_CUSTOMS -> IN_TRANSIT (customs RELEASED) |
| deliver | IN_TRANSIT -> DELIVERED (international needs customs RELEASED; `date` -> `actualDeliveryDate`) |
| flag_exception | BOOKED, IN_TRANSIT, AT_CUSTOMS, CUSTOMS_HOLD -> EXCEPTION (`note`) |
| resume | EXCEPTION -> IN_TRANSIT / AT_CUSTOMS (`target`), or CUSTOMS_HOLD automatically when customs is HELD |
| cancel | BOOKED, IN_TRANSIT, EXCEPTION -> CANCELLED (`reason`) |

Invariant: `CUSTOMS_HOLD <=> customsStatus HELD` (an EXCEPTION raised during a hold keeps HELD). "Delayed" is derived, not a status.

## 6. Rules and derived helpers (`domain/rules`, all take `today` explicitly)
`poTotal` (lines + shipping) · `isPoOverdue/poDaysOverdue/isPoUpcoming` · `isPoOnTime` (uses `originalPromisedDate`, tolerance `OTD_TOLERANCE_DAYS` AOG 0 / CRITICAL 0 / ROUTINE 2; RECEIVED/CLOSED only) ·
`isRoDelayed/roDaysLate/isRoUpcoming/isRoOpen` · `isQuoteRecorded/isQuotePending` · `quoteExceedsEstimate` · `isBerSuggested(quote, referenceValue, percent=70)` ·
TAT (calendar days, D11): `shopTatDays` (completed - vendorReceived), `customerDelayDays`, `shopTatExclDelayDays`, `repairTatDays` (returned - sent, D6 dashboard),
`totalTatDays` -> `{days, from:'removal'|'sent'}` · `isShipmentOverdue/isShipmentUpcoming/customsHoldDays/isCustomsHoldCritical` ·
`shipmentChecklist(s)` -> `{required, items[], doneCount, total:4, complete, summary}` (summary = "Compliance references recorded" / "... missing"; required only for OUTBOUND + international) ·
`partDocumentStatus(part)` (FD-3) · `isSupplierBlocked/supplierWarning/supplierBlockedMessage` · `completedOrderCount(db, supplierId)` (RECEIVED/CLOSED POs + RETURNED ROs; score needs `MIN_COMPLETED_ORDERS_FOR_SCORE` = 3) ·
`canDeleteSupplier/Po/Ro/Shipment/SparePart` · `pnKey/snKey` · `round2`.
Constants (`domain/constants`): `DUE_SOON_DAYS=7`, `QUOTE_PENDING_DAYS=2`, `CUSTOMS_HOLD_CRITICAL_DAYS=3`, `RO_CRITICAL_DAYS_LATE=7`, `BER_THRESHOLD_PERCENT=70`, `OTD_TOLERANCE_DAYS`.
Spend (D3) = sum of `poTotal` for SUBMITTED, ACKNOWLEDGED, SHIPPED, RECEIVED, CLOSED. D10 overdue count and supplier score are left to `lib/kpi.ts`.

## 7. Alerts
`computeAlerts(db, today)` / `useAlerts()` -> `Alert { id: '<TYPE>:<entityId>', rule: 'V1-AL-0n', type, severity, entity, entityId, entityLabel, title, dueDate, daysOverdue? | daysUntil? }`.
Rules: AL-01/02 PO overdue (AOG/CRITICAL critical, routine warning) · AL-03 RO delayed (critical > 7 d) · AL-04 PO due <= 7 d (info; warning if AOG/CRITICAL) · AL-05 RO due <= 7 d (info) ·
AL-06 shipment overdue (critical on CUSTOMS_HOLD/EXCEPTION) · AL-07 shipment due <= 7 d · AL-08 customs hold (critical when held > 3 days) · AL-09 quote waiting >= 2 days.
Order: severity, days overdue (desc), due date. DRAFT / terminal records never alert. AL-10 (suspended supplier with open orders) is not implemented.

## 8. Labels and wording (`domain/labels`)
Every enum has `<ENUM>_LABELS` (e.g. `PO_STATUS_LABELS`, `RO_STATUS_LABELS`, `CONDITION_LABELS` = "OH — Overhauled", `CUSTOMS_STATUS_LABELS.RELEASED` = "Released by customs").
Verbatim strings: `DISCLAIMER_TEXT` (FD-1), `SYNTHETIC_DOC_WATERMARK`, `DOCUMENT_HELPER_TEXT`, `DOCUMENT_STATUS_TOOLTIP` (FD-3), `CONDITION_FIELD_LABEL`, `CONDITION_HELPER_TEXT`,
`OUTCOME_FIELD_LABEL`, `SUPPLIER_APPROVAL_TOOLTIP`, `CERTIFICATIONS_FIELD_LABEL`, `CHECKLIST_COMPLETE_LABEL/INCOMPLETE_LABEL`, `EXPORT_CLASSIFICATION_FIELD_LABEL`,
`SYN_PART_NUMBER_MESSAGE`, `SYNTHETIC_VALUE_HELPER`, `VERIFICATION_HINT` ([NEEDS PROFESSIONAL VERIFICATION], show beside customs/export/DG fields), `BER_SUGGESTION_TEXT`,
`BER_REFERENCE_VALUE_LABEL`, `HARD_DELETE_NOTICE` (add to confirm dialogs), `FORBIDDEN_WORDING` (for the guardrail test). Show `SYNTHETIC_DOC_WATERMARK` next to every FAA_8130_3 / EASA_FORM_1 / OTHER_CAA_RELEASE / COC reference.

## 9. Validation summary (`validateX(record, { today, db?, selfId? })` -> field-error map; `{}` = valid)
Required fields, lengths (short text <= 120, description <= 200, notes <= 2000), date format/order, money 0..99,999,999.99 with <= 2 dp, serialized => S/N and qty 1,
unique S/N per P/N, unique non-serialized (P/N + condition + location), **P/N must start with SYN-** (spare part, PO line, RO), supplier name ends "(fictional)", email format only
(domain not enforced; seed uses example.com), aircraft `XX-SYN\d{2}`, tracking `^[A-Z0-9-]{3,40}$` (normalised: trim + upper-case; required once past BOOKED), part status rules (IN_STOCK/RESERVED need stockable condition
NE/NS/FN/OH/SV/RP/IT **and** Documents complete; QUARANTINE* need notes; INSTALLED needs aircraftRef), RO status/date consistency, shipment customs invariants, link rules (PO only on INBOUND; not both PO and RO).
`normalizeRecord(collection, raw)` rebuilds from known keys only.

## 10. Persistence
Key `aerotrack:db` (`{schemaVersion:1, seededAt, suppliers, purchaseOrders, spareParts, repairOrders, shipments, activity}`); `aerotrack:db:backup` for corrupt raw data; theme key `aerotrack:theme` is owned by `lib/theme.ts`.
Load: parse -> envelope check -> migrations (`MIGRATIONS`, empty) -> record-by-record rebuild + validation (references checked in dependency order). Envelope failure -> backup + reseed + `DATA_RESET` notice;
invalid single records are dropped with `RECORDS_DROPPED` + `droppedCount`. localStorage unavailable -> in-memory store + `STORAGE_UNAVAILABLE` notice. Failed write -> `StorageError`, state rolled back.
Seed: `generateSeed(today)` (deterministic, needs today >= 2026-04-07): 11 suppliers, 29 POs, 30+ parts, 21 ROs (4 engine), 16 shipments, ~170 activity entries; includes the docs/11 scenario (RO-26-0127 shop TAT 23 d, excl. delay 18 d, total 36 d).
Supplier names: Bayou Fluid Power Overhaul LLC (fictional) is SUP-0004. Logistics suppliers SUP-0009 / SUP-0011 are the carriers (shipment `carrier` equals the supplier name; this is what blocks supplier delete).

## 11. Differences from earlier docs (frontend, note)
- PO statuses: BA set only; `receivedQuantity`, `supplierOverrideReason`, PARTIALLY_RECEIVED are gone. `incoterm` is not on the PO (open point F5).
- Supplier types stay the four from docs/data-model.md (BROKER/EXCHANGE_PROVIDER from review F13 not adopted per orchestrator).
- RO date fields are calendar dates (`sentDate`...), `WARRANTY` is `isWarrantyClaim`, `RETURNED_AS_IS` is a status, `QUOTE_RECEIVED` is not a status.
- Document status is not part of the part record; call `partDocumentStatus(part)`.
