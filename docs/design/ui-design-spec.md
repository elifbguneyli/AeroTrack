# AeroTrack v1 — UI Design Specification

Owner: Leila (UX/UI) · Task T5 · Date: 2026-11-30 · Audience: frontend developer (React 19, Vite, plain CSS custom properties, Recharts, lucide-react).
Binding inputs: `docs/plans/2026-11-30-v1-build.md`, `docs/10-mvp-requirements.md`, `docs/11-end-to-end-workflow-example.md`, `docs/07-kpis.md`. All data is synthetic. Not a certified aviation maintenance or airworthiness system.

## 1. Design principles
1. **Exception-first.** Dashboard and Alerts lead with what is overdue, delayed or blocked; routine items stay quiet.
2. **Dense but calm ERP.** 13-14px body text, 36px table rows, 8px grid, generous whitespace only between sections. No decoration without a function.
3. **Aviation-professional.** Navy/slate base, one accent (blue), restrained status colours used only for status. Red is reserved for danger/overdue.
4. **Colour is never alone.** Every status carries text, and severity carries an icon too.
5. **One pattern per job.** Every module uses the same page header, table, form drawer, confirm dialog and toast.
6. **Honest wording.** Neutral, system-derived wording only (section 6). Computed values state their definition (tooltip).

## 2. Design tokens
Apply on `:root` (light) and `[data-theme="dark"]`. `data-theme` is set on `<html>`; "system" resolves through `prefers-color-scheme` in JS and sets the attribute. Contrast ratios are approximate calculations; Nina verifies with a checker in tests.

```css
:root {                                  /* LIGHT */
  --bg: #F4F6F9;            --surface: #FFFFFF;      --surface-2: #EEF2F7;
  --border: #CBD5E1;        --border-strong: #94A3B8;
  --text: #0F1B2D;          --text-muted: #475569;
  --sidebar-bg: #0F2340;    --sidebar-text: #E2E8F0; --sidebar-active: #1E3A66;
  --primary: #1F5FBF;       --primary-hover: #194E9E; --primary-contrast: #FFFFFF;
  --focus-ring: #0B57D0;
  --success: #166534;  --success-bg: #DCFCE7;
  --warning: #8A3F0B;  --warning-bg: #FEF3C7;
  --danger:  #B91C1C;  --danger-bg:  #FEE2E2;
  --info:    #0C5A8A;  --info-bg:    #E0F2FE;
  --neutral: #475569;  --neutral-bg: #E2E8F0;
  --chart-1: #0072B2; --chart-2: #E69F00; --chart-3: #009E73;
  --chart-4: #CC79A7; --chart-5: #56B4E9; --chart-6: #D55E00;
  --chart-grid: #E2E8F0;
}
[data-theme="dark"] {                    /* DARK */
  --bg: #0B1220;           --surface: #121C2E;      --surface-2: #1A2740;
  --border: #2B3A55;       --border-strong: #4A5D7E;
  --text: #E6ECF5;         --text-muted: #A3B1C6;
  --sidebar-bg: #08101D;   --sidebar-text: #D5DEEB; --sidebar-active: #1A2C4D;
  --primary: #6EA8FF;      --primary-hover: #8FBDFF; --primary-contrast: #0B1220;
  --focus-ring: #9CC4FF;
  --success: #6EE7A0;  --success-bg: #0F3A28;
  --warning: #FBBF4D;  --warning-bg: #3F2E08;
  --danger:  #FF9494;  --danger-bg:  #4A1618;
  --info:    #7DD3FC;  --info-bg:    #0C3350;
  --neutral: #B6C2D4;  --neutral-bg: #263248;
  --chart-1: #56B4E9; --chart-2: #F0B429; --chart-3: #3DD6A5;
  --chart-4: #E58FBF; --chart-5: #9AA9FF; --chart-6: #FF8F5A;
  --chart-grid: #2B3A55;
}
:root { /* shared, theme-independent */
  --font-sans: Inter, "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --fs-xs: 12px; --fs-sm: 13px; --fs-md: 14px; --fs-lg: 16px; --fs-xl: 20px; --fs-2xl: 24px; --fs-kpi: 28px;
  --fw-regular: 400; --fw-medium: 500; --fw-semibold: 600; --lh: 1.45;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px; --space-7: 48px;
  --radius-sm: 4px; --radius-md: 8px; --radius-lg: 12px; --radius-pill: 999px;
  --shadow-1: 0 1px 2px rgb(15 27 45 / 0.08);
  --shadow-2: 0 4px 12px rgb(15 27 45 / 0.12);
  --shadow-3: 0 12px 32px rgb(15 27 45 / 0.22);
  --sidebar-w: 248px; --sidebar-w-collapsed: 64px; --topbar-h: 56px; --row-h: 36px;
}
.num, td.num, .kpi-value { font-variant-numeric: tabular-nums; text-align: right; }
```

