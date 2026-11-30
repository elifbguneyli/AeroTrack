---
name: dashboard-dataviz
description: "AeroTrack dashboard and chart guidance: exception-first dashboards, KPI tiles, chart selection, colour use, definitions and drill-down. Use when designing or building dashboards, KPI pages or charts."
---
# Dashboard & data visualisation

- Exception-first: open AOGs, overdue ROs, quotes awaiting approval, cores due, late POs, quarantines on top.
- KPI tile = value + unit + period + trend vs previous period + target (if configured) + definition tooltip.
- Chart choice: trend over time → line; comparison across suppliers → horizontal bar (sorted); composition of
  TAT → stacked bar (internal, logistics, shop, customer delay); aging → bucketed bar (0–15, 16–30, 31–60, 60+ d);
  distribution → histogram/box plot. Avoid pies with > 4 slices and 3-D.
- Colour: one accent for focus, greys for context, red only for alert states; colour-blind-safe palette; label
  values directly.
- Every chart drills down to the underlying records; show data freshness timestamp.
- Numbers reconcile with docs/11 worked values in tests.
