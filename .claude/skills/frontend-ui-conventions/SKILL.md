---
name: frontend-ui-conventions
description: "AeroTrack UI conventions: layout, components, status chips and neutral wording, disclaimer banner, forms, tables, AOG fast path, accessibility (WCAG 2.1 AA) and responsive behaviour. Use when designing or implementing any screen."
---
# Frontend & UI conventions

- Persistent top banner (exact, FD-1): "Educational prototype — synthetic data only — not a certified aviation
  maintenance or airworthiness system. Not for operational use."
- Layout: left nav by domain (Dashboard, AOG, Requirements, RFQs, Orders, Repairs, Inventory, Shipments,
  Suppliers, Documents, KPIs, Admin); global search for P/N, S/N, order no., AWB.
- Status chips: one colour family per meaning — neutral (draft), info (in progress), warning (waiting/overdue),
  danger (AOG/quarantine/blocked), success (closed/complete). Never rely on colour alone; include text.
- Allowed document wording: Documents complete / Documents missing / Data mismatch.
- Every list: filters, sort, pagination, empty state with next action, loading skeleton, error with retry.
- Forms: inline validation, required markers, server errors mapped to fields, confirm on destructive actions.
- AOG fast path: one screen to raise, RFQ, compare and convert; timers visible.
- Dates shown in user time zone with UTC tooltip; money with currency code.
- Accessibility: keyboard reachable, focus visible, labels, contrast ≥ 4.5:1, ARIA only when needed.
- Business rules and permissions are enforced by the server; UI only reflects them.
