---
name: kpi-definitions
description: "Authoritative AeroTrack KPI formulas (TAT, OTD, OTIF, AOG, procurement, quality, inventory, supplier scorecard) and the timestamps they need. Use when defining, implementing, displaying or verifying KPIs."
---
# KPI definitions (source of truth: docs/07; worked example: docs/11)

| KPI | Formula |
|---|---|
| Shop TAT | released − received_by_vendor (days, 1 decimal) |
| Shop TAT excl. customer delay | Shop TAT − (quote_approved − quote_received) |
| Total TAT | back_in_stock − removed |
| % within contract TAT | ROs with Shop TAT(excl. delay) ≤ contract / closed ROs |
| OTD | lines delivered ≤ promised (+ tolerance: AOG 0 d, routine 2 d) / lines delivered |
| OTIF | OTD AND qty = ordered |
| AOG response | first compliant quote − AOG raised |
| AOG resolution | AOG resolved − AOG raised |
| PO cycle time | PO sent − requirement raised |
| Receiving rejection rate | receipts quarantined or rejected / receipts |
| Documentation error rate | receipts with doc discrepancy / receipts |
| BER rate, NFF rate | count / ROs evaluated |
| Repair cost ratio | repair cost / reference new price |
| Supplier score | 0.30 delivery + 0.30 quality + 0.20 TAT + 0.10 cost + 0.10 responsiveness (configurable) |

Rules:
- Store raw UTC timestamps; compute KPIs; display in user time zone.
- Every KPI UI shows its definition tooltip and a drill-down to records.
- Benchmarks are context only; targets are tenant settings.
- Changes to definitions: proposed by Ingrid/Kenji/Sofia/Amara, approved by Priya, documented in docs/07.
