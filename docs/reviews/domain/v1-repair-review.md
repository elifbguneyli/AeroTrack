# v1 Repair Management Peer Review (T7b)

Reviewer: Kenji (MRO) · Date: 2026-11-30 · Status: review, reviewed docs not edited
Reviewed: workflows-and-business-rules.md §2/§7 (BA), data-model.md §2.4/§4/§7 (DM), ui-design-spec.md §5.4 (UI), product-requirements.md V1-RO (PRD). D6 and D11 of ADR-0004 are respected (no challenge).
Evidence tags per CLAUDE.md. Educational prototype, synthetic data; no airworthiness statements involved.

## Direct answers to the brief
| Question | Answer |
|---|---|
| One RO lifecycle for engines and components? | **Yes.** docs/03 §124 says engine shop visits reuse the RO model; sub-records (modules, LLPs) are post-MVP. Differences live in data, not states: `repairType`, contractedTat (engine 90 d vs component 14-30 d), higher cost, longer AWAITING_PARTS, road/sea shipping. Only change: a revised quote after teardown is an engine pattern, see R10 (v2). |
| Total TAT start: removalDate? | **Yes, when present; fall back to sentDate, and label which one was used.** docs/07 and docs/11 define Total TAT = back in stock - removed (03-02 to 04-07 = 36 d). Sent-to-returned (03-05 to 04-07 = 33 d) is a different metric. Keep D6 for the dashboard tile ("Avg repair TAT" = sent-to-returned, door-to-door, always computable), name it "Door-to-door TAT", and show "Total TAT (from removal)" on the RO detail and supplier panel. Add optional `removalDate` (DM already has it, BA and UI do not). |

