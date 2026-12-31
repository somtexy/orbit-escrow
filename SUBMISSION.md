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

# Stellar Hacks submission — OrbitEscrow (Workspace v5 — appeal to CS)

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


Deadline: **Tue 29 Dec 2026, 21:00 WAT**.

## Upload steps (replace repo files)
1. GitHub repo `orbit-escrow` → Add file → Upload files → select ALL files
   from this zip (root level) → Commit. GitHub Pages redeploys automatically.
2. Open https://somtexy.github.io/orbit-escrow and test Demo Mode once
   (sample workspace → lock Ada's task → claim).
3. DoraHacks: create Build with copy below, then submit it to
   Stellar Hacks: Full Orbit before the deadline.

## Copy-paste Build text

**Name:** OrbitEscrow

**Brief:** Project workspaces with on-chain escrow on Stellar — anyone
creates a workspace, invites their freelancers, agrees amount and terms
per task, and locks each payment on-chain before work starts.

**Tags:** Payments, Stablecoins

**Project link:** https://somtexy.github.io/orbit-escrow
**GitHub:** https://github.com/somtexy/orbit-escrow

**Description:**
Freelancers in Nigeria and across Africa lose work to a trust problem:
clients fear paying before delivery, freelancers fear delivering without
payment — and PayPal/Wise escrow isn't available to everyone. OrbitEscrow
is a workspace product with approval-enforced 2-of-3 escrow accounts on Stellar (native multisig + pre-authorized deadline reclaim). There are
no fixed roles: anyone creates a project workspace, invites multiple
freelancers into the space by wallet address (invitee Agrees or Cancels), and agrees
amount, deadline and terms per task inside it. Each task gets its own
escrow account — locked before work starts, verified on-chain by the
freelancer, released only when payer signs confirmation and freelancer
co-signs to claim (~5 seconds), reclaimable by the payer via the
pre-authorized transaction only if the deadline passes. Neither side can
take the funds alone (proven: tx_bad_auth). It includes a full professional site — Home, Features, How It Works, Pricing & Fees, Security & Trust, Use Cases, Docs/Guide, FAQ, About, Roadmap, Support, Terms, Privacy — plus a separate Dashboard (sidebar desktop, bottom nav mobile, overview cards, search/filter, #app hash routing), animated landing numbers/scroll reveal respecting prefers-reduced-motion, Connect Wallet picker (Albedo only, real logo, web signer — keys never touch the app), home-page Stellar Testnet faucet (Friendbot API, free test XLM), clearly separated Demo Mode (labelled entry, DEMO banner, Exit Demo, demo data never mixed with wallet workspaces), mobile + laptop responsive, workspace/member/task management
with totals, wallet-address invites with Agree/Cancel notifications, import-by-balance-ID, live escrow status with
countdowns, and transaction history with explorer links. No wallet? Demo
Mode creates a sample workspace with two demo freelancers, Friendbot-funded,
so anyone can run the full flow in a minute.

How to test: open the demo → Start Demo Mode → sample workspace → Lock
25 XLM on Ada's design task → Submit work → Confirm work & release
(payer signs) → Claim payment (freelancer co-signs). Lock with a
1-minute deadline to watch early reclaim get rejected (tx_too_early)
and succeed after it with no signatures. Or tap Connect Wallet and approve in Albedo on testnet (fund first via the home-page faucet if needed), create
your own workspace, invite a freelancer, and sign real transactions.
Connected state: header shows your shortened address pill + Disconnect;
network selector shows Stellar Testnet active (Mainnet coming soon).
`node demo.mjs` proves both exits from the terminal; `node test.mjs`
runs 74/74 logic tests.

Verified testnet transactions (28 Dec 2026):
- Lock 25 XLM: e954380fa14546921bcdc27209cce9d39fa1430369bf976fb81ccd37c6f93e4d
- Freelancer claim: bd6ff759d521ba6e1fc236556cefac0928dfd316b8bbe98c19529c25514fccca
- Lock 10 XLM: 6f431ada206632fb3ed117cffe9b8d12fbe88e63b9caa0344524174908d0434c
- Payer reclaim: 6db90f72160b44187317f67f236d38764fc2dcacd28d3a7e57b150d10d7f3017

Honest limitation: time-locked escrow, not approval escrow — a freelancer
can claim any time before their task deadline. Workspace records are
browser-local (no backend yet); the on-chain claimable balance is the
source of truth. Soroban client-approved release + arbitration escrow (CS co-signer) is
the roadmap. Production would settle in USDC with local off-ramps;
business model is a proposed 1% platform fee per locked task (payer pays
amount + fee, freelancer receives the full agreed amount, shown before
signing; Demo Mode collects it on-chain in the same transaction).

v4 scenario handling: workspace budget/vault view (agreed / locked /
reclaimable / claimed / unfunded / returned / fees) with NO custodial
platform wallet; delete/close is mutual-agreement only — propose close,
every member with an agreed/locked task approves, locked escrows block
deletion until claimed/reclaimed/released, archive only hides locally;
refund request + freelancer release-back (claim + payment); member
removal warnings; draft-only amount edits; milestone tasks; dispute
flag with no fake resolution; insufficient-balance, wrong-wallet,
wrong-network, double-settle and expired-deadline guards.

v5 appeal flow: if parties are not agreeing (close blocked, dispute,
refund refused, claim dispute), either party appeals to Customer
Support from the task/workspace — category, their side, desired
outcome — opening an in-workspace support chat thread where CS chats
with both parties. Status: Open → CS reviewing → Waiting on parties →
Resolved. Demo Mode has a clearly labelled demo CS responder; wallet
mode records locally + exports an appeal pack to send to support
(SUPPORT_CONTACT config in logic.js). CS resolution actions recorded:
release to freelancer, release back to payer, split via new tasks,
extend deadline via new task, close workspace by CS decision
(substitutes for close approvals, never overrides locked escrows).
Honest limit: CS cannot unilaterally move claimable-balance funds in
this MVP — resolutions are executed by the parties' own signatures;
Soroban arbitration escrow with CS/arbitrator co-signer is the roadmap.


**v12 polish:** transaction-state progress (awaiting signature / pending / confirmed / failed, wallet cancellation handled gracefully), live XLM→USD equivalents across hero/dashboard/tasks/confirm modals (cached, labelled estimate fallback), and a non-blocking guided onboarding checklist (skippable, dismiss-forever).

**v13 polish:** settlement negotiation before CS (propose/counter/accept/reject a split % per task with full status history, "Try settlement first?" reminder banner on the appeal form, honest claim-then-pay-payer-share execution) and persistent wallet session (refresh reconnects Varial/xBull/Albedo/Rabet from public address only — never keys; disconnect forgets; demo resume creates fresh accounts).

**v14 backend-ready:** full Supabase schema (profiles/@username, workspaces,
members/roles, tasks, escrows, invites, appeals/CS chat, settlements,
deliverables, ratings/reputation, notifications, activity, RLS), wallet
signature login with server-side verification Edge Function, wallet-address
invites (pending/accepted/declined, Agree/Cancel notification — no invite
links), workspace sync, notifications,
reputation ratings, deliverable evidence links, public escrow proof pages,
two-option space creation, deadline reminders. Runs in labelled Local Mode with no
keys; paste Supabase URL + anon key into `config.js` for Backend Mode
(BACKEND-SETUP.md). Soroban 2-of-3 arbitration escrow remains the roadmap.


## v16 (2026-12-29) — animation/font visibility fix
Cache-bust all CSS/JS (`?v=16`), inline critical font/animation CSS, independent inline count-up (hero counters on load) + scroll-reveal engine, Google Fonts preconnect/preload/display=swap. Reduced-motion respected.


## v17 — wallet detection for every wallet
Varial mobile in-app browser detected via its `window.stellar` beacon + `FreighterMobile/` UA marker (beacon carries no signer — mobile connects over WalletConnect v2, `stellar:testnet` / `stellar_signXDR`; WalletConnect Project ID configured in `config.js` in v21, wallet-specific deep links trigger approval in Varial/LOBSTR/Hana from a phone browser). Detection polls 0/500/1500/3000ms for Varial, xBull (`window.xBullSDK`), Rabet (`window.rabet`), Hana (`window.hanaWallet`), LOBSTR signer/WalletConnect, Albedo web signer, plus SEP-60 provider announcements; badges and a plain-English wallet-check panel update live. Desktop Varial tries `@stellar/varial-sdk` then `@stellar/freighter-api`, with `requestAccess` fallback if `isConnected` races/times out.


## v25 WalletConnect fix + 3-wallet picker
Tapping WalletConnect previously did nothing visible (relay pairing awaited
before the AppKit options/QR modal opens, no spinner/error/timeout). v25
shows a visible "Opening WalletConnect…" state, forces the AppKit modal
above the picker, and shows a visible error with Albedo/Demo fallback if
options do not appear within 15s. Picker now shows ONLY Albedo, xBull and
WalletConnect with their real official logos embedded locally.

## v24 branded wallet picker
Same one-logic kit integration, professionally designed picker:
OrbitEscrow-branded theme, local wallet icons, mobile bottom sheet.

## v23 fresh wallet integration
One Connect button opens the Stellar Wallets Kit picker (Freighter/Varial,
Albedo, LOBSTR, Hana, xBull, Rabet, WalletConnect QR/deep-link), Testnet
fixed, kit bundled locally and lazy-loaded — no CDN, no fallback patching.
Mobile Chrome connects via Albedo in-page or WalletConnect into the
Varial/LOBSTR/Hana app; signing uses the same kit call.

## v22 wallet connect (superseded by v23)

One Connect button opens the Stellar Wallets Kit picker (Varial, xBull,
Albedo, LOBSTR, Hana, Rabet, WalletConnect QR/deep-link), Testnet fixed,
address pill + disconnect, persisted session — the RainbowKit/AppKit
pattern adapted to Stellar. Built-in wallet rows remain as CDN fallback.

## v26 update (29 Dec)
Albedo-only wallet (phone-proven connect), mobile-responsive dashboard (390/360px, no overflow), connected-state consistency fixed, escrow lifecycle + claimable-balance docs added. Demo Mode lock→claim and verified testnet hashes remain the judge proof path.

## v28 update (29 Dec)
Separate page for every menu option (home = hero, highlights, faucet, Demo entry). Workspace creation: choose budget, sign funding transaction locking budget from wallet into claimable-balance escrow, workspace created only after confirmation. Tasks cannot exceed remaining budget.

## v29 update (29 Dec)

Wallet connect stays on the current clean page (no auto-jump to stacked dashboard); old stacked homepage sections deleted from markup entirely, separate pages intact.

## v31 update (30 Dec)

Homepage contains no workspace-budget amount or create-workspace form. Budget choice and signed funding live only in the Dashboard create-workspace screen; homepage is hero, stats, Explore separate pages and faucet only.

Section map: Home (hero/stats/Explore/faucet only); 12 separate site pages (Features→Privacy); Dashboard screens Overview/Workspaces/Create Workspace/Workspace/Members/Tasks/Appeals/Transactions/Notifications/Tools/Profile, each its own route (`#app/<section>`). Budget signing only on Create Workspace screen.


v31: professional inline SVG icon system across every page/screen (no emoji icons, visible SVG disconnect/power button), and a prominent homepage Testnet Faucet directly under the hero with hero/nav/mobile-menu "Get test XLM" links and connected-address prefill.

## v32 update (30 Dec)

Sign-budget create-workspace button fixed (was unbound): immediate visible feedback for validation, confirmation, Albedo signing, cancel and success.


## v33 update (30 Dec)

Two-option space creation: without specific tasks (no allocation yet) or with tasks (creator decides each amount, allocation checked vs budget). No templates/auto tasks.

## v34 update (30 Dec)

Tasks optional (zero-task workspace fully works; gentle recommendation only), freelancer task visibility with Assigned-to-me filter, and space name shown on every task card/activity/notification.

Deliverables: submitted inside tasks with links/notes/version, payer review/revision/accept in platform, status + space/task name shown; link-based MVP, backend file storage roadmap.

## v35 update (30 Dec)
Deliverable type options all available (Figma, Google Drive, GitHub, live preview, document, image, final file, other) with icons, hints and validation; multiple deliverables per task. New Dashboard Workspace Chat screen for people in a private space, with deliverable/revision/acceptance system messages and unread badge; browser-local until backend realtime is connected (stated honestly in-app), support appeal chat separate.

Backend: Supabase schema/RLS/realtime/storage + verify-wallet Edge Function + sync client complete in repo; live connection needs project URL/anon key (BACKEND-SETUP.md). Local Mode labelled honestly until connected.

Identity: wallet address is identity; Albedo password/signing is enough, no extra password/KYC burden.
## v36 update (30 Dec)

Professional landing-page redesign with explicit positioning: private workspace escrow for clients and freelancers who already agreed, signed workspace funding, optional tasks, deliverables through the platform, workspace chat, 2-of-3 dispute path, non-custodial Stellar claimable balances, and honest testnet demo/faucet. Homepage previews link to separate pages; dashboard remains separate.

## v37 update (30 Dec)
Invite flow corrected after phone test: invite links removed
completely. Invite by wallet address only; profile located by
address; invitee Agrees or Cancels from Notifications; pending /
accepted / declined status visible to creator, pending cancellable;
chat/members accepted-only. Backend invites + notifications schema
updated; Local Mode labelled honestly.


## v38 — profile, invite popup, space navigation

Profile screen prominently lets each wallet add display name and profile picture (upload resized in browser or https link, initials fallback), shown in members/chat/invites. Pending workspace invite pops up on connect/site open with Agree/Cancel and × close; × keeps it in Notifications for later. Bottom navigation is slim (Dashboard, Spaces, Alerts, Profile); Chat and Appeals moved inside the selected space with Overview/Members/Tasks/Deliverables/Chat/Appeals tabs.

## v39 profile picture upload only

Upload profile picture from phone/computer. Backend storage bucket `profile-pictures` with owner-only write policies; Local Mode resized browser save labelled.

## v40 clean space arrangement

Space interior redesigned spacious: header with status/budget/members/role, large section cards instead of cramped pills, Deliverables own section, roomy chat/appeals/tasks/members.

## v41 dashboard 8 boxes

Money row + workspace activity row, icon chips, big numbers, honest microcopy, tap-through cards; `screen">` attribute leak fixed and test-enforced.

## v42 icon placement fix

Icons perfectly centred in their squares site-wide (dashboard boxes, space tabs, bottom nav, header, deliverable types, profile, faucet, feature cards); root-cause specificity fix, measured dx/dy = 0 mobile + laptop.


## v43 invite honesty + Backend Connection wizard

Local Mode invites no longer claim a notification was sent. They are labelled local pending — not delivered yet, saved in the creator's browser only. Backend-delivered pending Agree appears only after a successful backend save/sync. In-app wizard connects Supabase by Project URL + anon public key with connection test and service-role rejection.

## v44 live backend default + verify-wallet alignment

Live Supabase project orbitescrow (jlygnqenyotewffpsgbq) is the default
backend in config.js (anon public key, RLS-protected) for every phone.
supabase-migration-v44.sql aligns the simplified live schema with the
app/verify-wallet (profiles.id/auth_user_id/wallet_address backfilled
from wallet, login_nonces, missing tables, grants, RLS, realtime,
storage); redeploy verify-wallet after running it. New invites deliver
through the backend or error for retry — no silent local pending;
existing local-pending invites auto-sync on connect/sign-in.

## v46 space overflow fix

Space cards shrink safely on narrow phones (minmax(0,1fr) tracks,
min-width:0 cards, wrapping text); zero horizontal overflow verified
at 320/360/390/430px and laptop. Cache-bust `?v=48`.


v47: owner Admin Dashboard (owner-only, RLS protected) for platform-wide users/spaces/escrows/appeals/transactions/settings/audit. Run supabase-migration-v47-admin.sql in Supabase.

Platform fees v47: 1% total = 0.5% on locking funds (payer pays amount+lock fee) + 0.5% on releasing/claiming (freelancer net amount-release fee), shown before signing. 500 XLM example: 2.5+2.5=5 total, payer 502.5, freelancer net 497.5. Admin settings control lock/release %, fee wallet, min/max, enable/disable and fee revenue.

v50: USDC/XLM only — creator locks whichever they hold (balances/trustline shown, held asset recommended), USDC faucet flow (Friendbot XLM → USDC trustline → Circle faucet Stellar Testnet), two-option space creation with task allocation.


## v51 profile cleanup
Normal users see Account sync and Sign in securely only. Backend connection setup and health are owner-only in Admin System. Invite while signed out opens Sign in securely first modal and retries automatically after sign-in.


## v52 USDC faucet visibility

USDC on Stellar testnet faucet is impossible to miss: homepage hero secondary button “Get test USDC/XLM”, dedicated faucet section immediately after the trust strip, nav/footer links, Dashboard empty/low-balance banner, Create Workspace USDC card + insufficient-USDC warning faucet buttons, and Testnet Tools faucet first card. Steps everywhere: 1 Friendbot free test XLM → 2 Add USDC trustline (verified issuer) → 3 Circle faucet, choose USDC + Stellar Testnet. Cache-bust `?v=52`.


USDC balance area now explains a 0 balance honestly: if the wallet has XLM but no USDC trustline, it shows “USDC balance: 0 · No USDC trustline yet”, completed/pending steps (Friendbot XLM → Add USDC trustline → Circle faucet), blocks the Circle step until the trustline is signed, and provides Refresh balance plus auto-refresh after trustline signing, faucet return, window focus and polling.


Header button is short “Connect Wallet” only (no long sign-in text overlapping the logo on mobile). Tapping it opens a connect modal explaining under the Albedo option: connect Albedo, then approve one sign-in message to sync invites/chat, no extra password.

## v58 update — Wallet, faucet, professional fee model

OrbitEscrow now includes a Wallet page (bottom nav: Dashboard, Spaces, Wallet, Alerts, Profile; owner also sees Admin) — an Albedo frontend inside the platform: balances, receive/deposit with QR, send USDC/XLM signed in Albedo, USDC trustline, Friendbot XLM + USDC trustline + Circle USDC faucet, address book and history. OrbitEscrow holds no funds: wallet money stays in the user's Albedo account and escrow locks on Stellar in a claimable balance. Testnet/Mainnet share one config switch (Horizon/passphrase/issuer/explorer/faucets); mainnet send stays locked until testnet proof + owner approval. Business model: 0.5% lock fee + 0.5% release fee = 1% total, shown before signing, allocated to the admin fee wallet in the same signed transaction, receipted, and reported by asset in the owner Admin dashboard.


## v59 Wallet redesign
Professional wallet hierarchy: balance hero, Receive/Send/Faucet/Trustline quick actions, clean USDC/XLM asset rows, and Receive/Send/Faucets/History/Address book tabs. Custody is one subtle non-custodial line; network, issuer, Horizon and admin fee-wallet details are expandable. Mainnet send remains locked until testnet proof and owner approval.


## v60 Wallet design (31 Dec 2026)
Wallet redesigned from owner inspiration: black Main screen, total balance card with eye toggle and network pill, Deposit/Faucet/Send action cards, My assets USDC/XLM rows, minimal words. Forms open only after action tap; details live in Settings. Mainnet send remains locked; fees still allocate to admin wallet.

Wallet Swap (v60): USDC↔XLM via Stellar DEX path payment. Live Horizon strict-send quote shows estimated/minimum receive, rate, slippage and network fee before Albedo signing; no liquidity = honest failure, no fake quote. Mainnet swap locked until approval.


## v62 — Circle/Friendbot faucet route (31 Dec 2026)
Wallet Deposit test funds: Friendbot XLM → USDC trustline → Circle faucet USDC (Stellar Testnet) → Refresh. OrbitEscrow 1–5 faucet claim UI removed until ready; no setup-pending promise to users.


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

- v69: WhatsApp-style space chat (own right / others left, name only, tiny readable time, live without reload) and dismissible long writeups (×, never shown again per user/wallet).

- v70: creator-only task add/edit/lock, member task visibility, immediate task sync + realtime merge.


## v72 backend-only audit

All shared/user data (profiles, spaces, members, invites, tasks, deliverables, chat, appeals, notifications, transactions, address book, support tickets, fee/platform settings, preferences incl. dismissed writeups/network/balance-hide) syncs to Supabase backend and pulls on connect/realtime. localStorage is cache/session/device only (wallet session public address, selected space, price cache, device id, backend config). Run `supabase-migration-v72-backend-only.sql`.


## v72 form persistence + locked sync
All form fields (including task asset/amount) survive polling rerenders. Locked task balance ID/tx/fees sync to backend tasks+escrows and reconcile on reload; transaction records use unique client ids with automatic retry queue. Task 1 1 XLM lock recovered from Horizon proof. Run supabase-migration-v72-locked-sync.sql.

## v73 per-task lock isolation
Task identity is strict (client_id + backend id). Known-lock recovery requires exact asset, title, amount and parties, applies to one task only, and duplicate copied locks are repaired: Task 2 resets to draft 1 USDC with Lock button, Task 1 keeps its XLM lock. Run supabase-migration-v73-task-lock-isolation.sql.


## v74 compact deliverables + less writeup
Deliverable type selector is compact icon chips (no giant radio circles — global input width fix); user-facing notes shortened across app screens, essential help stays short/dismissible.

## v75 role/state task actions
Submit work → payer confirms/releases → freelancer claims → small receipt/proof. Secondary remedies contextual in More / Help only. Claimable-balance time-lock limit and Soroban approval roadmap stated honestly.

## v77 Admin delete

Owner Admin can delete a space (confirm modal, cascade, audit log; transactions/fees retained). Testnet locked test funds warn but do not block owner delete; mainnet locked funds block delete. Admin Suspend sync error fixed (legacy-column retry).
