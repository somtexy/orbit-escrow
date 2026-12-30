-- OrbitEscrow v48 audit fixes. Run after v47 admin migration.
create table if not exists public.support_tickets(
 id text primary key, wallet_address text, subject text not null, message text not null,
 status text not null default 'open' check(status in ('open','reviewing','waiting','resolved','closed')),
 workspace_id text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.invites add column if not exists expires_at timestamptz;
update public.invites set expires_at=coalesce(created_at,now())+interval '7 days' where expires_at is null;
alter table public.tasks add column if not exists cancelled_at timestamptz;
alter table public.tasks add column if not exists revision_count int not null default 0;
create index if not exists support_tickets_wallet_idx on public.support_tickets(wallet_address,created_at desc);
create index if not exists invites_expires_idx on public.invites(expires_at) where status='pending';
alter table public.support_tickets enable row level security;
drop policy if exists support_tickets_own on public.support_tickets;
create policy support_tickets_own on public.support_tickets for all to authenticated
 using (wallet_address=(select wallet_address from public.profiles where auth_user_id=auth.uid() limit 1) or public.is_admin())
 with check (wallet_address=(select wallet_address from public.profiles where auth_user_id=auth.uid() limit 1) or public.is_admin());
grant select,insert,update,delete on public.support_tickets to authenticated;
grant all on public.support_tickets to service_role;
revoke all on public.support_tickets from anon;
