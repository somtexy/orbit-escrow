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

# OrbitEscrow

**Project workspaces with on-chain escrow on Stellar — one space, every
freelancer paid safely.**

Live demo: **https://somtexy.github.io/orbit-escrow** · Built for
**Stellar Hacks: Full Orbit**

Anyone can create a **Workspace / Project**, invite freelancers into the
space (by wallet address — invitee Agrees or Cancels), and agree amount, deadline and
terms per task inside it. Multiple freelancers work in one space; each
task gets its **own escrow**: payment locked into a 2-of-3 Stellar
escrow account before work starts (payer + freelancer must both sign
release; deadline reclaim pre-authorized), freelancer verifies the money
is real on-chain, delivers, payer signs release, freelancer co-signs to
claim in ~5 seconds. If a task deadline passes unclaimed, the
pre-authorized reclaim returns funds to the payer. No fixed employer/freelancer
roles — whoever starts the project creates the space. Built for teams and
freelancers in places like Nigeria working across borders, where
PayPal/Wise escrow often isn't available.

## Product

- **Full professional site (v9)** — hash-routed pages: Home, Features,
  How It Works, Pricing & Fees, Security & Trust, Use Cases, Docs/Guide,
  FAQ, About/Mission, Roadmap, Support, Terms, Privacy, plus Dashboard.
  Professional nav + mobile menu, footer, breadcrumbs, active states.
  Animated landing numbers (count-up stats, ~5s, fees), scroll
  reveal, floating hero card with animated progress bar, gradient/orbit
  motion — all respecting `prefers-reduced-motion`, light on mobile.
- **Professional dashboard** — sidebar on desktop, top/bottom nav on
  mobile, overview cards (locked/claimed/reclaimable/fees/workspaces/
  members/tasks/open appeals), search + filter workspaces/tasks, recent
  transactions, wallet/account card, appeals, local settings/profile.
- **Connect Wallet** — wallet picker with only **Albedo** (real logo,
  web signer, nothing to install; phone-proven). Keys never touch the
  app; every transaction is reviewed in-app, then signed in Albedo.
  **Home-page Testnet faucet** (Friendbot API) funds a testnet address
  with free test XLM — testnet only, no real value.
- **Connected header** — once connected, the top-right Connect button
  becomes your address pill (`GABC…WXYZ`, green dot, tap to copy full
  address) with a **Disconnect** button beside it — in the landing nav,
  dashboard connect bar and sidebar. Demo Mode shows `Demo · GABC…WXYZ`
  with **Exit Demo**.
- **Network selector** — beside the wallet in header/dashboard:
  **Stellar Testnet ● Active**; Stellar Mainnet shown as *Coming soon*
  (disabled — MVP is testnet-only, honestly). Modal shows each network's
  passphrase with copy button. If your wallet is on the wrong network, a
  warning banner + switch-to-Testnet instructions appear and signing is
  blocked.
