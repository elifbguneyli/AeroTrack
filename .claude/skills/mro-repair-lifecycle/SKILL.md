---
name: mro-repair-lifecycle
description: "AeroTrack repair-order and serialized-unit lifecycle: RO states, teardown quote and NTE approval, outcomes (BER, NFF, RAI, warranty), TAT clock definitions and unit statuses. Use when specifying, building, analysing or testing repair features."
---
# MRO repair lifecycle (from docs/03, docs/07, docs/10 FR-RO, FR-INV)

## RO states
DRAFT → APPROVED → SHIPPED_TO_VENDOR → RECEIVED_BY_VENDOR → UNDER_EVALUATION → QUOTE_RECEIVED →
QUOTE_APPROVED | QUOTE_REJECTED → IN_REPAIR ⇄ AWAITING_PARTS → REPAIRED_RELEASED → SHIPPED_BACK → RECEIVED → CLOSED.
Terminal alternatives: BER, RETURNED_AS_IS, SCRAPPED, CANCELLED. Every transition: timestamp + actor + reason.

## Quote & approval
Quote = labour + parts + O&A, quoted TAT, findings, recommended outcome. ≤ NTE and within user authority →
approvable by coordinator; else approver (BR-06). BER suggestion if quote ≥ BER% × reference price (default 70 %,
suggestion only). Notify when quote waits > 48 h.

## Outcomes
REPAIRED, OVERHAULED, INSPECTED_TESTED, MODIFIED, NFF, BER, RAI, SCRAP, WARRANTY.

## TAT clocks (store raw timestamps; compute, don't store, derived values)
- Shop TAT = repaired_released_at − received_by_vendor_at
- Shop TAT excl. customer delay = Shop TAT − (quote_approved_at − quote_received_at)
- Total TAT = back_in_stock_at − removed_at
- Logistics TAT = (received_by_vendor − shipped_to_vendor) + (received − shipped_back)
Reference values: docs/11 (Shop 23.0 d, excl. delay 18.3 d, Total 36.0 d).

## Unit statuses
SERVICEABLE, UNSERVICEABLE, QUARANTINE, QUARANTINE_SUSPECT, AT_VENDOR, IN_TRANSIT, INSTALLED, SCRAPPED.
To SERVICEABLE only with passed inspection + matching document metadata (BR-03). Unserviceable units without an
open RO appear in the backlog view.
