## v78 final (current)

Combined release: v76 approval-enforced 2-of-3 escrow + v77 owner Admin
Delete/sync fix, cache `?v=78`. Run BOTH migrations before deploy:
`supabase-migration-v76-escrow-2of3.sql` then
`supabase-migration-v77-admin-delete.sql`. No feature loss; 158 tests.

## v76 approval-enforced 2-of-3 escrow (current)

New task locks are **approval-enforced on-chain**, not UI-gated. Each task
gets a dedicated Stellar **2-of-3 escrow account**: signers payer,
freelancer and CS/admin (`OWNER_WALLETS[0]`) weight 1 each, thresholds
low/med/high = 2, master weight 0, plus a **pre-authorized deadline
reclaim** transaction (`preauth_tx` signer, weight 2) stored at lock time.

- **Lock (payer signs twice):** Tx1 creates the escrow account with reserve
  only (~3.01 XLM for XLM tasks, ~3.51 XLM for USDC tasks — returned to the
  payer when the escrow closes). The escrow keypair is generated in the
  payer's browser and its secret lives only in memory between Tx1/Tx2 —
  never stored, sent or logged. Tx2 (payer wallet signature + escrow master
  signature added locally) adds the 2-of-3 signers + pre-authorized reclaim,
  trustline (USDC), funds the amount, disables the master key, and pays the
  lock fee — atomically. If Tx2 fails, the reserve is merged back to the
  payer before the key leaves memory.
- **Release:** payer **Confirm work & release payment** signs the release
  transaction first; the partially signed XDR is stored on the task +
  backend (`release_tx_xdr`, 1-hour expiry). Freelancer **Claim payment**
  co-signs (signatures merged by hint if the wallet strips the first) and
  submits. Claim before payer confirmation is impossible on-chain.
- **Deadline reclaim:** anyone submits the stored pre-authorized reclaim
  XDR as-is after the deadline — no signatures. Early submission is
  rejected `tx_too_early`.
- **Settlement / dispute / refund:** one co-signed split transaction from
  the escrow account (freelancer share net of release fee, payer share,
  trustline removal, merge reserve back). Any 2 of payer/freelancer/CS
  sign via the stored partial-XDR co-sign flow; CS co-sign step is labelled
  in the appeal card. No claim-then-pay for new escrows.
- **Legacy:** tasks locked before v76 (claimable balance, no escrow
  account) keep the old claim/reclaim/release-back path and are labelled
  **Legacy escrow**. New locks are multisig only. The workspace **budget
  reserve stays a payer-only claimable balance for now**; each task locks
  separately into its 2-of-3 account.
- **Sequence safety:** before submitting any stored XDR the app checks the
  escrow sequence, balance and trustline. A failed included transaction
  consumes the sequence and invalidates the pre-authorized reclaim; on
  mismatch the app says so and routes to a fresh 2-of-3 co-sign instead of
  failing silently.
- **Backend:** run `supabase-migration-v76-escrow-2of3.sql` **before**
  deploying v76 so `escrow_account`, `escrow_seq`, `reclaim_tx_xdr`,
  `release_tx_xdr`, `payer_confirmed_at` and co-sign columns sync across
  phones. Sync/merge never downgrades escrow state from a stale device.
- **Demo Mode:** demo keypairs sign both steps locally (payer, freelancer,
  demo CS = platform-fees account), so lock → submit → confirm/sign →
  claim works end-to-end in demo.

**Testnet proof (31 Dec 2026):**
- Escrow setup + fund: `1857ce5002873b93af8f9e3fbdd27734d2c26ce4415269af2e04f0c879d84132`
- Freelancer-alone claim (no submission/payer signature): rejected `tx_bad_auth`
- Payer-alone early take-back: rejected `tx_bad_auth`
- Early reclaim (pre-authorized, no signatures): rejected `tx_too_early`
- Payer-confirm + freelancer-claim release: `93c4c3aef005fa9b902f16e3848e691b7e07415384ded71951bc2c6b3e3a18d7`
- Deadline reclaim after deadline (no signatures, anyone submits): `943aa2bb20496c8b2d74d7299dbacb3e08fe0e51edf1840adfc053ecdf2747c3`
- Issued-asset (USDC mechanics) release: `5a9b7d903be6ba79cefe35b4d7f5183862cba07ed5aea82b8fe36b4ed0f721ca`
- Dispute split CS + freelancer (payer refused): `116a9d4ffbd20a99f7cfe7b1976a869f16f06087450d355b1bbe2488def51bb1`

