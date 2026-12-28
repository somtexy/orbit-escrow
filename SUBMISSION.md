# Stellar Hacks submission pack — OrbitEscrow

Deadline: **Tue 29 Dec 2026, 21:00 WAT**. Submit well before.

## Steps (in order)
1. ~~Run `node demo.mjs`~~ DONE 28 Dec 2026 — 4 tx hashes below, verified on Horizon testnet.
2. Create a public GitHub repo named `orbit-escrow`, upload: `index.html`, `app.js`,
   `demo.mjs`, `README.md`, `package.json`, `.gitignore` (NOT `node_modules`).
3. Optional but strong: enable GitHub Pages on the repo → live demo link.
4. On DoraHacks (Stellar Hacks: Full Orbit), submit with the copy below,
   repo link, demo link (if Pages on), and the tx hashes from step 1.

## Copy-paste submission text

**Project name:** OrbitEscrow

**Tagline:** Freelancer invoice escrow on Stellar — clients lock payment
on-chain before work starts; freelancers claim on delivery; clients reclaim
automatically if the deadline passes.

**Description:**
Freelancers in Nigeria and across Africa lose work and money to a simple
trust problem: clients fear paying before delivery, freelancers fear
delivering without payment — and PayPal/Wise escrow isn't available to
everyone. OrbitEscrow uses Stellar's native claimable balances as the escrow
primitive. The client locks the invoice amount with two claimants: the
freelancer may claim before the deadline, the client may reclaim only after
it. Settlement takes ~5 seconds, fees are sub-cent, and every step is a
verifiable transaction hash. It works internationally by default; production
invoices would settle in USDC on Stellar with local off-ramps.

Honest limitation: this MVP is time-locked escrow, not approval escrow — the
freelancer can claim any time before the deadline. Client-approved release
via a Soroban contract, dispute resolution, and Freighter signing are the
roadmap.

**How to test:** Open the demo page, click "Create demo accounts" (Friendbot
funds them), lock an invoice, then claim as the freelancer. Set a 1-minute
deadline to watch the client reclaim get rejected before the deadline and
succeed after it. Or run `npm install && node demo.mjs` to prove both exits
from the terminal.

**Tech:** Stellar claimable balances, Horizon testnet, @stellar/stellar-sdk,
plain HTML/JS, no backend.

## Tx hashes (verified testnet run, 28 Dec 2026)
- Invoice #1 lock (25 XLM): e954380fa14546921bcdc27209cce9d39fa1430369bf976fb81ccd37c6f93e4d
  https://stellar.expert/explorer/testnet/tx/e954380fa14546921bcdc27209cce9d39fa1430369bf976fb81ccd37c6f93e4d
- Freelancer claim: bd6ff759d521ba6e1fc236556cefac0928dfd316b8bbe98c19529c25514fccca
  https://stellar.expert/explorer/testnet/tx/bd6ff759d521ba6e1fc236556cefac0928dfd316b8bbe98c19529c25514fccca
- Invoice #2 lock (10 XLM): 6f431ada206632fb3ed117cffe9b8d12fbe88e63b9caa0344524174908d0434c
  https://stellar.expert/explorer/testnet/tx/6f431ada206632fb3ed117cffe9b8d12fbe88e63b9caa0344524174908d0434c
- Client reclaim: 6db90f72160b44187317f67f236d38764fc2dcacd28d3a7e57b150d10d7f3017
  https://stellar.expert/explorer/testnet/tx/6db90f72160b44187317f67f236d38764fc2dcacd28d3a7e57b150d10d7f3017
- Invoice #1 claimable balance ID: 00000000c8984010ad10a219af34415c304491bf63b2e038e9d29c7c6384666632274235
- Client: GBL6QMARNCLQ4TVO5RCMDKN746PHKPCKIKETFB37JSSR4PJ5DIHU5YDE
- Freelancer: GDQZKGOX6WW4M75XP5YAFGMLS5ENLWRXVUSBSLVT6PLOHI5W6QLUTIV4
