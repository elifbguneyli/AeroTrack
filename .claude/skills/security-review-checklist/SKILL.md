---
name: security-review-checklist
description: "AeroTrack application security checklist: threat modelling (STRIDE), authentication, RBAC and segregation of duties, input validation, file uploads, secrets, dependencies, audit integrity, logging and data protection. Use when designing, reviewing or shipping code and infrastructure."
---
# Security review checklist

## Threat model (STRIDE) for: auth, orders/approvals, document upload/download, audit log, KPIs, admin settings.

## Checklist
- [ ] AuthN on all non-public endpoints; secure session/token handling; password hashing (argon2/bcrypt) or OIDC.
- [ ] RBAC enforced server-side; requester ≠ approver above threshold (BR-01); only Quality releases suspect units (BR-09).
- [ ] Object-level authorization (no IDOR) and organization scoping.
- [ ] Input validation & output encoding; parameterised queries; no SSRF from URLs in inputs.
- [ ] File uploads: type/size allow-list, content sniffing, stored outside web root, random names, no execution.
- [ ] Audit log append-only; cannot be edited via API; includes actor, time, diff.
- [ ] Secrets only via environment/secret store; `.env.example` with dummy values; secret scanning in CI.
- [ ] Dependencies pinned; vulnerability scan in CI; licences acceptable.
- [ ] Security headers, CSRF protection where cookies are used, rate limiting on auth.
- [ ] Logs contain no secrets or personal data beyond need.
- [ ] Data is synthetic; no real personal data in seeds.

## Report format
| ID | Severity | Location | Scenario | Recommendation | Status |
Critical/High block release until fixed and re-verified.
