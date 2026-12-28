// OrbitEscrow browser demo — Stellar testnet claimable-balance escrow.
const server = new StellarSdk.Horizon.Server("https://horizon-testnet.stellar.org");
const NET = StellarSdk.Networks.TESTNET;

let client, freelancer, balanceId, deadlineUnix;
const $ = (id) => document.getElementById(id);
const logEl = $("log");

function log(html) {
  logEl.innerHTML += "\n" + html;
  logEl.scrollTop = logEl.scrollHeight;
}
const txLink = (hash) =>
  `<a href="https://stellar.expert/explorer/testnet/tx/${hash}" target="_blank" rel="noopener">${hash.slice(0, 16)}…</a>`;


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

$("setupBtn").onclick = async () => {
  $("setupBtn").disabled = true;
  logEl.innerHTML = "Creating accounts…";
  client = StellarSdk.Keypair.random();
  freelancer = StellarSdk.Keypair.random();
  try {
    for (const kp of [client, freelancer]) {
      const res = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
      if (!res.ok) throw new Error("Friendbot " + res.status);
      await res.json();
    }
    log(`Client:     ${client.publicKey()}`);
    log(`Freelancer: ${freelancer.publicKey()}`);
    log("Both funded with 10,000 testnet XLM. Now lock the invoice.");
    $("lockBtn").disabled = false;
  } catch (e) {
    log("Setup failed: " + e.message);
    $("setupBtn").disabled = false;
  }
};

$("lockBtn").onclick = async () => {
  $("lockBtn").disabled = true;
  const amount = $("amount").value || "25";
  deadlineUnix = Math.floor(Date.now() / 1000) + Math.max(1, +$("minutes").value || 10) * 60;
  const before = StellarSdk.Claimant.predicateBeforeAbsoluteTime(String(deadlineUnix));
  try {
    log(`Locking ${amount} XLM until ${new Date(deadlineUnix * 1000).toLocaleTimeString()}…`);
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
    balanceId = balanceIdFrom(result);
    log(`Locked ✓  tx ${txLink(result.hash)}`);
    log(`Balance ID: ${balanceId.slice(0, 24)}…`);
    log("Freelancer can claim now. Client can only reclaim after the deadline.");
    $("claimBtn").disabled = false;
    $("reclaimBtn").disabled = false;
  } catch (e) {
    log("Lock failed: " + (e.response?.data?.extras?.result_codes?.operations || e.message));
    $("lockBtn").disabled = false;
  }
};

async function doClaim(who, label, btn) {
  btn.disabled = true;
  try {
    const result = await submit(
      who,
      StellarSdk.Operation.claimClaimableBalance({ balanceId })
    );
    log(`${label} ✓  tx ${txLink(result.hash)}`);
    $("claimBtn").disabled = true;
    $("reclaimBtn").disabled = true;
    log("Escrow closed. Create new demo accounts to run it again.");
    $("setupBtn").disabled = false;
  } catch (e) {
    const codes = e.response?.data?.extras?.result_codes;
    log(`${label} rejected by Stellar: ${codes ? JSON.stringify(codes) : e.message}`);
    if (label === "Client reclaim") log("(Expected before the deadline — the predicate protects the freelancer.)");
    btn.disabled = false;
  }
}

$("claimBtn").onclick = () => doClaim(freelancer, "Freelancer claim", $("claimBtn"));
$("reclaimBtn").onclick = () => doClaim(client, "Client reclaim", $("reclaimBtn"));
