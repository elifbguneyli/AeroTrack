# ADR-0005: Review findings deliberately deferred from v1

Status: Accepted · Date: 2026-11-30 · Deciders: Maya (orchestrator), with input from Sofia, Kenji, Harald, Tomasz

## Context
The wave-2 peer reviews (docs/reviews/domain/*) raised MUST and High findings. Most were applied in T10/T11/T12.
The data modeler (T4b) noted that a few were deliberately not implemented and had no ADR. This record closes that
gap so QA and v2 planning can trace the decisions.

## Decisions
| Finding | Source | Decision for v1 | Rationale | v2 |
|---|---|---|---|---|
| F2: PARTIALLY_RECEIVED status / receivedQuantity on PO lines | Procurement review | **Deferred.** POs are received in full. | Keeps the PO state machine small; single-user demo with whole-order receipts | Add partial receipts with per-line received quantity |
| F13: BROKER / EXCHANGE_PROVIDER supplier types | Procurement review | **Deferred.** Use the types in docs/data-model.md. | Exchange orders are out of v1 scope (PRD) | Add with exchange orders |
| F6: OTD measured against the promise at acknowledgement | Procurement review | **Modified:** OTD uses `originalPromisedDate`, captured at submit and never changed. | Prevents silently flattering OTD after date revisions; no separate acknowledgement promise in v1 | Store an acknowledged promise date and allow a choice of baseline |
| F5: Incoterm on POs | Procurement review | **Deferred.** Incoterm exists on shipments only. | Not needed for any v1 KPI or screen | Add to PO header |
| R2: QUOTE_RECEIVED status | Repair review (High) | **Replaced** by `quoteReceivedDate` inside UNDER_EVALUATION plus a derived "quote pending decision" flag and alert V1-AL-09. | Same information and alerting with fewer states | Revisit with approval workflow (RBAC) |
| V1-AL-10: suspended supplier with open orders | BA doc | **Deferred.** | New POs/ROs are already blocked for SUSPENDED/DISQUALIFIED suppliers | Add alert |
| R13: Open ROs included DRAFT | Repair review | **Applied** in T12b: DRAFT ROs are not counted as open | Drafts are not at a vendor | — |
| FD-8: email domain enforcement | Domain review | **Applied** in T10c | Synthetic-data guardrail | — |

## Consequences
- The PRD's v2 backlog and docs/test-report.md reference these items as known limitations, not defects.
