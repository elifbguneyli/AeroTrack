---
name: api-design-conventions
description: "AeroTrack API conventions: resource naming, OpenAPI contract-first, state transitions as action endpoints, validation, error format, pagination, filtering, auth and RBAC. Use when designing, implementing or consuming the API."
---
# API design conventions

- Contract-first: `docs/architecture/openapi.yaml` is the source of truth; code and clients follow it.
- Resources plural kebab-case: `/api/v1/repair-orders/{id}`.
- State changes are explicit actions: `POST /api/v1/repair-orders/{id}/actions/approve-quote` with body + reason;
  never PATCH a `status` field directly.
- Validation at the boundary; return 422 with field errors.
- Error format (RFC 9457 problem+json style): `{type, title, status, detail, errors[{field, message}], traceId}`.
- 409 for invalid state transition or version conflict (optimistic locking via `version`/ETag).
- Pagination `?page=&pageSize=` (max 100) or cursor; filtering `?status=&supplierId=`; sorting `?sort=-createdAt`.
- Timestamps ISO 8601 UTC; money as string decimals + currency.
- AuthN on every endpoint except health; RBAC enforced server-side per role matrix (docs/10 §2).
- Responses never include secrets; uploads validated (type, size) and stored outside web root.
