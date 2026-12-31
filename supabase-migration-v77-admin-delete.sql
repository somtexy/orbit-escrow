-- OrbitEscrow v77 owner Admin delete + sync fix (2026-12-31).
-- Root cause of "Admin action failed: Sync is temporarily
-- unavailable" on Suspend: admin PATCH sent columns a legacy schema
-- may not have (profiles.status, workspaces.suspended) through raw
-- REST, and the schema error was masked as temporarily unavailable.
-- App fix: Admin writes use restWrite (strip unknown column, retry)
-- and profiles no longer sends status. This migration also adds
-- the columns so Suspend/Delete/Archive work on every schema age.
-- Idempotent, guarded. Safe to re-run.

alter table public.profiles add column if not exists suspended boolean not null default false;
alter table public.profiles add column if not exists status text;
alter table public.workspaces add column if not exists suspended boolean not null default false;
alter table public.workspaces add column if not exists status text;
alter table public.workspaces add column if not exists archived boolean not null default false;
alter table public.workspaces add column if not exists deleted_at timestamptz;

create table if not exists public.admin_audit_log(
  id text primary key default gen_random_uuid()::text,
  actor_wallet text, action text, target_type text, target_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now());
alter table public.admin_audit_log add column if not exists actor_wallet text;
alter table public.admin_audit_log add column if not exists action text;
alter table public.admin_audit_log add column if not exists target_type text;
alter table public.admin_audit_log add column if not exists target_id text;
alter table public.admin_audit_log add column if not exists detail jsonb not null default '{}'::jsonb;
alter table public.admin_audit_log add column if not exists created_at timestamptz not null default now();

-- Connect-only hackathon model (v56): anon policies, owner UI gate.
-- Restore signed admin auth + member-only RLS before mainnet.
-- Locked-funds delete block is a MAINNET rule; on testnet the owner
-- may delete any space after the in-app warning (test funds only).
do $$
declare t text;
begin
  foreach t in array array['profiles','workspaces','workspace_members','invites','tasks','escrows','deliverables','appeals','appeal_messages','chat_messages','escrow_messages','notifications','admin_audit_log']
  loop
    if to_regclass('public.'||t) is not null then
      execute format('alter table public.%I enable row level security',t);
      execute format('grant select,insert,update,delete on public.%I to anon,authenticated',t);
      execute format('drop policy if exists %I on public.%I','v56_connect_only_anon_'||t,t);
      execute format('create policy %I on public.%I for all to anon,authenticated using (true) with check (true)','v56_connect_only_anon_'||t,t);
    end if;
  end loop;
end $$;

create index if not exists idx_v77_tasks_workspace on public.tasks(workspace_id);
create index if not exists idx_v77_members_workspace on public.workspace_members(workspace_id);
create index if not exists idx_v77_invites_workspace on public.invites(workspace_id);
notify pgrst, 'reload schema';
