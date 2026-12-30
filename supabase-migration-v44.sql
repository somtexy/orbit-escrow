-- =====================================================================
-- OrbitEscrow v44 alignment migration — RUN THIS ONCE in Supabase
-- SQL Editor for project orbitescrow (ref jlygnqenyotewffpsgbq).
-- Safe to re-run. It aligns the live simplified schema
-- (profiles keyed by `wallet`, only profiles/workspaces/invites/
-- chat_messages, no anon/authenticated grants, no login_nonces)
-- with the app + verify-wallet Edge Function, which use:
--   profiles.id / auth_user_id / wallet_address, login_nonces,
--   workspace_members, tasks, notifications, chat_reads, etc.
-- After running: redeploy Edge Function `verify-wallet` from
-- supabase-functions-verify-wallet.ts, then Backend sign-in in app.
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- profiles: add canonical columns, backfill from `wallet` ----------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  username text unique,
  wallet_address text unique,
  display_name text, avatar_url text, bio text, role text,
  reputation_avg numeric(3,2) not null default 0,
  reputation_count int not null default 0,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles add column if not exists id uuid default gen_random_uuid();
alter table public.profiles add column if not exists auth_user_id uuid;
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists wallet_address text;
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists role text;
alter table public.profiles add column if not exists reputation_avg numeric(3,2) not null default 0;
alter table public.profiles add column if not exists reputation_count int not null default 0;
alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
-- backfill wallet_address from legacy alias columns when present
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='profiles' and column_name='wallet') then
    execute 'update public.profiles set wallet_address = coalesce(wallet_address, wallet) where wallet_address is null';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='profiles' and column_name='address') then
    execute 'update public.profiles set wallet_address = coalesce(wallet_address, address) where wallet_address is null';
  end if;
end $$;
update public.profiles set id = gen_random_uuid() where id is null;
update public.profiles
   set username = 'wallet_' || lower(substr(wallet_address, 2, 8))
 where username is null and wallet_address is not null;
create unique index if not exists idx_profiles_wallet_address_uq
  on public.profiles(wallet_address) where wallet_address is not null;
create unique index if not exists idx_profiles_auth_user_uq
  on public.profiles(auth_user_id) where auth_user_id is not null;
create unique index if not exists idx_profiles_username_uq
  on public.profiles(username) where username is not null;
-- keep legacy `wallet` PK column in sync on insert/update (function and
-- app write wallet_address only; legacy wallet may be NOT NULL PK)
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='profiles' and column_name='wallet') then
    execute $fn$
      create or replace function public.sync_profile_wallet() returns trigger as $body$
      begin
        new.wallet_address := coalesce(new.wallet_address, new.wallet);
        new.wallet := coalesce(new.wallet, new.wallet_address);
        new.id := coalesce(new.id, gen_random_uuid());
        new.username := coalesce(new.username,
          'wallet_' || lower(substr(new.wallet_address, 2, 8)));
        new.updated_at := now();
        return new;
      end $body$ language plpgsql;
    $fn$;
    execute 'drop trigger if exists trg_sync_profile_wallet on public.profiles';
    execute 'create trigger trg_sync_profile_wallet before insert or update on public.profiles
             for each row execute function public.sync_profile_wallet()';
  end if;
end $$;

-- ---------- login nonces (verify-wallet) ----------
create table if not exists public.login_nonces (
  wallet_address text primary key,
  nonce text not null,
  expires_at timestamptz not null default now() + interval '5 minutes',
  created_at timestamptz not null default now()
);

-- ---------- workspaces: canonical columns ----------
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  client_id text unique, name text, description text default '',
  owner_wallet text, archived boolean not null default false,
  close_proposal jsonb, cs_close_decision jsonb,
  budget_xlm numeric(20,7), budget_balance_id text, budget_tx text,
  budget_funded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.workspaces add column if not exists client_id text;
