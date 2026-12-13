-- AeroTrack Assignment 2 — migration 0002: agent change proposals (WP-4, ADR-0012 §6-§7).
-- Educational prototype, synthetic data only. Contains no secrets, emails or project references.
-- Forward-only. Run once in the Supabase SQL editor after 0001.
--
-- Deny by default: RLS is on and there are NO policies and NO client grants. Only the Netlify Functions (secret key,
-- service_role) read and write this table; every state change is a conditional UPDATE (status guard) in the function.
-- Audit rows go to public.audit_events (0001, append-only).

begin;

create table public.agent_proposals (
  id           uuid primary key,
  status       text not null default 'PENDING'
               check (status in ('PENDING','APPROVED','COMMITTING','PR_OPEN','MERGING','MERGED','REJECTED','STALE','FAILED')),
  base_sha     text not null check (base_sha ~ '^[0-9a-f]{40}$'),
  -- { summary, rationale, risk, edits:[{path,search,replace}], results:[{path,cls,sha256,baseText,text}] }; Class A / A+ only.
  proposal     jsonb not null check (pg_column_size(proposal) <= 1048576),
  -- sha256 of contentHashInput() (web/shared/agentPolicy.mjs): binds id, base SHA, edits and result hashes.
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  created_by   uuid not null,   -- no foreign key: deleting a user never deletes history
  approved_by  uuid,
  approved_at  timestamptz,
  pr_number    integer check (pr_number is null or pr_number > 0),
  head_sha     text check (head_sha is null or head_sha ~ '^[0-9a-f]{40}$'),
  merge_sha    text check (merge_sha is null or merge_sha ~ '^[0-9a-f]{40}$'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index agent_proposals_created_at on public.agent_proposals (created_at desc);

alter table public.agent_proposals enable row level security;

revoke all on public.agent_proposals from anon, authenticated;
-- service_role keeps select, insert and update; no hard deletes (BR-10 spirit: proposals are history).
revoke delete, truncate on public.agent_proposals from service_role;
-- Explicit grant (projects with automatic API grants OFF): functions create, read and update proposals.
grant select, insert, update on public.agent_proposals to service_role;

commit;
