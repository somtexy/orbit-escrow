// OrbitEscrow — end-to-end testnet demo.
// Creates a client + freelancer, locks an invoice payment in a Stellar
// claimable balance, then proves BOTH exits:
//   1) freelancer claims before the deadline
//   2) client reclaims after the deadline (second invoice, short deadline)
// Run: npm install && node demo.mjs
import * as StellarSdk from "@stellar/stellar-sdk";

const server = new StellarSdk.Horizon.Server("https://horizon-testnet.stellar.org");
const NET = StellarSdk.Networks.TESTNET;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fund(keypair) {
  const res = await fetch(`https://friendbot.stellar.org?addr=${keypair.publicKey()}`);
  if (!res.ok) throw new Error(`Friendbot failed: ${res.status}`);
  await res.json();
}


// Horizon testnet account/claimable-balance endpoints intermittently return
// 500s; fall back to Soroban RPC for the account sequence, and read the
// claimable balance ID straight from the transaction result.
const rpcServer = new StellarSdk.rpc.Server("https://soroban-testnet.stellar.org");
async function loadAccount(pub) {
  try { return await server.loadAccount(pub); } catch (e) { /* fall through */ }
  const key = StellarSdk.xdr.LedgerKey.account(
    new StellarSdk.xdr.LedgerKeyAccount({
      accountId: StellarSdk.xdr.PublicKey.publicKeyTypeEd25519(
        StellarSdk.StrKey.decodeEd25519PublicKey(pub)),
    }));
  const { entries } = await rpcServer.getLedgerEntries(key);
  if (!entries?.length) throw new Error("Account not found: " + pub);
  return new StellarSdk.Account(pub, String(entries[0].val.account.seqNum));
}
function balanceIdFrom(result) {
  const txResult = StellarSdk.xdr.TransactionResult.fromXdr(result.result_xdr, "base64");
  return StellarSdk.getClaimableBalanceIdFromResult(txResult, 0);
}

async function submit(source, operation) {
  const account = await loadAccount(source.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: NET,
  })
    .addOperation(operation)
    .setTimeout(180)
    .build();
  tx.sign(source);
  return server.submitTransaction(tx);
}

// Lock `amount` XLM: freelancer may claim before `deadlineUnix`,
// client may reclaim only after it.
async function lockInvoice(client, freelancer, amount, deadlineUnix) {
  const before = StellarSdk.Claimant.predicateBeforeAbsoluteTime(String(deadlineUnix));
  const result = await submit(
    client,
    StellarSdk.Operation.createClaimableBalance({
      asset: StellarSdk.Asset.native(),
      amount: String(amount),
      claimants: [
        new StellarSdk.Claimant(freelancer.publicKey(), before),
        new StellarSdk.Claimant(client.publicKey(), StellarSdk.Claimant.predicateNot(before)),
      ],
    })
  );
  return { hash: result.hash, balanceId: balanceIdFrom(result) };
}

async function claim(who, balanceId) {
  const result = await submit(
    who,
    StellarSdk.Operation.claimClaimableBalance({ balanceId })
  );
  return result.hash;
}

const client = StellarSdk.Keypair.random();
const freelancer = StellarSdk.Keypair.random();
console.log("Client    :", client.publicKey());
console.log("Freelancer:", freelancer.publicKey());

await fund(client);
await fund(freelancer);
console.log("Both funded by Friendbot (testnet).");

// Path 1: freelancer claims before deadline.
const inv1 = await lockInvoice(client, freelancer, "25", Math.floor(Date.now() / 1000) + 600);
console.log("\nInvoice #1 locked (25 XLM, 10-min deadline)");
console.log("  lock tx :", inv1.hash);
console.log("  balance :", inv1.balanceId);
const claimHash = await claim(freelancer, inv1.balanceId);
console.log("  freelancer claim tx:", claimHash);

// Path 2: client reclaims after deadline.
const inv2 = await lockInvoice(client, freelancer, "10", Math.floor(Date.now() / 1000) + 20);
console.log("\nInvoice #2 locked (10 XLM, 20-second deadline)");
console.log("  lock tx :", inv2.hash);
console.log("  waiting for deadline to pass...");
await sleep(26000);
const reclaimHash = await claim(client, inv2.balanceId);
console.log("  client reclaim tx:", reclaimHash);

console.log("\nDone. Verify any hash at https://stellar.expert/explorer/testnet/tx/<hash>");