Key contrast pairs (WCAG AA needs 4.5:1 for text, 3:1 for UI boundaries and chart marks):
| Pair | Light | Dark |
|---|---|---|
| text on surface | ~17:1 | ~13:1 |
| text-muted on surface / on bg | ~7.5 / ~6.9:1 | ~7.4 / ~8:1 |
| primary-contrast on primary (buttons) | ~6.1:1 | ~8:1 |
| primary link text on surface | ~6.1:1 | ~7.5:1 |
| success / warning / danger / info / neutral text on own subtle bg | all >= 5.2:1 | all >= 7:1 |
| sidebar-text on sidebar-bg | ~14:1 | ~12:1 |
| focus-ring vs adjacent surface (non-text) | >= 4.5:1 | >= 7:1 |
Chart palette is Okabe-Ito based (colour-blind-safe). Series are also distinguished by direct labels, legends with text and a data table alternative, so colour is never the only cue.

## 3. App shell
```
+--------------------------------------------------------------------------------+
| BANNER (full width, warning-bg): Educational prototype — synthetic data only —  |
| not a certified aviation maintenance or airworthiness system.                  |
+-----------------+--------------------------------------------------------------+
| [plane] AeroTrack| [=] Page title                         [theme icon menu]     |
|-----------------|--------------------------------------------------------------|
| LayoutDashboard Dashboard |                                                    |
| ShoppingCart Procurement  |           <main id="main"> page content            |
| Package Spare Parts       |                                                    |
| Wrench Repairs            |                                                    |
| Truck Logistics           |                                                    |
| Building2 Suppliers       |                                                    |
| Bell Alerts [ 7 ]         |                                                    |
| BookOpen Resources        |                                                    |
| Settings Settings         |                                                    |
|-----------------|--------------------------------------------------------------|
| v1 · synthetic  | Footer: Resources · GitHub (external) · disclaimer text      |
+-----------------+--------------------------------------------------------------+
```
- **Banner:** persistent, above everything, not dismissible. Text exactly: "Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system." Uses `--warning-bg`/`--warning`, with an `Info` icon. `role="note"`.
- **Sidebar:** brand = lucide `Plane` + "AeroTrack". Items (icon names): `LayoutDashboard` Dashboard, `ShoppingCart` Procurement, `Package` Spare Parts, `Wrench` Repairs, `Truck` Logistics, `Building2` Suppliers, `Bell` Alerts (count badge = open alerts, `--danger` pill when any high severity, else `--neutral`; `aria-label="Alerts, 7 open"`), `BookOpen` Resources, `Settings` Settings. Active item: `--sidebar-active` background, 3px accent left bar, `aria-current="page"`. Use `<nav aria-label="Primary">`.
- **>= 1200px:** sidebar 248px fixed. **900-1199:** icon-only rail 64px with tooltips and `aria-label`s. **< 900:** sidebar becomes an off-canvas drawer (slides from left, scrim, focus trapped, Escape and scrim click close, focus returns to hamburger). Hamburger (`Menu` icon, `aria-expanded`, `aria-controls`) appears in the top bar.
- **Top bar:** hamburger (<900), page title `<h1>`, theme menu button (icon `Sun`/`Moon`/`Monitor` shows current choice). Menu offers Light / Dark / System as `role="menuitemradio"`. Choice persists in localStorage (same key family as data) and applies before first paint to avoid flash.
- **Footer:** links to Resources (internal), GitHub (https://github.com/elifbguneyli/AeroTrack, `target="_blank" rel="noopener noreferrer"`, `ExternalLink` icon) and a one-line disclaimer. Skip link "Skip to main content" is the first focusable element.

## 4. Reusable components
**KPI tile** (`<section>` with `aria-labelledby`): label (12px muted, uppercase optional), value (28px, semibold, tabular), unit/suffix, sub-line (period + comparison e.g. "vs previous 30 days") and a `Info` icon button with definition tooltip. Optional tone accent (left border) only for exceptions (overdue > 0 uses danger). States: loading skeleton, empty ("No data yet" with em dash value), error. Whole tile links to the underlying list where a drill-down exists (e.g. Overdue deliveries -> Procurement filtered "Overdue").

**Status badge:** pill, 12px medium text, 6px dot or icon + label, never colour only. Tone map (label shown = Title Case of enum with spaces):
| Entity | Enum -> tone |
|---|---|
| PO | DRAFT neutral · PENDING_APPROVAL warning · APPROVED info · SENT info · ACKNOWLEDGED info · PARTIALLY_SHIPPED info · SHIPPED info · PARTIALLY_RECEIVED warning · RECEIVED success · INVOICED success · CLOSED success · CANCELLED neutral · REJECTED danger |
| RO | DRAFT neutral · APPROVED info · SHIPPED_TO_VENDOR info · RECEIVED_BY_VENDOR info · UNDER_EVALUATION info · QUOTE_RECEIVED warning · QUOTE_APPROVED info · QUOTE_REJECTED danger · IN_REPAIR info · AWAITING_PARTS warning · REPAIRED_RELEASED success (label "Repair completed (vendor-reported)") · SHIPPED_BACK info · RECEIVED success · CLOSED success · BER danger · RETURNED_AS_IS warning · SCRAPPED neutral · CANCELLED neutral |
| Shipment | BOOKED neutral · IN_TRANSIT info · DELAYED warning · AT_CUSTOMS warning · DELIVERED success · EXCEPTION danger · CANCELLED neutral |
| Customs | NOT_REQUIRED neutral · PENDING warning · HELD danger · RELEASED success |
| Supplier approval (ASL) | Pending warning · Approved success · Conditional warning · Suspended danger · Disqualified danger |
| Part/unit status | SERVICEABLE success (label "Serviceable stock") · UNSERVICEABLE neutral · QUARANTINE warning · QUARANTINE_SUSPECT danger (label "Quarantine – suspect") · AT_VENDOR info · IN_TRANSIT info · INSTALLED neutral · SCRAPPED neutral |
| Documents | Documents complete success · Documents missing warning · Data mismatch danger |
| Alert severity | High danger (`OctagonAlert`) · Medium warning (`TriangleAlert`) · Low info (`Info`) |
If the final data model uses different enum names, keep the tone semantics (neutral = draft/inactive, info = in progress, warning = waiting/attention, danger = blocked/failed/overdue, success = done) and update this table.

**DataTable:** toolbar above (search input with `Search` icon and visible label or `aria-label`, filter `<select>`s, "Clear filters" text button when any active, primary action lives in page header). Sortable headers are `<button>` inside `<th aria-sort>` with `ChevronUp/Down`. Numeric columns right-aligned, tabular. Row click or "View" opens the detail drawer; row actions are icon buttons (`Pencil` Edit, `Trash2` Delete) with `aria-label` including the record number. Footer: "Showing 1-10 of 42", page size select (10/25/50), Prev/Next. Empty state: icon, "No purchase orders match your filters", "Clear filters" or "Create purchase order". Loading: 5 skeleton rows. Error: message + Retry. Mobile (<600px): table stays a real table inside a horizontally scrolling wrapper (`overflow-x:auto`, tabindex 0, sticky first column) for dense lists; Procurement, Repairs and Logistics additionally switch to a **card list** (number + status badge on first line, 3 key fields, actions) below 600px.

**Form modal/drawer:** right-side drawer (width 560px; full screen < 600px) for create/edit; modal only for confirms. Header with title and `X` close button; scrollable body; sticky footer with Cancel (secondary) and Save (primary). Fields: visible `<label>`, required marker "*" plus "(required)" in `aria-label`/visually hidden text, helper text, inline error under field (`--danger`, `CircleAlert` icon, `aria-describedby`, `aria-invalid`). Validate on blur and on submit; on submit failure focus first invalid field and show an error summary at the top. Dirty-close prompts "Discard changes?". Escape closes (with dirty prompt), focus trapped, focus returns to trigger.

**Confirm dialog (delete):** `role="alertdialog"`, title "Delete PO-26-0001?", body states consequence ("This removes the record from the demo data. This cannot be undone, but you can reset demo data in Settings."), buttons Cancel (default focus) and Delete (danger). Blocks deletion messages are shown in-dialog if a rule forbids it (e.g. supplier with open POs).

**Toast:** bottom-right (bottom-centre < 600px), `role="status"` (errors `role="alert"`), auto-dismiss 5s (errors persist until closed), pause on hover/focus, close button, optional Undo is not offered. Tone icon + text, max 3 stacked.

**Page header:** breadcrumb-free; `<h1>` title, one-line description (muted), primary action button right-aligned with a lucide `Plus` icon ("New purchase order"); collapses under title < 600px.

**Detail drawer/view:** right drawer (640px) with header (record number, status badge, Edit and Delete buttons), definition-list sections (Summary, Line items/Documents, Timeline of status dates), and linked records as links (e.g. PO -> supplier). Direct URL `/procurement/:id` renders the same content as a full page; the drawer is the default from lists.

## 5. Screens
Common to all lists: loading skeleton, error + Retry, empty state with next action, overdue rows show a danger "Overdue" badge plus the date in danger text. Dates in user time zone with UTC in `title`; money as "12,400.00 USD" (currency code, tabular).

### 5.1 Dashboard (`/`)
```
Dashboard                                   Data as of 30 Nov 2026 10:42 (local)
[Total POs][Open ROs][Overdue deliveries][Spend][Avg repair TAT][Supplier OTD %]
+---- Needs attention (top alerts) ----+ +-- Monthly procurement spend (bar) --+
| High  PO-26-0009 overdue 6 d     >   | |  ||  ||| ||                          |
| Med   RO-26-0003 delayed 4 d     >   | +-------------------------------------+
| Low   Delivery due in 2 d        >   | +-- RO status (donut/bar) -+ +- OTD % by supplier (horizontal bar, sorted) -+
| [View all alerts]                    | +--------------------------+ +----------------------------------------------+
+--------------------------------------+
```
- 6 KPI tiles: Total POs (count), Open ROs (count, not closed/cancelled), Overdue deliveries (count, danger tone if > 0, links to Procurement overdue filter), Procurement spend (currency, period shown, link to PO list), Avg repair TAT (days, 1 decimal), Supplier OTD % (percent; definition tooltip per docs/07). Grid: 6 columns >= 1200, 3 columns 900-1199, 2 columns < 900, 1 column < 400.
- Order: tiles, then Top alerts list (5 items, severity icon + text, link to record) beside spend chart; then RO status and Supplier OTD charts. Layout 2 columns >= 900, 1 column below.
- Charts (Recharts): spend = vertical bars `--chart-1`, value labels on bars, y axis in currency; RO status = bar or donut with <= 5 slices, direct labels with counts; OTD = horizontal bars sorted descending, with 90% target reference line if configured, bars below target use `--chart-6` plus a "Below target" text note. Each chart card has a title, a "View data table" toggle (`Table2` icon) revealing an accessible table, and `<figure>` + `<figcaption>` text summary ("Spend peaked in October at 48,200 USD"). Tooltips on hover and keyboard focus.
- States: empty (no data) shows tile dashes and "Add purchase orders to see spend"; per-chart error with Retry; KPIs recompute on any data change.

### 5.2 Procurement (`/procurement`, `/procurement/:id`)
```
Procurement                                              [+ New purchase order]
[Search PO no., supplier...] [Status v] [Supplier v] [Overdue only ( )] [Clear]
| PO no.  | Supplier | Status | Order date | Promised | Total | Overdue |  actions
| PO-26-0001 | ... | [Sent] | 02 Nov | 20 Nov | 12,400 USD | [Overdue] | (eye)(pen)(bin)
Showing 1-10 of 24                                   [10 v]  < Prev  Next >
```
- **PO form** fields: PO number* (auto-suggested, unique), Supplier* (select), Status* (select), Order date*, Promised delivery date*, Currency* (USD/EUR/GBP), Incoterm (select, optional), Notes. **Line items** repeatable table inside form: Part number* (select from Spare Parts or free text with SYN- hint), Description, Quantity* (integer >= 1), Unit price* (>= 0), Line total (read-only computed); "Add line" and per-row `Trash2` remove (min 1 line). Order total computed and shown, read-only.
- Validation: promised date not before order date; quantity and price numeric; messages inline, e.g. "Promised date must be on or after the order date."
- **PO detail:** summary, line items table with totals, supplier link, status timeline (dates), linked shipments and alerts. Actions: Edit, Delete (confirm). Read-only fields for derived values (total, overdue flag).

### 5.3 Spare Parts (`/spare-parts`)
Columns: Part number, Serial/Batch, Description, Qty, Condition, Status badge, Location, Documents badge, actions. Filters: status, condition, documents. Search over P/N, S/N, description.
- **Form** fields: Part number* (SYN-...), Serial number (required unless batch), Batch number, Description*, Quantity* (serialized = 1), Condition code* (config list, e.g. NEW, OH, SV, AR, INSP/TEST), Status*, Location, Notes. **Documents references sub-list:** rows of Document type* (8130-3 reference, EASA Form 1 reference, CoC, Work order/Shop report, Other), Document number*, Issuer, Date, plus `Trash2`; "Add document reference". Helper text: "Metadata references only. AeroTrack does not issue or store real certificates." Derived badge: Documents complete when at least one reference exists and P/N matches, otherwise Documents missing; Data mismatch when a reference P/N differs.
- Usage counters, if shown, carry "User-entered, informational".

### 5.4 Repairs (`/repairs`)
Segmented toggle above table: All | Engine | Component (`role="tablist"` or radio group), plus filters Status, Vendor, Overdue only. Columns: RO no., Type (Engine/Component badge in neutral), Part/Engine, S/N, Vendor, Status, Estimated cost, Expected completion, TAT (days open), actions.
- **Form** fields: RO number*, Repair type* (radio Engine/Component), Part/engine P/N*, Serial number*, Vendor* (select suppliers), Status*, Opened date*, Expected completion date*, Estimated cost* (+ currency), NTE limit (optional), Actual completion date (shown when status is closed/received), Fault description. Validation: expected completion >= opened date; if estimate exceeds NTE show a warning "Estimate exceeds NTE limit" (non-blocking text, `--warning`). Engine type reveals Engine model and Cycles/hours fields labelled "User-entered, informational".
- Overdue: expected date past and not closed -> danger "Delayed" badge with days.

### 5.5 Logistics (`/logistics`)
Segmented: All | Inbound | Outbound. Columns: Reference/Tracking no. (AWB), Direction (`ArrowDownToLine`/`ArrowUpFromLine` + text), Origin -> Destination, Carrier, Status, Customs status badge, Ship date, Expected delivery, Delivered date, actions. Filters: direction, status, customs status, search tracking no.
- **Form** fields: Shipment reference*, Direction*, Tracking number*, Carrier*, Origin*, Destination*, Status*, Customs status*, Customs hold reason (required when HELD), Linked PO/RO (select, optional), Ship date, Expected delivery date*, Delivered date (only when Delivered). Note under customs: "Customs and compliance fields are user-entered records. AeroTrack does not classify goods or determine duty or export requirements."
- Customs HELD rows show danger badge with `ShieldAlert` icon.

### 5.6 Suppliers (`/suppliers`)
Columns: Name, Country, Type (Parts supplier / Repair vendor / Both), Approval status badge, Contact, OTD %, Avg quality score, Open orders, actions. Filters: approval status, type, country.
- **Form** fields: Name*, Type*, Country*, Approval status*, Contact name, Contact email (example.com), Phone, Payment terms, Notes.
- **Performance panel** (in detail drawer and as a "Performance" tab on `/suppliers/:id`): metric tiles On-time delivery %, Average lead time (days), Quality rating (1-5), Order count; a small table of last 10 orders (order no., promised, actual, on-time yes/no with text); optional rating inputs "Evaluation score" (1-5) and "Evaluation notes" saved with the supplier. Definitions from docs/07 in tooltips. Empty: "No completed orders yet".
- Delete guard: confirm lists open orders; deletion blocked with in-dialog message if open orders exist.

### 5.7 Alerts (`/alerts`)
```
Alerts   [Type v: All|Overdue orders|Delayed repairs|Upcoming deadlines]  [Show: Open v]
HIGH (3)   ---------------------------------------------------------------
 (octagon) Overdue order — PO-26-0009 is 6 days past promised date   [Open PO >]
MEDIUM (2) ---------------------------------------------------------------
 (triangle) Delayed repair — RO-26-0003 expected 24 Nov, 6 days late [Open RO >]
LOW (2)    ---------------------------------------------------------------
 (info) Upcoming delivery — SH-26-0012 due in 2 days                 [Open shipment >]
```
Alerts are computed from data (not stored): overdue PO = promised < today and not received/closed/cancelled (High if > 7 days late, else Medium); delayed RO = expected completion < today and not closed (High if > 14 days); upcoming deadline = due within the next 7 days (Low). Each alert: severity icon + label, type, plain-language message, days, link to record. Group headings with counts, grouped by severity, sorted by days late. Count badge in nav equals open alerts total. Empty: "No active alerts" with `CircleCheck` icon. Thresholds are constants in the domain layer and named in the page help text.

### 5.8 Resources (`/resources`)
Card grid grouped under `<h2>`: **Libraries** (React, React Router, Vite, TypeScript, Recharts, lucide-react, Vitest, Testing Library; each card: name, one-line purpose, "Official documentation" external link), **Research sources** (links to `docs/13-sources.md` entries: regulator and industry sources named there), **Project** (GitHub repository https://github.com/elifbguneyli/AeroTrack, README, docs), **Assignment guide** (https://claude.ai/artifact/NTCut33EUofio3qY7ZNCXQ). External links open in a new tab with `ExternalLink` icon and "opens in new tab" text for screen readers. 3 columns >= 1200, 2 columns 600-1199, 1 below. Page includes the disclaimer paragraph. Frontend uses the real official docs URLs for each library at implementation time and verifies each resolves.

### 5.9 Settings (`/settings`)
- **Appearance:** radio group (fieldset legend "Theme"): Light, Dark, System (default), each with a one-line description; change applies immediately and a toast confirms.
- **Demo data:** "Reset demo data" danger-outline button -> confirm dialog ("Replace all data with the original synthetic demo data? Your changes will be lost.") -> toast "Demo data restored." Shows "Last reset: <timestamp>" if stored.
- **Export data (JSON):** include only if the Download works (Blob download of the stored dataset, file `aerotrack-demo-export.json`); otherwise omit entirely, no disabled placeholder.
- **About:** version, disclaimer text, link to Resources.

## 6. Neutral wording rules
- Allowed system statuses: **Documents complete**, **Documents missing**, **Data mismatch**, **Quarantine**, **Quarantine – suspect**, **Serviceable stock** (inventory status only, user-set). RO completion is shown as "Repair completed (vendor-reported)".
- Never use: airworthy, approved for return to service, eligible for installation, conforming, certified, "release issued" for system-derived values. Never render anything resembling an 8130-3 or EASA Form 1; only reference metadata ("Document reference").
- Regulatory-like fields (HS code, customs entry, export classification) are labelled "user-entered". Computed KPIs and alerts say "calculated from app data".
- Sample data uses SYN- part numbers, XX-SYN registrations, fictional companies, example.com emails.
- Button and message tone: plain, active, specific ("Save purchase order", not "Submit").

## 7. Accessibility (WCAG 2.1 AA) and responsive rules
Checklist for implementation and review:
- [ ] Focus visible: 2px `--focus-ring` outline with 2px offset on all interactive elements; never `outline: none` without replacement.
- [ ] Full keyboard use; logical tab order; skip link; drawer, modal and menu trap focus, close on Escape, and return focus to the trigger.
- [ ] Every icon-only button has `aria-label` (Edit PO-26-0001, Delete..., Open menu, Close); decorative icons `aria-hidden="true"`.
- [ ] Charts: `<figure>` with text summary, "View data table" alternative, keyboard-focusable tooltips, direct value labels.
- [ ] Colour never the sole indicator: badges include text, alerts include icon + severity word, overdue includes text, chart series labelled.
- [ ] Contrast: text >= 4.5:1, UI boundaries and chart marks >= 3:1, both themes (section 2).
- [ ] Form labels associated, errors via `aria-describedby` and `aria-invalid`, error summary focus on failed submit, required marked in text.
- [ ] Landmarks: banner note, `nav` (labelled), `main`, `footer`; one `<h1>` per page; heading order not skipped.
- [ ] Sortable table headers expose `aria-sort`; tables have `<caption>` (visually hidden) and `scope` on headers.
- [ ] Toasts announced through live regions; dialogs `aria-modal` with labelled title.
- [ ] Respect `prefers-reduced-motion` (disable slide/fade, keep instant state changes); target size >= 36px (44px on touch < 900px).
- [ ] Zoom to 200% and 320px width without loss of function or two-axis scroll (tables excepted).

Breakpoints:
| Width | Behaviour |
|---|---|
| >= 1200 | Full sidebar 248px, 6-col KPI grid, 2-col dashboard, tables full width, drawers 560-640px |
| 900-1199 | Icon rail 64px, 3-col KPIs, charts 2-col where space allows, secondary table columns (e.g. Notes, Location) hidden with a detail drawer fallback |
| < 900 | Sidebar becomes off-canvas drawer with hamburger, 2-col KPIs, charts stacked, toolbar filters wrap, touch targets 44px |
| < 600 | 1-2 col KPIs, drawers full-screen, card-list view for Procurement, Repairs and Logistics, others horizontal scroll with sticky first column, page-header action full width, toasts bottom-centre |

## Open questions
- Architect/Data Modeler: confirm final enum names for PO/RO/Shipment/customs/unit statuses so section 4 map matches (tones are fixed regardless).
- BA/PM: confirm alert thresholds (High > 7 days late for POs, > 14 days for ROs, upcoming window 7 days) and OTD target (90% assumed `[ASSUMPTION]`).
- Harald: confirm "Repair completed (vendor-reported)" wording and the Documents complete derivation in 5.3.