- **Demo Mode** — no wallet needed: a sample workspace ("Website Redesign
  Project") with you + two demo freelancers (Ada, Bola) and agreed tasks,
  all Friendbot-funded in-browser, clearly labelled.
- **Workspaces list** — every project with member/task counts and
  locked/claimed totals; create a workspace in seconds.
- **Workspace detail** — members/invite by wallet address (pending
  until invitee Agrees), tasks & escrows list, agree a new task (freelancer, amount,
  deadline, description, agreed terms), lock escrow, freelancer claims,
  payer reclaims, live status/countdown, explorer links, workspace totals
  (locked / claimed / agreed-unfunded / members / tasks).
- **Wallet-address invites (v37, no invite links)** — creator enters
  the freelancer's wallet address; the system locates their wallet
  profile and sends a notification "<creator> wants to add you to
  <space>. Agree or Cancel?" Status pending until accepted; accepted
  joins members/chat, declined notifies creator, creator can cancel
  pending. Local Mode: invite stored by address, appears when that
  wallet connects in the same browser; backend makes it cross-phone.
- **Import by claimable balance ID** — workspace records are browser-local
  (`localStorage`, no backend yet); the on-chain escrow is the source of
  truth and can be imported into any workspace on any device.
- **Transaction history** — every lock/claim/reclaim with Stellar Expert
  explorer links. Responsive mobile design, clear loading/error/empty
  states. v2 invoices migrate into an "Imported escrows" workspace.

## How the escrow works (per task)

1. **Agree** — inside the workspace: freelancer, amount, deadline, terms.
2. **Lock** — payer submits `CreateClaimableBalance` with two claimants:
   freelancer `BEFORE_ABSOLUTE_TIME(deadline)`, payer
   `NOT(BEFORE_ABSOLUTE_TIME(deadline))`.
3. **Claim** — freelancer submits `ClaimClaimableBalance` before deadline.
4. **Reclaim** — after deadline, only the payer can claim it back.

## How to test (judges)

**Fastest — Demo Mode (no wallet):** open the live demo → *Start Demo
Mode* → sample workspace appears with Ada (design, 25 XLM) and Bola
(copy, 10 XLM) → *Lock 25 XLM escrow* on Ada's task → *Freelancer
claims*. Lock a task with a 1-minute deadline to see payer reclaim
rejected by Stellar before the deadline and succeed after it. Create
your own workspace and invite more freelancers to see the team model.

**Wallet Mode:** tap *Connect Wallet* and approve in Albedo (web signer,
nothing to install), fund via the home-page Testnet faucet if needed,
create a workspace, invite a freelancer by address, agree a task, lock
it. The freelancer connects the invited wallet, Agrees in Notifications, then claims after delivery. Demo Mode is clearly separated from the main product (labelled
entry, persistent DEMO banner, Exit Demo, demo data never mixed with
connected-wallet workspaces).

**Terminal proof:**
```bash
npm install
node demo.mjs   # proves both exits, prints tx hashes
node test.mjs   # 74/74 logic tests
```

## Verified testnet run (28 Dec 2026)

Both exits proven end-to-end. Payer
`GBL6QMARNCLQ4TVO5RCMDKN746PHKPCKIKETFB37JSSR4PJ5DIHU5YDE`, freelancer
`GDQZKGOX6WW4M75XP5YAFGMLS5ENLWRXVUSBSLVT6PLOHI5W6QLUTIV4`
(Friendbot-funded testnet accounts, no real money).

| Step | Transaction |
|---|---|
| Invoice #1 lock (25 XLM) | [`e954380fa14546921bcdc27209cce9d39fa1430369bf976fb81ccd37c6f93e4d`](https://stellar.expert/explorer/testnet/tx/e954380fa14546921bcdc27209cce9d39fa1430369bf976fb81ccd37c6f93e4d) |
| Freelancer claim | [`bd6ff759d521ba6e1fc236556cefac0928dfd316b8bbe98c19529c25514fccca`](https://stellar.expert/explorer/testnet/tx/bd6ff759d521ba6e1fc236556cefac0928dfd316b8bbe98c19529c25514fccca) |
| Invoice #2 lock (10 XLM, 20s deadline) | [`6f431ada206632fb3ed117cffe9b8d12fbe88e63b9caa0344524174908d0434c`](https://stellar.expert/explorer/testnet/tx/6f431ada206632fb3ed117cffe9b8d12fbe88e63b9caa0344524174908d0434c) |
| Payer reclaim after deadline | [`6db90f72160b44187317f67f236d38764fc2dcacd28d3a7e57b150d10d7f3017`](https://stellar.expert/explorer/testnet/tx/6db90f72160b44187317f67f236d38764fc2dcacd28d3a7e57b150d10d7f3017) |

Invoice #1 claimable balance ID:
`00000000c8984010ad10a219af34415c304491bf63b2e038e9d29c7c6384666632274235`
All four transactions verified `successful: true` on Horizon testnet
(ledgers 6491181–6491189).

## Honest limitations

- **Time-locked, not approval escrow.** A freelancer can claim any time
  before their task deadline; payer protection is reclaim-after-deadline.
  Client-approved release needs a Soroban contract — roadmap, plus
  disputes.
- Testnet XLM to avoid trustline friction. Production: USDC on Stellar +
  local off-ramp to naira.
- Static app, no backend: workspace records live in the browser's
  `localStorage`; wallet-address invites are stored by address, and the on-chain
  claimable balance (import by ID) is the source of truth. Cross-device
  sync/accounts/indexer is roadmap.
- Wallet picker modal: Varial (Freighter, renamed Oct 2026), xBull and Albedo sign in-app; LOBSTR/Hana listed with official install/store links (signing via Varial/xBull/Albedo/Demo in MVP — not faked). On Android, tapping Varial/LOBSTR opens the installed app via intent, falling back to Google Play; on iOS it opens the App Store (shows Open if installed). Landing page and App/Dashboard are separate views (#app, #workspace/<id> hash routing).

## Business model

1–2% fee per task escrow, aimed at teams/agencies and freelancers
outside Upwork/PayPal coverage. Hard parts: trust, disputes, fiat
off-ramps. Stellar solves settlement (fast, cheap, global); OrbitEscrow
builds the workspace + escrow experience on top.

## Stack

Static HTML/CSS/JS (GitHub Pages) + `@stellar/stellar-sdk` +
`@stellar/freighter-api` (CDN) + Horizon/Soroban RPC testnet. No build
step, no backend, no contract deploy — native claimable balances are the
escrow primitive.

## v4 — scenario-complete, mutual-agreement close, fees

**Custody truth:** there is no platform/space wallet holding funds — that
would be custody, trust and regulation risk. "Funding a workspace" means
locking each task into its own Stellar claimable balance; the workspace
budget (total agreed / locked / reclaimable / claimed / unfunded /
returned / fees) is the non-custodial vault view.

**Fees:** proposed **1% platform fee** — payer pays agreed amount + fee,
freelancer receives the full agreed amount, shown before signing. Demo
Mode collects it as a second operation in the same lock transaction to
the demo platform account. Wallet mode collects only when
`FEE_RECIPIENT` in `logic.js` is set to the platform address; until then
the fee is displayed, never silently taken.

**Delete/close is mutual-agreement only.** Nobody — including the
workspace creator/employer — can wake up and delete a space other people
have agreed/locked tasks in. Flow: propose close → every member with an
agreed/locked task approves (wallet mode: recorded by connected address;
Demo Mode: simulated member approvals) → locked escrows must first be
claimed, reclaimed after deadline, or released back by agreement → only
then delete. **Archive** only hides the workspace locally; it does not
affect on-chain escrows, which stay claimable/reclaimable and importable
by balance ID.

### Scenario table
| Scenario | v4 behaviour |
|---|---|
| Create workspace / invite / agree task | Implemented (wallet-address invite, pending → Agree/Cancel, duplicate rejected) |
| Lock / claim early / reclaim after deadline | Implemented on testnet, verified hashes below |
| Reclaim before deadline | Rejected by network, plain-English error |
| Freelancer never claims | Payer reclaims after deadline |
| Employer deletes space alone | **Blocked** — mutual close proposal + all approvals + no locked escrows |
| Archive workspace | Local hide only, escrows untouched |
| Refund before deadline | Request + freelancer "Release back to payer" (claim + payment, retry if step 2 fails) |
| Member removed before/after lock | View-only removal, warning; locked escrow stays claimable by their address |
| Wrong wallet / invite to wrong address | Invite is addressed to one wallet; only that wallet can Agree; creator can cancel pending |
| Insufficient balance | Checked before lock (amount + fee + reserve) |
| Expired deadline task / claim too late | Rejected with explanation |
| Amount edit after lock | Blocked; edit draft only, create new task for changes |
| Partial / milestone payments | Multiple milestone tasks per freelancer, one-click copy |
| Dispute / parties not agreeing | **Appeal to Customer Support** (v5): CS chats with both parties, records resolution; parties execute by signing |
| Lost device / localStorage | Import escrow by claimable balance ID on any device |
| Double lock/claim/reclaim | Guarded in-app, impossible on-chain once settled |
| Network mismatch (Freighter mainnet) | Detected, signing blocked until testnet |
| Friendbot failure | Clear retry error |
| Platform fee | 1% proposed, preview + confirm breakdown, demo collects on-chain |
| Custodial space/platform wallet | **Not implemented, deliberately** — non-custodial claimable balances only |
| Approval release / dispute arbitration | Roadmap (Soroban), stated honestly |

## v5 — Appeal to Customer Support

If parties are not agreeing — workspace close blocked, task dispute,
refund refused, claim dispute — either party presses **Appeal to
Support** on the task card or in the workspace Appeals section (the
close section also links straight to a close-blocked appeal).

- **Appeal form:** disagreement category, your side (description),
  desired outcome. One open appeal per task; continuing happens in its
  thread.
- **Support chat thread in the workspace:** party messages + CS
  messages, so CS chats with **both parties** in one place. Appeal
  status: **Open → CS reviewing → Waiting on parties → Resolved**
  (reopen allowed).
- **Demo Mode:** clearly labelled demo CS responder ("Simulate CS
  reply (demo)") so judges see the full flow; demo CS decisions are
  labelled as demo.
- **Wallet mode:** no backend yet, so messages/appeals are recorded
  locally and **Export appeal pack** copies a plain-text pack (workspace,
  category, task, both sides' thread, resolution) to send to support.
  Set `SUPPORT_CONTACT` in `logic.js` to the support email/handle.
  CS replies/decisions from the support channel are recorded back
  in-app (status controls + resolution form).
- **CS resolution actions recorded:** release to freelancer, release
  back to payer, split via new tasks (follow-up milestone task created),
  extend deadline via new task (7-day follow-up task created), close
  workspace by CS decision (substitutes for close approvals — locked
  escrows still block deletion until settled/released).
- **Honesty:** CS cannot unilaterally move claimable-balance funds in
  this MVP — nobody can, that is the non-custodial guarantee. A
  resolution is an agreement recorded after CS hears both parties, then
  executed by the parties' own signatures (claim / release-back /
  reclaim / locking split-extend tasks). Roadmap: Soroban arbitration
  escrow where CS/arbitrator is a co-signer who can enforce a decision.

Try it: Demo Mode → lock Ada's task → **Appeal to Support** on the task
→ submit appeal → *Simulate CS reply (demo)* → record a split resolution
→ follow-up task appears; or propose close, refuse approvals, appeal
close-blocked, record CS close decision.

## v1.0 Testnet MVP (v11)
- Chosen OrbitEscrow logo in nav/footer/dashboard/wallet modal, favicon + Open Graph/Twitter preview image (`logo.png`).
- Testnet faucet button in dashboard (Friendbot funds connected wallet or demo account).
- Activity & notifications feed: workspace, invite, task, lock/claim/reclaim, appeal and transaction events.
- Stellar Testnet status indicator (Horizon health + latest ledger).
- Export selected workspace report as CSV or JSON.
- Footer changelog/version: v1.0 Testnet MVP.

## v12 (2026-12-28)
- **Transaction states:** every lock/claim/reclaim/release shows Awaiting signature → Pending on Stellar → Confirmed/Failed in a progress modal with explorer link. Cancelling in the wallet is treated as a cancellation, not an error — nothing sent, no funds moved.
- **USD equivalents:** live XLM/USD from CoinGecko (Coinbase fallback), cached 10 minutes in localStorage; if both are unreachable a clearly labelled estimate is used. Shown on the landing hero, dashboard overview, workspace totals, task cards, transaction history, balance and the lock/claim confirm modals. Equivalents only — escrows settle in testnet XLM.
- **Guided onboarding:** small optional checklist card in the bottom corner (connect → workspace → invite → lock → claim) with progress, minimise, skip-for-now and dismiss-forever. It never blocks or covers the app.

## v13 (2026-12-28)
- **Settlement negotiation:** per task, either party proposes a split
  (freelancer % / payer %, slider + note, live XLM + USD preview). The
  other party accepts, rejects, or counter-proposes; every step is kept
  in the task's status history. Opening Appeal/CS shows a reminder —
  "Try settlement first? Propose a split" — with a one-tap button, while
  the appeal itself is never blocked. Honest execution: a locked
  claimable balance cannot be split directly on-chain in this MVP, so an
  accepted split runs as freelancer claims → pays payer share back (one
  signed payment, "Pay payer share" button); 100%/0% splits collapse to
  claim-and-keep / release-back; on a draft task the agreed amount is
  reduced to the freelancer's share before anything is locked.
- **Persistent wallet session:** wallet type, public address and network
  are remembered in localStorage (never keys/seeds). On reload the app
  shows a reconnecting state and reconnects: Varial (Freighter)/xBull
  verified silently with the extension when present, Albedo/Rabet
  address restored (signing still prompts the wallet), missing wallet =
  one-tap Reconnect prompt. Disconnect forgets the session. Demo Mode
  stores only a marker — demo keys are never persisted, so resuming
  demo offers fresh throwaway accounts while workspaces stay saved.

## v14 (2026-12-28) — backend-ready full product
Supabase backend layer: `supabase-schema.sql` (profiles/@username, workspaces,
members with roles, tasks, escrows, wallet-address invites
(pending/accepted/declined/cancelled), appeals + CS messages, settlement proposals, deliverables, ratings/
reputation, notifications, activity — RLS on every table), `config.js`
(SUPABASE_URL / ANON_KEY placeholders), `backend.js` REST client, wallet
signature login (nonce → sign → server verify via
`supabase-functions-verify-wallet.ts`), workspace sync push/pull, invite
Agree/Cancel invite notifications, CS chat sync hooks, notifications panel,
reputation rating after claim, deliverable/evidence links per task, public
proof page (`#proof/<workspace>/<task>`), two-option space creation (without tasks / with task allocation),
design / writing / dev sprint), deadline reminder banner. Honest modes:
**Local Mode** (no keys — everything works in-browser, labelled) vs
**Backend Mode** (keys in config.js — accounts + sync). Setup: BACKEND-SETUP.md.


## v16 (2026-12-29) — animation/font visibility fix
Cache-bust all CSS/JS (`?v=16`), inline critical font/animation CSS, independent inline count-up (hero counters on load) + scroll-reveal engine, Google Fonts preconnect/preload/display=swap. Reduced-motion respected.


## v17 — wallet detection for every wallet
Varial mobile in-app browser detected via its `window.stellar` beacon + `FreighterMobile/` UA marker (beacon carries no signer — mobile connects over WalletConnect v2, `stellar:testnet` / `stellar_signXDR`; set the free `WALLETCONNECT_PROJECT_ID` in `config.js` from cloud.reown.com). Detection polls 0/500/1500/3000ms for Varial, xBull (`window.xBullSDK`), Rabet (`window.rabet`), Hana (`window.hanaWallet`), LOBSTR signer/WalletConnect, Albedo web signer, plus SEP-60 provider announcements; badges and a plain-English wallet-check panel update live. Desktop Varial tries `@stellar/varial-sdk` then `@stellar/freighter-api`, with `requestAccess` fallback if `isConnected` races/times out.

## v19 critical connect fix (29 Dec 2026)
- Connect modal is self-contained inline in index.html head (capture-phase + onclick), opens even if app.js/SDK/CSS fail.
- Stellar SDK bundled locally as stellar-sdk.min.js (no unpkg dependency).
- Honest detection: normal phone browsers cannot detect installed apps. Inside Varial it is detected; elsewhere use Open in Varial (Android intent, store fallback), copy site link into Varial browser, or connect Albedo web signer on the page.

## v20 all-buttons + wallet-rows audit (29 Dec 2026)
Every button/link audited. Inline fallback (no app.js dependency): hash routing for all pages/dashboard/proof, mobile menu, network selector, dashboard section nav, visible toast guards for Demo/Create/Faucet/Export/Status/Profile/Disconnect. App sets `window.__orbitWired` when wired; fallback hands over (no double-toggle).
Wallet rows (Varial, xBull, Albedo, LOBSTR, Hana, Rabet, Demo): click reacts instantly (no detection-poll wait); detected = connect/sign (extension/injected/Albedo web popup/Demo), not detected = open app / Play/App Store / install page with diagnostics. Fallback rows also connect via injected providers or Albedo even if the app module fails. Mobile Varial/LOBSTR/Hana connect over WalletConnect (Project ID configured in v21); a normal phone browser cannot detect installed apps, so tapping starts WalletConnect and deep-links into the app to approve.

## v21 WalletConnect configured (29 Dec 2026)
WalletConnect Project ID set in `config.js` (public identifier from
cloud.reown.com). On a phone, tapping Varial / LOBSTR / Hana now starts a
real WalletConnect v2 session (`stellar:testnet`, `stellar_signXDR` /
`stellar_signMessage`) and deep-links into the app to approve —
`freighterwallet://wc?uri=…` for Varial, `lobstr://wallet-connect?uri=…`
for LOBSTR, raw `wc:` URI + copy link for Hana/other WC wallets — instead
of merely opening the app/store. Inside the Varial in-app browser the same
flow triggers the approval screen. Existing WalletConnect sessions are
reused/restored on reload for signing. Desktop extension, Albedo web
signer, xBull, Rabet and Demo Mode unchanged. Cache-busted `?v=21`.

## v22 Stellar Wallets Kit connect (29 Dec 2026)

Wallet connection rebuilt on the professional pattern (the RainbowKit/AppKit
model used by EVM sites such as SlothSquad on Base, adapted to Stellar):
one provider configured once, one **Connect Wallet** button, and the
**Stellar Wallets Kit** (`@creit.tech/stellar-wallets-kit`, pinned, loaded
from CDN with a second-CDN fallback, preloaded on idle) owns the picker
modal — Varial (Freighter), xBull, Albedo, LOBSTR, Hana, Rabet and
WalletConnect (QR code on desktop, deep link into the wallet app on
phone, install labels for missing wallets). Network is fixed to Stellar
Testnet in the kit config; the header shows the shortened address pill
(`GABC…WXYZ`, tap to copy) with Disconnect beside it; the session
persists across reloads and restores without a popup; signing and
message-signing go through the kit's single API. The hand-rolled wallet
rows from earlier versions remain only as a fallback if the kit CDN
cannot load in the user's browser (Albedo web signer + Demo Mode still
work there). Cache-busted `?v=24`.

## v25 WalletConnect fix + 3-wallet picker (29 Dec 2026)
Phone-proven bug fixed: tapping WalletConnect did nothing visible (the
kit awaits relay pairing before opening the AppKit options/QR modal, with
no spinner/error/timeout in the picker). Now every row tap shows a visible
"Opening …" banner, the AppKit WalletConnect modal is forced above the
picker, and if options have not appeared within 15s a visible error with
Albedo/Demo fallback is shown — never a silent dead tap. Picker trimmed
to ONLY **Albedo, xBull and WalletConnect** with their real official
logos embedded locally. Cache-busted `?v=26`.

## v24 branded wallet picker (29 Dec 2026)
Picker design polish on the v23 fresh wallet logic (logic unchanged):
OrbitEscrow navy/violet/teal kit theme instead of plain gray, local inline
SVG wallet icons (no remote icon host, never broken alt text), branded
"Connect Wallet / OrbitEscrow · Stellar Testnet" header, card rows with
Install pills, blurred backdrop, and a mobile bottom sheet with grab
handle + safe-area padding. Desktop picker is a centred 430px card.
Cache-busted `?v=24`.

## v23 fresh wallet integration (29 Dec 2026)
Wallet layer rebuilt from scratch, one logic, no patching: `wallet.js`
configures Stellar Wallets Kit once (Freighter/Varial, Albedo, LOBSTR,
Hana, xBull, Rabet + WalletConnect with the configured Project ID,
`stellar:testnet`) and exposes connect/sign/restore/disconnect. The kit is
bundled locally (`wallet-kit.bundle.js`, pinned
`@creit.tech/stellar-wallets-kit@2.6.0`, lazy-loaded on first Connect tap)
— no CDN loading, no fallback wallet list, no per-wallet connect code.
Mobile Chrome: Albedo connects in-page, WalletConnect opens the
Varial/LOBSTR/Hana app to approve. Signing lock/claim/reclaim goes through
the same kit call. Demo Mode remains the separate no-wallet path.

## v26 (29 Dec 2026) — Albedo-only, mobile responsive, deep completeness
Wallet picker is **Albedo only** (real logo; xBull/WalletConnect removed after phone failures — Albedo connected on phone). Dashboard/mobile sweep: no horizontal overflow at 390/360px, nav wraps, stat cards/forms/buttons fit. Connected-state bug fixed (undefined `walletKind` crashed account render, leaving "Not connected" after connect). Research-informed additions: escrow lifecycle checklist (acceptance criteria → lock → deliver with evidence → review → claim), Docs claimable-balance mechanics (predicates, base reserve, USDC trustline path, milestone/deadline-extension honesty). Demo Mode + verified testnet hashes unchanged.

## v27 FINAL (29 Dec 2026) — complete sweep, one package
- **Connect Wallet** label everywhere; picker inside is Albedo-only with
  its real logo. Connected address pill + Disconnect; session restore.
- **Mobile overlay root cause fixed:** page overflowed to 415px on
  390/360px phones (nowrap USD estimate + wide header), shifting the
  fixed wallet sheet off-screen. Header, hero card, toast, onboarding,
  bottom nav, modals and the wallet sheet now fit with equal margins on
  every screen; verified no horizontal overflow at 390/360 and laptop
  1440/1280 across all pages/routes.
- Demo Mode separated (entry/banner/exit/data isolation), home-page
  Friendbot faucet, escrow lifecycle + Docs mechanics from v26 kept.
- Honest limits: time-locked (not approval) escrow; workspace records
  browser-local (Supabase schema in repo, not connected); CS cannot
  unilaterally move claimable-balance funds. Roadmap: Soroban approval
  release + 2-of-3 arbitration, USDC settlement, mainnet.

## v28 (29 Dec 2026) — separate pages + signed workspace budget
Every menu option opens its own page/screen (Features, How It Works, Pricing, Security, Use Cases, Docs, FAQ, About, Roadmap, Support, Terms, Privacy); the home page is hero + highlights + testnet faucet + Demo entry only. Creating a workspace requires choosing a total budget (XLM) and signing a transaction that locks that amount from your wallet into a Stellar claimable-balance budget escrow BEFORE the workspace is created — cancel/fail/insufficient balance = no workspace, no funds moved. Tasks allocate against remaining budget and cannot exceed it. Honest MVP limit: funded budget is a reclaimable locked reserve; each task locks its own escrow; splitting the pool directly to freelancers is the Soroban roadmap.

## v29 (29 Dec 2026) — old stacked homepage deleted

Connecting a wallet no longer auto-jumps to the long dashboard: you stay on the page you were on, header shows your address, and Open Dashboard / Launch App opens the dashboard as its own screen. The old stacked homepage sections (legacy How/Lifecycle/Scenarios/Proof blocks) were deleted from the markup completely — not hidden — and their content lives only on the separate How It Works / Security / FAQ pages. Homepage markup is hero, stats, Explore cards and faucet only.

## v31 (30 Dec 2026) — budget form off the homepage

The workspace budget amount, create-workspace form and “Sign budget & create workspace” button are not on the homepage at all. They were deleted from `index.html` markup (including the hero-card “total project budget” amount) and are built by `app.js` only inside the Dashboard (`#app`) screen, reached via Open Dashboard / Launch App after connecting or starting Demo. Leaving the Dashboard removes the form from the DOM. Homepage is hero + stats + Explore separate pages + faucet only.

### Section map (v31)
Home `#top` (hero/stats/Explore/faucet only) · Features `#features` · How It Works `#how-it-works` · Pricing `#pricing` · Security `#security` · Use Cases `#use-cases` · Docs `#docs` · FAQ `#faq` · About `#about` · Roadmap `#roadmap` · Support `#support` · Terms `#terms` · Privacy `#privacy` · Dashboard Overview `#app/overview` · Workspaces `#app/workspaces` · Create Workspace (budget + sign) `#app/create` · Workspace summary/budget `#app/workspace` · Members `#app/members` · Tasks & Escrows (completion/2-of-3) `#app/tasks` · Appeals `#app/appeals` · Transactions `#app/transactions` · Notifications `#app/notifications` · Testnet Tools `#app/tools` · Profile & Settings `#app/profile` · Demo = labelled mode inside Dashboard screens, separated from wallet data. Every menu/dashboard option opens its own screen; dashboard is no longer one long stack.


v31: professional inline SVG icon system across every page/screen (no emoji icons, visible SVG disconnect/power button), and a prominent homepage Testnet Faucet directly under the hero with hero/nav/mobile-menu "Get test XLM" links and connected-address prefill.

## v32 (30 Dec 2026) — sign-budget button fix

Fixed silent tap on Sign budget & create workspace: button handler is now bound on every render, every tap shows immediate checking/validation/confirm/signing feedback inline, balance check times out instead of hanging, confirm modal sits above mobile bottom nav.


## v33 (30 Dec 2026) — blank workspace, no surprise tasks

Create space has exactly two designed options: (1) Create space without specific tasks — no funds allocation/division yet, add tasks later optional; (2) Create space with tasks — creator decides each task name/amount, total allocation checked against budget. No example templates, no auto tasks.

## v34 (30 Dec 2026) — tasks optional, space name on every task

Tasks are optional, never compulsory: a workspace, its members and locked budget work with zero tasks. Adding tasks is only a gentle recommendation to delegate different amounts from the locked budget to different jobs. Freelancers added to a space see that space's tasks in Tasks, with All / Assigned to me / Unassigned filters and space switcher chips. Every task card shows "Space: <workspace name>" (plus Assigned to you where relevant), and activity/notifications/deadline messages include the space name, so a freelancer in 2–3 spaces knows which task is from which space.

Deliverables through the platform: freelancer submits link(s) (Drive/GitHub/Figma/live preview) with notes and version inside the task; payer opens/downloads from the task or workspace Deliverables section, requests revision or accepts (acceptance confirms completion). Status: none/submitted/revision requested/accepted, with space + task name on every deliverable. Honest MVP: links/records stored in workspace, files hosted at freelancer link; backend file storage roadmap.

## v35 (30 Dec 2026) — deliverable types + workspace chat

- Deliverable submission: freelancer chooses the type — **Figma link, Google Drive file/folder, GitHub repo, live website preview, document, image, final file, or other link** — each with a professional SVG icon, per-type hint/placeholder and host validation (Figma/Drive/GitHub links must be on those hosts; other types accept any https link). Label, version and notes included; **multiple deliverables per task** allowed. Payer review shows type icon + label, open/download, request revision or accept.
- **Workspace Chat** is its own Dashboard screen: private mini chat for people in the selected space, sender name/address, timestamps, task/space context, unread badge, and system messages when a deliverable is submitted, revision requested, or accepted. Honest MVP: messages are browser-local workspace records until the backend is connected — not yet realtime across devices; backend realtime chat is roadmap. Support appeal chat remains separate in Appeals.

Backend build (v35): complete Supabase schema (chat, transactions, typed deliverables, storage bucket, realtime, members-only RLS), wallet-signature Edge Function, frontend sync/realtime client with honest Local Mode fallback. Connect via BACKEND-SETUP.md — needs your Supabase project URL + anon key.

Identity: connected wallet address is identity. Albedo password/signing approval inside Albedo is enough — no extra OrbitEscrow password, KYC, or identity form. Backend session uses one wallet signature only.

Wallet profiles: on connect, a profile is created/loaded keyed by Stellar address (backend when configured, local fallback labelled), with display name/avatar/bio/role, spaces/tasks/deliverables/chat identity shown across members, chat and deliverables. No extra password.
## v36 (30 Dec 2026) — professional landing page

Homepage rebuilt as a serious product landing page: clear private-workspace positioning for clients and freelancers who already agreed, product workspace visual, problem/solution, four-step workflow, feature and audience sections, non-custodial security band, 1% pricing teaser, FAQ, professionally placed testnet faucet, separate-page exploration, and final CTA. Separate pages and dashboard remain separate; no funding form or dashboard content on the homepage. Mobile and laptop design-system sweep across pages.

## v37 (30 Dec 2026) — wallet-address invites, invite links removed

Phone-test fix: adding a member no longer says "send them the link"
with no link provided — the whole invite-link approach is deleted
(UI, copy, URL handler, token flow). Creator enters the freelancer's
wallet address (optional display name only if no profile found);
system locates the wallet profile by address (local profiles, then
backend `profiles` when configured); invitee receives "<creator>
wants to add you to <space>. Agree or Cancel?" in Notifications.
Pending until accepted; accepted joins members/chat and can be
assigned/locked; declined is recorded and creator notified; creator
sees pending/accepted/declined and can cancel pending. Backend:
`invites` status pending/accepted/declined/cancelled + notifications,
invitee RLS, realtime publication. Local Mode honest: stored by
wallet address in this browser, appears when that wallet connects
here; backend connection delivers across phones.


## v38 — profile, invite popup, space navigation

Profile screen prominently lets each wallet add display name and profile picture (upload resized in browser or https link, initials fallback), shown in members/chat/invites. Pending workspace invite pops up on connect/site open with Agree/Cancel and × close; × keeps it in Notifications for later. Bottom navigation is slim (Dashboard, Spaces, Alerts, Profile); Chat and Appeals moved inside the selected space with Overview/Members/Tasks/Deliverables/Chat/Appeals tabs.

## v39 — profile picture upload only

Profile picture is upload-only: tap **Upload profile picture**, choose from phone/computer, OrbitEscrow crops/resizes square and saves it. Backend Mode uploads to Supabase Storage bucket `profile-pictures` (public read for Members/Chat/invites, owner-only write by wallet folder) and saves the public URL to the wallet profile. Local Mode saves the resized picture in the browser, labelled honestly. Cache-bust `?v=39`.

## v40 — clean space arrangement

Inside a space everything is arranged cleanly and spacious, not compact: clear space header (name, status, budget, members, your role), large tappable section cards (Overview / Members / Tasks / Deliverables / Chat / Appeals, 2-column grid on mobile), roomy cards and forms with 48px+ touch targets, full-height chat, and Deliverables as its own inside-space section. Cache-bust `?v=40`.

## v41 — dashboard 8 boxes

Dashboard overview redesigned as two clear groups — **Money in escrow** (Locked now, Claimed, Reclaimable, Fees paid, with XLM + USD) and **Workspace activity** (Workspaces, Members, Tasks, Open appeals) — professional SVG icon chips, big readable numbers, honest status microcopy (no fake trends), subtle colour coding, spacious 2-column mobile / 4-column laptop cards that tap through to the relevant section. Fixed raw `screen">` leaks caused by icon HTML inside a `title` attribute; labels in attributes are plain text only, test-enforced. Cache-bust `?v=41`.

## v42 — icon placement fix

Dashboard 8-box icons were sitting top-left in their squares: the old generic `.ovcard span{display:block}` rule out-specified the chip's grid centring. Fixed with explicit winning-specificity centring for every icon chip/button site-wide (dashboard boxes, space tabs, bottom nav, header menu/disconnect, deliverable types, profile, faucet, feature cards): grid/flex centring, SVG `display:block`, `line-height:0`, consistent chip/icon sizes, and `viewBox="0 0 24 24"` on every icon. Measured headless: icon centre vs chip centre dx/dy = 0 on mobile and laptop. Cache-bust `?v=43`.


## v43 — invite honesty + Backend Connection wizard

Fixed misleading Local Mode invite copy: pending invites now say **Local pending — not delivered yet** and explain the invite is saved in this browser only until that wallet connects here, or backend is connected and synced for any phone. Delivery states are explicit: local pending / backend-delivered pending Agree / accepted / declined. Profile/Settings now has a **Backend Connection wizard**: paste Supabase Project URL + anon public key, Test connection, Save in this browser, Backend connected/Local Mode status, clear BACKEND-SETUP steps, and service_role/secret keys are rejected. Sync marks existing local-pending invites backend-delivered. Cache-bust `?v=43`.
## v44 — live backend default + verify-wallet alignment, no more local pending

Supabase project **orbitescrow** (`jlygnqenyotewffpsgbq`) is live and
`config.js` now ships its URL + anon public key as the default for every
phone — Backend Mode by default, no wizard paste needed per phone.
The live schema was simplified (profiles keyed by `wallet`, only
profiles/workspaces/invites/chat_messages, no grants, no login_nonces),
so `supabase-migration-v44.sql` aligns it: adds
`profiles.id/auth_user_id/wallet_address` (backfilled from `wallet`, kept
in sync by trigger), `login_nonces`, all remaining app tables, grants
(anon read profiles/escrows/ratings; authenticated CRUD under RLS),
RLS policies (incl. notification sender insert + invitee respond-own),
realtime and storage buckets/policies. Run it once in the SQL Editor,
then redeploy `verify-wallet` (JWT verification OFF — it does its own
Stellar-signature auth) from `supabase-functions-verify-wallet.ts` (hardened: node Buffer import,
profile/auth-link errors surfaced, migration hint on schema errors).
New invites in Backend Mode require Backend sign-in and deliver through
the backend; a backend save failure shows an error to retry and rolls
back — never silent local pending. Existing local-pending invites sync
automatically on wallet connect / Backend sign-in, and backend invites
for the connected wallet are pulled into the Agree/Cancel popup.
Connection test probes `profiles?select=wallet_address` (the REST
OpenAPI root is service-role-only and 401s valid anon keys). Cache-bust
`?v=44`.

## v46 — space overflow fix

Inside-space summary and section cards (Overview / Members / Tasks /
Deliverables / Chat / Appeals) no longer overflow or clip at the right
edge on phones: every grid track is `minmax(0,1fr)`, cards are
`min-width:0`, and long words wrap inside their card. Verified at
320/360/390/430px and laptop with zero horizontal overflow.


## v47 Owner Admin Dashboard
Owner-only Admin screen (`#app/admin`) to control all activities: overview metrics, users, spaces, tasks/escrows, deliverables, appeals/Support 2-of-3, transactions, notifications, backend health, settings/fees and audit log. Admin nav shows only for owner wallet; real security is backend RLS (`public.admin_users` + `public.is_admin()`, run `supabase-migration-v47-admin.sql`). No service-role key in browser, no fake data — local preview is labelled until live backend data loads.

Platform fees v47: 1% total = 0.5% on locking funds (payer pays amount+lock fee) + 0.5% on releasing/claiming (freelancer net amount-release fee), shown before signing. 500 XLM example: 2.5+2.5=5 total, payer 502.5, freelancer net 497.5. Admin settings control lock/release %, fee wallet, min/max, enable/disable and fee revenue.

## v48 full-platform audit
See AUDIT-v48.md. Added budget allocation check, invite expiry/renew, leave space, cancel draft, milestone split, receipts, support tickets, data export/deletion request, recovery guidance, trust summary, offline warnings, privacy honesty fix. Run supabase-migration-v48-audit.sql after v47 migration.

## v49 stablecoin-first assets
Assets: **USDC or XLM only**. Creator locks whichever they hold; app shows both balances/trustline status and recommends the held asset. Fees in same asset (500 USDC: 2.5 lock + 2.5 release = 5 total).
- USDC mainnet `USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` (Circle). Source: https://developers.circle.com/stablecoins/usdc-contract-addresses
- USDC testnet issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, Circle faucet https://faucet.circle.com (Stellar Testnet). Source: https://developers.stellar.org/docs/build/agentic-payments/x402/quickstart-guide
- Warning: verify **issuer, not code only** — anyone can issue same-code fake USDC. Trustline + balance checked for payer, freelancer, fee wallet before lock; claim fee in same asset.
- Run `supabase-migration-v49-assets.sql` for asset columns / admin fee revenue by asset.


## v51 profile cleanup
Normal users see Account sync and Sign in securely only. Backend connection setup and health are owner-only in Admin System. Invite while signed out opens Sign in securely first modal and retries automatically after sign-in.


## v52 USDC faucet visibility

USDC on Stellar testnet faucet is impossible to miss: homepage hero secondary button “Get test USDC/XLM”, dedicated faucet section immediately after the trust strip, nav/footer links, Dashboard empty/low-balance banner, Create Workspace USDC card + insufficient-USDC warning faucet buttons, and Testnet Tools faucet first card. Steps everywhere: 1 Friendbot free test XLM → 2 Add USDC trustline (verified issuer) → 3 Circle faucet, choose USDC + Stellar Testnet. Cache-bust `?v=52`.


USDC balance area now explains a 0 balance honestly: if the wallet has XLM but no USDC trustline, it shows “USDC balance: 0 · No USDC trustline yet”, completed/pending steps (Friendbot XLM → Add USDC trustline → Circle faucet), blocks the Circle step until the trustline is signed, and provides Refresh balance plus auto-refresh after trustline signing, faucet return, window focus and polling.


Header button is short “Connect Wallet” only (no long sign-in text overlapping the logo on mobile). Tapping it opens a connect modal explaining under the Albedo option: connect Albedo, then approve one sign-in message to sync invites/chat, no extra password.

## v53 mandatory sign-in trigger fix
Root cause: Stellar Wallets Kit's Albedo module throws `Albedo does not support the "signMessage" function` (not SEP-43 compatible), so the sign-in approval popup never opened; expired/other-wallet saved tokens also made connect skip sign-in. v53 uses Albedo's native `sign_message` intent directly (popup opened inside the tap gesture, nonce prefetched), validates session expiry + wallet binding, shows a persistent Complete sign-in banner/modal for connected-but-not-signed-in wallets (including restored sessions), and gates Invite/Create/Chat/Profile save until signed in. Public pages remain viewable. **Redeploy `supabase-functions-verify-wallet.ts`** — it now verifies Albedo's `sha256(pubkey:message)` signature.

## v54 — Albedo confirm not loading fix
Sign-in uses Albedo's official `@albedo-link/intent` protocol v3 transport
exactly: message listener registered before `window.open`, named
`auth.albedo.link` dialog, only official `sign_message` params
(`message`, `pubkey`). If the Albedo ready handshake is missed, the intent
request is re-sent every 4 seconds; if Albedo never responds within
15 seconds, OrbitEscrow shows its own "Opening Albedo…" loading screen in
an error state with **Retry sign-in** and **Open Albedo in this tab**
fallback. Pending sign-in and pending invite state are preserved in
localStorage across the same-tab trip, and returning reopens Complete
sign-in. Success is still claimed only after server signature verification.

## v58 — Wallet page, OrbitEscrow faucet, fee allocation

- **Wallet (bottom nav):** normal users see 5 items — Dashboard, Spaces, Wallet, Alerts, Profile. Owner sees 6 (+ Admin). Wallet is an Albedo frontend inside OrbitEscrow: XLM/USDC balances, receive/deposit (copy + QR), send USDC/XLM (recipient, amount, memo, fee preview, Confirm & sign in Albedo via direct tx intent), USDC trustline, Friendbot XLM, USDC trustline, Circle USDC faucet, address book, history/receipts with explorer links.
- **Custody:** OrbitEscrow holds no funds. Wallet money stays in the user's Albedo account; escrow locks on Stellar in a claimable balance; plain wallet sends go wallet-to-wallet signed by the user.
- **Network switch:** one config drives Horizon, passphrase, USDC issuer, explorer and faucet visibility for Testnet/Mainnet. Same Wallet UI both networks. Mainnet send is locked until testnet proof + owner approval (`MAINNET_SEND_ENABLED=false`); faucets are testnet-only.
- **Test funds (v62):** Friendbot for test XLM, add the USDC trustline, then Circle faucet for test USDC (choose USDC + Stellar Testnet), then Refresh. The earlier OrbitEscrow 1–5 faucet is not ready and is removed from the user Wallet/Deposit UI; backend/admin code remains hidden for a future owner-approved launch.
- **Business model / fees:** platform fee 0.5% on locking + 0.5% on releasing = 1% total, in the workspace asset, shown before signing, paid inside the same signed transaction to the **admin fee wallet** `GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE`, shown on receipts, and reported by asset (USDC/XLM) in Admin → Settings & Fees. Non-custodial, no hidden fees.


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

## v69 WhatsApp chat + dismissible writeups

Space chat is compact WhatsApp-style: your messages right (no own profile picture shown to yourself), other members left with their picture and name only — no wallet addresses in chat. Date/time sits tiny but readable at the bottom of each bubble; system messages are small and centred. Messages arrive live without reload (5s polling + realtime), preserving your typed text and scroll position. Every long writeup/instruction box site-wide has an × — once closed it never shows again for that user/wallet on that device (localStorage).

## v70 task visibility/roles
Creator/payer adds, edits and locks tasks; tasks sync to backend immediately and unsynced creator tasks auto-sync on connect, so existing tasks appear to all accepted members. Members view all space tasks and do their assigned task; they cannot add/edit/lock. Realtime polling merges backend tasks into existing spaces without reload.


## v72 backend-only audit

All shared/user data (profiles, spaces, members, invites, tasks, deliverables, chat, appeals, notifications, transactions, address book, support tickets, fee/platform settings, preferences incl. dismissed writeups/network/balance-hide) syncs to Supabase backend and pulls on connect/realtime. localStorage is cache/session/device only (wallet session public address, selected space, price cache, device id, backend config). Run `supabase-migration-v72-backend-only.sql`.


## v72 form persistence + locked sync
All form fields (including task asset/amount) survive polling rerenders. Locked task balance ID/tx/fees sync to backend tasks+escrows and reconcile on reload; transaction records use unique client ids with automatic retry queue. Task 1 1 XLM lock recovered from Horizon proof. Run supabase-migration-v72-locked-sync.sql.

## v73 per-task lock isolation
Task identity is strict (client_id + backend id). Known-lock recovery requires exact asset, title, amount and parties, applies to one task only, and duplicate copied locks are repaired: Task 2 resets to draft 1 USDC with Lock button, Task 1 keeps its XLM lock. Run supabase-migration-v73-task-lock-isolation.sql.


## v74 compact deliverables + less writeup
Deliverable type selector is compact icon chips (no giant radio circles — global input width fix); user-facing notes shortened across app screens, essential help stays short/dismissible.

## v75 role/state task actions
One primary next step per person: freelancer **Submit work** after lock; payer **Confirm work & release payment** or **Request revision** after submission; freelancer **Claim payment** only after payer confirms. Receipt/proof appears small after claim/reclaim. Refund, release-back, dispute, settlement, appeal and balance ID live only in contextual **More / Help** after submission, delay, deadline or disagreement, role-specific. Honest limit: claimable balances are time-locked on-chain; UI gating is not approval enforcement — Soroban approval escrow remains roadmap.

## v77 owner Admin delete + sync fix

Admin → Spaces now shows **Delete beside Suspend/Reactivate** (owner only). Delete asks confirmation, cascades members/invites/tasks/deliverables/chat/appeals/escrows, keeps transactions/platform fees/audit log, and audit-logs the deletion. Locked-funds rule: **mainnet only** — on testnet the owner may delete any space even with locked test funds after a clear warning that deleting records does not cancel the on-chain claimable balance. Sync fix: Admin writes use the legacy-schema retry (`restWrite`) and profiles no longer send a non-existent `status` column, fixing “Sync is temporarily unavailable” on Suspend. Run `supabase-migration-v77-admin-delete.sql`.