alter table public.workspaces add column if not exists name text;
alter table public.workspaces add column if not exists description text default '';
alter table public.workspaces add column if not exists owner_wallet text;
alter table public.workspaces add column if not exists archived boolean not null default false;
alter table public.workspaces add column if not exists close_proposal jsonb;
alter table public.workspaces add column if not exists cs_close_decision jsonb;
alter table public.workspaces add column if not exists budget_xlm numeric(20,7);
alter table public.workspaces add column if not exists budget_balance_id text;
alter table public.workspaces add column if not exists budget_tx text;
alter table public.workspaces add column if not exists budget_funded boolean not null default false;
alter table public.workspaces add column if not exists created_at timestamptz not null default now();
alter table public.workspaces add column if not exists updated_at timestamptz not null default now();
do $$
declare alias_col text;
begin
  foreach alias_col in array array['title','workspace_name'] loop
    if exists (select 1 from information_schema.columns where table_schema='public'
               and table_name='workspaces' and column_name=alias_col) then
      execute format('update public.workspaces set name = coalesce(name, %I) where name is null', alias_col);
    end if;
  end loop;
  foreach alias_col in array array['owner','owner_address','creator_wallet','created_by','wallet'] loop
    if exists (select 1 from information_schema.columns where table_schema='public'
               and table_name='workspaces' and column_name=alias_col) then
      execute format('update public.workspaces set owner_wallet = coalesce(owner_wallet, %I::text) where owner_wallet is null', alias_col);
    end if;
  end loop;
end $$;
create unique index if not exists idx_workspaces_client_id_uq
  on public.workspaces(client_id) where client_id is not null;

-- ---------- invites: canonical columns ----------
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  client_id text unique, workspace_id uuid, workspace_name text,
  task_id uuid, invitee_wallet text, invitee_name text,
  role text not null default 'freelancer',
  status text not null default 'pending',
  invited_by text, invited_by_name text,
  responded_at timestamptz, accepted_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.invites add column if not exists client_id text;
alter table public.invites add column if not exists workspace_name text;
alter table public.invites add column if not exists task_id uuid;
alter table public.invites add column if not exists invitee_wallet text;
alter table public.invites add column if not exists invitee_name text;
alter table public.invites add column if not exists role text not null default 'freelancer';
alter table public.invites add column if not exists status text not null default 'pending';
alter table public.invites add column if not exists invited_by text;
alter table public.invites add column if not exists invited_by_name text;
alter table public.invites add column if not exists responded_at timestamptz;
alter table public.invites add column if not exists accepted_at timestamptz;
alter table public.invites add column if not exists created_at timestamptz not null default now();
do $$
declare alias_col text;
begin
  foreach alias_col in array array['wallet','invitee','invited_wallet','freelancer_wallet','address'] loop
    if exists (select 1 from information_schema.columns where table_schema='public'
               and table_name='invites' and column_name=alias_col) then
      execute format('update public.invites set invitee_wallet = coalesce(invitee_wallet, %I::text) where invitee_wallet is null', alias_col);
    end if;
  end loop;
  foreach alias_col in array array['inviter','creator_wallet','created_by','sender_wallet'] loop
    if exists (select 1 from information_schema.columns where table_schema='public'
               and table_name='invites' and column_name=alias_col) then
      execute format('update public.invites set invited_by = coalesce(invited_by, %I::text) where invited_by is null', alias_col);
    end if;
  end loop;
end $$;
create unique index if not exists idx_invites_client_id_uq
  on public.invites(client_id) where client_id is not null;
create index if not exists idx_invites_wallet_status
  on public.invites(invitee_wallet, status);

-- ---------- chat_messages: canonical columns ----------
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  client_id text unique, workspace_id uuid, task_id uuid, task_title text,
  sender_wallet text, sender_name text,
  kind text not null default 'message', body text not null,
  created_at timestamptz not null default now()
);
alter table public.chat_messages add column if not exists client_id text;
alter table public.chat_messages add column if not exists task_id uuid;
alter table public.chat_messages add column if not exists task_title text;
alter table public.chat_messages add column if not exists sender_wallet text;
alter table public.chat_messages add column if not exists sender_name text;
alter table public.chat_messages add column if not exists kind text not null default 'message';
alter table public.chat_messages add column if not exists created_at timestamptz not null default now();
do $$
declare alias_col text;
begin
  foreach alias_col in array array['sender','author_wallet','wallet','from_wallet'] loop
    if exists (select 1 from information_schema.columns where table_schema='public'
               and table_name='chat_messages' and column_name=alias_col) then
      execute format('update public.chat_messages set sender_wallet = coalesce(sender_wallet, %I::text) where sender_wallet is null', alias_col);
    end if;
  end loop;
