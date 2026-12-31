-- OrbitEscrow v44 — Supabase schema (fresh install; live project: run supabase-migration-v44.sql) (backend build, 2026-12-30)
-- Profiles/wallet identity, workspaces, members, tasks, escrows,
-- deliverables (typed), workspace chat + realtime, appeals,
-- notifications, transactions, storage bucket for deliverable files.
-- IMPORTANT: delete the old query in SQL Editor first, then paste this
-- ENTIRE file and Run. Do not edit lines while pasting on phone — a stray
-- semicolon after "invitee_username text," caused the 42601 error.
-- Safe to re-run: tables use IF NOT EXISTS, policies are dropped first.
--
-- Identity model: wallet signature login. The frontend asks the wallet to
-- sign a nonce message; a Supabase Edge Function (see BACKEND-SETUP.md)
-- verifies the Stellar signature server-side and issues a Supabase session.
-- NEVER put the service_role key in the frontend — only URL + anon key.

create extension if not exists pgcrypto;

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  username text unique not null check (username ~ '^[a-z0-9_]{3,24}$'),
  wallet_address text unique not null check (wallet_address ~ '^G[A-Z2-7]{55}$'),
  display_name text,
  avatar_url text,
  bio text,
  reputation_avg numeric(3,2) not null default 0,
  reputation_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- login nonces for wallet signature auth (short-lived, single use)
create table if not exists public.login_nonces (
  wallet_address text primary key,
  nonce text not null,
  expires_at timestamptz not null default now() + interval '5 minutes',
  created_at timestamptz not null default now()
);

-- ---------- workspaces ----------
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  client_id text unique,               -- frontend local id, for sync upsert
  name text not null,
  description text default '',
  owner_wallet text not null references public.profiles(wallet_address),
  archived boolean not null default false,
  close_proposal jsonb,
  cs_close_decision jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  wallet_address text not null,
  username text,
  display_name text,
  role text not null default 'freelancer' check (role in ('owner','freelancer','viewer','support')),
  status text not null default 'invited' check (status in ('invited','active','removed')),
  invited_by text,
  created_at timestamptz not null default now(),
  unique (workspace_id, wallet_address)
);

-- ---------- tasks & escrows ----------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  client_id text unique,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  description text default '',
  terms text default '',
  payer_wallet text not null,
  freelancer_wallet text not null,
  freelancer_name text,
  amount_xlm numeric(20,7) not null check (amount_xlm > 0),
  fee_xlm numeric(20,7) default 0,
  fee_percent numeric(5,2) default 1,
  deadline_unix bigint not null,
  status text not null default 'draft'
    check (status in ('draft','locked','reclaimable','claimed','reclaimed','refunded')),
  disputed boolean not null default false,
  refund_requested boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.escrows (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  balance_id text unique,              -- Stellar claimable balance ID (source of truth on-chain)
  lock_tx text,
  settle_tx text,
  fee_tx text,
  network text not null default 'testnet' check (network in ('testnet','mainnet')),
  created_at timestamptz not null default now()
);

-- ---------- invites ----------
-- v37: wallet-address invites ONLY. No invite link/token is generated
-- or sent. Creator enters invitee_wallet (address they registered
-- with); invitee gets a notification and Agrees or Cancels.
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  client_id text unique,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  workspace_name text,
  task_id uuid references public.tasks(id) on delete set null,
  invitee_wallet text not null,
  invitee_name text,
  role text not null default 'freelancer',
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','cancelled')),
  invited_by text not null,
  invited_by_name text,
  responded_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- appeals / CS chat ----------
