-- =====================================================================
-- OrbitEscrow v66 invite legacy-schema fix (corrected v65 migration)
-- Live invites table carries legacy alias columns (from_wallet NOT NULL,
-- Chinonso 2026-12-31: "null value in column from_wallet of relation
-- invites") that the canonical payload never filled. This migration:
--   1. adds every known alias column (text) to invites / workspaces /
--      workspace_members / notifications / profiles,
--   2. backfills each alias group from whichever alias has a value,
--   3. installs BEFORE INSERT/UPDATE sync triggers so any future write
--      that fills one alias fills them all,
--   4. drops NOT NULL on legacy alias columns (never PKs, never the
--      canonical required columns) so an unknown legacy column cannot
--      block invites again,
--   5. sets safe defaults (status/role/expires_at/created_at/body).
-- v66 correction: v65 section 2 used nested Postgres arrays whose alias
-- groups have different lengths. Postgres multidimensional arrays must be
-- rectangular, so that raised "multidimensional arrays must have matching
-- dimensions". Alias columns/groups below are JSONB arrays (one row per
-- table/group), which safely allow different lengths.
-- Safe to re-run. Run in Supabase SQL Editor (project orbitescrow).
-- =====================================================================
-- No extension required: this migration uses only built-in JSONB functions.

-- ---------- 1. alias columns ----------
do $$
declare
  spec record;
  col text;
begin
  for spec in
    select * from (values
      ('invites', '["client_id","workspace_id","space_id","group_id","workspace_client_id","client_workspace_id","workspace_name","space_name","group_name","invited_by","from_wallet","inviter_wallet","sender_wallet","creator_wallet","created_by","inviter","invitee_wallet","to_wallet","invited_wallet","freelancer_wallet","recipient_wallet","wallet","invitee","address","invited_by_name","from_name","inviter_name","sender_name","creator_name","invitee_name","to_name","recipient_name","freelancer_name","role","status"]'::jsonb),
      ('workspaces', '["client_id","name","title","workspace_name","space_name","owner_wallet","owner","owner_address","creator_wallet","created_by","wallet","from_wallet","description"]'::jsonb),
      ('workspace_members', '["workspace_id","space_id","group_id","wallet_address","wallet","member_wallet","freelancer_wallet","to_wallet","invitee_wallet","address","invited_by","from_wallet","inviter_wallet","sender_wallet","creator_wallet","created_by","display_name","name","username","role","status"]'::jsonb),
      ('notifications', '["wallet_address","to_wallet","recipient_wallet","wallet","address","user_wallet","sender_wallet","from_wallet","sender","created_by","kind","type","category","title","body","message","detail","link"]'::jsonb),
      ('profiles', '["wallet_address","wallet","address","user_wallet","display_name","name","username","handle","avatar_url","bio","role"]'::jsonb)
    ) as t(tbl, cols)
  loop
    if to_regclass('public.' || spec.tbl) is null then continue; end if;
    for col in select value from jsonb_array_elements_text(spec.cols) loop
      execute format('alter table public.%I add column if not exists %I text', spec.tbl, col);
    end loop;
  end loop;
  -- typed canonical columns the app relies on
  if to_regclass('public.invites') is not null then
    alter table public.invites add column if not exists expires_at timestamptz;
    alter table public.invites add column if not exists responded_at timestamptz;
    alter table public.invites add column if not exists accepted_at timestamptz;
    alter table public.invites add column if not exists created_at timestamptz not null default now();
  end if;
end $$;

-- ---------- 2+3. backfill + sync triggers per alias group ----------
do $$
declare
  spec record;
  grp_json jsonb;
  grp text[];
  col text;
  text_cols text[];
  coalesce_expr text;
  assignments text;
  fn_body text;
