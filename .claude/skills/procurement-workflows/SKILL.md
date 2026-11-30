---
name: procurement-workflows
description: "AeroTrack procurement domain rules: requirement/AOG, RFQ, quote normalisation and scoring, PO lifecycle and approvals, exchanges and core returns, supplier ASL rules. Use when specifying, building or testing procurement features."
---
# Procurement workflows (from docs/01, docs/05, docs/10)

## Requirement
Fields: P/N, qty, priority (AOG | CRITICAL | ROUTINE), need-by, required conditions, required certs, aircraft/WO
ref, location. Status: OPEN → SOURCING → ORDERED → FULFILLED | CANCELLED. AOG starts a visible timer.

## RFQ & quotes
- Default recipients: ASL status Approved/Conditional only.
- Quote fields: supplier, ref, date, validity, P/N quoted, condition, unit price, currency, qty, MOQ, cert offered,
  trace, tag date, lead time / stock, ship-from, Incoterm + place, warranty, exchange or repair terms.
- Non-compliant (cert/condition mismatch, restricted supplier) is a **flag**, not just a low score.
- Default score `[ASSUMPTION, configurable]`: 0.40 price + 0.30 lead time + 0.20 supplier score + 0.10 document
  quality; for AOG, buyer may sort by ETA.

## PO lifecycle
DRAFT → PENDING_APPROVAL → APPROVED → SENT → ACKNOWLEDGED → (PARTIALLY_)SHIPPED → (PARTIALLY_)RECEIVED → INVOICED
→ CLOSED; CANCELLED before receipt; REJECTED → DRAFT.
- Approval thresholds configurable (default buyer ≤ 5k, manager ≤ 50k, director above). Requester ≠ approver (BR-01).
- Blocked for non-approved/expired-cert suppliers unless Quality override with reason (BR-02).
- Revisions versioned; increase > 5 % or > 1,000 requires re-approval.
- AOG commitment without approved order after 24 h → escalation (BR-07); post-facto flag.

## Exchange (EO)
Fields: exchange fee, core due date (10–30 days typical), core shipment, core received, O&A approval, BER charge.
Core overdue flag daily (BR-08).