create table if not exists public.appeals (
  id uuid primary key default gen_random_uuid(),
  client_id text unique,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  category text not null,
  description text not null,
  desired_outcome text,
  status text not null default 'open' check (status in ('open','reviewing','waiting','resolved')),
  opened_by text not null,
  resolution_action text,
  resolution_note text,
  resolved_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.appeal_messages (
  id uuid primary key default gen_random_uuid(),
  appeal_id uuid not null references public.appeals(id) on delete cascade,
  sender_wallet text,
  sender_role text not null default 'party' check (sender_role in ('party','support','system')),
  body text not null,
  created_at timestamptz not null default now()
);

-- ---------- settlement proposals ----------
create table if not exists public.settlement_proposals (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  proposed_by text not null,
  freelancer_percent numeric(5,2) not null check (freelancer_percent between 0 and 100),
  note text default '',
  status text not null default 'proposed'
    check (status in ('proposed','countered','accepted','rejected','executed')),
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- deliverables / evidence ----------
create table if not exists public.deliverables (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  submitted_by text not null,
  label text not null,
  url text not null check (url ~ '^https?://'),
  note text default '',
  created_at timestamptz not null default now()
);

-- ---------- ratings / reputation ----------
create table if not exists public.ratings (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  rater_wallet text not null,
  rated_wallet text not null,
  stars int not null check (stars between 1 and 5),
  review text default '',
  created_at timestamptz not null default now(),
  unique (task_id, rater_wallet),
  check (rater_wallet <> rated_wallet)
);

-- ---------- notifications & activity ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  wallet_address text not null,
  kind text not null,
  title text not null,
  body text default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  actor_wallet text,
  kind text not null,
  label text not null,
  detail text default '',
  tx_hash text,
  created_at timestamptz not null default now()
);

create index if not exists idx_members_wallet on public.workspace_members(wallet_address);
create index if not exists idx_tasks_workspace on public.tasks(workspace_id);
create index if not exists idx_invites_wallet_status on public.invites(invitee_wallet, status);
create index if not exists idx_notifications_wallet on public.notifications(wallet_address, read_at);
create index if not exists idx_appeal_messages_appeal on public.appeal_messages(appeal_id, created_at);

-- reputation rollup
create or replace function public.refresh_reputation() returns trigger as $$
begin
  update public.profiles set
    reputation_avg = coalesce((select round(avg(stars)::numeric,2) from public.ratings where rated_wallet = new.rated_wallet),0),
    reputation_count = (select count(*) from public.ratings where rated_wallet = new.rated_wallet),
    updated_at = now()
  where wallet_address = new.rated_wallet;
  return new;
end $$ language plpgsql security definer;
drop trigger if exists trg_ratings_reputation on public.ratings;
create trigger trg_ratings_reputation after insert or update on public.ratings
  for each row execute function public.refresh_reputation();

-- ---------- Row Level Security ----------
-- Model: public read for profiles + proof data (escrow tx hashes are public
-- on-chain anyway). Writes require an authenticated session whose profile
-- wallet matches. The verify-wallet Edge Function links auth.users to the
-- profile (auth_user_id) after checking the Stellar signature.
-- Tighten per-table before mainnet; these starter policies are safe defaults:
-- anon can read profiles/escrows, everything else needs auth + membership.
alter table public.profiles enable row level security;
alter table public.login_nonces enable row level security;      -- service role only
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.tasks enable row level security;
alter table public.escrows enable row level security;
alter table public.invites enable row level security;
alter table public.appeals enable row level security;
alter table public.appeal_messages enable row level security;
alter table public.settlement_proposals enable row level security;
alter table public.deliverables enable row level security;
alter table public.ratings enable row level security;
alter table public.notifications enable row level security;
alter table public.activity enable row level security;

create or replace function public.my_wallet() returns text as $$
  select wallet_address from public.profiles where auth_user_id = auth.uid()
$$ language sql stable security definer;

create or replace function public.is_member(ws uuid) returns boolean as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = ws and wallet_address = public.my_wallet() and status = 'active')
  or exists (
    select 1 from public.workspaces where id = ws and owner_wallet = public.my_wallet())
$$ language sql stable security definer;

-- profiles: public read (username lookup for invites), owner write
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (true);
drop policy if exists profiles_write on public.profiles;
create policy profiles_write on public.profiles for all to authenticated
  using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());

-- workspaces/members/tasks: members only
drop policy if exists workspaces_member on public.workspaces;
create policy workspaces_member on public.workspaces for all to authenticated
  using (public.is_member(id) or owner_wallet = public.my_wallet())
  with check (owner_wallet = public.my_wallet());
drop policy if exists members_member on public.workspace_members;
create policy members_member on public.workspace_members for all to authenticated
  using (public.is_member(workspace_id) or wallet_address = public.my_wallet())
  with check (public.is_member(workspace_id));
drop policy if exists tasks_member on public.tasks;
create policy tasks_member on public.tasks for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

-- escrows: public read (public proof page), member write via task
drop policy if exists escrows_read on public.escrows;
create policy escrows_read on public.escrows for select using (true);
drop policy if exists escrows_write on public.escrows;
create policy escrows_write on public.escrows for all to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and public.is_member(t.workspace_id)))
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.is_member(t.workspace_id)));