begin
  for spec in
    select * from (values
      ('invites', '[["invited_by","from_wallet","inviter_wallet","sender_wallet","creator_wallet","created_by","inviter"],["invitee_wallet","to_wallet","invited_wallet","freelancer_wallet","recipient_wallet","wallet","invitee","address"],["workspace_id","space_id","group_id"],["workspace_client_id","client_workspace_id"],["workspace_name","space_name","group_name"],["invited_by_name","from_name","inviter_name","sender_name","creator_name"],["invitee_name","to_name","recipient_name","freelancer_name"]]'::jsonb),
      ('workspaces', '[["owner_wallet","owner","owner_address","creator_wallet","created_by","wallet","from_wallet"],["name","title","workspace_name","space_name"]]'::jsonb),
      ('workspace_members', '[["workspace_id","space_id","group_id"],["wallet_address","wallet","member_wallet","freelancer_wallet","to_wallet","invitee_wallet","address"],["invited_by","from_wallet","inviter_wallet","sender_wallet","creator_wallet","created_by"],["display_name","name","username"]]'::jsonb),
      ('notifications', '[["wallet_address","to_wallet","recipient_wallet","wallet","address","user_wallet"],["sender_wallet","from_wallet","sender","created_by"],["kind","type","category"],["body","message","detail"]]'::jsonb),
      ('profiles', '[["wallet_address","wallet","address","user_wallet"],["display_name","name"],["username","handle"]]'::jsonb)
    ) as t(tbl, groups)
  loop
    if to_regclass('public.' || spec.tbl) is null then continue; end if;
    assignments := '';
    for grp_json in select value from jsonb_array_elements(spec.groups) loop
      select array_agg(value order by ordinality) into grp
        from jsonb_array_elements_text(grp_json) with ordinality as e(value, ordinality);
      -- only text-like columns participate (wallet aliases are text;
      -- a uuid-typed legacy column is handled by step 4 instead)
      select array_agg(c.column_name order by array_position(grp, c.column_name))
        into text_cols
        from information_schema.columns c
       where c.table_schema = 'public' and c.table_name = spec.tbl
         and c.column_name = any(grp)
         and c.data_type in ('text','character varying','character');
      if text_cols is null or array_length(text_cols, 1) < 2 then continue; end if;
      select string_agg(format('%I', x), ', ') into coalesce_expr from unnest(text_cols) x;
      -- backfill existing rows
      foreach col in array text_cols loop
        execute format('update public.%I set %I = coalesce(%s) where %I is null',
                       spec.tbl, col, coalesce_expr, col);
      end loop;
      -- trigger assignments: new.<col> := coalesce(new.a, new.b, ...);
      select string_agg(format('new.%I', x), ', ') into coalesce_expr from unnest(text_cols) x;
      foreach col in array text_cols loop
        assignments := assignments || format('  new.%I := coalesce(%s);%s', col, coalesce_expr, chr(10));
      end loop;
    end loop;
    if assignments <> '' then
      fn_body := 'create or replace function public.sync_' || spec.tbl || '_aliases() returns trigger as $fn$'
        || chr(10) || 'begin' || chr(10) || assignments || '  return new;' || chr(10)
        || 'end $fn$ language plpgsql;';
      execute fn_body;
      execute format('drop trigger if exists trg_sync_%s_aliases on public.%I', spec.tbl, spec.tbl);
      execute format('create trigger trg_sync_%s_aliases before insert or update on public.%I '
                     || 'for each row execute function public.sync_%s_aliases()',
                     spec.tbl, spec.tbl, spec.tbl);
    end if;
  end loop;
end $$;

-- ---------- 4. relax legacy NOT NULL (not PK, not canonical) ----------
do $$
declare
  r record;
  canonical text[] := array[
    'invites.invitee_wallet','invites.invited_by','invites.status',
    'workspaces.owner_wallet','workspaces.name',
    'workspace_members.workspace_id','workspace_members.wallet_address','workspace_members.status',
    'notifications.wallet_address','notifications.kind','notifications.title',
    'profiles.wallet_address'];
begin
  for r in
    select c.table_name, c.column_name
      from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name in ('invites','workspaces','workspace_members','notifications','profiles')
       and c.is_nullable = 'NO'
       and c.column_default is null
       and (c.table_name || '.' || c.column_name) <> all(canonical)
       and not exists (
         select 1 from information_schema.table_constraints tc
           join information_schema.key_column_usage kcu
             on kcu.constraint_name = tc.constraint_name
            and kcu.table_schema = tc.table_schema
          where tc.table_schema = 'public' and tc.table_name = c.table_name
            and tc.constraint_type = 'PRIMARY KEY'
            and kcu.column_name = c.column_name)
  loop
    execute format('alter table public.%I alter column %I drop not null',
                   r.table_name, r.column_name);
  end loop;
end $$;

-- ---------- 5. safe defaults ----------
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('invites','status','''pending'''), ('invites','role','''freelancer'''),
      ('invites','expires_at','now() + interval ''7 days'''),
      ('workspace_members','status','''invited'''),
      ('workspace_members','role','''freelancer'''),
      ('notifications','body',''''''), ('notifications','kind','''workspace-invite'''),
      ('workspaces','description','''''')
    ) as t(tbl, col, dflt)
  loop
    if exists (select 1 from information_schema.columns
                where table_schema='public' and table_name=r.tbl and column_name=r.col) then
      execute format('alter table public.%I alter column %I set default %s', r.tbl, r.col, r.dflt);
    end if;
  end loop;
  if to_regclass('public.invites') is not null then
    update public.invites
       set expires_at = coalesce(created_at, now()) + interval '7 days'
     where expires_at is null;
    create index if not exists idx_invites_to_wallet_status
      on public.invites(to_wallet, status);
    create index if not exists idx_invites_from_wallet
      on public.invites(from_wallet);
  end if;
end $$;