end $$;
create unique index if not exists idx_chat_client_id_uq
  on public.chat_messages(client_id) where client_id is not null;
create index if not exists idx_chat_workspace
  on public.chat_messages(workspace_id, created_at);

-- ---------- remaining app tables (missing on live project) ----------
create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null, wallet_address text not null,
  username text, display_name text,
  role text not null default 'freelancer',
  status text not null default 'invited',
  invited_by text, created_at timestamptz not null default now(),
  unique (workspace_id, wallet_address)
);
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  client_id text unique, workspace_id uuid not null,
  title text not null, description text default '', terms text default '',
  payer_wallet text not null, freelancer_wallet text not null,
  freelancer_name text, amount_xlm numeric(20,7) not null,
  fee_xlm numeric(20,7) default 0, fee_percent numeric(5,2) default 1,
  deadline_unix bigint not null, status text not null default 'draft',
  disputed boolean not null default false,
  refund_requested boolean not null default false,
  deliverable_status text, delivered_at timestamptz,
  payer_confirmed_at timestamptz, is_example boolean not null default false,
  template_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.escrows (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null, balance_id text unique,
  lock_tx text, settle_tx text, fee_tx text,
  network text not null default 'testnet',
  created_at timestamptz not null default now()
);
create table if not exists public.appeals (
  id uuid primary key default gen_random_uuid(),
  client_id text unique, workspace_id uuid not null, task_id uuid,
  category text not null, description text not null, desired_outcome text,
  status text not null default 'open', opened_by text not null,
  resolution_action text, resolution_note text, resolved_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.appeal_messages (
  id uuid primary key default gen_random_uuid(),
  appeal_id uuid not null, sender_wallet text,
  sender_role text not null default 'party', body text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.settlement_proposals (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null, proposed_by text not null,
  freelancer_percent numeric(5,2) not null,
  note text default '', status text not null default 'proposed',
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.deliverables (
  id uuid primary key default gen_random_uuid(),
  client_id text unique, task_id uuid not null, submitted_by text not null,
  label text not null, url text, note text default '',
  type text not null default 'other', version text,
  status text not null default 'submitted', storage_path text,
  created_at timestamptz not null default now()
);
create table if not exists public.ratings (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null, rater_wallet text not null, rated_wallet text not null,
  stars int not null check (stars between 1 and 5), review text default '',
  created_at timestamptz not null default now(),
  unique (task_id, rater_wallet)
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  wallet_address text not null, sender_wallet text,
  kind text not null, title text not null, body text default '',
  link text, read_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.notifications add column if not exists sender_wallet text;
create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid, actor_wallet text, kind text not null,
  label text not null, detail text default '', tx_hash text,
  created_at timestamptz not null default now()
);
create table if not exists public.chat_reads (
  workspace_id uuid not null, wallet_address text not null,
  last_read_at timestamptz not null default now(),
  primary key (workspace_id, wallet_address)
);
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  client_id text unique, workspace_id uuid, task_id uuid,
  wallet_address text, kind text not null, label text not null,
  amount_xlm numeric(20,7), tx_hash text not null,
  network text not null default 'testnet',
  created_at timestamptz not null default now()
);

-- ---------- identity helpers ----------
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

-- ---------- grants (missing on live project: 42501 for anon) ----------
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
-- login_nonces: service role only (Edge Function), no anon/auth grants.
revoke all on public.login_nonces from anon, authenticated;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.login_nonces enable row level security;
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
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;
alter table public.transactions enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (true);
drop policy if exists profiles_write on public.profiles;
create policy profiles_write on public.profiles for all to authenticated
  using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());

drop policy if exists workspaces_member on public.workspaces;
drop policy if exists workspaces_select on public.workspaces;
create policy workspaces_select on public.workspaces for select to authenticated
  using (public.is_member(id) or owner_wallet = public.my_wallet()
         or exists (select 1 from public.invites i
                    where i.workspace_id = workspaces.id
                      and i.invitee_wallet = public.my_wallet()
                      and i.status = 'pending'));
drop policy if exists workspaces_write on public.workspaces;
create policy workspaces_write on public.workspaces for all to authenticated
  using (owner_wallet = public.my_wallet())
  with check (owner_wallet = public.my_wallet());

drop policy if exists members_member on public.workspace_members;
drop policy if exists members_select on public.workspace_members;
create policy members_select on public.workspace_members for select to authenticated
  using (public.is_member(workspace_id) or wallet_address = public.my_wallet());
drop policy if exists members_insert on public.workspace_members;
create policy members_insert on public.workspace_members for insert to authenticated
  with check (public.is_member(workspace_id));
drop policy if exists members_update on public.workspace_members;
create policy members_update on public.workspace_members for update to authenticated
  using (public.is_member(workspace_id) or wallet_address = public.my_wallet())
  with check (public.is_member(workspace_id) or wallet_address = public.my_wallet());
drop policy if exists members_delete on public.workspace_members;
create policy members_delete on public.workspace_members for delete to authenticated
  using (public.is_member(workspace_id));

drop policy if exists tasks_member on public.tasks;
create policy tasks_member on public.tasks for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

drop policy if exists escrows_read on public.escrows;
create policy escrows_read on public.escrows for select using (true);
drop policy if exists escrows_write on public.escrows;
create policy escrows_write on public.escrows for all to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and public.is_member(t.workspace_id)))
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.is_member(t.workspace_id)));

