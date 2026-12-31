-- OrbitEscrow v64: live tables created before canonical schema may have
-- id NOT NULL with no default, causing invite sync to fail with
-- null value in column "id" of relation "workspaces".
-- Set a safe generated default matching each id column type. Idempotent.
do $$
declare r record;
begin
  for r in
    select table_name, data_type
    from information_schema.columns
    where table_schema = 'public' and column_name = 'id'
      and table_name in ('workspaces','invites','workspace_members','profiles',
        'tasks','chat_messages','transactions','notifications','deliverables',
        'appeals','appeal_messages','escrows','ratings','support_tickets')
  loop
    if r.data_type = 'uuid' then
      execute format('alter table public.%I alter column id set default gen_random_uuid()', r.table_name);
    elsif r.data_type in ('text','character varying') then
      execute format('alter table public.%I alter column id set default gen_random_uuid()::text', r.table_name);
    end if;
  end loop;
end $$;
