-- AeroTrack Assignment 2 — migration 0001: profiles, roles, append-only audit, kill switch.
-- Educational prototype, synthetic data only. Contains no secrets, emails or project references.
-- Design: docs/decisions/ADR-0008-auth-roles-mfa-and-previews.md (e) and (b), simplified for the reduced MVP scope
-- (see the ADR status line). Forward-only. Run once in the Supabase SQL editor
-- (docs/devops/owner-setup-supabase-google.md, "Quick checklist").
--
-- Deny by default: RLS is on for every table. Clients (anon, authenticated) may only SELECT their own profile and
-- their own role. Only service_role (Netlify Functions, secret key) and the owner (SQL editor) write roles and audit.

begin;

-- ---------------------------------------------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------------------------------------------
-- Closed set of roles; no free-text roles.
create type public.app_role as enum ('viewer', 'super_admin');

create table public.user_roles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       public.app_role not null default 'viewer',
  updated_at timestamptz not null default now()
);

-- At most one super_admin (single-owner project; a second admin needs a reviewed migration).
create unique index one_super_admin on public.user_roles (role) where role = 'super_admin';

alter table public.user_roles enable row level security;

-- A signed-in user reads only their own role. There is deliberately NO insert/update/delete policy (no self-escalation, D-10).
create policy "read own role" on public.user_roles
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Clients never write roles, even if a policy were added by mistake.
revoke insert, update, delete, truncate on public.user_roles from anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Profiles (no email, no role column: no PII copy and one source of truth for roles)
-- ---------------------------------------------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 60),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- A signed-in user reads only their own profile. Writes: none from clients in the MVP.
create policy "read own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

revoke insert, update, delete, truncate on public.profiles from anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Audit events (append-only)
-- ---------------------------------------------------------------------------------------------------------------
-- actor and proposal_id have no foreign key: deleting a user never deletes history.
create table public.audit_events (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  action      text not null check (char_length(action) <= 64),
  outcome     text check (outcome is null or char_length(outcome) <= 64),
  proposal_id uuid,
  detail      jsonb not null default '{}'::jsonb check (pg_column_size(detail) <= 8192)
);

create index audit_events_actor_at on public.audit_events (actor, at);

-- RLS on and NO policies: clients can neither read nor write. Functions insert with the secret key; the owner reads
-- in the dashboard.
alter table public.audit_events enable row level security;

revoke all on public.audit_events from anon, authenticated;
-- service_role gets insert only (granted at the end; the triggers below are authoritative).
revoke update, delete, truncate on public.audit_events from service_role;

create function public.audit_events_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_events is append-only';
end;
$$;

-- Row triggers do not fire on TRUNCATE, so a statement trigger covers it.
create trigger audit_no_update
  before update or delete on public.audit_events
  for each row execute function public.audit_events_append_only();

create trigger audit_no_truncate
  before truncate on public.audit_events
  for each statement execute function public.audit_events_append_only();

-- ---------------------------------------------------------------------------------------------------------------
-- App settings (kill switch)
-- ---------------------------------------------------------------------------------------------------------------
-- The agent pipeline is enabled ONLY when value = 'true'::jsonb (the JSON boolean). The string "true", 1, null, a
-- missing row or a read error all mean disabled (ADR-0009 D5).
create table public.app_settings (
  key        text primary key check (char_length(key) <= 64),
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;
-- No policies: functions read with the secret key; only the owner changes values in the SQL editor.
revoke all on public.app_settings from anon, authenticated;
revoke insert, update, delete, truncate on public.app_settings from service_role;

insert into public.app_settings (key, value) values ('agent_pipeline_enabled', 'false'::jsonb);

-- ---------------------------------------------------------------------------------------------------------------
-- New users become viewer (D-10), without any client write path
-- ---------------------------------------------------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_roles (user_id) values (new.id);  -- default 'viewer'
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------------------------------------------
-- Role changes are audited (including the owner's bootstrap). Normal viewer sign-ups are not (noise, A2-S-19).
-- ---------------------------------------------------------------------------------------------------------------
create function public.log_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.audit_events (actor, action, outcome, detail)
    values (auth.uid(), 'role_changed', 'ok',
            jsonb_build_object('user_id', old.user_id, 'old_role', old.role, 'new_role', null));
    return old;
  end if;
  if tg_op = 'UPDATE' and new.role is not distinct from old.role then
    return new;
  end if;
  insert into public.audit_events (actor, action, outcome, detail)
  values (auth.uid(), 'role_changed', 'ok',
          jsonb_build_object('user_id', new.user_id,
                             'old_role', case when tg_op = 'UPDATE' then old.role::text end,
                             'new_role', new.role));
  return new;
end;
$$;

revoke execute on function public.log_role_change() from public, anon, authenticated;

create trigger user_roles_audit_update
  after update of role or delete on public.user_roles
  for each row execute function public.log_role_change();

create trigger user_roles_audit_insert
  after insert on public.user_roles
  for each row when (new.role <> 'viewer') execute function public.log_role_change();

-- ---------------------------------------------------------------------------------------------------------------
-- Explicit table privileges. Projects created with "Grant API access to new tables automatically" OFF give the API
-- roles no table privileges, so grant only what is needed. RLS policies above still limit every row.
-- ---------------------------------------------------------------------------------------------------------------
grant select on public.user_roles, public.profiles to authenticated;  -- own row only (RLS policies)
grant select on public.user_roles to service_role;                     -- functions read the caller's role
grant select on public.app_settings to service_role;                   -- functions read the kill switch
grant insert on public.audit_events to service_role;                   -- functions append audit rows

commit;

-- ---------------------------------------------------------------------------------------------------------------
-- OWNER BOOTSTRAP (D-9) — run ONCE, separately, after you signed up and confirmed your email.
-- Copy your User UID from Authentication -> Users and paste it IN THE SQL EDITOR ONLY. Never commit a real UID or email.
-- ---------------------------------------------------------------------------------------------------------------
-- update public.user_roles set role = 'super_admin', updated_at = now() where user_id = '<owner-uid>';
--
-- Verify (expect exactly one super_admin and one role_changed audit row):
-- select role, count(*) from public.user_roles group by role;
-- select action, detail->>'old_role' as old_role, detail->>'new_role' as new_role, at
--   from public.audit_events where action = 'role_changed' order by at desc limit 5;
