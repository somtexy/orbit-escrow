-- OrbitEscrow v63: invite ON CONFLICT fix (optional but recommended).
-- Root cause: v44 created PARTIAL unique indexes
-- (WHERE client_id IS NOT NULL). Postgres ON CONFLICT (client_id)
-- cannot match a partial index, so PostgREST upserts failed with
-- "no unique or exclusion constraint matching the ON CONFLICT
-- specification" when adding a member / sending an invite.
-- v63 app code already falls back to select/update/insert, so the
-- app works before this runs. This migration replaces partial
-- indexes with plain unique indexes so upserts work directly.
-- Safe to re-run. Dedupe keeps the earliest row per key.

do $$
declare
  t text; cols text; idx text;
  pairs text[][] := array[
    ['workspaces','client_id','idx_workspaces_client_id_uq'],
    ['invites','client_id','idx_invites_client_id_uq'],
    ['chat_messages','client_id','idx_chat_client_id_uq'],
    ['tasks','client_id','idx_tasks_client_id_uq'],
    ['transactions','client_id','idx_transactions_client_id_uq'],
    ['profiles','wallet_address','idx_profiles_wallet_address_uq'],
    ['workspace_members','workspace_id, wallet_address','idx_workspace_members_ws_wallet_uq'],
    ['chat_reads','workspace_id, wallet_address','idx_chat_reads_ws_wallet_uq'],
    ['platform_settings','key','idx_platform_settings_key_uq']
  ];
  p text[];
begin
  foreach p slice 1 in array pairs loop
    t := p[1]; cols := p[2]; idx := p[3];
    if to_regclass('public.' || t) is null then continue; end if;
    -- skip if any key column missing
    if exists (select 1 from unnest(string_to_array(replace(cols,' ',''),',')) c
               where not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name=t and column_name=c)) then
      continue;
    end if;
    -- dedupe non-null keys, keep earliest ctid
    execute format(
      'delete from public.%I a using public.%I b where a.ctid > b.ctid and (%s)',
      t, t,
      (select string_agg(format('a.%I is not null and a.%I = b.%I', c, c, c), ' and ')
       from unnest(string_to_array(replace(cols,' ',''),',')) c));
    execute format('drop index if exists public.%I', idx);
    execute format('create unique index if not exists %I on public.%I (%s)', idx, t, cols);
  end loop;
end $$;

-- One pending invite per workspace + invitee (duplicate tap guard).
-- Partial on status is fine: app checks before insert, never uses
-- this index as an ON CONFLICT target.
delete from public.invites a using public.invites b
 where a.ctid > b.ctid and a.status='pending' and b.status='pending'
   and a.workspace_id is not null and a.workspace_id = b.workspace_id
   and a.invitee_wallet is not null and a.invitee_wallet = b.invitee_wallet;
create unique index if not exists idx_invites_one_pending_v63
  on public.invites (workspace_id, invitee_wallet)
  where status = 'pending' and workspace_id is not null and invitee_wallet is not null;