## Findings
| # | Sev | Area | Finding and evidence | Recommendation |
|---|---|---|---|---|
| R1 | High | Statuses | BA RO enum (SENT_TO_VENDOR, COMPLETED, RETURNED; no QUOTE_RECEIVED, SHIPPED_BACK, CLOSED, QUOTE_REJECTED, RETURNED_AS_IS) differs from DM/UI/seed (docs/10 enum). D1 says DM must match BA, but DM §7.4, UI §4 tone table and DM alert RO_QUOTE_PENDING still use the docs/10 set. | Adopt BA names as canonical but add **QUOTE_RECEIVED** (see R2) and **RETURNED_AS_IS**; delete SHIPPED_BACK, CLOSED, QUOTE_REJECTED, APPROVED, RECEIVED from DM/UI/seed. |
| R2 | High | Quote step | BA RO-T4 records a quote with no status change; the quote-awaiting-decision alert (V1-AL-09) then needs a timestamp test on UNDER_EVALUATION. Seed and UI chip ("Quote received", warning tone) assume a state. The reader cannot see "waiting on us" in the list. | RO-T4 becomes UNDER_EVALUATION to **QUOTE_RECEIVED** (sets quoteReceivedDate, quotedCost). RO-T5 approve from QUOTE_RECEIVED. New RO-T5b `reject_quote` to RETURNED_AS_IS (reason required, terminal, `closedDate`). V1-AL-09 keys on status QUOTE_RECEIVED. |
| R3 | High | Seed invariant | DM §7.4 says every RoStatus enum value appears at least once, but the 15 seed ROs cover only 12 of 18 DM values (no QUOTE_APPROVED, QUOTE_REJECTED, RECEIVED, RETURNED_AS_IS, SCRAPPED, CANCELLED). The unit test would fail. | After R1 the enum has 13 values; seed 17 ROs (11 component + 6 engine, see R12) adding QUOTE_APPROVED, SCRAPPED, CANCELLED, RETURNED_AS_IS, one NFF-outcome RETURNED. |
| R4 | High | Delete vs cancel | V1-BR-62 says "SUBMITTED..IN_REPAIR must be cancelled first", but RO-T13 allows cancel only from DRAFT, SENT, RECEIVED_BY_VENDOR. An RO in UNDER_EVALUATION, QUOTE_RECEIVED, QUOTE_APPROVED, IN_REPAIR or AWAITING_PARTS can never be cancelled, so never deleted. | Allow cancel (reason required, note "unit returned as-is by vendor") from any non-terminal status before COMPLETED. RO deletion only in DRAFT/CANCELLED (as BA). |
| R5 | High | Field/granularity drift | BA uses `...At` ISO UTC timestamps, `quoteAmount`, `actualCost`, and a Gherkin with clock times (23.0 d / 18.3 d). D9/D11 fix DM field names and calendar dates: `...Date`, `quotedCost`, `finalCost`; values 23 / 5 / 18 / 36. BA line 234-235 and PRD V1-RO-04 gherkin ("32.0-day case") contradict D11/D6 (seed 03-05 to 04-07 = 33 d). | BA: rename fields to DM names, dates not timestamps, day diff = whole calendar days (no fractions), fix Gherkin to 23 / 5 / 18 / 36 and door-to-door 33. PRD scenario: 33.0 d. |
| R6 | Med | Required dates per status | BA has no status-to-required-date table; DM has one for the old enum. Needed so validators and forms agree. | Add table (below, "Required dates"). Every date >= previous in chain (V1-BR-13); `removalDate <= sentDate`. |
| R7 | Med | Delayed rule | V1-BR-12 is right (stops at COMPLETED, excludes DRAFT). Two gaps: (a) in QUOTE_RECEIVED the clock is running on our side; a "Delayed" badge blames the vendor. (b) `expectedCompletionDate` is required at DRAFT (V1-BR-10) but DM default is vendorReceived + contractedTat, unknown then. | (a) In QUOTE_RECEIVED show chip text "Delayed - quote awaiting approval" (same alert, different wording). (b) At DRAFT default = orderDate + contractedTat + 7 d transit `[ASSUMPTION]`; on `vendor_receive` propose vendorReceived + contractedTat, user-editable. Keep severities per D4 (critical > 7 d). |
| R8 | Med | Avg TAT tile mix | D6 tile averages engines (90-150 d) with components (12-30 d); the mean means nothing alone. DM §2.7 already says "split ENGINE/COMPONENT". DM KPI row still defines the tile as shop TAT (contradicts D6). | Keep D6 value; tile sub-label "Engine x d / Component y d". Fix DM KPI row to D6, keep shop TAT in the supplier panel. Excluded: BER, SCRAPPED, CANCELLED, RETURNED_AS_IS (no repaired unit back). |
| R9 | Med | "TAT (days open)" column | Undefined in UI §5.4. | Days at vendor = (completedDate or today) - (vendorReceivedDate, else sentDate); terminal ROs show Shop TAT. Tooltip names the start used. |
| R10 | Med | Costs | Three amounts with three names, and UI adds a separate "NTE limit" next to "Estimated cost"; DM says estimated = NTE. BER suggestion needs `referenceValue` that no RO field holds (engines have no spare-part record). | One field: `estimatedCost` labelled "Estimated cost (NTE)"; drop the separate NTE field. Quote > estimate = confirm, still allowed (BA RO-T5). `finalCost` > `quotedCost` = non-blocking warning "Final exceeds quote" (extra work needs approval in practice `[INDUSTRY PRACTICE]`). Add optional `referenceValue` (new/exchange price, user-entered); BER hint only if present. Revised quote after teardown for engines: v2. |
| R11 | Med | BER handling | BER reachable only from UNDER_EVALUATION and IN_REPAIR. Quote-triggered BER (the docs/03 case) sits in QUOTE_RECEIVED; engines hit it in AWAITING_PARTS. BER cost: vendors charge evaluation/teardown fees. BER does not update the linked unit. | BER from UNDER_EVALUATION, QUOTE_RECEIVED, IN_REPAIR, AWAITING_PARTS. Hint when `quotedCost >= berPercent x referenceValue` (suggestion only, config 70 %). `finalCost` optional on BER/SCRAPPED (evaluation fee). On BER, linked part condition becomes BER (V1-BR-47) and the part leaves AT_REPAIR. No Shop TAT; BER rate = BER ROs / ROs evaluated. |
| R12 | Med | Seed realism | Engine ROs: only 4 of 15, only one closed (96 d vs 90). Vendors: SUP-0007 is type OEM; BA supplier type list says MRO_REPAIR_SHOP, DM says REPAIR_STATION. | Engines (6): all vendor SUP-0005 or a second engine REPAIR_STATION; contractedTat 90-120; closed engine 96-140 d shop TAT, cost 0.8-4.5 M, estimate within +/-15 % of quote; one engine AWAITING_PARTS at d-12 (as spec) with 30+ d at vendor; ship mode ROAD/SEA, transit 5-14 d. Components: 14-30 d TAT, 4,000-90,000 cost, units from SYN-HP/FCV/AVN/LG families. Vendor picker lists REPAIR_STATION (OEM allowed, warn on others); seed ROs only reference SUP-0004/5/6/7. Unify type name `REPAIR_STATION`. |
| R13 | Low | Open RO count | Three definitions: BA includes DRAFT, DM excludes DRAFT, PRD excludes only Completed/Cancelled. | Exclude DRAFT and terminal statuses; COMPLETED stays open (unit not back). Show Drafts separately. |
| R14 | Low | Form status field | UI §5.4 form has free "Status*" select; V1-BR-10 forbids status changes outside the transition table. | Status only chosen on create (DRAFT); afterwards action buttons per transition. "Opened date" = `orderDate`; add `sentDate`, `removalDate`, `removalReason` fields shown per status. |
| R15 | Low | Outcomes | BA outcome list lacks WARRANTY and RETURNED_AS_IS present in DM RepairOutcome. | Use DM list; WARRANTY is a tag only, no warranty or repeat-removal detection in v1 (docs/03 §108 is v2). |

