# Tomasz — agent memory

- 2026-11-30 T4b: docs/data-model.md is now "as-built"; implementation (web/src/domain, web/src/data, web/src/lib/kpi.ts) wins over the doc unless it violates a review MUST — report violations, never edit code.
- Statuses/transitions owned by BA doc (ADR-0004 D1); field shapes + collection names owned by data model (D9). Storage key `aerotrack:db` (+ `:backup`), SCHEMA_VERSION 1, MIGRATIONS empty.
- Get real seed counts by running generateSeed via a temporary vitest file (delete it afterwards); counts at 2026-11-30: 11/29/32/21/16, activity 175, alerts 25.
- Mermaid erDiagram attribute blocks need one attribute per line (semicolons are invalid); when line budget is tight, keep relationships only and point to the §2 field tables.
- Orchestrator overrode review MUSTs F2, F13, F6 (OTD at submit), R2 without an ADR — flagged for ADR-0005.
- Doc length cap 380 lines: compress by merging related table rows, not by dropping facts.
- 2026-12-13 WP2.0: schema v2 spec = docs/data-model.md §11. PO FX commitment point = `submit` (DRAFT→SUBMITTED; first SPEND_STATUS, no approval state in v1); RO quotedFx at approve_quote, finalFx at complete (finalCost>0). No in-place re-snapshot (cancel + new PO). FxSnapshot unknown nested keys invalidate the record; rate age is a transition guard, never a load check. Holiday warnings derived, not stored. `settings {homeCountry}` = new DbState top-level object.
