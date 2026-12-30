-- OrbitEscrow v49 stablecoin-first asset columns. Idempotent.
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
update public.platform_fees set amount=amount_xlm where amount is null and amount_xlm is not null;
-- Official mainnet issuers (config.js): USDT0 GATISXX6BZ6NC7IKQBY37CJD4SOZL3CYZJWXEDG6JVIY4WBS6KXJHN6Q; USDC GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN
