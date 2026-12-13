# ADR-0002: Persistence — localStorage repository in v1, Supabase deferred to v2

Status: Proposed — **Auth part superseded by [ADR-0008](ADR-0008-auth-roles-mfa-and-previews.md)** (2026-12-13); the localStorage decision for business data remains in force
Date: 2026-11-30   Deciders: Viktor (Software Architect); constraint from Maya (Orchestrator); Zara to review (T8)

## Context
Create/edit/delete must persist across refresh; the app must deploy to Netlify with **no API keys or confidential
information**; the user asked to evaluate Supabase but prioritise a reliable MVP. docs/10 lists NFR-04 (immutable
audit, soft delete), NFR-05 (auth + server-side RBAC) and BR-10 (no hard deletes).

## Options considered
1. **localStorage behind a typed repository interface** (single versioned key, seeded with synthetic data).
2. **Supabase** (Postgres, Auth, Row Level Security) via `@supabase/supabase-js` 2.120.0.
3. **IndexedDB** (directly or via a wrapper) — larger quota, async API, more complexity and an extra dependency.

| Criterion | 1 localStorage | 2 Supabase | 3 IndexedDB |
|---|---|---|---|
| Reliability for demo | High (no network) | Depends on provisioned project; free tier pauses when idle `[REPORTED]` | High |
| Deployability | Zero config | Project, migrations, RLS, env vars | Zero config |
| Key/secret exposure | None | Anon key public; safe only with correct RLS on every table; unauthenticated demo is writable by anyone | None |
| Offline | Yes | No | Yes |
| Multi-user | No | Yes | No |
| Capacity | ~5 MB/origin | Large | Large |
| Effort | Low | High | Medium |

## Decision
Option 1 for v1. Key `aerotrack:db` holds `{schemaVersion, seededAt, data, settings}`; theme in `aerotrack:theme`.
Pages access data only through `DataStore`/`Repository<T>` and the hooks `useStore`, `useCollection`, `useEntity`
(signatures in docs/software-architecture.md §5). **Reads are synchronous from an in-memory snapshot; mutations
return Promises** so a v2 Supabase adapter keeps the same call sites. Supabase is the preferred v2 adapter;
`@supabase/supabase-js` is not installed in v1.

## Rationale
- Only option that satisfies "no secrets" and "reliable MVP" simultaneously with near-zero operational risk.
- The repository seam isolates the storage choice; IndexedDB's capacity is not needed at seed size (< 500 KB).
- Async mutation signatures now cost little (an `await`) and avoid a cross-cutting refactor in v2.

## Consequences
- Positive: works offline, instant, deterministic tests (jsdom localStorage), trivial deploy.
- Negative: data is per browser and not shared; audit log/soft delete are advisory (user can edit storage); no
  authentication, so BR-01 segregation of duties is not enforceable in v1; NFR-10 scale (10k units) not reachable.
- Required safeguards: versioned envelope with forward-only migrations; parse/shape failures back up the raw value
  to `aerotrack:db:backup` and reseed with a user notice; quota errors reject the mutation without losing state;
  `storage` event keeps tabs in sync; optimistic `version` check rejects stale edits.
- Follow-up (v2): Supabase project, Auth, RLS policies per role matrix (docs/10 §2), append-only audit table,
  threat model by Zara, `.env.example` with dummy values, secret scanning in CI. Supersede this ADR then.

## Compliance/security notes
Seed data synthetic only (`SYN-` P/Ns, fictional suppliers, `example.com`). Stored data is treated as untrusted
on load. Document records are metadata only, labelled "SYNTHETIC — NOT A REAL CERTIFICATE"; no files are stored.