-- invites: creator manages; invitee wallet reads + responds to own invites
drop policy if exists invites_member on public.invites;
create policy invites_member on public.invites for all to authenticated
  using (public.is_member(workspace_id) or invitee_wallet = public.my_wallet()
         or invited_by = public.my_wallet())
  with check (public.is_member(workspace_id) or invitee_wallet = public.my_wallet()
         or invited_by = public.my_wallet());

-- appeals/messages/settlements/deliverables: workspace members + support role
drop policy if exists appeals_member on public.appeals;
create policy appeals_member on public.appeals for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
drop policy if exists appeal_msgs_member on public.appeal_messages;
create policy appeal_msgs_member on public.appeal_messages for all to authenticated
  using (exists (select 1 from public.appeals a where a.id = appeal_id and public.is_member(a.workspace_id)))
  with check (exists (select 1 from public.appeals a where a.id = appeal_id and public.is_member(a.workspace_id)));
drop policy if exists settlements_member on public.settlement_proposals;
create policy settlements_member on public.settlement_proposals for all to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and public.is_member(t.workspace_id)))
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.is_member(t.workspace_id)));
drop policy if exists deliverables_member on public.deliverables;
create policy deliverables_member on public.deliverables for all to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and public.is_member(t.workspace_id)))
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.is_member(t.workspace_id)));

-- ratings: public read, rater writes own
drop policy if exists ratings_read on public.ratings;
create policy ratings_read on public.ratings for select using (true);
drop policy if exists ratings_write on public.ratings;
create policy ratings_write on public.ratings for insert to authenticated
  with check (rater_wallet = public.my_wallet());

-- notifications/activity: own / member read
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for all to authenticated
  using (wallet_address = public.my_wallet()) with check (wallet_address = public.my_wallet());
drop policy if exists activity_member on public.activity;
create policy activity_member on public.activity for all to authenticated
  using (workspace_id is null or public.is_member(workspace_id))
  with check (workspace_id is null or public.is_member(workspace_id));

-- =====================================================================
-- v35 backend completion: budget, typed deliverables, workspace chat,
-- transactions, realtime, storage. Safe to re-run (IF NOT EXISTS).
-- =====================================================================

-- workspace signed budget (locked before creation, claimable balance)
alter table public.workspaces add column if not exists budget_xlm numeric(20,7);
alter table public.workspaces add column if not exists budget_balance_id text;
alter table public.workspaces add column if not exists budget_tx text;
alter table public.workspaces add column if not exists budget_funded boolean not null default false;

-- task completion / deliverable state / template labelling
alter table public.tasks add column if not exists deliverable_status text
  check (deliverable_status in ('none','submitted','revision-requested','accepted'));
alter table public.tasks add column if not exists delivered_at timestamptz;
alter table public.tasks add column if not exists payer_confirmed_at timestamptz;
alter table public.tasks add column if not exists is_example boolean not null default false;
alter table public.tasks add column if not exists template_name text;

-- v76 approval-enforced 2-of-3 escrow accounts (see
-- supabase-migration-v76-escrow-2of3.sql). Legacy rows use balance_id.
alter table public.tasks add column if not exists escrow_account text;
alter table public.tasks add column if not exists escrow_seq text;
alter table public.tasks add column if not exists escrow_create_tx text;
alter table public.tasks add column if not exists escrow_cs text;
alter table public.tasks add column if not exists reclaim_tx_xdr text;
alter table public.tasks add column if not exists release_tx_xdr text;
alter table public.tasks add column if not exists release_tx_expires_at timestamptz;
alter table public.tasks add column if not exists cosign_tx_xdr text;
alter table public.tasks add column if not exists cosign_kind text;
alter table public.tasks add column if not exists cosign_signers jsonb;
alter table public.tasks add column if not exists cosign_meta jsonb;
alter table public.escrows add column if not exists escrow_account text;
alter table public.escrows add column if not exists escrow_seq text;
alter table public.escrows add column if not exists escrow_create_tx text;
alter table public.escrows add column if not exists escrow_cs text;
alter table public.escrows add column if not exists reclaim_tx_xdr text;
alter table public.escrows add column if not exists release_tx_xdr text;
create unique index if not exists tasks_escrow_account_uq_v76
  on public.tasks(escrow_account) where escrow_account is not null and escrow_account<>'';