Earlier claimable-balance custody descriptions below are history for
legacy tasks, superseded by v76 for new locks.

## v56 connect-wallet-only (current)

Chinonso decision 2026-12-31: no separate sign-in message for now.
Connect Wallet uses Albedo `public_key` with no token; the connected
address is identity for spaces, profile, invites (Agree/Cancel), chat,
deliverables and appeals. Admin shows only for the owner wallet.
Money/trustline transactions still sign in Albedo. Backend sync uses
anon policies (`supabase-migration-v56-connect-only.sql`).
Honest MVP limit: anon policies do not prove wallet ownership; restore
signed wallet auth + member-only RLS and add more wallets after the
hackathon, before mainnet. Earlier sign-in sections below are history,
superseded by v56.


# OrbitEscrow Backend Setup (Supabase) — v44 live, step by step

Chinonso approved the backend build on 30 Dec 2026, mainly so workspace
**chat** works across devices. **v44: the live project `orbitescrow`
(ref `jlygnqenyotewffpsgbq`, https://jlygnqenyotewffpsgbq.supabase.co)
is the default backend in `config.js` for every phone** (anon public
key only, RLS-protected). Two one-time steps remain on that project:
**Step 2b run `supabase-migration-v44.sql`**, then **Step 5 redeploy
`verify-wallet`** from the updated source. Until the migration runs,
Backend sign-in/invites will error honestly (schema incomplete) — new
invites are never silently left local pending.

Backend gives: wallet-signature identity + @username profiles, workspace /
member / task / deliverable / chat sync across devices, **realtime
workspace chat**, notifications, transactions record, and a private
storage bucket for deliverable files.

## Step 1 — Create the Supabase project
1. Go to https://supabase.com, sign in, **New project**.
2. Name: `orbitescrow`. Set a strong database password and save it in
   your password manager — never in chat or code.
3. Region: closest to your users. Wait for provisioning to finish.

## Step 2 — Run the schema (one paste)
1. Left sidebar → **SQL Editor** → **New query**.
2. Open `supabase-schema.sql` in this repo, copy **everything**, paste, **Run**.
3. Expect "Success. No rows returned." This one paste creates:
   profiles, login_nonces, workspaces (with signed-budget fields),
   workspace_members, tasks, escrows, invites, appeals, appeal_messages,
   settlement_proposals, deliverables (typed: figma/drive/github/preview/
   document/image/final-file/other), ratings, notifications, activity,
   **chat_messages, chat_reads, transactions**, Row Level Security
   (members-only) on every table, realtime publication for chat /
   deliverables / notifications / appeal messages / tasks, and the
   private **`deliverables` storage bucket** with member-only policies.
4. Safe to re-run if you need to update later.

## Step 3 — Enable realtime (verify)
The schema already adds the tables to the `supabase_realtime`
publication. To verify: **Database → Replication → supabase_realtime**
should list `chat_messages`, `deliverables`, `notifications`,
`appeal_messages`, `tasks`. If a table is missing, toggle it on there.

## Step 4 — Storage bucket (verify)
**Storage** should show a **private** bucket named `deliverables`
(created by the schema). Files use path
`<workspace_id>/<task_id>/<filename>`; only workspace members can
read/write (RLS policies on `storage.objects`). Downloads use signed
URLs. Do **not** make the bucket public.

## Step 5 — Deploy the wallet-login Edge Function
Wallet signature login must be verified server-side.
1. **Edge Functions → Deploy a new function**, name it exactly
   `verify-wallet`.
2. Paste all of `supabase-functions-verify-wallet.ts`, deploy with
   **Verify JWT OFF** (`--no-verify-jwt`): the function does its own
   Stellar-signature auth; with JWT verification on, the gateway
   rejects the anon key ("Invalid auth token", probed live v44).
3. No secrets to set: Supabase injects `SUPABASE_URL`,
   `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` automatically.
   The service-role key lives **only** there — never in the frontend.
4. Flow: site requests a nonce, Albedo signs the login message, the
   function verifies the Stellar ed25519 signature (base64 or hex,
   SEP-53 or raw), creates/links the auth user + profile, and returns
   a session token.

## Step 2b — v44 alignment migration (live-schema adapted, v45 repo sync)
The live project uses a **wallet-text schema**: profiles keyed by
`wallet` (+ `wallet_address`, sync trigger), text ids everywhere,
invites addressed by legacy `to_wallet` (backfilled to
`invitee_wallet`), `workspace_members.workspace_id` text,
`notifications`, `escrow_messages`, `login_nonces` with unique
`wallet_address`. `supabase-migration-v44.sql` in the repo now
matches that live schema exactly — re-running it cannot fail with
text = uuid. Fix/refresh: SQL Editor → New query → paste **all** of
`supabase-migration-v44.sql` → Run. Safe to re-run.
**One re-run is required** for the explicit grants: probed live
2026-12-30, anon SELECT on profiles returned 42501 and a
valid-format verify-wallet nonce returned 500 "permission denied
for table login_nonces" (invalid wallet correctly 400). The adapted
migration grants anon SELECT on profiles and service_role ALL on
login_nonces + app tables. After the re-run, nonce + connection
test should pass; then Backend sign-in on the phone.

## Step 6 — Connect in the in-app wizard (override only)
v44 already defaults to the live project in `config.js`; the wizard is
only needed to point one browser at a different project.
1. Open OrbitEscrow → **Profile** → **Backend Connection wizard**.
2. In Supabase **Project Settings → API**, copy **Project URL** and
   **anon public** key.
3. Paste both into the wizard, tap **Test connection**, then
   **Save backend connection**. The wizard saves them in that browser
   and the status flips from **Local Mode** to **Backend connected**.
4. Tap **Backend sign-in** (Albedo signature). Existing local-pending
   invites sync **automatically** and become **backend-delivered —
   pending Agree**; backend invites for your wallet pop up Agree/Cancel.
5. No per-phone wizard repeat: `config.js` defaults apply everywhere.
6. **Never** paste the `service_role` / secret key into the wizard,
   `config.js`, or anywhere public — it bypasses all security. The
   wizard rejects it. The anon public key is protected by RLS.

## Step 7 — Test with two wallets (chat proof)
1. Wallet A (you): open site, Connect Wallet (Albedo, testnet),
   Dashboard → Profile → **Sign in with wallet signature**, approve.
2. Create a workspace (sign budget), add Wallet B as a member,
   **Sync workspaces to backend** (Profile screen).
3. Wallet B (second browser/phone): Connect Wallet, sign in with
   wallet signature, **Pull workspaces from backend**.
4. Both open **Dashboard → Chat** for the space. Send a message from A —
   it should appear on B in realtime, and vice versa.
5. Freelancer submits a deliverable (any type) on a task — a system
   message appears in chat; payer requests revision / accepts — system
   messages appear too.

## Security model
- **Anon key is public, RLS is the lock.** Every table has RLS;
  workspace data, chat, deliverables and files are **members-only**.
- **Signed wallet ownership:** sessions are issued only after the Edge
  Function verifies a Stellar signature over a single-use 5-minute nonce.
  `my_wallet()` maps the session to the profile wallet; policies check
  membership against it. Chat inserts must come from your own wallet
  (or be system messages from a member session).
- **Service role never in frontend.** Only the Edge Function uses it.
- Invites are addressed to one wallet; RLS lets only creator/members
  and that invitee wallet read/respond. Before mainnet: audit RLS,
  add rate limiting, rotate keys if service role was ever shared.

## What is live vs. what needs your project
- **Live now (v44 Backend Mode default):** config.js points every phone
  at project orbitescrow; typed deliverables, workspace chat, optional
  tasks, signed budget, Albedo escrow, faucet, demo.
- **One-time on the live project:** run `supabase-migration-v44.sql`
  (Step 2b) + redeploy `verify-wallet` (Step 5), then Backend sign-in
  unlocks cross-device sync, realtime chat, invite notifications
  across phones, deliverable file storage, global proof lookup.
- **Roadmap:** Soroban 2-of-3 arbitration escrow, USDC settlement, mainnet.

## Identity model (simple, no extra burden)
Your **connected wallet address is your identity**. Albedo asks for your
Albedo password inside Albedo when connecting/signing — that proves
ownership and is enough. OrbitEscrow adds **no extra password, no KYC,
no separate identity verification form**, and never sees your Albedo
password or keys. The backend records the wallet address as member
identity. The one backend sign-in signature (Step 5 flow) exists only
so the backend session is tied to that address; it is approved in
Albedo like any signing, with no OrbitEscrow password field.

## Wallet profiles
On wallet connect the site loads the backend profile for that Stellar address; after Backend sign-in (Albedo signature) it creates one if missing, keyed unique by wallet address, and updates last-seen. Display name/avatar/bio/role edited in Profile save to backend; members, chat and deliverables show profile name + short address + avatar/initials.

## v37 invites
No invite links/tokens. `invites.invitee_wallet` is the address the
freelancer registered with; status pending/accepted/declined/
cancelled; a `notifications` row tells that wallet "<creator> wants
to add you to <space>. Agree or Cancel?" Re-running the schema adds
the v37 columns/indexes/realtime safely.

## v39 profile pictures bucket

The one-paste `supabase-schema.sql` now also creates public Storage bucket `profile-pictures` (2 MB, jpeg/png/webp) with owner-only insert/update/delete policies (folder = wallet address linked to the signed-in profile) and public read so avatars display in Members, Chat and invites. Verify in Supabase → Storage that `profile-pictures` exists after running SQL. Users just tap **Upload profile picture**.


## v43 invite delivery honesty
Root cause of the phone-test confusion: the backend was built but not
connected live, while the pending-invite card claimed a notification had
been sent. In Local Mode an invite exists only in the creator's browser,
so another phone cannot see it even with the same wallet connected.
v43 labels this **Local pending — not delivered yet**. Only after the
invite is saved to the connected backend (new invite while signed in, or
Sync after connecting) does it become **Backend delivered — pending
Agree**. Accepted/declined remain separate final states.

## v44 no more local pending
Backend Mode is the default. New invites require Backend sign-in and
save through the backend, or the app shows the backend error and rolls
the invite back for retry — nothing is silently left local pending.
Existing local-pending invites auto-sync on wallet connect / Backend
sign-in. Connection test probes `profiles?select=wallet_address`
because `GET /rest/v1/` is service-role-only and returns 401 even for
a valid anon key.


## v47 Admin Dashboard setup
1. Supabase SQL Editor: run all of `supabase-migration-v47-admin.sql`.
2. Owner wallet connects + Backend sign-in (Albedo signature).
3. Open Dashboard → Admin → Load live platform data.
Owner seed is in admin_users; add more admins only in SQL Editor. Never paste service_role into the site.

## v59 Wallet faucet setup (owner only)

1. Run `supabase-migration-v58-wallet-faucet.sql` in SQL Editor (creates `faucet_claims`, records default fee settings allocating fees to admin wallet).
2. Deploy Edge Function **orbit-faucet** from `supabase-functions-orbit-faucet.ts`, JWT verification OFF.
3. Set Edge Function secrets: `FAUCET_TREASURY_SECRET` (treasury signer S-key, server-only — never browser/repo/chat), optional `FAUCET_DAILY_CAP_USDC` (default 100), `FAUCET_COOLDOWN_HOURS` (default 24).
4. Fund treasury wallet: Friendbot XLM, add USDC trustline (testnet issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`), Circle faucet USDC. Refill when Admin → Settings & Fees shows treasury low.
5. v62: OrbitEscrow faucet is hidden from users until owner enables it. User route is Friendbot XLM → USDC trustline → Circle faucet USDC → Refresh.


## v60 Wallet design (31 Dec 2026)
Wallet redesigned from owner inspiration: black Main screen, total balance card with eye toggle and network pill, Deposit/Faucet/Send action cards, My assets USDC/XLM rows, minimal words. Forms open only after action tap; details live in Settings. Mainnet send remains locked; fees still allocate to admin wallet.


## v62 faucet route
User-facing test funds use Friendbot + Circle only. OrbitEscrow faucet backend/admin setup above is future/hidden, not promised in Wallet/Deposit.


## v62 Wallet colour and scale
Wallet matches OrbitEscrow violet/teal/dark-navy platform colours with compact professional sizing. Deposit uses Friendbot XLM, USDC trustline and Circle faucet only.


## v63 invite sync fix

Invite/Add member no longer fails with raw ON CONFLICT database wording. Backend upserts fall back to select/update/insert when the live database has partial unique indexes, duplicate pending invites return the existing invite, and users see plain retry wording. Optional migration `supabase-migration-v63-invite-on-conflict.sql` adds non-partial unique indexes. Wallet v62 design, Circle/Friendbot faucets, fees to admin wallet unchanged.

## v64 invite workspace-id fix

Invite/Add member no longer fails when the live `workspaces` table has an `id` column with no database default. Workspace sync looks up the existing space by backend id, client id, then name + owner wallet, patches it without changing its primary key, and inserts new spaces with a generated UUID. Full workspace re-sync failure no longer blocks invite delivery, duplicate pending invites stay graceful, member/notification/profile inserts retry with a generated id when needed, and users never see raw database wording. Migration `supabase-migration-v64-workspace-id-default.sql` sets generated id defaults matching each table's id type.


## v65 invite legacy-schema fix

Invite/Add member no longer fails on legacy alias columns such as `invites.from_wallet` (NOT NULL on the live table). Invite, workspace, member, notification and profile payloads now fill every known alias (`invited_by`/`from_wallet`/`inviter_wallet`, `invitee_wallet`/`to_wallet`, `workspace_id`/`space_id`, `wallet_address`/`wallet`, and more) with non-null values; columns a given schema does not have are stripped and the write retries, keeping the aliases that exist. Invite fetch/Agree/Cancel read legacy aliases too, auto-sync no longer marks an invite delivered when its insert failed, and database errors are plain language at the source. Migration `supabase-migration-v66-invite-legacy-schema.sql` (corrected replacement for the v65 migration) adds/backfills alias columns, installs sync triggers, relaxes legacy NOT NULL columns (never primary keys or canonical required columns), and sets safe defaults.

## v66 corrected invite migration

The v65 migration failed in Supabase with "multidimensional arrays must have matching dimensions" because its alias groups have different lengths and Postgres multidimensional arrays must be rectangular. Run `supabase-migration-v66-invite-legacy-schema.sql` instead: alias columns and alias groups are JSONB arrays (one row per table/group), so unequal group lengths are valid. The v66 migration was executed twice against a local Postgres legacy-schema mock (including `invites.from_wallet`/`to_wallet` NOT NULL) with `ON_ERROR_STOP`, backfilled aliases, installed all five sync triggers, and a canonical-only invite insert correctly filled `from_wallet`/`to_wallet`. App cache was `?v=66`; invite payload behaviour from v65 is unchanged.


## v67 per-task USDC/XLM asset

Each task now chooses USDC or XLM independently of the space budget asset. The creation allocation rows and Add Task form have an asset selector with a dynamic amount label and fee preview. Only tasks in the budget asset count against the space budget; a USDC task in an XLM-budget space (or vice versa) locks separately from the payer wallet and is not blocked when the budget is fully allocated. Allocation, totals and fees are reported by asset. Locking checks payer/freelancer/admin trustlines and payer balance in the task asset, and lock/release fees go to the admin wallet in that asset. Existing tasks without an asset inherit the workspace asset. Run `supabase-migration-v67-task-assets.sql`; app cache is `?v=68`.


## v68 realtime status
Invite/member/task/chat/notification status refreshes automatically every 5 seconds while visible (30 seconds hidden), plus on focus/online. Pending invites update to accepted/declined live with a toast — no reload needed. No migration required.

## v69

No migration. Chat uses existing chat_messages + realtime polling; writeup dismissals are stored per wallet in localStorage.

## v70
No migration. Task rows sync on add; realtime/pull merges tasks into existing workspaces by backend/client id.


## v72 backend-only audit

All shared/user data (profiles, spaces, members, invites, tasks, deliverables, chat, appeals, notifications, transactions, address book, support tickets, fee/platform settings, preferences incl. dismissed writeups/network/balance-hide) syncs to Supabase backend and pulls on connect/realtime. localStorage is cache/session/device only (wallet session public address, selected space, price cache, device id, backend config). Run `supabase-migration-v72-backend-only.sql`.


## v72 form persistence + locked sync
All form fields (including task asset/amount) survive polling rerenders. Locked task balance ID/tx/fees sync to backend tasks+escrows and reconcile on reload; transaction records use unique client ids with automatic retry queue. Task 1 1 XLM lock recovered from Horizon proof. Run supabase-migration-v72-locked-sync.sql.

## v73 per-task lock isolation
Task identity is strict (client_id + backend id). Known-lock recovery requires exact asset, title, amount and parties, applies to one task only, and duplicate copied locks are repaired: Task 2 resets to draft 1 USDC with Lock button, Task 1 keeps its XLM lock. Run supabase-migration-v73-task-lock-isolation.sql.


## v74 compact deliverables + less writeup
Deliverable type selector is compact icon chips (no giant radio circles — global input width fix); user-facing notes shortened across app screens, essential help stays short/dismissible.

## v75 role/state task actions
No migration. Task action matrix is client logic over existing backend task/deliverable/completion fields.

## v77 Admin delete migration

Run `supabase-migration-v77-admin-delete.sql` in the Supabase SQL Editor. It adds `suspended/status/archived` columns, ensures `admin_audit_log`, and re-applies connect-only policies/grants including DELETE for cascade tables. Idempotent.
