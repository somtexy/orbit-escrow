-- OrbitEscrow v58: Wallet page + OrbitEscrow testnet USDC faucet + fee allocation.
-- Run in Supabase SQL Editor after deploying v58 files.
-- Faucet treasury secret is NOT here and NEVER in browser/repo:
-- set Edge Function env FAUCET_TREASURY_SECRET in Supabase dashboard.

create table if not exists public.faucet_claims (
  id uuid primary key default gen_random_uuid(),
  wallet_address text not null,
  amount numeric not null check (amount >= 1 and amount <= 5),
  asset_code text not null default 'USDC',
  asset_issuer text not null default 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
  network text not null default 'testnet',
  tx_hash text,
  ip_hash text,
  device_id text,
  status text not null default 'sent',
  created_at timestamptz not null default now()
);
create index if not exists idx_faucet_claims_wallet_time on public.faucet_claims (wallet_address, created_at desc);
create index if not exists idx_faucet_claims_ip_time on public.faucet_claims (ip_hash, created_at desc);
create index if not exists idx_faucet_claims_device_time on public.faucet_claims (device_id, created_at desc);
create index if not exists idx_faucet_claims_created on public.faucet_claims (created_at desc);

alter table public.faucet_claims enable row level security;
-- Hackathon connect-wallet-only MVP: anon read for Admin visibility;
-- writes happen ONLY from orbit-faucet Edge Function (service role).
drop policy if exists v58_faucet_claims_anon_select on public.faucet_claims;
create policy v58_faucet_claims_anon_select on public.faucet_claims
  for select to anon, authenticated using (true);
grant select on public.faucet_claims to anon, authenticated;
grant all on public.faucet_claims to service_role;

-- Platform fees allocate to admin fee wallet (owner). Record default so
-- Admin/judges see the business model even before first fee row.
insert into public.platform_settings (key, value, updated_by, updated_at)
values ('fee_settings',
  '{"enabled":true,"lockFeePercent":0.5,"releaseFeePercent":0.5,"feeWallet":"GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE","minFee":0,"maxFee":0}'::jsonb,
  'GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE', now())
on conflict (key) do nothing;