create unique index if not exists escrows_escrow_account_uq_v76
  on public.escrows(escrow_account) where escrow_account is not null and escrow_account<>'';

-- typed deliverables (v35: all submission options) + storage file
alter table public.deliverables add column if not exists client_id text unique;
alter table public.deliverables add column if not exists type text not null default 'other'
  check (type in ('figma','drive','github','preview','document','image','final-file','other'));
alter table public.deliverables add column if not exists version text;
alter table public.deliverables add column if not exists status text not null default 'submitted'
  check (status in ('submitted','revision-requested','accepted'));
alter table public.deliverables add column if not exists storage_path text;
alter table public.deliverables alter column url drop not null;

-- workspace mini chat (private space chat; appeal chat stays separate)
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  client_id text unique,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  task_title text,
  sender_wallet text,                  -- null for system messages
  sender_name text,
  kind text not null default 'message' check (kind in ('message','system')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists idx_chat_workspace on public.chat_messages(workspace_id, created_at);

create table if not exists public.chat_reads (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  wallet_address text not null,
  last_read_at timestamptz not null default now(),
  primary key (workspace_id, wallet_address)
);

-- on-chain transaction records (lock/claim/reclaim/budget funding)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  client_id text unique,
  workspace_id uuid references public.workspaces(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  wallet_address text,
  kind text not null check (kind in ('budget-funded','budget-reclaimed','lock','claim','reclaim','fee','other')),
  label text not null,
  amount_xlm numeric(20,7),
  tx_hash text not null,
  network text not null default 'testnet' check (network in ('testnet','mainnet')),
  created_at timestamptz not null default now()
);
create index if not exists idx_transactions_workspace on public.transactions(workspace_id, created_at desc);
create index if not exists idx_deliverables_task on public.deliverables(task_id, created_at);

alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;
alter table public.transactions enable row level security;

-- chat: members only read/write; sender must be the signed-in wallet
-- (system messages are inserted by the acting member's session).
drop policy if exists chat_member_read on public.chat_messages;
create policy chat_member_read on public.chat_messages for select to authenticated
  using (public.is_member(workspace_id));
drop policy if exists chat_member_write on public.chat_messages;
create policy chat_member_write on public.chat_messages for insert to authenticated
  with check (public.is_member(workspace_id)
              and (sender_wallet = public.my_wallet() or kind = 'system'));
drop policy if exists chat_reads_own on public.chat_reads;
create policy chat_reads_own on public.chat_reads for all to authenticated
  using (wallet_address = public.my_wallet() and public.is_member(workspace_id))
  with check (wallet_address = public.my_wallet() and public.is_member(workspace_id));

-- transactions: members read their space records; actor writes own
drop policy if exists transactions_member on public.transactions;
create policy transactions_member on public.transactions for select to authenticated
  using (workspace_id is null or public.is_member(workspace_id));
drop policy if exists transactions_write on public.transactions;
create policy transactions_write on public.transactions for insert to authenticated
  with check (wallet_address = public.my_wallet()
              and (workspace_id is null or public.is_member(workspace_id)));

-- realtime: publish chat + deliverables + notifications + appeal msgs
do $$
declare t text;
begin
  foreach t in array array['chat_messages','deliverables','notifications','appeal_messages','tasks']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- storage: private bucket for deliverable files.
-- Path convention: <workspace_id>/<task_id>/<filename>
insert into storage.buckets (id, name, public)
values ('deliverables','deliverables',false)
on conflict (id) do nothing;

create or replace function public.storage_workspace_id(object_name text)
returns uuid as $$
begin
  return (storage.foldername(object_name))[1]::uuid;
exception when others then
  return null;
end $$ language plpgsql stable security definer;

drop policy if exists deliverable_files_read on storage.objects;
create policy deliverable_files_read on storage.objects for select to authenticated
  using (bucket_id = 'deliverables'
         and public.is_member(public.storage_workspace_id(name)));
drop policy if exists deliverable_files_write on storage.objects;
create policy deliverable_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'deliverables'
              and public.is_member(public.storage_workspace_id(name)));
drop policy if exists deliverable_files_update on storage.objects;
create policy deliverable_files_update on storage.objects for update to authenticated
  using (bucket_id = 'deliverables'
         and public.is_member(public.storage_workspace_id(name)));
drop policy if exists deliverable_files_delete on storage.objects;
create policy deliverable_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'deliverables'
         and public.is_member(public.storage_workspace_id(name)));

