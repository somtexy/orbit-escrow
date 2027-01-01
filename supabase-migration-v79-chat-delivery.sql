-- v79 chat delivery fix: ensure chat_messages shape, idempotency, anon
-- connect-only policies (v56 model), realtime publication.
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  client_id text unique,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  task_title text, sender_wallet text, sender_name text,
  kind text not null default 'message' check (kind in ('message','system')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now());
alter table public.chat_messages add column if not exists client_id text;
alter table public.chat_messages add column if not exists task_title text;
alter table public.chat_messages add column if not exists sender_wallet text;
alter table public.chat_messages add column if not exists sender_name text;
alter table public.chat_messages add column if not exists kind text not null default 'message';
create unique index if not exists idx_chat_client_id_uq on public.chat_messages(client_id) where client_id is not null;
create index if not exists idx_chat_workspace_created on public.chat_messages(workspace_id, created_at);
alter table public.chat_messages enable row level security;
alter table public.chat_messages replica identity full;
grant select, insert, update, delete on public.chat_messages to anon, authenticated;
drop policy if exists v56_connect_only_anon_chat_messages on public.chat_messages;
create policy v56_connect_only_anon_chat_messages on public.chat_messages
  for all to anon, authenticated using (true) with check (true);
do $$ begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_messages') then
    execute 'alter publication supabase_realtime add table public.chat_messages';
  end if;
end $$;
notify pgrst, 'reload schema';
