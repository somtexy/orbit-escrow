-- v72 locked task persistence + transaction record retry
alter table public.tasks add column if not exists balance_id text;
alter table public.tasks add column if not exists claimable_balance_id text;
alter table public.tasks add column if not exists lock_tx text;
alter table public.tasks add column if not exists settle_tx text;
alter table public.tasks add column if not exists lock_fee numeric;
alter table public.tasks add column if not exists release_fee numeric;
alter table public.tasks add column if not exists total_fee numeric;
alter table public.tasks add column if not exists fee_recipient text;
create table if not exists public.escrows(
 id uuid primary key default gen_random_uuid(), client_id text, workspace_id uuid,
 task_id uuid, balance_id text, claimable_balance_id text, lock_tx text, tx_hash text,
 amount numeric, amount_xlm numeric, asset_code text, payer_wallet text,
 freelancer_wallet text, status text, deadline_unix bigint,
 created_at timestamptz default now(), updated_at timestamptz default now());
alter table public.escrows add column if not exists client_id text;
alter table public.transactions add column if not exists client_id text;
alter table public.transactions add column if not exists label text;
alter table public.transactions add column if not exists tx_hash text;
alter table public.transactions add column if not exists amount numeric;
alter table public.transactions add column if not exists asset_code text;
alter table public.transactions add column if not exists payer_wallet text;
alter table public.transactions add column if not exists freelancer_wallet text;
alter table public.transactions add column if not exists workspace_id uuid;
alter table public.transactions add column if not exists task_id uuid;
alter table public.transactions add column if not exists kind text;
create unique index if not exists escrows_client_id_uq on public.escrows(client_id);
create unique index if not exists transactions_client_id_uq on public.transactions(client_id);
-- Recover Task 1 lock proven on Horizon testnet 2026-12-31 (1 XLM)
update public.tasks set status='locked',
 balance_id='000000002f5653bb1148151ba99c3bfb8b081988a30f5b5f2302876c83e98a325bbc4b79',
 claimable_balance_id='000000002f5653bb1148151ba99c3bfb8b081988a30f5b5f2302876c83e98a325bbc4b79',
 lock_tx='52af0666bdf3a13851fa61179263fa112c9fb66a4e532b8c1c741621133ca225', lock_fee=0.005
where payer_wallet='GA2JWGHNRGZV7ANDKAJ2WUJQT4HEELCVKXU35TWR6T3U2C67KPBZHZV6'
 and freelancer_wallet='GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE'
 and coalesce(amount,amount_xlm)=1 and coalesce(asset_code,'XLM')='XLM'
 and (balance_id is null or balance_id='000000002f5653bb1148151ba99c3bfb8b081988a30f5b5f2302876c83e98a325bbc4b79');
alter table public.escrows enable row level security;
drop policy if exists v72_escrows_all on public.escrows;
create policy v72_escrows_all on public.escrows for all using(true) with check(true);
grant all on public.escrows to anon, authenticated;
