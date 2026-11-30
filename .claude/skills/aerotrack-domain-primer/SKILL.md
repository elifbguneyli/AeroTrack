---
name: aerotrack-domain-primer
description: "Core AeroTrack domain primer: what the product does, the order types (PO, RO, EO), serialized units, release documents, AOG, and where each topic lives in docs/. Use whenever working on any AeroTrack task."
---
# AeroTrack domain primer

AeroTrack digitises aviation **procurement**, **spare-parts tracking**, **component/engine repair (MRO)** and
**international logistics** for a small materials team. Educational prototype, synthetic data only.

## Core concepts (details in docs/)
| Concept | One-line meaning | Read |
|---|---|---|
| Requirement / AOG | A need for a part; AOG = aircraft grounded, highest priority, fast path | docs/01 §5 |
| RFQ & Quote | Ask several suppliers; compare price, condition, certificate, lead time, Incoterm | docs/01, docs/05 |
| PO | Purchase order (buy) | docs/01 §4, docs/05 §4 |
| RO | Repair order (send own serialized unit out, get it back) | docs/03 |
| EO | Exchange order (get serviceable unit now, return the core) | docs/01 §6 |
| Inventory unit | P/N + S/N (or batch) with status, condition code, location, documents, event history | docs/02 |
| Release document | FAA 8130-3 / EASA Form 1 / CoC — stored as metadata + synthetic file, never issued | docs/02 §5, docs/06 |
| Shipment | Movement with carrier, AWB, Incoterm, customs status, DG flag, compliance checklist | docs/04 |
| KPIs | TAT, OTD, AOG response, scorecards — need timestamps on every state change | docs/07 |
| MVP scope & IDs | FR-*, BR-01..BR-10, NFR-* | docs/10 |
| Acceptance scenario | Synthetic AOG purchase + international repair with worked KPI values | docs/11 |
| Terms | Acronyms (BER, NFF, NTE, O&A, TSN…) | docs/12 |

## Rules of thumb
- The paperwork is part of the part: every unit/order links to its documents.
- Every status change gets a timestamp + actor (KPIs depend on it).
- Commercial conventions (condition codes, thresholds, BER %) are configurable, not hard-coded.
- Evidence tags in research: VERIFIED, INDUSTRY PRACTICE, REPORTED, ASSUMPTION, NEEDS PROFESSIONAL VERIFICATION.
