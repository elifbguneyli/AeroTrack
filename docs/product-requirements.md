# AeroTrack v1 — Product Requirements

Owner: Priya (Product Manager) · Status: Aligned 2026-11-30 (with ADR-0004 D1-D11 and the T6 domain reviews) · Date: 2026-11-30
Sources: [plan](plans/2026-11-30-v1-build.md) (binding user requirements), [ADR-0004](decisions/ADR-0004-v1-wave1-conflict-resolutions.md) (D1-D11, binding),
[BA workflows and business rules](requirements/workflows-and-business-rules.md) (authoritative for statuses, transitions, V1-BR, V1-AL),
[domain review](reviews/domain/v1-domain-review.md) (FD-1..FD-8), [docs/10](10-mvp-requirements.md), [docs/11](11-end-to-end-workflow-example.md), [docs/07](07-kpis.md), [docs/08](08-problems-risks.md), [docs/13](13-sources.md).
Evidence tags as in docs/README. Precedence: where this PRD and the BA document differ on statuses, transitions, rules or alerts, the BA document wins (D1).

## 1. Purpose, goal, users

**User problem (docs/08 P1, P4, P5, P13).** A small aviation materials team tracks orders, repairs and shipments
in spreadsheets and email: no single source of truth, overdue items are invisible, KPIs are disputed.

**v1 goal.** A working, Netlify-compatible, single-user web app with 8 modules plus Settings, realistic synthetic
data, persistent create/edit/delete, and KPIs computed from the data, so a reviewer can answer in under one minute:
"What is late, what is open, how much have we spent, how are suppliers performing?"

**Outcome metrics (v1).** (a) Every dashboard KPI matches a hand calculation on the seed data (100%).
(b) Every module supports create/edit/delete (where listed) that survives a browser refresh. (c) Zero dead
buttons or placeholder pages. (d) Lint, unit tests and production build pass.

**Users (roles described only; v1 has no login).** One anonymous demo user acts as any role from docs/10 §2.

Personas: Buyer (open/late POs; Procurement, Suppliers, Spare Parts), Repair coordinator (delayed repairs; Repairs, Alerts),
Logistics coordinator (held/due shipments; Logistics, Alerts), Stores/receiving (stock and references; Spare Parts),
Manager (spend, turnaround, supplier reliability; Dashboard, Suppliers).

**Disclaimer.** Educational prototype, synthetic data only; no airworthiness or eligibility determinations (docs/06 §5, FR-X-06).

## 2. Scope

### 2.1 In scope (v1)
Dashboard, Procurement (purchase orders), Spare Parts, Repair Management (repair orders), Logistics (shipments),
Suppliers, Alerts, Resources, plus Settings (theme light/dark/system; Reset demo data; JSON export).

### 2.2 Out of scope for v1 (Won't have now, see v2 backlog in §9)
| Item | docs/10 ref |
|---|---|
| Authentication, users, RBAC, segregation of duties (BR-01, BR-06) | FR-X-02, NFR-05 |
| Approval workflows by threshold, PO revisions | FR-PO-02, FR-PO-04 |
| Requirements/AOG board, RFQ and quote comparison | FR-RQ-*, FR-RFQ-* |
| Exchange orders and core tracking (v1 RO has no exchange mode) | FR-RO-07 |
| Invoices, 3-way match, payments; email/push notifications | Should-have, FR-X-04 |
| Real document upload; P/N-S/N match check and DATA_MISMATCH (v1 stores reference metadata only) | FR-DOC-01, FR-INV-03 |
| Receiving inspection, unit event history | FR-INV-02, FR-INV-03 |
| Immutable audit log and soft delete (v1: hard delete with conditions, V1-GEN-09) | FR-X-01, NFR-04, BR-10 |
| Multi-user sync, server backend | NFR-05 |
| Any data import (JSON, CSV), CSV export, i18n, multi-currency FX; alert AL-10 | Should/Could |

