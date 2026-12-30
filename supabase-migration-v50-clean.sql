-- OrbitEscrow v50 clean: USDC/XLM only, two-option space creation.
-- Idempotent. Creates platform_fees if the live project is missing it.
create table if not exists public.platform_fees(
  id text primary key default gen_random_uuid()::text,
  workspace_id text,
  task_id text,
  kind text not null check (kind in ('lock','release')),
  amount numeric,
  amount_xlm numeric,
  asset_code text not null default 'XLM' check (asset_code in ('USDC','XLM')),
  asset_issuer text,
  percent numeric not null default 0.5,
  fee_wallet text,
  tx_hash text,
  payer_wallet text,
  created_at timestamptz not null default now()
);
alter table public.platform_fees add column if not exists amount numeric;
alter table public.platform_fees add column if not exists amount_xlm numeric;
alter table public.platform_fees add column if not exists asset_code text default 'XLM';
alter table public.platform_fees add column if not exists asset_issuer text;
alter table public.platform_fees add column if not exists percent numeric default 0.5;
alter table public.platform_fees add column if not exists fee_wallet text;
alter table public.platform_fees add column if not exists tx_hash text;
alter table public.platform_fees add column if not exists payer_wallet text;
alter table public.platform_fees alter column amount_xlm drop not null;
update public.platform_fees set amount=amount_xlm where amount is null and amount_xlm is not null;
update public.platform_fees set asset_code='XLM' where asset_code is null or asset_code not in ('USDC','XLM');

alter table if exists public.workspaces add column if not exists creation_mode text default 'no-tasks';
alter table if exists public.workspaces add column if not exists asset_code text default 'XLM';
alter table if exists public.workspaces add column if not exists asset_issuer text;
update public.workspaces set asset_code='XLM' where asset_code is null or asset_code not in ('USDC','XLM');

alter table public.platform_fees enable row level security;
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
             where n.nspname='public' and p.proname='is_admin') then
    drop policy if exists platform_fees_admin_all on public.platform_fees;
    create policy platform_fees_admin_all on public.platform_fees
      for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
             where n.nspname='public' and p.proname='my_wallet') then
    drop policy if exists platform_fees_insert_own on public.platform_fees;
    create policy platform_fees_insert_own on public.platform_fees
      for insert to authenticated with check (payer_wallet = public.my_wallet());
  end if;
end $$;
grant select,insert,update,delete on public.platform_fees to authenticated;
grant all on public.platform_fees to service_role;
revoke all on public.platform_fees from anon;
notify pgrst, 'reload schema';
