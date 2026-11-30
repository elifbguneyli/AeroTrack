# T11b — Module pages (Nina)

Status: DONE. Educational prototype, synthetic data only. Verify: `cd web && npm run lint && npm run typecheck && npm test && npm run build` (204 tests pass).

## Routes and features
| Route | Content |
|---|---|
| `/procurement`, `/procurement/:id` | PO table (search number/supplier/P/N/description; filters status, priority, supplier, overdue); create/edit form with line items and computed total; supplier blocked/warning surfaced; status only via workflow buttons; delete with guard reason |
| `/parts`, `/parts/:id` | Table with CODE — Label condition, documents badge (FD-3 tooltip); form with serialized toggle (qty locked to 1), document sub-list, FD-2 helper, synthetic watermark note on release types; AC 21-29D link on Quarantine – suspect |
| `/repairs`, `/repairs/:id` | Table with type/status/vendor/priority/timing filters; form (vendors = repair shops); detail with dates, shop TAT, excl. delay, total TAT with "from removal/sent", costs, quote/BER hints; workflow actions |
| `/logistics`, `/logistics/:id` | Direction/status/customs/timing filters; form with international references, checklist badge (FD-7), DG flag; transition actions; delete |
| `/suppliers`, `/suppliers/:id` | Tabs Records (CRUD, approval tooltip, certifications label, delete guard) and Performance (`SupplierPerformancePanel`) |
| `/alerts` | `useAlerts()` grouped by severity with counts; filters severity/type/record type (URL params); links to records; empty state. Sidebar badge wired in `App.tsx` |
| `/settings` | Theme radios, Reset demo data (confirm), Export JSON (`aerotrack-export-YYYY-MM-DD.json`), About with honest local-storage wording |

URL filters (dashboard drill-downs): `?filter=overdue` (procurement, logistics), `?filter=delayed|open` (repairs), `?filter=upcoming` (logistics), or any filter id (`?status=SHIPPED`). Implemented via `DataTable.initialFilters` + `pages/shared/urlFilters.ts`.

## Code map
`web/src/pages/*Page.tsx`; shared pieces in `web/src/pages/shared/` (`form.tsx` Field/FormModal, `formState.ts` useForm/applyError, `WorkflowActions.tsx`, `DeleteFlow.tsx`, `detail.tsx`, `format.ts` tones/labels helpers, `urlFilters.ts`); styles `web/src/styles/modules.css`; tests `web/src/pages/ModulePages.test.tsx` (deterministic store via `renderWithStore`, today = 2026-11-30). Store notice shown in `AppShell`; `components/safeUrl.ts` now re-exports `domain/safeHref`. StoreProvider is not mounted in `main.tsx` (not required).

## Decisions
- Detail views are routed pages (not drawers) so alert links work and action dialogs do not nest.
- Edits send only unlocked fields (`editableFields`); server validators remain the source of field errors.
- Form modals show an inline "Discard unsaved changes?" step instead of a nested dialog.

## Known gaps
- No pagination/filter state in URL beyond initial values; no <600px card view for tables (horizontal scroll only).
- Not checked in a real browser or with an automated contrast/axe run.
- No component tests for every workflow event (one per module); AL-10 not implemented (data layer).
- Spare-part to RO link select lists serialized parts only.
