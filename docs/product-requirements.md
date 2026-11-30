# AeroTrack v1 — Product Requirements

Owner: Priya (Product Manager) · Status: binding for v1 build · Date: 2026-11-30
Sources: [plan](plans/2026-11-30-v1-build.md) (binding user requirements), [docs/10](10-mvp-requirements.md), [docs/11](11-end-to-end-workflow-example.md), [docs/07](07-kpis.md), [docs/08](08-problems-risks.md), [docs/13](13-sources.md).
Evidence tags: `[ASSUMPTION]`, `[INDUSTRY PRACTICE]`, `[NEEDS PROFESSIONAL VERIFICATION]` as in docs/README.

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

| Persona (docs/10 §2) | v1 primary modules | Key question |
|---|---|---|
| Buyer | Procurement, Suppliers, Spare Parts | Which POs are open or late? |
| Repair coordinator | Repair Management, Alerts | Which repairs are delayed? |
| Logistics coordinator | Logistics, Alerts | Which shipments are held or due? |
| Stores / receiving | Spare Parts | What do we hold, and are references present? |
| Manager | Dashboard, Suppliers | Spend, turnaround, supplier reliability? |

**Disclaimer.** AeroTrack is an educational prototype using synthetic data only. It is not a certified
maintenance, customs or export-control system and makes no airworthiness or eligibility determinations
(docs/06 §5, FR-X-06).

## 2. Scope

### 2.1 In scope (v1)
Dashboard, Procurement (purchase orders), Spare Parts, Repair Management (repair orders), Logistics (shipments),
Suppliers, Alerts, Resources, plus Settings (theme light/dark/system; Reset demo data).

### 2.2 Out of scope for v1 (Won't have now, see v2 backlog in §9)
| Item | docs/10 ref |
|---|---|
| Authentication, users, RBAC, segregation of duties (BR-01, BR-06) | FR-X-02, NFR-05 |
| Approval workflows by threshold, PO revisions | FR-PO-02, FR-PO-04 |
| Requirements/AOG board, RFQ and quote comparison | FR-RQ-*, FR-RFQ-* |
| Exchange orders and core tracking (v1 RO has no exchange mode) | FR-RO-07 |
| Invoices, 3-way match, payments | Should-have |
| Real document upload (v1 stores reference strings only) | FR-DOC-01 |
| Receiving inspection, unit event history, quarantine workflow | FR-INV-02, FR-INV-03 |
| Immutable audit log, soft delete (BR-10) | FR-X-01, NFR-04 |
| Multi-user sync, Supabase/any server backend | NFR-05 |
| Email or push notifications (in-app alerts only) | FR-X-04 |
| Shipment compliance checklist blocking rule (BR-05) | FR-SH-03 |
| CSV import/export, i18n, multi-currency FX | Should/Could |