Permanently out of scope (docs/10 §3 Won't have): airworthiness or eligibility determinations, issuing release
certificates, customs filing, HS/ECCN/DG decisions, accounting, any real data.

## 3. Functional requirements

Priority: M = Must, S = Should, C = Could. All "Must" items are required for v1 acceptance.
Status sets, transitions and business rules (V1-BR-*) are defined only in the BA document; this PRD names them by reference.
Wording of labels, tooltips and helper texts is taken verbatim from the domain review (FD-1..FD-8) and `domain/labels`.

### 3.1 Cross-cutting (V1-GEN)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-GEN-01 | All data persists across page refresh (browser storage, versioned, typed repository); first load seeds synthetic data | M | FR-X-06 |
| V1-GEN-02 | Every list table has free-text search and at least one filter (status or category); empty-result state shown | M | FR-X-03 |
| V1-GEN-03 | Responsive: usable on desktop and mobile (sidebar collapses to a menu; tables scroll or stack) | M | NFR-01 |
| V1-GEN-04 | Light, dark and system themes; accessible contrast in all three | M | NFR-08 |
| V1-GEN-05 | Persistent banner on every page, not dismissible, `role="note"`, wraps on mobile (no shortened variant), exact text (FD-1): "Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use." The same string is used in Settings > About, the Resources disclaimer and the QA test | M | FR-X-06 |
| V1-GEN-06 | No dead buttons, placeholder pages or "coming soon" controls; unavailable features are simply not shown | M | plan |
| V1-GEN-07 | English UI; consistent typography; dates shown as YYYY-MM-DD, money as USD with thousands separators | M | plan |
| V1-GEN-08 | Forms validate required fields, dates (e.g. promised date not before order date) and numbers (>= 0); inline error text. Workflow-owned fields (status, event dates) change only through action buttons, never a free Status select (BA V1-BR-01) | M | NFR-06 |
| V1-GEN-09 | Hard delete is accepted for v1 (ADR-0004 D2, domain review) with conditions. Confirmation dialog on every delete, ending with: "A production system would retain this record (soft delete); this prototype deletes it permanently." **C1** BA V1-BR-62 governs: PO in SHIPPED/RECEIVED/CLOSED and RO in COMPLETED/RETURNED cannot be deleted; an order with a linked shipment cannot be deleted until unlinked. **C2** every delete writes a DELETE activity entry with a business-number or P/N + S/N snapshot; users cannot delete the activity log (only Reset clears it). **C3** a supplier referenced by any order cannot be deleted (V1-BR-61). Soft delete and audit trail stay in v2 rank 3 | M | BR-10 (deviation) |
| V1-GEN-10 | Status indicators use colour plus text/icon (never colour alone) | M | NFR-08 |
| V1-GEN-11 | Neutral wording only; condition, document and compliance fields are user-entered and informational. The never-use word list applies to system-derived statuses and labels, not to the disclaimer | M | docs/06 §5 |
| V1-GEN-12 | Seed data is synthetic only (SYN- part numbers, XX-SYN registrations, example.com emails, fictional companies; stored supplier names always end " (fictional)" and are shown with the suffix in tables, detail and chart tooltips/data tables) and seeded so every alert and KPI has non-trivial values | M | NFR-07 |
| V1-GEN-13 | Unknown route shows a "Page not found" page with a link home; deep links work on Netlify (SPA redirect) | M | plan |
| V1-GEN-14 | Synthetic guard (FD-8): part numbers (spare part, PO line, RO) must start with `SYN-`, error "Use a synthetic part number starting with SYN- (synthetic data only)."; S/N, document reference and tracking fields only show the helper "Synthetic values only, e.g. SYN-HP-1187" | M | NFR-07 |

### 3.2 Dashboard (V1-DASH)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-DASH-01 | Six KPI tiles per §4, computed live from stored data, each with a definition tooltip | M | FR-KPI-01, FR-KPI-04 |
| V1-DASH-02 | Each tile links to the underlying filtered list (drill-down) | M | FR-KPI-04 |
| V1-DASH-03 | Interactive charts (hover tooltips, legend toggle): spend by supplier, POs by status, repair orders by status, monthly spend trend | M | plan |
| V1-DASH-04 | Chart with no data shows an empty state, not a blank area; charts have a text/table alternative | M | NFR-08 |
| V1-DASH-05 | Panel "Needs attention" lists the top 5 alerts by severity with link to Alerts | S | FR-KPI-01 |
| V1-DASH-06 | KPIs update immediately after any create/edit/delete without reload | M | plan |

### 3.3 Procurement (V1-PO)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-PO-01 | Create, view, edit, delete purchase orders: number (auto, PO-YY-NNNN), supplier, order date, promised date, actual delivery date, priority, currency (USD, fixed), shipping cost (optional), notes. Status is not a form field | M | FR-PO-01 |
| V1-PO-02 | One or more lines per PO: part (from Spare Parts or free text P/N), quantity, unit price; PO total = sum(qty x unit price) + shipping cost | M | FR-PO-01 |
| V1-PO-03 | Statuses, transitions and edit locks per the BA document §1 (DRAFT, SUBMITTED, ACKNOWLEDGED, SHIPPED, RECEIVED, CLOSED, CANCELLED); status changes only via action buttons (Submit, Acknowledge, Mark shipped, Receive, Close, Cancel with reason) | M | FR-PO-03 |
| V1-PO-04 | Search by PO number, supplier, P/N; filter by status, supplier, overdue only; sort by date/total | M | FR-X-03 |
| V1-PO-05 | PO detail view shows lines, totals, linked shipments, overdue badge and "revised n times" when the promised date changed after submission | M | — |
| V1-PO-06 | Priority field AOG, CRITICAL, ROUTINE (default ROUTINE) drives OTD tolerance and alert severity (§4.6, §5); no fast-path workflow | M | FR-RQ-01 |
| V1-PO-07 | Receive requires an actual delivery date (default today) | M | FR-PO-03 |
| V1-PO-08 | `originalPromisedDate` is set at Submit and never overwritten; the editable promised date may change at acknowledgement or later | M | FR-KPI-01 |
| V1-PO-09 | A PO cannot be created, re-pointed or saved as DRAFT, and cannot be submitted, for a supplier whose status is SUSPENDED or DISQUALIFIED (message names the status). PENDING and CONDITIONAL suppliers show a confirm warning; CONDITIONAL shows the approval notes | M | BR-02 (BA V1-BR) |

### 3.4 Spare Parts (V1-SP)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-SP-01 | Create, view, edit, delete stock records: part number, serial number (required for serialized, optional for batch items), description, quantity, condition code, part status, location, document references | M | FR-INV-01, FR-MD-01 |
| V1-SP-02 | Condition code is the 11-code list (FD-4; display "CODE — Label"): NE New, NS New surplus, FN Factory new, OH Overhauled, SV Serviceable, RP Repaired, IT Inspected/tested, AR As removed, US Unserviceable, BER Beyond economical repair, SCR Scrap. Field label "Condition code (commercial, user-entered)", helper "Commercial condition as stated by the seller or repair shop. Not an airworthiness status.", column header "Condition" | M | docs/10 BR-03 |
| V1-SP-03 | Document references `{type, number, optional issuer}`, metadata only, max 10, no file upload and no certificate generation. Types (FD-2): FAA Form 8130-3 (reference), EASA Form 1 (reference), Other authority release certificate (reference), Certificate of conformity (reference), Work order / shop report, Trace statement, Other. Helper: "Metadata references only. AeroTrack does not issue, store or verify certificates." The text "SYNTHETIC — NOT A REAL CERTIFICATE" is shown next to every release-type or CoC reference | M | FR-DOC-03 |
| V1-SP-04 | Documents status derived, not entered (FD-3): "Documents complete" if at least one reference with a non-empty number of type 8130-3, EASA Form 1 or Other authority release; for non-serialized parts also a CoC. Otherwise "Documents missing". A shop report, trace statement or Other alone is never complete; a CoC alone does not complete a serialized part. No Data mismatch status and no P/N or S/N match claim in v1. Tooltip (exact): "Data-completeness indicator: a release-document reference is recorded. AeroTrack does not verify documents or make airworthiness or eligibility determinations." | M | FR-DOC-03, BR-03 |
| V1-SP-05 | Search by P/N (case-, space- and dash-insensitive), S/N, description; filter by condition, docs status, part status, location | M | FR-MD-02 |
| V1-SP-06 | Serial number unique per part number; duplicate rejected with message | M | — |
| V1-SP-07 | Part status set (FD-6): In stock, Reserved, Installed, Unserviceable stock, At repair vendor, Quarantine, Quarantine – suspect, Scrapped. In stock or Reserved only with condition NE, NS, FN, OH, SV, RP or IT and Documents complete, otherwise message "Documents missing — keep in Quarantine". Quarantine states require notes; leaving Quarantine – suspect needs a reason in notes | M | FR-INV-02 |
| V1-SP-08 | Optional link to a repair order (unit currently at vendor) | S | FR-INV-01 |

### 3.5 Repair Management (V1-RO)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-RO-01 | Create, view, edit, delete repair orders for engine or component: RO number (RO-YY-NNNN), item type (Engine / Component), part number, serial number, description, repair vendor (supplier), workscope text, warranty claim flag | M | FR-RO-01 |
| V1-RO-02 | Cost and dates (calendar dates, D11): estimated cost (USD), quoted and final cost, sent date, vendor-received date, quote-received date, quote-approved date, completed date, received-back date, expected completion date | M | FR-RO-01, FR-RO-06 |
| V1-RO-03 | Statuses, transitions, outcomes and edit locks per BA document §2 as amended by the repair review (including decline quote to "Returned as-is (not repaired)" and completion from evaluation with outcome NFF or Inspected/tested). Labels per FD-5: "Repair completed (vendor-reported)", "Received back from vendor", "Returned as-is (not repaired)", "Beyond economical repair", "Scrapped"; the outcome field is "Outcome (vendor-reported)". The phrase "Released by vendor" appears nowhere | M | FR-RO-02 |
| V1-RO-04 | Completing requires an outcome and a completed date; completed date cannot precede the sent date | M | FR-RO-06 |
| V1-RO-05 | Search by RO number, P/N, S/N, vendor; filter by status, vendor, item type, delayed only | M | FR-X-03 |
| V1-RO-06 | Delayed badge (derived, not a status) when expected completion date has passed and the RO is open | M | FR-RO-06 |
| V1-RO-07 | Contracted TAT (days) stored per vendor; RO shows shop TAT and elapsed days vs contract | S | FR-RO-06 |
| V1-RO-08 | BER suggestion compares the quote with a "reference value (user-entered)" against the configurable 70% threshold; text "BER suggestion — the decision is yours" | S | FR-RO-05 |

### 3.6 Logistics (V1-LOG)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-LOG-01 | Create, view, edit, delete shipments: number (SH-YY-NNNN), direction (Inbound/Outbound), international flag, carrier (a fictional logistics supplier, never a real carrier brand), tracking number, origin, destination, ship date, expected delivery date, actual delivery date | M | FR-SH-01 |
| V1-LOG-02 | Statuses and transitions per BA document §3 (BOOKED, IN_TRANSIT, AT_CUSTOMS, CUSTOMS_HOLD, DELIVERED, EXCEPTION, CANCELLED); moved only by action buttons | M | FR-SH-04 |
| V1-LOG-03 | Customs status: Not required, Pending, Held, Released ("Released by customs"); hold reason required when Held; CUSTOMS_HOLD if and only if customs is Held. Informational only, no HS/ECCN/DG decisions; `[NEEDS PROFESSIONAL VERIFICATION]` hint beside customs, export and DG fields | M | FR-SH-02 |
| V1-LOG-04 | Optional link to a PO (inbound only) or an RO, not both; linked record shown on both sides | M | FR-SH-01 |
| V1-LOG-05 | Search by shipment number, tracking number, carrier; filter by direction, status, customs status, overdue only | M | FR-X-03 |
| V1-LOG-06 | Overdue badge when expected delivery date has passed and the shipment is not delivered/cancelled | M | FR-KPI-01 |
| V1-LOG-07 | Compliance references checklist (4 items, BA V1-BR-34) is required only for OUTBOUND + international shipments and blocks Depart with no override; optional on inbound. Badge "Compliance references recorded" / "Compliance references missing"; never "approved", "compliant" or "cleared". Field label "Export classification (user-entered, informational)" | M | FR-SH-03, BR-05 |

### 3.7 Suppliers (V1-SUP)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-SUP-01 | Create, view, edit, delete suppliers: name (fictional, ends "(fictional)"), type (Distributor, Repair shop (MRO), Exchange provider, Logistics), country, contact name, example.com email, phone placeholder, approval status (APPROVED, CONDITIONAL, PENDING, SUSPENDED, DISQUALIFIED), approval notes, contracted TAT days (repair shops), buyer rating (manual, optional), certifications (user-entered, not verified). Approval tooltip: "Internal approved-supplier-list status, user-maintained. Not a regulatory approval." | M | FR-MD-04 |
| V1-SUP-02 | Supplier detail shows performance: on-time delivery % (§4.6), number of POs, total spend (§4.4 basis), shop TAT and total TAT (repair shops), open/late items, "based on n orders" | M | FR-KPI-03 |
| V1-SUP-03 | Supplier score and grade per D5: weights OTD 40, TAT 30, quality (buyer rating) 30, re-normalised over available components; grades A >= 90, B >= 75, C >= 60, D below. Tooltip lists inputs and weights. Grades are commercial, never a qualification statement. Constants in code | M | FR-KPI-03 |
| V1-SUP-04 | Supplier list sortable by on-time %, spend; search by name/country; filter by type and status | M | FR-X-03 |
| V1-SUP-05 | A supplier with fewer than 3 completed orders (RECEIVED/CLOSED POs plus RETURNED ROs) shows "Insufficient data" instead of a grade; components still shown | M | — |
| V1-SUP-06 | Delete blocked while any PO, RO or shipment (carrier) references the supplier (V1-GEN-09 C3, V1-BR-61); message names the referencing records and suggests status SUSPENDED | M | BR-10 |

### 3.8 Alerts (V1-ALR)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-ALR-01 | Alerts page lists computed alerts per §5 (BA V1-AL-01..09), with severity (critical, warning, info), type, record link, due date, days overdue/remaining | M | FR-X-04 |
| V1-ALR-02 | Filter by type and severity; search by record number; counts per severity shown | M | FR-X-03 |
| V1-ALR-03 | Alerts are derived, not stored: they appear and clear automatically when data changes | M | — |
| V1-ALR-04 | Sidebar shows the count of critical alerts as a badge | S | — |

### 3.9 Resources (V1-RES)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-RES-01 | Resources page content per §6, reachable from sidebar and footer | M | plan |
| V1-RES-02 | External links open in a new tab with `rel="noopener noreferrer"` and a visible "external" indicator | M | NFR-06 |
| V1-RES-03 | Library list is complete: every runtime and build dependency in `web/package.json` has a row (name, purpose, official docs URL) | M | plan |

### 3.10 Settings (V1-SET)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-SET-01 | Theme selector: Light, Dark, System (default System, follows OS changes live); choice persists | M | plan |
| V1-SET-02 | "Reset demo data" button with confirmation dialog; restores the seed data (activity log included) and reloads views; theme untouched | M | FR-X-06 |
| V1-SET-03 | Settings shows the app version, data schema version and the FD-1 disclaimer text | S | — |
| V1-SET-04 | "Export data (JSON)": working download of all collections with a notice and export timestamp (ADR-0004 D8). There is no import in v1 | M | plan |

## 4. Dashboard KPI definitions (v1)

Reference: [docs/07](07-kpis.md); decisions D3, D6, D10, D11 of ADR-0004. "Today" = browser local date. Money in USD. All durations are calendar days (D11).

| # | KPI (tile) | Exact definition | Docs/07 link |
|---|---|---|---|
| 4.1 | **Total purchase orders** | Count of all POs, all statuses (sub-label: count excluding Cancelled) | — |
| 4.2 | **Open repair orders** | Count of ROs not in a concluded status (COMPLETED, RETURNED, RETURNED_AS_IS, BER, SCRAPPED, CANCELLED; BA §2) | WIP (§1) |
| 4.3 | **Overdue deliveries** (D10) | Overdue POs (promised date < today, not RECEIVED/CLOSED/CANCELLED, DRAFT excluded) plus overdue shipments that are not linked to an already-overdue PO. Tooltip shows the PO / shipment breakdown. A linked PO and shipment are never counted twice | OTD (§3) |
| 4.4 | **Procurement spending** (D3) | Sum of PO totals (lines + shipping) for POs in SUBMITTED, ACKNOWLEDGED, SHIPPED, RECEIVED and CLOSED. DRAFT and CANCELLED are excluded (a draft is not a commitment). Tooltip: "includes freight, excludes Draft and Cancelled". Toggle: all time or current year | Procurement spend (§2) |
| 4.5 | **Average repair TAT** (D6) | For ROs in RETURNED: mean of (received-back date minus sent date) in days, 1 decimal (BA total TAT; v1 has no removal date). "n/a" if none. Shop TAT (completed minus vendor-received), customer delay (quote approved minus quote received) and shop TAT excluding customer delay are shown on the Repairs page and in the supplier performance panel | Total TAT, Shop TAT (§1) |
| 4.6 | **Supplier on-time delivery %** | Over RECEIVED/CLOSED POs with an actual delivery date: count(actual <= `originalPromisedDate` + tolerance) / count(delivered) x 100, 0 decimals. Tolerance by priority: AOG 0 d, CRITICAL 0 d, ROUTINE 2 d (docs/07; configurable constant `OTD_TOLERANCE_DAYS`). PO-level, using the final receipt date. Per supplier and overall; "n/a" if none delivered. Open late POs are shown as a separate count and do not enter the percentage unless Ingrid raises a change (procurement review F8) | OTD (§3) |

**Reference values (docs/11, RO-26-0127, calendar dates, D11):** shop TAT 23 d, customer delay 5 d (docs/11 shows 4.7 d on timestamps), excluding delay 18 d, total TAT 36 d. QA tests against these.
Rules: tiles are pure functions of stored data; the seed covers every branch (late, on-time, cancelled, draft, incomplete). Out of scope: date-range filters, AOG response KPIs.

## 5. Alert rules

Source of truth: BA document §6 (V1-AL-01..09, D4). Severities: critical, warning, info. Constants (not UI settings, per `domain/constants`):
`DUE_SOON_DAYS = 7`, `RO_CRITICAL_DAYS_LATE = 7`, `CUSTOMS_HOLD_CRITICAL_DAYS = 3`, `QUOTE_PENDING_DAYS = 2`.

| Rule | Trigger | Severity |
|---|---|---|
| V1-AL-01 | PO overdue, priority AOG or CRITICAL | critical |
| V1-AL-02 | PO overdue, priority ROUTINE | warning |
| V1-AL-03 | RO delayed (expected completion passed, RO open) | critical if > 7 days late, else warning |
| V1-AL-04 | PO promised within the next 7 days, not yet received | info (warning if AOG/CRITICAL) |
| V1-AL-05 | RO expected completion within 7 days, not concluded or completed | info |
| V1-AL-06 | Shipment overdue (expected delivery passed, not delivered/cancelled) | warning (critical if CUSTOMS_HOLD or EXCEPTION) |
| V1-AL-07 | Shipment expected delivery within 7 days | info |
| V1-AL-08 | Shipment in CUSTOMS_HOLD (informational) | warning; critical if held > 3 days |
| V1-AL-09 | RO under evaluation with a quote recorded >= 2 days ago and no decision | warning |

Each alert shows severity chip (colour plus text), rule ID and title, record link, due date, days overdue/remaining. DRAFT, terminal and
cancelled records never alert. Sorted by severity, days overdue (desc), due date. AL-10 is not in v1. Reference: docs/08 P4, P5, P9; FR-X-04.

## 6. Resources page content

| Section | Content | Source |
|---|---|---|
| Project | GitHub repository https://github.com/elifbguneyli/AeroTrack ; assignment guide https://claude.ai/artifact/NTCut33EUofio3qY7ZNCXQ | plan §8 |
| Library documentation | One row per dependency: React, TypeScript, Vite, React Router, Recharts, lucide-react, Vitest, Testing Library, ESLint (and any other in `web/package.json`) with official docs link | V1-RES-03 |
| Research sources | Grouped as in docs/13: A Regulators (e.g. FAA AC 21-29D, EASA SUP notice), B Industry associations (e.g. IATA, ATA Spec 2000), C Industry press/reports (IATA MRO paper, Aviation Week). Title, publisher, URL | docs/13 §A-C |
| Project docs, disclaimer | Repo links to requirements, architecture, data model, test report, security review; the FD-1 text plus a note that benchmarks are context only (docs/07 §8) | plan, docs/06 §5 |

Placement: sidebar entry and footer link on every page. External links are verified by QA or marked unverified.

## 7. Acceptance criteria (Gherkin, used by QA)

```
Scenario: V1-GEN-01 Persistence (also V1-SET-01 theme)
  Given seed data is loaded
  When I create, edit and delete records and select theme "Dark", then reload
  Then the changes and the "Dark" theme persist; "System" follows the OS preference
Scenario: V1-SET-02 Reset demo data
  Given I deleted an unreferenced seed supplier and added a PO
  When I choose "Reset demo data" and confirm
  Then the seed is restored and my PO is gone; Cancel changes nothing
Scenario: V1-SET-04 JSON export
  When I choose "Export data (JSON)"
  Then a JSON file with all collections and an export timestamp downloads, and no import control exists
Scenario: V1-GEN-05 Banner and wording
  When I visit any page
  Then the banner shows exactly the FD-1 text and cannot be dismissed
  And a case-insensitive scan of labels finds none of: airworthy, serviceable for flight, return to service,
      eligible for installation, conforming, release issued, "certified as", "certified by" (the disclaimer's "not a certified" is allow-listed)
Scenario: V1-DASH-01 Spend excludes Draft and Cancelled (D3)
  Given PO A 10000 USD SUBMITTED, PO B 20000 USD SUBMITTED, PO C 5000 USD DRAFT
  Then Procurement spending shows 30,000 USD and Total purchase orders shows 3
  When I cancel PO B
  Then spending shows 10,000 USD without reload
Scenario: V1-DASH-01 Overdue deliveries without double count (D10)
  Given a PO overdue 3 days, its linked shipment also overdue, and one overdue unlinked shipment
  Then the tile shows 2 (1 PO, 1 shipment)
Scenario: V1-DASH-01 OTD tolerance by priority
  Given a ROUTINE PO and an AOG PO, each received 2 days after original promised date
  Then the ROUTINE PO counts on time and the AOG PO late
Scenario: V1-PO-01 Create and validate PO
  When I create a PO with one line (qty 2, unit price 1500), no shipping
  Then the total is 3,000 USD, status DRAFT; a promised date before the order date is blocked inline
Scenario: V1-PO-09 Blocked supplier (negative)
  Given "Bayou Fluid Power Overhaul LLC (fictional)" is SUSPENDED
  When I create or submit a PO for it
  Then saving is refused naming the status SUSPENDED
Scenario: V1-SP-04 Document status (FD-3)
  When I add serialized SYN-HP-30421-03, serial SYN-HP-2290, qty 1, "OH — Overhauled", EASA Form 1 number "SYN-F1-77812"
  Then it shows "Documents complete" with "SYNTHETIC — NOT A REAL CERTIFICATE" beside the reference
  And only a shop report, or a CoC on a serialized part, shows "Documents missing"; a CoC on a non-serialized part shows complete
  And a duplicate P/N + S/N, or a P/N without SYN-, is rejected
Scenario: V1-SP-07 Stock needs documents (negative)
  When I set a "Documents missing" part to "In stock"
  Then saving is blocked with "Documents missing — keep in Quarantine"
Scenario: V1-RO-04 Repair completion
  Given "RO-26-0127" IN_REPAIR
  When I complete it without outcome or completed date
  Then saving is blocked
  When I complete it with outcome "Repaired" and a valid date
  Then status reads "Repair completed (vendor-reported)"; shop TAT 23 d, customer delay 5 d, excl. delay 18 d, total 36 d
Scenario: V1-RO-06 Delayed repair
  Given expected completion yesterday and status "In repair"
  Then a "Delayed" badge shows and Alerts lists V1-AL-03 (warning)
Scenario: V1-LOG-03 Customs hold
  When I hold an international shipment at customs with no reason
  Then saving is blocked; with "Documentation query" it shows CUSTOMS_HOLD, customs "Held", alert V1-AL-08 (warning)
Scenario: V1-LOG-07 Outbound checklist (negative)
  Given an OUTBOUND international shipment with an incomplete checklist
  When I depart it
  Then it is refused ("Compliance references missing"); an INBOUND one departs without the checklist
Scenario: V1-SUP-02 Supplier performance
  Given "Mainline Aero Parts GmbH (fictional)" has 4 delivered ROUTINE POs, 3 received by original promised date + 2 d
  Then on-time delivery shows 75%; a supplier with 2 completed orders shows "Insufficient data"
Scenario: V1-GEN-09 Delete rules (C1-C3)
  Given a supplier referenced by a PO
  Then delete is refused naming the referencing records; a RECEIVED PO or a PO with a linked shipment cannot be deleted either
  When I confirm deleting a DRAFT PO
  Then the dialog showed the soft-delete sentence and the activity log has a DELETE entry with the PO number
Scenario: V1-ALR-01 Overdue and upcoming alerts
  Given a SHIPPED ROUTINE PO promised 3 days ago, a SUBMITTED ROUTINE PO promised in 5 days, and an overdue AOG PO
  Then Alerts lists V1-AL-02 (warning), V1-AL-04 (info) and V1-AL-01 (critical)
  When I receive the first PO
  Then its alert disappears
Scenario: V1-RES-01 / V1-GEN-03 Resources and responsive layout
  When I click "Resources" in sidebar or footer
  Then I see the repo link, assignment guide, library docs, research sources; external links open in a new tab
  Given a 390 px viewport
  Then the sidebar is behind a menu button and the page has no horizontal scroll
```

## 8. Non-functional requirements

| Area | Requirement | docs/10 |
|---|---|---|
| Performance | First load <= 3 s on a broadband laptop (production build); interactions <= 100 ms with seed of ~100 records per module; app stays usable with 2,000 records `[ASSUMPTION]`; JS bundle gzip <= 500 kB with route-level code splitting preferred | NFR-10 (scaled) |
| Accessibility | WCAG 2.1 AA target: contrast >= 4.5:1 text in both themes, full keyboard operation, visible focus, labelled form controls, status not by colour alone, chart text alternatives, `prefers-reduced-motion` respected, correct landmarks and headings | NFR-08 |
| Data and time | Dates stored as ISO 8601 (RO and PO dates are calendar dates); money as numeric USD with 2 decimals; storage key `aerotrack:db` versioned with safe migration or backup-and-reseed on schema mismatch | NFR-02, NFR-03 |
| Resilience | Corrupt or unavailable browser storage falls back to seed data with a visible notice; failed writes roll back; no unhandled errors | — |
| Security | No secrets, keys or real hostnames in repo or bundle; user input rendered escaped (no raw HTML); external links `noopener`; no data import (export only); dependencies from public registries | NFR-06 |
| Quality | Lint clean, unit/component tests pass, `npm run build` passes (Node 22); tests for KPI functions and alert rules against seed fixtures | NFR-09 |
| Compliance | Guardrails of docs/06 §5; synthetic data only (NFR-07); "SYNTHETIC — NOT A REAL CERTIFICATE" next to every release-type or CoC reference | FR-DOC-05 |
| Privacy | Data stays in the user's browser; no server, analytics or cookies beyond storage | — |

## 9. v2 backlog (prioritised)

| Rank | Item | Value / reason | docs/10 |
|---|---|---|---|
| 1 | Supabase adapter (Postgres, auth, RLS) behind the repository interface; multi-user sync | Real shared data; prerequisite for most below | NFR-05 |
| 2 | Authentication and role-based access, requester/approver separation | Control and fraud risk (docs/08 R9) | FR-X-02, BR-01 |
| 3 | Immutable audit log and status timestamps with actor; soft delete (reverses the v1 hard-delete deviation) | KPI accuracy, traceability | FR-X-01, BR-10 |
| 4 | Approval workflow for POs and repair quotes (NTE); AOG board, RFQ and quote comparison | Spend control, AOG response (P3, P5) | FR-PO-02, FR-RQ-*, FR-RFQ-* |
| 5 | Full repair lifecycle: removal date for total TAT, timestamps (4.7 d delay), exchange orders and core tracking | docs/11 Part B KPIs; late cores (P7) | FR-RO-02..07 |
| 6 | Receiving inspection, document metadata P/N-S/N match and DATA_MISMATCH, quarantine workflow, document upload | Lost/mismatched certificates (P2) | FR-INV-03, FR-DOC-*, BR-03 |
| 7 | Shipment milestones, inbound checklists; AL-10 alert | Customs delays (P9) | FR-SH-03, BR-05 |
| 8 | Configurable scorecard weights; KPI filters; OTD with open late POs (F8) | Disputed KPIs (P13) | FR-KPI-02/03 |
| 9 | Invoices, 3-way match, CSV/JSON import; email notifications, global search, i18n, FX | Invoice disputes (P10), reach | Should/Could |

## 10. Assumptions, risks and open points

| # | Item |
|---|---|
| 1 | Hard delete is accepted for v1 with conditions C1-C3 (ADR-0004 D2; domain review, no veto). It is a recorded deviation from BR-10, reversed by v2 rank 3. |
| 2 | Status sets are owned by the BA document (D1); the PRD does not restate them. Disagreements are escalated to Lucas/Maya, not edited here. |
| 3 | KPI definitions follow D3, D6, D10, D11 and the OTD tolerances of procurement review F7. Open for Ingrid: whether open late POs enter the OTD denominator (F8; PRD says no, shown separately). |
| 4 | Risks: R10 over-reliance on prototype (FD-1 banner, neutral wording, synthetic-data check are release blockers); localStorage is per browser and clearable; mitigated by Reset, JSON export and the Resilience NFR. Supplier type "Logistics" is kept from the data model; BROKER not adopted `[ASSUMPTION]`. |
