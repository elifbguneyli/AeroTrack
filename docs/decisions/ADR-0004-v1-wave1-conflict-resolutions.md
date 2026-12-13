# ADR-0004: Wave-1 conflict resolutions for v1

Status: Accepted · Date: 2026-11-30 · Deciders: Maya (orchestrator), per the task-orchestration decision hierarchy
Status note (2026-12-13): D3 superseded in part by [ADR-0011](ADR-0011-external-data-and-multi-currency.md) (spend value
becomes USD-normalised through stored FX snapshots; the D3 status set is unchanged). The decision text below is not changed.

## Context
Wave 1 (T1 PM, T2 BA, T5 UX, with T3 Architect and T4 Data Modeler running in parallel) produced overlapping
definitions that disagree in places. Downstream implementation needs one source of truth.

## Decisions
| # | Topic | Conflict | Decision | Rationale |
|---|---|---|---|---|
| D1 | Source of truth for statuses, transitions, business rules and alert rules | PM, BA and UX each proposed status sets | **docs/requirements/workflows-and-business-rules.md (BA)** is authoritative for PO, RO and shipment statuses, transitions, V1-BR rules and V1-AL alerts. docs/data-model.md enums must match it. The UX status-to-tone mapping applies to whatever enum names the BA defined. | It is the most detailed and was produced for implementation (hierarchy level 4/5) |
| D2 | Delete behaviour vs docs/10 BR-10 (no hard deletes) | Hard delete proposed by PM and BA | **Accepted for v1:** hard delete with a confirmation dialog, blocked by the referential rules (V1-BR-62, supplier with orders). Each delete is recorded in the activity log. Soft delete and the audit trail move to the v2 backlog. | Single-user demo; no regulatory function; deletion is user-requested CRUD. Harald may object in the T6 review |
| D3 | Procurement spend | PM counts DRAFT; BA counts SUBMITTED..CLOSED | **BA:** sum of POs in SUBMITTED, ACKNOWLEDGED, SHIPPED, RECEIVED and CLOSED (excludes DRAFT and CANCELLED) | Drafts are not commitments |
| D4 | Alert thresholds and severities | PM (Low/Medium/High), UX (14 d for RO), BA (critical/warning/info) | **BA V1-AL-01..09** with severities critical/warning/info. Upcoming window is 7 days | One rule set; matches UX tone names |
| D5 | Supplier score | BA 40/30/30, bands A/B/C/D; PM bands Strong/Acceptable/Watch; docs/05 other defaults | **BA formula** (OTD 40 / TAT 30 / quality 30, re-normalised; "Insufficient data" below 3 completed orders). Grades A ≥ 90, B ≥ 75, C ≥ 60, D below | Implementable from v1 data; docs/05 weights need data that v1 does not have (rejections, invoices) |
| D6 | Average repair TAT on the dashboard | PM sent→returned; BA formulas follow docs/11 | Dashboard KPI "Avg repair TAT" = mean of (returnedAt − sentAt) in days for RETURNED ROs (BA total TAT, v1 has no removal date). Shop TAT (completedAt − vendorReceivedAt) is shown on the Repairs page and in the supplier performance panel | Matches the user's "repair turnaround" wording and docs/07 total TAT |
| D7 | Neutral status labels | UX "Repair completed (vendor-reported)" | **Accepted**, and applies to all similar labels | Guardrail-compliant |
| D9 | Storage key and collection names | Architecture: `aerotrack:db` with `parts`/`auditLog`; data model: `aerotrack:v1` with `spareParts`/`activity` | **Storage mechanics from the architecture:** key `aerotrack:db`, `aerotrack:db:backup` for corrupt data, `aerotrack:theme`, in-memory copy with `useSyncExternalStore`, Promise-returning writes. **Entity and collection names and field shapes from docs/data-model.md:** `suppliers`, `purchaseOrders`, `spareParts`, `repairOrders`, `shipments`, `activity`; money as a number in USD. | The architect owns infrastructure; the data modeler owns the schema |
| D10 | "Overdue deliveries" dashboard KPI | Data model: POs only; PM: POs + shipments | **Count overdue POs + overdue shipments that are not linked to an already-overdue PO.** The tile tooltip shows the breakdown. | The user said "deliveries"; shipments are deliveries too; avoids double counting |
| D11 | RO date granularity | Calendar dates make the docs/11 quote delay 5 d instead of 4.7 d | **Accepted:** RO dates are calendar dates in v1. The docs/11 reference values become 23 d shop TAT, 5 d customer delay, 18 d excluding delay, 36 d total. QA tests against these. | Simpler forms; differences are documented |
| D8 | Settings JSON export | UX: only if functional | **Included** as a working JSON download (plus reset demo data) | No placeholder features |

## Consequences
- The data modeler (T4) and the backend (T10) align enums and rules to D1–D6.
- QA (T13) tests these decisions.
- T6 (Harald) may reopen D2 or D7 under the compliance veto.