-- v35 wallet profiles: one profile per connected Stellar address.
-- Connected wallet = identity; Albedo password/signing proves ownership.
-- No extra OrbitEscrow password or KYC.
alter table public.profiles add column if not exists role text
  check (role in ('owner','freelancer','both','support'));
alter table public.profiles add column if not exists last_seen_at timestamptz;
create index if not exists idx_profiles_wallet on public.profiles(wallet_address);

-- =====================================================================
-- v37 wallet-address invites migration (safe re-run on v35/v36 schema)
-- =====================================================================
alter table public.invites add column if not exists client_id text;
alter table public.invites add column if not exists workspace_name text;
alter table public.invites add column if not exists invitee_name text;
alter table public.invites add column if not exists invited_by_name text;
alter table public.invites add column if not exists responded_at timestamptz;
alter table public.invites alter column workspace_id drop not null;
-- old token/link columns are no longer used by the app (guarded: the
-- live simplified invites table has neither column)
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema='public'
             and table_name='invites' and column_name='token') then
    execute 'alter table public.invites alter column token drop not null';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public'
             and table_name='invites' and column_name='expires_at') then
    execute 'alter table public.invites alter column expires_at drop not null';
  end if;
end $$;
create unique index if not exists idx_invites_client_id on public.invites(client_id);
create index if not exists idx_invites_wallet_status on public.invites(invitee_wallet, status);
alter table public.invites drop constraint if exists invites_status_check;
alter table public.invites add constraint invites_status_check
  check (status in ('pending','accepted','declined','cancelled','expired','revoked'));
-- one pending invite per wallet per workspace
create unique index if not exists idx_invites_one_pending
  on public.invites(workspace_id, invitee_wallet) where status = 'pending';
-- realtime: invitee notification arrives live when backend connected
do $$ begin
  alter publication supabase_realtime add table public.invites;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;

-- =====================================================================
-- v39 profile picture upload storage (upload only, no image link field)
-- Public bucket: avatars must display in Members/Chat/invites.
-- Write/update/delete: authenticated owner only, folder = wallet address
-- of the profile linked to auth.uid(). Path: <wallet_address>/avatar.jpg
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-pictures','profile-pictures',true,2097152,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.owns_profile_picture_folder(object_name text)
returns boolean as $$
  select exists (
    select 1 from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.wallet_address = (storage.foldername(object_name))[1]
  );
$$ language sql stable security definer;

drop policy if exists profile_pictures_read on storage.objects;
create policy profile_pictures_read on storage.objects for select
  using (bucket_id = 'profile-pictures');
drop policy if exists profile_pictures_write on storage.objects;
create policy profile_pictures_write on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-pictures'
              and public.owns_profile_picture_folder(name));
drop policy if exists profile_pictures_update on storage.objects;
create policy profile_pictures_update on storage.objects for update to authenticated
  using (bucket_id = 'profile-pictures'
         and public.owns_profile_picture_folder(name))
  with check (bucket_id = 'profile-pictures'
              and public.owns_profile_picture_folder(name));
drop policy if exists profile_pictures_delete on storage.objects;
create policy profile_pictures_delete on storage.objects for delete to authenticated
  using (bucket_id = 'profile-pictures'
         and public.owns_profile_picture_folder(name));


-- =====================================================================
-- v44 live backend alignment: grants were missing (anon 42501),
-- notifications sender insert, members respond-own, pending invitee
-- workspace read. Live project orbitescrow: run
-- supabase-migration-v44.sql (same fixes + column alignment for the
-- simplified live schema: profiles keyed by `wallet`, no login_nonces).
-- =====================================================================
alter table public.notifications add column if not exists sender_wallet text;
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.escrows, public.ratings to anon;
grant select, insert, update, delete on
  public.profiles, public.workspaces, public.workspace_members,
  public.tasks, public.escrows, public.invites, public.appeals,
  public.appeal_messages, public.settlement_proposals,
  public.deliverables, public.ratings, public.notifications,
  public.activity, public.chat_messages, public.chat_reads,
  public.transactions
  to authenticated;
revoke all on public.login_nonces from anon, authenticated;
drop policy if exists notifications_own on public.notifications;
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (wallet_address = public.my_wallet());
drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications for insert to authenticated
  with check (sender_wallet = public.my_wallet());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated
  using (wallet_address = public.my_wallet())
  with check (wallet_address = public.my_wallet());
notify pgrst, 'reload schema';
