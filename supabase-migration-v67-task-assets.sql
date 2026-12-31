-- OrbitEscrow v67: per-task USDC/XLM asset, independent of space budget asset.
alter table if exists public.workspaces add column if not exists asset_code text default 'XLM';
alter table if exists public.workspaces add column if not exists asset text;
alter table if exists public.workspaces add column if not exists asset_issuer text;
alter table if exists public.tasks add column if not exists asset_code text default 'XLM';
alter table if exists public.tasks add column if not exists asset text;
alter table if exists public.tasks add column if not exists asset_issuer text;
alter table if exists public.tasks add column if not exists amount numeric;
alter table if exists public.escrows add column if not exists asset_code text default 'XLM';
alter table if exists public.escrows add column if not exists asset_issuer text;
update public.workspaces set asset_code='XLM' where asset_code is null or asset_code not in ('USDC','XLM');
update public.workspaces set asset=asset_code where asset is null or asset not in ('USDC','XLM');
-- Existing tasks without an asset inherit their workspace budget asset (legacy XLM spaces stay XLM).
update public.tasks t set asset_code=coalesce((select w.asset_code from public.workspaces w where w.id=t.workspace_id),'XLM')
 where t.asset_code is null or t.asset_code not in ('USDC','XLM');
update public.tasks set asset=asset_code where asset is null or asset not in ('USDC','XLM');
update public.tasks set amount=amount_xlm where amount is null and amount_xlm is not null;
update public.tasks set asset_issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5' where asset_code='USDC' and asset_issuer is null;
update public.workspaces set asset_issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5' where asset_code='USDC' and asset_issuer is null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='tasks_asset_code_v67') then
    alter table public.tasks add constraint tasks_asset_code_v67 check (asset_code in ('USDC','XLM'));
  end if;
  if not exists (select 1 from pg_constraint where conname='workspaces_asset_code_v67') then
    alter table public.workspaces add constraint workspaces_asset_code_v67 check (asset_code in ('USDC','XLM'));
  end if;
exception when undefined_table then null; end $$;
