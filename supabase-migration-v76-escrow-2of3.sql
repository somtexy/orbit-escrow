-- v76 approval-enforced 2-of-3 escrow accounts.
-- New task locks create a dedicated Stellar escrow account per task
-- (signers payer/freelancer/CS weight 1, thresholds 2, master weight 0,
-- pre-authorized deadline reclaim). These columns store the escrow
-- account, its sequence at lock time, the pre-authorized reclaim XDR,
-- the payer-signed partial release XDR, and generic co-sign state
-- (settlement split / appeal resolution / refund) so the second signer
-- can execute from any device. Legacy claimable-balance rows keep using
-- balance_id and are unaffected.
-- Run BEFORE deploying v76 so partial XDRs sync across phones.
-- (The app tolerates missing columns by stripping them on write, but
-- then release/co-sign XDRs only exist on the signing device.)

alter table public.tasks add column if not exists escrow_account text;
alter table public.tasks add column if not exists escrow_seq text;
alter table public.tasks add column if not exists escrow_create_tx text;
alter table public.tasks add column if not exists escrow_cs text;
alter table public.tasks add column if not exists reclaim_tx_xdr text;
alter table public.tasks add column if not exists release_tx_xdr text;
alter table public.tasks add column if not exists release_tx_expires_at timestamptz;
alter table public.tasks add column if not exists payer_confirmed_at timestamptz;
alter table public.tasks add column if not exists cosign_tx_xdr text;
alter table public.tasks add column if not exists cosign_kind text;
alter table public.tasks add column if not exists cosign_signers jsonb;
alter table public.tasks add column if not exists cosign_meta jsonb;

alter table public.escrows add column if not exists escrow_account text;
alter table public.escrows add column if not exists escrow_seq text;
alter table public.escrows add column if not exists escrow_create_tx text;
alter table public.escrows add column if not exists escrow_cs text;
alter table public.escrows add column if not exists reclaim_tx_xdr text;
alter table public.escrows add column if not exists release_tx_xdr text;

-- One escrow account per task (partial: legacy/draft rows stay null).
create unique index if not exists tasks_escrow_account_uq_v76
  on public.tasks(escrow_account)
  where escrow_account is not null and escrow_account<>'';
create unique index if not exists escrows_escrow_account_uq_v76
  on public.escrows(escrow_account)
  where escrow_account is not null and escrow_account<>'';
