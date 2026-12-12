# Worked example 2 (Tomasz): Supabase tables in scope (D-3)
| Table | Key columns | RLS |
|---|---|---|
| `profiles` | `id uuid` (= auth.users.id), `display_name`, `created_at` | read/update own row (display name only) |
| `user_roles` | `user_id`, `role app_role default 'viewer'` | read own; no write policy |
| `agent_proposals` | `id text`, `agent_id`, `status`, `edits jsonb`, `base_sha`, `pr_number`, `created_by`, `approved_by`, timestamps (UTC) | super_admin read/write via functions only |
| `audit_events` | identity id, `at`, `actor`, `action`, `proposal_id`, `detail jsonb` | super_admin read; insert by functions; no update/delete |
SQL draft: `knowledge/supabase-auth-engineer/examples/03-rls-policies.md`.
