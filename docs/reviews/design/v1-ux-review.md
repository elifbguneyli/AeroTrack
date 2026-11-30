# AeroTrack v1 — UX/UI code-level review (T15b)

Reviewer: Leila (UX/UI) · Build: be1faa6 · Scope: `web/src/styles/*.css`, `components/**`, `pages/**`, `analytics/**`.
Method: static code review plus WCAG contrast computed by hand from `tokens.css` (WCAG 2.1 relative-luminance formula). No browser run, and no screenshots existed in `web/e2e/screenshots/` at review time. Visual claims below are inferred from CSS and need Rafael's screenshots to confirm. Synthetic data only. [ASSUMPTION: Chromium-class rendering.]

## Verdict
Strong foundation. Colours are almost entirely token-driven, with one hard-coded hex (U11). Theme switching is flash-free via `theme-init.js`. Skip link, `:focus-visible`, reduced-motion, focusable scroll regions, `aria-sort`, chart data-table alternatives and a drawer with focus trap are all in place. Tables have search, filters, sort, paging, and empty/loading/error states. The open issues are 3 MUST items (a non-persistent disclaimer banner and two failing non-text contrast tokens), plus SHOULD and NICE polish.

## Findings
| ID | Sev | File:line | Finding | Exact fix |
|---|---|---|---|---|
| U01 | MUST | layout.css:3,6,42 | FD-1 banner is in normal flow, so it scrolls away (not persistent). The sticky sidebar is `100vh` but starts below the banner, so its foot is cut off by the banner height. The mobile drawer (`position:fixed; top:0`) covers the banner. | Make only the content column scroll. `.app{height:100dvh;overflow:hidden}` `.app-body{min-height:0}` `.content-col{overflow-y:auto}` `.sidebar{position:static;height:auto;align-self:stretch}`. Keep `.topbar{position:sticky;top:0}`. In the mobile block use `.sidebar{top:var(--banner-h,36px)}` (set `--banner-h` from the banner's ResizeObserver). Add scroll-to-top on route change in `AppShell` because window scroll no longer applies. At ≤599px use `.disclaimer-banner{font-size:12px;padding:4px 8px}`. |
| U02 | MUST | tokens.css:5 | Light `--border-strong` #94a3b8 is 2.56:1 on #fff. Input, select and button borders fail WCAG 1.4.11 (3:1). | `--border-strong:#64748b` (4.76:1). Leave `--border` decorative. |
| U03 | MUST | tokens.css:22 | Dark `--border-strong` #4a5d7e is 2.56:1 on surface #121c2e. Same failure. | `--border-strong:#6b7f9f` (4.2:1). |
| U04 | SHOULD | base.css:123-125,117 | `.tabs` (`overflow-x:auto`) and `.table-wrap` clip the 2px+2px focus ring on `.tab` and `.sort-btn`, so keyboard focus is partly invisible. | `.tab:focus-visible,.sort-btn:focus-visible,.table-wrap .icon-btn:focus-visible{outline-offset:-2px}` |
| U05 | SHOULD | layout.css:12-13 | Active nav indicator `--primary` #1f5fbf on #0f2340 is 2.58:1 (light theme). Hover and active also share one background. Focus colour is the only hard-coded hex. | Add `--sidebar-accent:#6ea8ff` (6.5:1) to both themes. Use `border-left-color:var(--sidebar-accent)` and `.nav-link:focus-visible{outline-color:var(--sidebar-accent)}`. |
| U06 | SHOULD | DashboardCharts.tsx:56,99; SupplierPerformancePanel.tsx (YAxis); analytics.css:11 | Category `YAxis width={170}` leaves about 100px of bar area at 320px. `XAxis interval={0}` with 12 months overlaps on mobile. The CSS `font-size:12px` silently overrides `fontSize={11}`. | `width={120}` for category axes. Spend chart: `interval="preserveStartEnd"` under 600px (use `useMediaQuery`). Set `.chart-box text{font-size:11px}`. |
| U07 | SHOULD | DashboardCharts.tsx (all `<Bar>`) | Charts are tooltip-only. Bars are not clickable, so the "every chart drills down" rule (dashboard-dataviz) is met only by a footer link. | `<Bar onClick={(d)=>navigate(`/repairs?status=${d.status}`)} cursor="pointer">` with a keyboard path via the data table's links. |
| U08 | SHOULD | tokens.css:49-51 | On touch, `--target:44px` but `--row-h` stays 36px, so `.sort-btn` and rows are below the 44px target. | In the ≤899px block add `--row-h:44px`. |
| U09 | SHOULD | base.css:108 vs :58 | Toolbar filter labels (12px muted) differ from the search label (`.field-label`, 13px medium). Inconsistent typography. | `.table-filter{font-size:var(--fs-sm);font-weight:var(--fw-medium);color:var(--text)}` |
| U10 | SHOULD | form.tsx:107-144, 77-81 | On a failed submit, focus stays on the footer button. The `.form-error` summary is announced but not focused, and nothing scrolls to the first invalid field. `CheckField` error has no id or `aria-describedby`. | After a failed submit, focus the first `[aria-invalid=true]` (fallback: `.form-error` with `tabIndex={-1}`). Give `CheckField` an `${id}-error` span and `aria-describedby`. |
| U11 | SHOULD | tokens.css:15,16 | Light `--chart-2` #e69f00 (2.25:1) and `--chart-5` #56b4e9 (2.31:1) fail 3:1 on white. Unused in v1 but they will be the next series. | `--chart-2:#b36b00` (4.2:1), `--chart-5:#1a8fd1` (3.6:1). Add direct value labels to any series using them. |
| U12 | SHOULD | base.css:90-93 | KPI exception tone is a coloured left border only (colour as sole cue). | Render an icon plus visually hidden "Attention" or "Overdue" text when `tone` is danger or warning. |
| U13 | SHOULD | analytics.css:20-23 vs modules.css:36-39 | `.alert-list` is defined twice. Because the CSS is global, the `li` rules leak into AlertsPage. | Rename the analytics one to `.dash-alert-list`, or scope it as `.dash-section .alert-list`. |
| U14 | NICE | base.css:106 | Search icon uses `bottom:11px`, so it is about 3px off-centre when the target is 44px. | `bottom:calc((var(--target) - 16px)/2)` |
| U15 | NICE | base.css:109-112 | No sticky table header (blocked by `overflow-x:auto`). | `.table-wrap{max-height:70vh;overflow:auto}` `.data-table th{position:sticky;top:0;z-index:1}` |
| U16 | NICE | tokens.css:37 | "Inter" is declared but not bundled, so it falls back to Segoe UI or system fonts. Typography varies by OS. | Self-host `@fontsource-variable/inter` (CSP-safe), or drop Inter from the stack. |
| U17 | NICE | DashboardCharts.tsx:104 | Below-target OTD bars differ only by hue (blue vs orange). The data table does carry text. | Add `strokeDasharray` or a "▼" in the `LabelList` formatter for below-target bars. |

## Contrast (WCAG 2.1; text ≥4.5, non-text ≥3)
| Pair | Light | Dark | Result |
|---|---|---|---|
| text / surface | 17.3 | 14.4 | pass |
| text-muted / surface (/ surface-2) | 7.6 (6.7) | 7.9 (6.9) | pass |
| primary button text / primary (hover) | 6.1 (8.0) | 7.8 | pass |
| link primary / surface | 6.1 | 7.1 | pass |
| success / success-bg | 6.5 | 8.2 | pass |
| warning / warning-bg (banner) | 6.7 | 7.9 | pass |
| danger / danger-bg | 5.3 | 7.0 | pass |
| info / info-bg | 6.4 | 7.8 | pass |
| neutral / neutral-bg | 6.2 | 7.1 | pass |
| danger button (surface text / danger) | 6.5 | 8.1 | pass |
| sidebar text / sidebar-bg (/ active) | 12.8 (9.2) | ~14 (~10) | pass |
| focus ring / surface | 6.4 | 9.5 | pass |
| **border-strong / surface (inputs)** | **2.56** | **2.56** | **FAIL (U02, U03)** |
| **primary indicator / sidebar-bg** | **2.58** | 8.5 | **FAIL light (U05)** |
| chart-1 / surface | 5.2 | 7.4 | pass |
| chart-2 / chart-5 / surface | **2.25** / **2.31** | >7 | FAIL light (U11) |
| chart-3 / chart-4 / chart-6 / surface | 3.4 / 3.1 / 3.9 | >5 | pass |

Dark values for chart-2 to chart-6 and sidebar are estimates from luminance bounds (all clearly above threshold); the rest were computed exactly.

## Checked and OK
- **Theme:** `data-theme` is set before paint (`public/theme-init.js`), and there is a Light/Dark/System menu with a roving arrow-key list.
- **Focus:** the global `:focus-visible` ring uses a token, and the skip link works.
- **Drawer:** the mobile sidebar is `visibility:hidden` when closed, has a focus trap, and returns focus. The icon rail at 900-1199px keeps labels in the accessibility tree.
- **Tables:** `.table-wrap` is focusable with `role=region`. Row click is mouse-only, with a keyboard "View" button. Empty, no-match and loading skeleton states are present, and the error state has Retry.
- **Charts:** colours use `var(--chart-*)` and `var(--chart-grid)`, so they follow the theme. Each chart has a text summary and a toggleable data table.
- **Other:** `prefers-reduced-motion` is honoured. Status badges carry an icon and text, with neutral wording. Modal and destructive flows have a discard step.

## Needs Rafael's screenshots
Banner scroll and sidebar clipping (U01), tab and sort focus clipping (U04), and chart label overlap at 320px (U06).
