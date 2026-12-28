# OrbitEscrow

**Freelancer invoice escrow on Stellar — get paid across borders without the trust problem.**

A client locks an invoice payment into a Stellar claimable balance before work
starts. The freelancer can verify the money is real on-chain, delivers, and
claims it in one ~5-second transaction. If the deadline passes unclaimed, only
the client can reclaim the funds. No bank middleman, sub-cent fees, works
anywhere in the world — built for freelancers in places like Nigeria working
for international clients, where PayPal/Wise escrow often isn't available.

Built for **Stellar Hacks: Full Orbit**.

## How it works

1. **Invoice** — freelancer sets an amount and a claim deadline.
2. **Lock** — client submits `CreateClaimableBalance` with two claimants:
   - freelancer: `BEFORE_ABSOLUTE_TIME(deadline)`
   - client: `NOT(BEFORE_ABSOLUTE_TIME(deadline))`
3. **Claim** — freelancer submits `ClaimClaimableBalance` before the deadline.
4. **Reclaim** — after the deadline, only the client can claim it back.

Every step is a real Stellar transaction with a hash anyone can verify on a
testnet explorer.

## Run the live demo (browser)

Open `index.html` in a browser (or serve the folder: `npx serve .`).
Click through: create demo accounts (Friendbot funds them with free testnet
XLM) → lock the invoice → freelancer claims. Set a 1-minute deadline and try
"Client reclaims" before and after it passes to see the predicate enforce the
rules. No real money, no wallet extension needed.

## Run the end-to-end script (Node)

```bash
npm install
node demo.mjs
```

This creates fresh testnet accounts and proves **both** exits: freelancer
claims invoice #1 before its deadline; client reclaims invoice #2 after a
20-second deadline. It prints every transaction hash.

## Verified testnet run (28 Dec 2026)

End-to-end run of `node demo.mjs` on Stellar testnet — both exits proven.
Client `GBL6QMARNCLQ4TVO5RCMDKN746PHKPCKIKETFB37JSSR4PJ5DIHU5YDE`,
freelancer `GDQZKGOX6WW4M75XP5YAFGMLS5ENLWRXVUSBSLVT6PLOHI5W6QLUTIV4`
(Friendbot-funded testnet accounts, no real money).

| Step | Transaction |
|---|---|
| Invoice #1 lock (25 XLM) | [`e954380fa14546921bcdc27209cce9d39fa1430369bf976fb81ccd37c6f93e4d`](https://stellar.expert/explorer/testnet/tx/e954380fa14546921bcdc27209cce9d39fa1430369bf976fb81ccd37c6f93e4d) |
| Freelancer claim | [`bd6ff759d521ba6e1fc236556cefac0928dfd316b8bbe98c19529c25514fccca`](https://stellar.expert/explorer/testnet/tx/bd6ff759d521ba6e1fc236556cefac0928dfd316b8bbe98c19529c25514fccca) |
| Invoice #2 lock (10 XLM, 20s deadline) | [`6f431ada206632fb3ed117cffe9b8d12fbe88e63b9caa0344524174908d0434c`](https://stellar.expert/explorer/testnet/tx/6f431ada206632fb3ed117cffe9b8d12fbe88e63b9caa0344524174908d0434c) |
| Client reclaim after deadline | [`6db90f72160b44187317f67f236d38764fc2dcacd28d3a7e57b150d10d7f3017`](https://stellar.expert/explorer/testnet/tx/6db90f72160b44187317f67f236d38764fc2dcacd28d3a7e57b150d10d7f3017) |

Invoice #1 claimable balance ID:
`00000000c8984010ad10a219af34415c304491bf63b2e038e9d29c7c6384666632274235`
All four transactions verified `successful: true` on Horizon testnet
(ledgers 6491181–6491189).

## Honest limitations

- **Time-locked, not approval escrow.** The freelancer can claim any time
  before the deadline; the client's protection is the reclaim-after-deadline
  path, not a release button. Client-approved release needs a Soroban
  contract — that's the roadmap, along with dispute resolution.
- Demo uses native XLM on testnet to avoid trustline friction. Production
  invoices would use USDC on Stellar for price stability, with a local
  off-ramp (exchange/bank) for cashing out to naira.
- Demo keys are generated in-browser for the hackathon. Production would use
  Freighter/wallet signing — keys never touch the app.

## Business model sketch

1–2% fee per invoice, aimed at freelancers and small agencies outside
Upwork/PayPal coverage. The hard parts are trust, disputes, and fiat
off-ramps — Stellar solves the settlement layer (fast, cheap, global);
OrbitEscrow builds the invoice/escrow experience on top.

## Stack

Plain HTML/JS + `@stellar/stellar-sdk` + Horizon testnet. No build step,
no backend, no contract deploy — Stellar's native claimable balances are the
escrow primitive.
