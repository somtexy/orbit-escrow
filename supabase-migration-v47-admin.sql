-- OrbitEscrow v47 owner Admin Dashboard migration.
-- Run once in Supabase SQL Editor (safe to re-run).
-- Security model: browser OWNER_WALLETS only shows/hides nav.
-- Real protection = public.admin_users + public.is_admin() RLS.
-- Never expose service_role in frontend.

create table if not exists public.admin_users(
  wallet_address text primary key,
  role text not null default 'owner',
  created_at timestamptz not null default now()
);
create table if not exists public.admin_audit_log(
  id text primary key default gen_random_uuid()::text,
  actor_wallet text not null,
  action text not null,
  target_type text,
  target_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.platform_settings(
  key text primary key,
  value jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table public.profiles add column if not exists suspended boolean not null default false;
alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.workspaces add column if not exists suspended boolean not null default false;
alter table public.workspaces add column if not exists status text;
alter table public.appeals add column if not exists resolution text;
alter table public.appeals add column if not exists resolved_at timestamptz;
alter table public.appeals add column if not exists resolved_by text;

-- Seed platform owner (Chinonso / Christian Somto wallet).
insert into public.admin_users(wallet_address,role)
values ('GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE','owner')
on conflict (wallet_address) do update set role='owner';
update public.profiles set is_admin=true
 where wallet_address='GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE';

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.profiles p
    join public.admin_users a on a.wallet_address=p.wallet_address
    where p.auth_user_id=auth.uid()
  );
$$;

alter table public.admin_users enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.platform_settings enable row level security;

drop policy if exists admin_users_admin_read on public.admin_users;
create policy admin_users_admin_read on public.admin_users
  for select to authenticated using (public.is_admin());
drop policy if exists admin_audit_admin_all on public.admin_audit_log;
create policy admin_audit_admin_all on public.admin_audit_log
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists platform_settings_admin_all on public.platform_settings;
create policy platform_settings_admin_all on public.platform_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists platform_settings_public_read on public.platform_settings;
create policy platform_settings_public_read on public.platform_settings
  for select to anon,authenticated using (true);

-- Admin read/manage policies on platform tables (added alongside
-- existing member policies; RLS policies are permissive-OR).
do $$
declare t text;
begin
  foreach t in array array['profiles','workspaces','workspace_members','invites','tasks','escrows','deliverables','appeals','appeal_messages','chat_messages','transactions','notifications']
  loop
    if to_regclass('public.'||t) is not null then
      execute format('alter table public.%I enable row level security',t);
      execute format('drop policy if exists %I on public.%I','admin_all_'||t,t);
      execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())','admin_all_'||t,t);
      execute format('grant select,insert,update,delete on public.%I to authenticated',t);
    end if;
  end loop;
end $$;

grant select on public.admin_users to authenticated;
grant select,insert,update,delete on public.admin_audit_log,public.platform_settings to authenticated;
grant all on public.admin_users,public.admin_audit_log,public.platform_settings to service_role;
revoke all on public.admin_users,public.admin_audit_log from anon;
notify pgrst, 'reload schema';

-- v47 platform fees: 0.5% lock + 0.5% release = 1% total.
create table if not exists public.platform_fees(
  id text primary key default gen_random_uuid()::text,
  workspace_id text, task_id text,
  kind text not null check (kind in ('lock','release')),
  amount_xlm numeric not null, percent numeric not null,
  fee_wallet text not null, tx_hash text, payer_wallet text,
  created_at timestamptz not null default now()
);
alter table public.tasks add column if not exists lock_fee numeric;
alter table public.tasks add column if not exists release_fee numeric;
alter table public.tasks add column if not exists total_fee numeric;
alter table public.tasks add column if not exists lock_fee_percent numeric;
alter table public.tasks add column if not exists release_fee_percent numeric;
alter table public.escrows add column if not exists lock_fee numeric;
alter table public.escrows add column if not exists release_fee numeric;
alter table public.transactions add column if not exists fee_xlm numeric;
alter table public.transactions add column if not exists fee_kind text;
alter table public.platform_fees enable row level security;
drop policy if exists platform_fees_admin_all on public.platform_fees;
create policy platform_fees_admin_all on public.platform_fees
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists platform_fees_insert_own on public.platform_fees;
create policy platform_fees_insert_own on public.platform_fees
  for insert to authenticated with check (payer_wallet = public.my_wallet());
grant select,insert,update,delete on public.platform_fees to authenticated;
grant all on public.platform_fees to service_role;
revoke all on public.platform_fees from anon;
insert into public.platform_settings(key,value,updated_by)
values ('fee_settings','{"enabled":true,"lockFeePercent":0.5,"releaseFeePercent":0.5,"feeWallet":"GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE","minFee":0,"maxFee":0}'::jsonb,
'GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE')
on conflict (key) do nothing;
notify pgrst, 'reload schema';
