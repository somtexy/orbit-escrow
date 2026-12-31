-- OrbitEscrow v56 connect-wallet-only (Chinonso, 2026-12-31)
-- Hackathon MVP: no separate sign-in message. Connected wallet address
-- is identity in the app; backend sync uses anon policies keyed by
-- wallet-address columns in client queries.
-- HONEST SECURITY NOTE (docs/Admin only): anon policies do not prove
-- wallet ownership. Anyone with the anon key can call these tables.
-- Money still requires Albedo transaction signing. Restore signed
-- wallet auth + member-only RLS after the hackathon before mainnet.
-- Idempotent and guarded for tables that may not exist yet.

do $$
declare
  t text;
  tables text[] := array[
    'profiles','workspaces','workspace_members','invites','tasks','escrows',
    'deliverables','appeals','appeal_messages','escrow_messages',
    'settlement_proposals','ratings','notifications','activity',
    'chat_messages','chat_reads','transactions','support_tickets',
    'admin_users','admin_audit_log','platform_settings','platform_fees'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
      execute format('drop policy if exists %I on public.%I', 'v56_connect_only_anon_' || t, t);
      execute format(
        'create policy %I on public.%I for all to anon, authenticated using (true) with check (true)',
        'v56_connect_only_anon_' || t, t);
    end if;
  end loop;
end $$;

-- Storage: profile pictures + deliverable files by wallet/workspace path.
do $$
begin
  if to_regclass('storage.objects') is not null then
    drop policy if exists v56_connect_only_storage on storage.objects;
    create policy v56_connect_only_storage on storage.objects
      for all to anon, authenticated
      using (bucket_id in ('profile-pictures','deliverables'))
      with check (bucket_id in ('profile-pictures','deliverables'));
  end if;
end $$;

-- Realtime for chat/invites where publication exists.
do $$
declare t text;
begin
  foreach t in array array['chat_messages','invites','notifications','workspaces','profiles'] loop
    if to_regclass('public.' || t) is not null
       and exists (select 1 from pg_publication where pubname='supabase_realtime')
       and not exists (
         select 1 from pg_publication_tables
         where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
