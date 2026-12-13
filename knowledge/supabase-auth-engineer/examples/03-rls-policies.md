# Worked example 3 (Sienna): roles table and RLS policies (design, not executed)

Not executable in this sandbox (no Postgres). To be applied and tested in Phase 4 with the Supabase SQL editor or CLI.
Pattern from https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac (2026-12-12).

```sql
create type public.app_role as enum ('viewer', 'super_admin');
create table public.user_roles (
  user_id uuid primary key references auth.users on delete cascade,
  role public.app_role not null default 'viewer'
);
alter table public.user_roles enable row level security;
-- Users may read their own role; there is deliberately NO insert/update/delete policy for authenticated users.
create policy "read own role" on public.user_roles for select to authenticated using ((select auth.uid()) = user_id);

create table public.audit_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid not null, action text not null, proposal_id text, detail jsonb not null default '{}'
);
alter table public.audit_events enable row level security;
-- super_admin may read; inserts happen only from Netlify Functions with the secret key (bypasses RLS). No update/delete.
create policy "admins read audit" on public.audit_events for select to authenticated
  using (exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'super_admin'));
```
Owner bootstrap (D-9), run once by the owner in the dashboard, never committed with a real email:
`update public.user_roles set role = 'super_admin' where user_id = '<owner-user-uuid>';`

Tests to write: viewer `update user_roles set role='super_admin'` → 0 rows / denied; viewer `select * from audit_events` → 0 rows.
