-- OrbitEscrow asset columns. Idempotent. Superseded by v50 (USDC/XLM only).
alter table if exists public.workspaces add column if not exists asset_code text default 'XLM';
alter table if exists public.workspaces add column if not exists asset_issuer text;
alter table if exists public.tasks add column if not exists asset_code text default 'XLM';
alter table if exists public.tasks add column if not exists asset_issuer text;
alter table if exists public.escrows add column if not exists asset_code text default 'XLM';
alter table if exists public.escrows add column if not exists asset_issuer text;
alter table if exists public.transactions add column if not exists asset_code text default 'XLM';
alter table if exists public.transactions add column if not exists asset_issuer text;
alter table if exists public.platform_fees add column if not exists asset_code text default 'XLM';
alter table if exists public.platform_fees add column if not exists asset_issuer text;
alter table if exists public.platform_fees add column if not exists amount numeric;
-- Official USDC mainnet issuer (config.js): GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN
