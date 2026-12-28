# Stellar Hacks submission — OrbitEscrow (Workspace v5 — appeal to CS)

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
is a workspace product on Stellar's native claimable balances. There are
no fixed roles: anyone creates a project workspace, invites multiple
freelancers into the space by Stellar address or invite link, and agrees
amount, deadline and terms per task inside it. Each task gets its own
escrow — locked before work starts, verified on-chain by the freelancer,
claimed in ~5 seconds after delivery, reclaimable by the payer only if
the deadline passes. It includes a premium landing page, Freighter wallet
connection (keys never touch the app), workspace/member/task management
with totals, invite links, import-by-balance-ID, live escrow status with
countdowns, and transaction history with explorer links. No wallet? Demo
Mode creates a sample workspace with two demo freelancers, Friendbot-funded,
so anyone can run the full flow in a minute.

How to test: open the demo → Start Demo Mode → sample workspace → Lock
25 XLM on Ada's design task → Freelancer claims. Lock with a 1-minute
deadline to watch payer reclaim get rejected by Stellar before the
deadline and succeed after it. Or connect Freighter on testnet, create
your own workspace, invite a freelancer, and sign real transactions.
`node demo.mjs` proves both exits from the terminal; `node test.mjs`
runs 30/30 logic tests.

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