drop policy if exists invites_member on public.invites;
create policy invites_member on public.invites for all to authenticated
  using (public.is_member(workspace_id) or invitee_wallet = public.my_wallet()
         or invited_by = public.my_wallet())
  with check (public.is_member(workspace_id) or invitee_wallet = public.my_wallet()
         or invited_by = public.my_wallet());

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

drop policy if exists ratings_read on public.ratings;
create policy ratings_read on public.ratings for select using (true);
drop policy if exists ratings_write on public.ratings;
create policy ratings_write on public.ratings for insert to authenticated
  with check (rater_wallet = public.my_wallet());

-- notifications: recipient reads/updates own; sender inserts for recipient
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

drop policy if exists activity_member on public.activity;
create policy activity_member on public.activity for all to authenticated
  using (workspace_id is null or public.is_member(workspace_id))
  with check (workspace_id is null or public.is_member(workspace_id));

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

drop policy if exists transactions_member on public.transactions;
create policy transactions_member on public.transactions for select to authenticated
  using (workspace_id is null or public.is_member(workspace_id));
drop policy if exists transactions_write on public.transactions;
create policy transactions_write on public.transactions for insert to authenticated
  with check (wallet_address = public.my_wallet()
              and (workspace_id is null or public.is_member(workspace_id)));

-- ---------- realtime ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','workspaces','invites','chat_messages',
    'deliverables','notifications','appeal_messages','tasks']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------- storage buckets + policies ----------
insert into storage.buckets (id, name, public)
values ('deliverables','deliverables',false)
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-pictures','profile-pictures',true,2097152,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.storage_workspace_id(object_name text)
returns uuid as $$
begin
  return (storage.foldername(object_name))[1]::uuid;
exception when others then
  return null;
end $$ language plpgsql stable security definer;
create or replace function public.owns_profile_picture_folder(object_name text)
returns boolean as $$
  select exists (
    select 1 from public.profiles p
    where p.auth_user_id = auth.uid()
      and p.wallet_address = (storage.foldername(object_name))[1]
  );
$$ language sql stable security definer;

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

notify pgrst, 'reload schema';
-- v44 migration complete: profiles.id/auth_user_id/wallet_address +
-- login_nonces now match verify-wallet; grants + RLS + realtime ready.
