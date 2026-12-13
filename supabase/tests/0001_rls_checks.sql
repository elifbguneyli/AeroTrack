-- AeroTrack — RLS checks for migration 0001. Written, not executed by the team (no live database in the sandbox).
-- The owner runs it once in the Supabase SQL editor after 0001. One transaction, ends in ROLLBACK: leaves no data.
-- Expected: only 'PASS ...' notices. Any exception = stop and report the message (not your data).
-- Synthetic users only (example.com).

begin;

-- Two synthetic users; the on_auth_user_created trigger must give both the viewer role and a profile.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-4000-8000-00000000a001', 'viewer-a@example.com', 'authenticated', 'authenticated'),
       ('00000000-0000-4000-8000-00000000b002', 'viewer-b@example.com', 'authenticated', 'authenticated');

do $$
begin
  if (select count(*) from public.user_roles
      where user_id in ('00000000-0000-4000-8000-00000000a001', '00000000-0000-4000-8000-00000000b002')
        and role = 'viewer') <> 2 then
    raise exception 'FAIL new users are not viewer';
  end if;
  raise notice 'PASS new users default to viewer';
end $$;

-- Impersonate viewer A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000a001","role":"authenticated"}', true);

do $$
declare n int;
begin
  -- Reads only own role and profile.
  select count(*) into n from public.user_roles;
  if n <> 1 then raise exception 'FAIL viewer sees % role rows (expected 1)', n; end if;
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL viewer sees % profile rows (expected 1)', n; end if;
  raise notice 'PASS viewer reads only own role and profile';

  -- Self-escalation by update.
  begin
    update public.user_roles set role = 'super_admin' where user_id = '00000000-0000-4000-8000-00000000a001';
    raise exception 'FAIL viewer could update user_roles';
  exception when insufficient_privilege then raise notice 'PASS viewer cannot update own role';
  end;

  -- Self-escalation by insert.
  begin
    insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-00000000b002', 'super_admin');
    raise exception 'FAIL viewer could insert into user_roles';
  exception when insufficient_privilege then raise notice 'PASS viewer cannot insert roles';
  end;

  -- A viewer cannot update their own profile row (no client write grants).
  begin
    update public.profiles set display_name = 'Synthetic' where id = '00000000-0000-4000-8000-00000000a001';
    raise exception 'FAIL viewer could update own profile';
  exception when insufficient_privilege then raise notice 'PASS viewer cannot update own profile';
  end;

  -- Audit and settings are invisible and unwritable for clients.
  begin
    select count(*) into n from public.audit_events;
    raise exception 'FAIL viewer could select audit_events (% rows)', n;
  exception when insufficient_privilege then raise notice 'PASS viewer cannot read audit_events';
  end;
  begin
    insert into public.audit_events (action) values ('forged');
    raise exception 'FAIL viewer could insert audit_events';
  exception when insufficient_privilege then raise notice 'PASS viewer cannot write audit_events';
  end;
  begin
    update public.app_settings set value = 'true'::jsonb where key = 'agent_pipeline_enabled';
    raise exception 'FAIL viewer could change app_settings';
  exception when insufficient_privilege then raise notice 'PASS viewer cannot change the kill switch';
  end;
end $$;

-- Anonymous callers see no roles and no profiles.
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare n int;
begin
  begin
    select count(*) into n from public.user_roles;
  exception when insufficient_privilege then n := 0;
  end;
  if n <> 0 then raise exception 'FAIL anon sees % role rows', n; end if;
  begin
    select count(*) into n from public.profiles;
  exception when insufficient_privilege then n := 0;
  end;
  if n <> 0 then raise exception 'FAIL anon sees % profile rows', n; end if;
  raise notice 'PASS anon reads 0 roles and 0 profiles';
end $$;

-- Back to the owner role for the append-only and RLS-enabled checks.
reset role;

do $$
declare n int;
begin
  insert into public.audit_events (action, outcome, detail) values ('rls_test', 'test', '{"note":"synthetic"}');
  begin
    update public.audit_events set outcome = 'tampered' where action = 'rls_test';
    raise exception 'FAIL audit_events row was updated';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'PASS audit_events update blocked (%)', sqlerrm;
  end;
  begin
    delete from public.audit_events where action = 'rls_test';
    raise exception 'FAIL audit_events row was deleted';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'PASS audit_events delete blocked (%)', sqlerrm;
  end;

  select count(*) into n from pg_tables
   where schemaname = 'public' and tablename in ('profiles', 'user_roles', 'audit_events', 'app_settings')
     and rowsecurity;
  if n <> 4 then raise exception 'FAIL RLS enabled on % of 4 tables', n; end if;
  raise notice 'PASS RLS enabled on all four tables';
end $$;

rollback;
