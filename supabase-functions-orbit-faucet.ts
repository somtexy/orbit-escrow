// OrbitEscrow v58 faucet Edge Function — deploy as "orbit-faucet",
// JWT verification OFF (function does its own limit checks).
// Env (Supabase dashboard > Edge Functions > orbit-faucet > Secrets):
//   FAUCET_TREASURY_SECRET  treasury signer secret key (S...) — server only
//   FAUCET_DAILY_CAP_USDC   default 100
//   FAUCET_COOLDOWN_HOURS   default 24
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
// Distributes testnet USDC from funded treasury. Cannot mint Circle USDC.
import { createClient } from "npm:@supabase/supabase-js@2";
import * as StellarSdk from "npm:@stellar/stellar-sdk@13";

const HORIZON = "https://horizon-testnet.stellar.org";
const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const isAddr = (a: unknown) => typeof a === "string" && /^G[A-Z2-7]{55}$/.test(a.trim());
async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function accountBalances(addr: string) {
  const r = await fetch(`${HORIZON}/accounts/${addr}`);
  if (!r.ok) return null;
  return (await r.json()).balances || [];
}
const usdcOf = (bs: any[] | null) => {
  const b = (bs || []).find((x) => x.asset_code === "USDC" && x.asset_issuer === USDC_ISSUER);
  return b ? { has: true, balance: Number(b.balance) || 0 } : { has: false, balance: 0 };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const action = body.action || "status";
  const wallet = typeof body.wallet === "string" ? body.wallet.trim() : null;
  const secret = Deno.env.get("FAUCET_TREASURY_SECRET") || "";
  const dailyCap = Number(Deno.env.get("FAUCET_DAILY_CAP_USDC") || 100);
  const cooldownHours = Number(Deno.env.get("FAUCET_COOLDOWN_HOURS") || 24);
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const sinceDay = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: dayRows } = await supabase.from("faucet_claims").select("amount").gte("created_at", sinceDay).eq("status", "sent");
  const usedToday = (dayRows || []).reduce((a: number, r: any) => a + (Number(r.amount) || 0), 0);
  const dailyRemaining = Math.max(0, Math.round((dailyCap - usedToday) * 1e7) / 1e7);

  let treasuryWallet: string | null = null, treasuryBalance: number | null = null;
  if (secret) {
    try {
      treasuryWallet = StellarSdk.Keypair.fromSecret(secret).publicKey();
      treasuryBalance = usdcOf(await accountBalances(treasuryWallet)).balance;
    } catch { return json({ configured: false, error: "Faucet treasury secret is invalid. Owner: check FAUCET_TREASURY_SECRET." }, 500); }
  }
  let nextClaimAt: string | null = null;
  if (wallet && isAddr(wallet)) {
    const { data: last } = await supabase.from("faucet_claims").select("created_at")
      .eq("wallet_address", wallet).eq("status", "sent").order("created_at", { ascending: false }).limit(1);
    if (last?.length) {
      const t = new Date(last[0].created_at).getTime() + cooldownHours * 3600 * 1000;
      if (t > Date.now()) nextClaimAt = new Date(t).toISOString();
    }
  }
  if (action === "status") {
    return json({ configured: !!secret, treasury_wallet: treasuryWallet, treasury_balance: treasuryBalance,
      daily_cap: dailyCap, daily_remaining: dailyRemaining, cooldown_hours: cooldownHours, next_claim_at: nextClaimAt });
  }
  if (action !== "claim") return json({ error: "Unknown action" }, 400);
  if (!secret) return json({ configured: false, error: "OrbitEscrow faucet is being set up. Use the Circle faucet backup." }, 503);
  if (!wallet || !isAddr(wallet)) return json({ error: "Connect a valid Stellar wallet first." }, 400);
  const amount = Number(body.amount);
  if (![1, 2, 3, 4, 5].includes(amount)) return json({ error: "Choose a claim amount between 1 and 5 USDC." }, 400);
  if (wallet === treasuryWallet) return json({ error: "Treasury wallet cannot claim from itself." }, 400);
  const claimer = usdcOf(await accountBalances(wallet));
  if (!claimer.has) return json({ error: "Add the USDC trustline first (issuer " + USDC_ISSUER + "), then claim." }, 400);
  if (nextClaimAt) return json({ error: "Already claimed. Next claim at " + nextClaimAt + ". Circle faucet remains available." }, 429);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ipHash = await sha256(ip);
  const deviceId = typeof body.device_id === "string" ? body.device_id.slice(0, 80) : null;
  const sinceCooldown = new Date(Date.now() - cooldownHours * 3600 * 1000).toISOString();
  for (const [col, val, label] of [["ip_hash", ipHash, "network"], ["device_id", deviceId, "device"]] as const) {
    if (!val) continue;
    const { data: rows } = await supabase.from("faucet_claims").select("id")
      .eq(col, val).eq("status", "sent").gte("created_at", sinceCooldown).limit(3);
    if ((rows || []).length >= 3) return json({ error: `Faucet limit reached for this ${label}. Try again later or use Circle faucet.` }, 429);
  }
  if (amount > dailyRemaining) return json({ error: "Daily faucet cap reached. Use the Circle faucet backup or try tomorrow." }, 429);
  if (treasuryBalance === null || treasuryBalance < amount) return json({ error: "Faucet treasury is refilling. Use the Circle faucet backup meanwhile." }, 503);

  const server = new StellarSdk.Horizon.Server(HORIZON);
  const kp = StellarSdk.Keypair.fromSecret(secret);
  const account = await server.loadAccount(kp.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, { fee: StellarSdk.BASE_FEE, networkPassphrase: StellarSdk.Networks.TESTNET })
    .addOperation(StellarSdk.Operation.payment({ destination: wallet, asset: new StellarSdk.Asset("USDC", USDC_ISSUER), amount: String(amount) }))
    .addMemo(StellarSdk.Memo.text("OrbitEscrow faucet"))
    .setTimeout(180).build();
  tx.sign(kp);
  const result = await server.submitTransaction(tx);
  const { error: insErr } = await supabase.from("faucet_claims").insert({
    wallet_address: wallet, amount, tx_hash: result.hash, ip_hash: ipHash, device_id: deviceId, status: "sent" });
  if (insErr) console.error("faucet_claims insert failed", insErr.message);
  return json({ ok: true, amount, tx_hash: result.hash, wallet, treasury_balance: Math.round((treasuryBalance - amount) * 1e7) / 1e7 });
});
