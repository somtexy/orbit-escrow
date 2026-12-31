-- v71 backend-only: preferences, address book, support tickets client_id
create table if not exists public.user_preferences(
 id uuid primary key default gen_random_uuid(),
 wallet_address text not null, key text not null, value jsonb,
 created_at timestamptz default now(), updated_at timestamptz default now(),
 unique(wallet_address,key));
create table if not exists public.address_book(
 id uuid primary key default gen_random_uuid(),
 owner_wallet text not null, name text, address text not null,
 created_at timestamptz default now(), unique(owner_wallet,address));
alter table public.support_tickets add column if not exists client_id text;
alter table public.support_tickets add column if not exists wallet_address text;
alter table public.support_tickets add column if not exists message text;
create unique index if not exists support_tickets_client_id_uq on public.support_tickets(client_id) where client_id is not null;
alter table public.user_preferences enable row level security;
alter table public.address_book enable row level security;
drop policy if exists v71_prefs_all on public.user_preferences;
create policy v71_prefs_all on public.user_preferences for all using(true) with check(true);
drop policy if exists v71_book_all on public.address_book;
create policy v71_book_all on public.address_book for all using(true) with check(true);
grant all on public.user_preferences, public.address_book to anon, authenticated;