Permanently out of scope (docs/10 §3 Won't have): airworthiness or eligibility determinations, issuing release
certificates, customs filing, HS/ECCN/DG decisions, accounting, any real data.

## 3. Functional requirements

Priority: M = Must, S = Should, C = Could. All "Must" items are required for v1 acceptance.

### 3.1 Cross-cutting (V1-GEN)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-GEN-01 | All data persists across page refresh (browser storage, versioned, typed repository); first load seeds synthetic data | M | FR-X-06 |
| V1-GEN-02 | Every list table has free-text search and at least one filter (status or category); empty-result state shown | M | FR-X-03 |
| V1-GEN-03 | Responsive: usable on desktop and mobile (sidebar collapses to a menu; tables scroll or stack) | M | NFR-01 |
| V1-GEN-04 | Light, dark and system themes; accessible contrast in all three | M | NFR-08 |
| V1-GEN-05 | Persistent banner on every page: "Educational prototype — synthetic data — not for operational or airworthiness use." | M | FR-X-06 |
| V1-GEN-06 | No dead buttons, placeholder pages or "coming soon" controls; unavailable features are simply not shown | M | plan |
| V1-GEN-07 | English UI; consistent typography; dates shown as YYYY-MM-DD, money as USD with thousands separators | M | plan |
| V1-GEN-08 | Forms validate required fields, dates (e.g. promised date not before order date) and numbers (>= 0); inline error text | M | NFR-06 |
| V1-GEN-09 | Delete asks for confirmation; deleting a record referenced by others is blocked with an explanation `[ASSUMPTION]` | M | BR-10 (relaxed) |
| V1-GEN-10 | Status indicators use colour plus text/icon (never colour alone) | M | NFR-08 |
| V1-GEN-11 | Neutral wording only; condition and document fields are user-entered and informational | M | docs/06 §5 |
| V1-GEN-12 | Seed data is synthetic only (SYN- part numbers, XX-SYN registrations, example.com emails, fictional companies) and seeded so every alert and KPI has non-trivial values | M | NFR-07 |
| V1-GEN-13 | Unknown route shows a "Page not found" page with a link home; deep links work on Netlify (SPA redirect) | M | plan |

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
| V1-PO-01 | Create, view, edit, delete purchase orders: number (auto, PO-YY-NNNN), supplier, order date, promised date, actual delivery date, status, currency (USD), notes | M | FR-PO-01 |
| V1-PO-02 | One or more lines per PO: part (from Spare Parts or free text P/N), quantity, unit price; PO total = sum(qty x unit price) | M | FR-PO-01 |
| V1-PO-03 | Status set `[ASSUMPTION]` (simplified from docs/05 §4): Draft, Sent, Acknowledged, Partially received, Received, Cancelled | M | FR-PO-03 |
| V1-PO-04 | Search by PO number, supplier, P/N; filter by status, supplier, overdue only; sort by date/total | M | FR-X-03 |
| V1-PO-05 | PO detail view shows lines, totals, linked shipments and overdue badge | M | — |
| V1-PO-06 | Priority field (AOG, Critical, Routine) as a label only; no fast-path workflow | S | FR-RQ-01 |
| V1-PO-07 | Setting status to Received requires an actual delivery date (default today) | M | FR-PO-03 |

### 3.4 Spare Parts (V1-SP)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-SP-01 | Create, view, edit, delete stock records: part number, serial number (optional for batch items), description, quantity, condition, location, documentation reference | M | FR-INV-01, FR-MD-01 |
| V1-SP-02 | Condition is an enumerated list (e.g. New, Overhauled, Serviceable, As removed, Repair needed) `[ASSUMPTION]`, labelled "user-entered, informational" | M | docs/10 BR-03 |
| V1-SP-03 | Documentation reference: document type (Release certificate, Certificate of conformity, Shop report, Other), document number; badge "Documents complete" if a reference is present else "Documents missing"; no file upload and no certificate generation | M | FR-DOC-03 |
| V1-SP-04 | Search by P/N (case-, space- and dash-insensitive), S/N, description; filter by condition, docs status, location | M | FR-MD-02 |
| V1-SP-05 | Serial number unique per part number; duplicate rejected with message | M | — |
| V1-SP-06 | Optional link to a repair order (unit currently at vendor) | S | FR-INV-01 |

### 3.5 Repair Management (V1-RO)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-RO-01 | Create, view, edit, delete repair orders for engine or component: RO number (RO-YY-NNNN), item type (Engine / Component), part number, serial number, description, repair vendor (supplier), workscope text | M | FR-RO-01 |
| V1-RO-02 | Cost and dates: estimated cost (USD), sent date, expected completion date, completion / received-back date (when done) | M | FR-RO-01, FR-RO-06 |
| V1-RO-03 | Status set `[ASSUMPTION]` (subset of FR-RO-02): Draft, Sent to vendor, In evaluation, Quote received, In repair, Awaiting parts, Completed, Cancelled | M | FR-RO-02 |
| V1-RO-04 | Status Completed requires a completion date; completion date cannot precede sent date | M | FR-RO-06 |
| V1-RO-05 | Search by RO number, P/N, S/N, vendor; filter by status, vendor, item type, delayed only | M | FR-X-03 |
| V1-RO-06 | Delayed badge when expected completion date has passed and status is not Completed/Cancelled | M | FR-RO-06 |
| V1-RO-07 | Contracted TAT (days) stored per vendor; RO shows elapsed days vs contract | S | FR-RO-06 |

### 3.6 Logistics (V1-LOG)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-LOG-01 | Create, view, edit, delete shipments: number (SH-YY-NNNN), direction (Inbound/Outbound), carrier, tracking number, origin, destination, ship date, expected delivery date, actual delivery date, status | M | FR-SH-01 |
| V1-LOG-02 | Status set `[ASSUMPTION]`: Booked, In transit, Customs hold, Delivered, Cancelled | M | FR-SH-04 |
| V1-LOG-03 | Customs status field: Not required, Pending, Held, Released; hold reason (text) required when Held. Informational only, no HS/ECCN/DG decisions | M | FR-SH-02 |
| V1-LOG-04 | Optional link to a PO or RO; linked record shown on both sides | M | FR-SH-01 |
| V1-LOG-05 | Search by shipment number, tracking number, carrier; filter by direction, status, customs status, overdue only | M | FR-X-03 |
| V1-LOG-06 | Overdue badge when expected delivery date has passed and status not Delivered/Cancelled | M | FR-KPI-01 |

### 3.7 Suppliers (V1-SUP)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-SUP-01 | Create, view, edit, delete suppliers: name (fictional), type (Distributor, Repair shop, Exchange provider, Broker), country, contact name, example.com email, phone placeholder, status (Approved, Conditional, Suspended, Pending), contracted TAT days (repair shops) | M | FR-MD-04 |
| V1-SUP-02 | Supplier detail shows performance evaluation: on-time delivery % (§4.6), number of POs, total spend, average repair TAT (repair shops), open/late items | M | FR-KPI-03 |
| V1-SUP-03 | Performance rating band derived from on-time %: Strong >= 90, Acceptable 75-89, Watch < 75; thresholds in code constants `[ASSUMPTION]` | M | FR-KPI-03 |
| V1-SUP-04 | Supplier list sortable by on-time %, spend; search by name/country; filter by type and status | M | FR-X-03 |
| V1-SUP-05 | Supplier with fewer than 3 delivered POs shows "Insufficient data" instead of a rating | S | — |
| V1-SUP-06 | Delete blocked while POs, ROs or shipments reference the supplier (V1-GEN-09) | M | BR-10 |

### 3.8 Alerts (V1-ALR)
| ID | Requirement | Pri | docs/10 |
|---|---|---|---|
| V1-ALR-01 | Alerts page lists computed alerts per §5, with severity, type, record link, due date, days overdue/remaining | M | FR-X-04 |
| V1-ALR-02 | Filter by type and severity; search by record number; counts per severity shown | M | FR-X-03 |
| V1-ALR-03 | Alerts are derived, not stored: they appear and clear automatically when data changes | M | — |
| V1-ALR-04 | Sidebar shows the count of High-severity alerts as a badge | S | — |
| V1-ALR-05 | User can dismiss an alert for the session or "snooze" persistently `[ASSUMPTION: Could]` | C | — |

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
| V1-SET-02 | "Reset demo data" button with confirmation dialog; restores the seed data and reloads views | M | FR-X-06 |
| V1-SET-03 | Settings shows the app version, data schema version and prototype disclaimer text | S | — |

## 4. Dashboard KPI definitions (v1)

Reference: [docs/07](07-kpis.md); simplifications are tagged. "Today" = browser local date. Money in USD.

| # | KPI (tile) | Exact definition | Docs/07 link |
|---|---|---|---|
| 4.1 | **Total purchase orders** | Count of all POs, all statuses (sub-label: count excluding Cancelled) | — |
| 4.2 | **Open repair orders** | Count of ROs with status not in {Completed, Cancelled} | WIP (§1) |
| 4.3 | **Overdue deliveries** | (POs with promised date < today, not Received, not Cancelled) + (shipments with expected delivery date < today, status not Delivered/Cancelled). Tile shows total with the PO / shipment split; a PO and its linked shipment both count `[ASSUMPTION]` | OTD (§3) |
| 4.4 | **Procurement spending** | Sum of PO totals for all POs with status not Cancelled, in USD; Draft POs are included `[ASSUMPTION]`; period filter: all time, with a current-year toggle | Procurement spend (§2) |
| 4.5 | **Average repair turnaround time** | For ROs with status Completed: mean of (completion/received-back date minus sent date) in calendar days, 1 decimal. ROs without both dates are excluded; shows "n/a" if none. `[ASSUMPTION]`: sent-to-back door-to-door proxy; it is not the shop TAT of docs/07 (needs vendor receipt date) | Total TAT (§1), simplified |
| 4.6 | **Supplier on-time delivery %** | Over POs with an actual delivery date: count(actual <= promised) / count(delivered) x 100, 0 decimals. Tolerance 0 days `[ASSUMPTION]` (docs/07 suggests 2 days routine). Computed per supplier and overall; PO-level (not line-level) `[ASSUMPTION]`; "n/a" if none delivered | OTD (§3) |

Rules: all tiles are pure functions of stored data (V1-DASH-06); the seed includes at least one case for every
branch (late, on-time, cancelled, incomplete). Reference values for the seed are published by the Analytics
agent in the test report. Out of scope: KPI date-range filters, AOG KPIs, scorecard weights (v2).

## 5. Alert rules

Thresholds are code constants (not UI settings): `UPCOMING_WINDOW_DAYS = 7`, `HIGH_OVERDUE_DAYS = 7` `[ASSUMPTION]`.

| Rule | Trigger | Severity | Clears when |
|---|---|---|---|
| A1 Overdue purchase order | PO promised date < today and status not Received/Cancelled | High if overdue > 7 days, else Medium | Received, Cancelled or date moved |
| A2 Overdue shipment | Shipment expected delivery date < today and status not Delivered/Cancelled | High if overdue > 7 days or customs Held, else Medium | Delivered or Cancelled |
| A3 Delayed repair | RO expected completion date < today and status not Completed/Cancelled | High if delayed > 7 days, else Medium | Completed, Cancelled or date moved |
| A4 Upcoming delivery deadline | PO promised date or shipment expected date between today and today + 7 days inclusive, not yet received/delivered | Low (Medium if status is still Draft) | Delivered/Received or out of window |
| A5 Customs hold | Shipment customs status Held (informational, extends docs/11 B6) | Medium | Status changes |

Each alert shows: severity chip (colour plus text), rule name, record number (link), supplier, due date, days
overdue/remaining. Alerts for Cancelled records are never raised. Sorted by severity, then days overdue.
Reference: docs/08 P4, P5, P9; docs/10 FR-X-04, BR-08 (analogue).

## 6. Resources page content

| Section | Content | Source |
|---|---|---|
| Project | GitHub repository https://github.com/elifbguneyli/AeroTrack ; assignment guide https://claude.ai/artifact/NTCut33EUofio3qY7ZNCXQ | plan §8 |
| Library documentation | One row per dependency: React, TypeScript, Vite, React Router, Recharts, lucide-react, Vitest, Testing Library, ESLint (and any other in `web/package.json`) with official docs link | V1-RES-03 |
| Research sources | Grouped as in docs/13: A Regulators (e.g. FAA AC 21-29D, EASA SUP notice), B Industry associations (e.g. IATA, ATA Spec 2000), C Industry press/reports (IATA MRO paper, Aviation Week). Title, publisher, URL | docs/13 §A-C |
| Project docs | Links to product requirements, architecture, data model, test report, security review (repo links) | plan |
| Disclaimer | One paragraph: educational prototype, synthetic data, not a regulated system; benchmarks are context only (docs/07 §8) | docs/06 §5 |

Placement: sidebar entry "Resources" and a footer link on every page, alongside the GitHub link. Every external link
is verified reachable by QA or marked unverified in the test report. Library list must be consistent with the
actual dependencies at build time.

## 7. Acceptance criteria (Gherkin, used by QA)

```
Scenario: V1-GEN-01 Persistence across refresh
  Given the app has loaded with seed data
  When I create a purchase order "PO-26-9001" and reload the page
  Then "PO-26-9001" is still listed
  And editing and deleting records also survive a reload

Scenario: V1-SET-01 Theme choice
  Given the theme is "System"
  When I select "Dark" in Settings and reload the page
  Then the app renders with the dark theme and the selection shows "Dark"
  And selecting "System" follows the operating-system preference

Scenario: V1-SET-02 Reset demo data
  Given I have deleted a seed supplier record that has no references and added a new PO
  When I choose "Reset demo data" and confirm
  Then the seed data is restored and my added PO is gone
  And choosing Cancel in the dialog changes nothing

Scenario: V1-GEN-05 Banner and wording
  When I visit any page
  Then the educational-prototype banner is visible
  And no text contains "airworthy", "return to service" or "eligible for installation"

Scenario: V1-DASH-01 KPIs computed from data
  Given the seed data contains 3 POs with total 10000, 20000 and 5000 USD, the last Cancelled
  When I open the Dashboard
  Then Procurement spending shows 30,000 USD and Total purchase orders shows 3
  When I cancel the 20000 USD PO
  Then Procurement spending shows 10,000 USD without reloading

Scenario: V1-PO-01 Create and validate purchase order
  When I create a PO for an existing supplier with one line (qty 2, unit price 1500)
  Then the PO total is 3,000 USD and it appears in the list
  Given a promised date earlier than the order date
  Then saving is blocked with an inline error

Scenario: V1-PO-04 Search and filter
  When I type "SYN-HP" in the search box and filter status "Sent"
  Then only matching Sent purchase orders are shown
  And with no match an empty-state message is shown

Scenario: V1-SP-01 Spare part with documentation reference
  When I add a part SYN-HP-30421-03, serial SYN-HP-2290, quantity 1, condition "Overhauled", document "SYN-F1-77812"
  Then the row shows badge "Documents complete"
  And a record with no document number shows "Documents missing"
  And adding the same part and serial again is rejected

Scenario: V1-RO-04 Repair completion rules
  Given repair order "RO-26-0127" with sent date 2026-03-05
  When I set status "Completed" without a completion date
  Then saving is blocked
  When I enter completion date 2026-04-06
  Then it is saved and the average repair turnaround includes a 32.0-day case

Scenario: V1-RO-06 Delayed repair flag
  Given an RO with expected completion yesterday and status "In repair"
  Then it shows a "Delayed" badge and appears on Alerts under "Delayed repair"

Scenario: V1-LOG-03 Customs hold
  When I set a shipment's customs status to "Held" with no hold reason
  Then saving is blocked
  When I enter reason "Documentation query" and save
  Then the shipment shows a "Held" indicator and an alert A5 appears

Scenario: V1-SUP-02 Supplier performance
  Given supplier "Mainline Aero Parts GmbH" has 4 delivered POs, 3 on or before promised date
  Then its on-time delivery shows 75% and its band is "Acceptable"

Scenario: V1-SUP-06 Delete blocked by references
  Given a supplier referenced by an existing PO
  When I try to delete it
  Then deletion is refused with a message naming the referencing records

Scenario: V1-ALR-01 Overdue and upcoming alerts
  Given a Sent PO promised 3 days ago and a Sent PO promised in 5 days
  Then Alerts lists the first as "Overdue purchase order" (Medium)
  And the second as "Upcoming delivery deadline" (Low)
  When I mark the first PO Received
  Then its alert disappears

Scenario: V1-RES-01 Resources reachable
  When I click "Resources" in the sidebar or footer
  Then I see the GitHub repo link, assignment guide link, library docs and research sources
  And external links open in a new tab

Scenario: V1-GEN-03 Responsive layout
  Given a viewport of 390 px width
  Then the sidebar is collapsed behind a menu button and no content requires horizontal page scroll
```

## 8. Non-functional requirements

| Area | Requirement | docs/10 |
|---|---|---|
| Performance | First load <= 3 s on a broadband laptop (production build); interactions <= 100 ms with seed of ~100 records per module; app stays usable with 2,000 records `[ASSUMPTION]`; JS bundle gzip <= 500 kB with route-level code splitting preferred | NFR-10 (scaled) |
| Accessibility | WCAG 2.1 AA target: contrast >= 4.5:1 text in both themes, full keyboard operation, visible focus, labelled form controls, status not by colour alone, chart text alternatives, `prefers-reduced-motion` respected, correct landmarks and headings | NFR-08 |
| Responsive | Breakpoints: mobile < 640 px, tablet 640-1023 px, desktop >= 1024 px; desktop first, mobile fully usable | NFR-01 |
| Browsers | Latest two versions of Chrome, Edge, Firefox, Safari (desktop and mobile); no IE | — |
| Data and time | Dates stored as ISO 8601; money as numeric USD with 2 decimals; storage key versioned with safe migration or reset on schema mismatch | NFR-02, NFR-03 |
| Resilience | Corrupt or unavailable browser storage falls back to seed data with a visible notice; no unhandled errors | — |
| Security | No secrets, keys or real hostnames in repo or bundle; user input rendered escaped (no raw HTML); external links `noopener`; dependencies from public registries | NFR-06 |
| Quality | Lint clean, unit/component tests pass, `npm run build` passes (Node 22); tests for KPI functions and alert rules against seed fixtures | NFR-09 |
| Compliance | Guardrails of docs/06 §5; synthetic data only (NFR-07); seed documents carry label "SYNTHETIC — NOT A REAL CERTIFICATE" where a document name is shown | FR-DOC-05 |
| Privacy | Data stays in the user's browser; nothing is sent to a server; no analytics or cookies beyond storage | — |

## 9. v2 backlog (prioritised)

| Rank | Item | Value / reason | docs/10 |
|---|---|---|---|
| 1 | Supabase adapter (Postgres, auth, RLS) behind the repository interface; multi-user sync | Real shared data; prerequisite for most below | NFR-05 |
| 2 | Authentication and role-based access, requester/approver separation | Control and fraud risk (docs/08 R9) | FR-X-02, BR-01 |
| 3 | Immutable audit log and status timestamps with actor; soft delete | KPI accuracy, traceability | FR-X-01, BR-10 |
| 4 | Approval workflow for POs and repair quotes (NTE) | Spend control, quote-approval delay (P5) | FR-PO-02, BR-06 |
| 5 | Requirements with AOG board; RFQ and quote comparison | AOG response, slow RFQ cycles (P3) | FR-RQ-*, FR-RFQ-* |
| 6 | Full repair lifecycle: shop TAT clock, teardown quote, outcomes, BER suggestion, exchange orders and core tracking | docs/11 Part B KPIs; late cores (P7) | FR-RO-02..07 |
| 7 | Receiving inspection, document metadata match, quarantine workflow, document upload | Lost/mismatched certificates (P2) | FR-INV-03, FR-DOC-*, BR-03 |
| 8 | Shipment compliance checklist and milestones | Customs delays (P9) | FR-SH-03, BR-05 |
| 9 | Supplier scorecard with configurable weights; KPI filters by date, supplier, P/N | Disputed KPIs (P13) | FR-KPI-02/03 |
| 10 | Invoices and 3-way match; CSV import/export | Invoice disputes (P10) | Should-have |
| 11 | Email notifications; global search; configurable alert thresholds in Settings | Reach and usability | FR-X-03..05 |
| 12 | i18n, multi-currency with FX snapshot | Wider use | Could-have |

## 10. Assumptions, risks and open points

| # | Item |
|---|---|
| 1 | `[ASSUMPTION]` Single hard-delete with confirmation in v1 deviates from BR-10 (no hard deletes); accepted for a demo, reversed in v2 rank 3. Needs sign-off from Harald/Maya. |
| 2 | `[ASSUMPTION]` Simplified status sets (V1-PO-03, V1-RO-03, V1-LOG-02) are subsets of docs/05 and docs/10 FR-RO-02; Lucas and Kenji/Sofia/Amara should confirm names and transitions (BA owns state tables). |
| 3 | `[ASSUMPTION]` KPI simplifications in §4 (PO-level OTD, 0-day tolerance, sent-to-back turnaround, Draft POs in spend); Ingrid to implement exactly as written or raise a change. |
| 4 | Risk R10 (over-reliance on prototype): banner, neutral wording and synthetic-data check are release blockers. |
| 5 | Risk: localStorage is per browser and clearable; mitigated by Reset demo data and the Resilience NFR. |
