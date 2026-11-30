---
name: data-modeling-conventions
description: "AeroTrack data conventions: naming, keys, UTC timestamps, money and currency, enums, soft delete, audit log, document links, migrations and KPI-ready history. Use when designing schemas, writing migrations, queries or seed data."
---
# Data modeling conventions

- Tables plural snake_case (`inventory_units`); columns snake_case; PK `id` (UUID); FKs `<entity>_id`.
- Business numbers separate from PK (`number` like `RO-26-0127`), unique per organization.
- All timestamps `timestamptz` UTC, `<event>_at`; `created_at`, `updated_at`, `created_by`, `updated_by` everywhere.
- Money: `numeric(14,2)` + ISO 4217 `currency`; conversions store `fx_rate` and `fx_rate_at`.
- Enums: database check constraints or lookup tables; values UPPER_SNAKE.
- Soft delete: `deleted_at`, `deleted_by`; no hard deletes (BR-10).
- Audit: append-only `audit_log(entity, entity_id, action, actor_id, at, diff jsonb)`.
- Unit history: append-only `unit_events`.
- Documents: `documents` + polymorphic `document_links(document_id, entity, entity_id)`.
- Multi-tenancy ready: `organization_id` on business tables.
- Settings: `settings(organization_id, key, value jsonb)` for thresholds, BER %, weights.
- Every KPI in docs/07 must be computable from stored timestamps; document the mapping.
- Migrations are forward-only, reviewed, and include seed updates when enums change.