## Required dates (add to BA §2)
| Status reached | Must be set |
|---|---|
| SENT_TO_VENDOR | sentDate |
| RECEIVED_BY_VENDOR and later | vendorReceivedDate (Shop TAT start) |
| QUOTE_RECEIVED | quoteReceivedDate, quotedCost > 0 |
| QUOTE_APPROVED and later | quoteApprovedDate |
| COMPLETED | completedDate, outcome, finalCost (Shop TAT stop, vendor-reported) |
| RETURNED | returnedDate (Total and door-to-door TAT stop) |
| BER, SCRAPPED, RETURNED_AS_IS, CANCELLED | closedDate, outcome/reason |
Optional anywhere: removalDate (<= sentDate). Customer delay = quoteApprovedDate - quoteReceivedDate (only if both set).

## Apply directly (owners edit; ordered by priority)
1. BA §2: add QUOTE_RECEIVED, reject_quote and RETURNED_AS_IS; widen BER sources and cancel sources (R2, R4, R11).
2. BA §2/§8: rename fields to DM names (`...Date`, `quotedCost`, `finalCost`), add `removalDate`, `removalReason`, `referenceValue`; Total TAT = returnedDate - (removalDate else sentDate), label shows which; add door-to-door TAT; fix Gherkin to 23 / 5 / 18 / 36 (R5, answer above).
3. BA §2: paste the Required dates table; V1-AL-09 keys on QUOTE_RECEIVED; delayed wording for QUOTE_RECEIVED (R6, R7).
4. DM §2.4/§2.7/§4: replace RoStatus enum with the BA set; fix the "Average repair TAT" KPI row to D6 with engine/component split; update `RO_QUOTE_PENDING`.
5. DM §7.4: 17 ROs covering every status and outcome (incl. NFF, SCRAPPED, CANCELLED, RETURNED_AS_IS), engine/component realism and vendor rules from R12; re-check AT_REPAIR = 6 after changes.
6. UI §5.4: remove "NTE limit" field, Status select only at create, define "TAT (days open)", add Removal date and Reference value (optional), tile sub-label split (R8, R9, R10, R14).
7. PRD V1-RO-03/04 and gherkin: align statuses, 33.0-day door-to-door case, 4.2 and 4.5 definitions (R5, R13).
8. Supplier type name `REPAIR_STATION` in BA §5 (R12).

## Open questions
| # | Question | For |
|---|---|---|
| 1 | Confirm +7 d transit allowance for the default expected date, and critical > 7 d late for engines (engines often slip by weeks) | Lucas |
| 2 | Should the dashboard also show Total TAT (from removal) as a second tile in v2? | Ingrid, Priya |
