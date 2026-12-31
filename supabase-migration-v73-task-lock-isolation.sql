-- v73 per-task lock isolation repair.
-- Bug: Task 2 (1 USDC) inherited Task 1's locked status/tx/fee and asset
-- flipped to XLM (known-lock recovery matched amount+parties only).
-- 1) Repair contaminated rows: same balance_id/lock_tx as the proven
--    Task 1 XLM lock, but the row is the USDC task (title says USDC/Task 2).
update public.tasks
set asset_code='USDC', asset='USDC',
    asset_issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
    amount=coalesce(amount,1), amount_xlm=null,
    status='draft', balance_id=null, claimable_balance_id=null,
    lock_tx=null, lock_fee=null, release_fee=null, total_fee=null,
    fee_recipient=null
where (balance_id='000000002f5653bb1148151ba99c3bfb8b081988a30f5b5f2302876c83e98a325bbc4b79'
    or lock_tx='52af0666bdf3a13851fa61179263fa112c9fb66a4e532b8c1c741621133ca225')
  and (title ilike '%usdc%' or title ilike '%task 2%')
  and title not ilike '%task 1%';
-- 2) Generic duplicate-lock repair: if two task rows share one
--    balance_id, keep the XLM/Task-1 row, reset the others to draft
--    (restoring USDC when the title says USDC).
with dup as (
  select balance_id from public.tasks
  where balance_id is not null and balance_id<>''
  group by balance_id having count(*)>1
), ranked as (
  select t.id, row_number() over (
    partition by t.balance_id
    order by (case when t.title ilike '%usdc%' then 0 else 2 end)
           + (case when coalesce(t.asset_code,'XLM')='XLM' then 1 else 0 end) desc,
             t.created_at asc nulls last) as rn
  from public.tasks t join dup d on d.balance_id=t.balance_id
)
update public.tasks t
set status='draft', balance_id=null, claimable_balance_id=null,
    lock_tx=null, lock_fee=null, release_fee=null, total_fee=null,
    fee_recipient=null,
    asset_code=case when t.title ilike '%usdc%' then 'USDC' else t.asset_code end,
    asset=case when t.title ilike '%usdc%' then 'USDC' else t.asset end,
    amount_xlm=case when t.title ilike '%usdc%' then null else t.amount_xlm end
from ranked r where r.id=t.id and r.rn>1;
-- 3) amount_xlm must never carry a USDC amount (asset-flip source).
update public.tasks set amount_xlm=null where asset_code='USDC';
-- 4) One balance per task, one task per client_id (partial: legacy nulls ok).
create unique index if not exists tasks_balance_id_uq_v73
  on public.tasks(balance_id) where balance_id is not null and balance_id<>'';
create unique index if not exists tasks_client_id_uq_v73
  on public.tasks(client_id) where client_id is not null and client_id<>'';
-- 5) Escrow rows copied onto the USDC task are removed (Task 1 escrow stays).
delete from public.escrows e using public.tasks t
where e.task_id=t.id and t.title ilike '%usdc%'
  and e.balance_id='000000002f5653bb1148151ba99c3bfb8b081988a30f5b5f2302876c83e98a325bbc4b79';
