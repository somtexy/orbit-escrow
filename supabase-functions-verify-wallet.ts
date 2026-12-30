// OrbitEscrow verify-wallet Edge Function (Supabase / Deno)
// Deploy as function name: verify-wallet  (see BACKEND-SETUP.md step 4)
// Verifies a Stellar ed25519 wallet signature over a single-use nonce,
// then creates/links a Supabase auth user + profile and returns a session.
// Uses only secrets Supabase injects: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from "jsr:@supabase/supabase-js@2";
import * as StellarSdk from "npm:@stellar/stellar-sdk@12";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { action, wallet_address, nonce, signature } = await req.json().catch(() => ({}));
  if (!wallet_address || !StellarSdk.StrKey.isValidEd25519PublicKey(wallet_address))
    return json({ error: "Invalid Stellar wallet address." }, 400);

  if (action === "nonce") {
    const fresh = crypto.randomUUID();
    const { error } = await admin.from("login_nonces").upsert({
      wallet_address, nonce: fresh,
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });
    if (error) return json({ error: error.message }, 500);
    return json({ nonce: fresh });
  }

  if (action === "verify") {
    const { data: row } = await admin.from("login_nonces")
      .select("*").eq("wallet_address", wallet_address).single();
    if (!row || row.nonce !== nonce || new Date(row.expires_at) < new Date())
      return json({ error: "Nonce expired or invalid. Try signing in again." }, 401);
    await admin.from("login_nonces").delete().eq("wallet_address", wallet_address);

    const message =
      `OrbitEscrow login\nWallet: ${wallet_address}\nNonce: ${nonce}\n` +
      `Signing proves you own this wallet. It moves no funds.`;
    // Freighter signs the SEP-53 prefixed message hash; verify both forms.
    const kp = StellarSdk.Keypair.fromPublicKey(wallet_address);
    // Wallets return the signature as base64 or hex depending on signer
    // (Albedo via Stellar Wallets Kit); accept both, verify every form:
    // raw message, SEP-53 prefixed hash, and plain message hash.
    const sigText = String(signature || "").trim();
    const sig = /^[0-9a-fA-F]{128}$/.test(sigText)
      ? Buffer.from(sigText, "hex") : Buffer.from(sigText, "base64");
    if (sig.length !== 64) return json({ error: "Signature format not recognised." }, 401);
    const sep53 = StellarSdk.hash(Buffer.concat([
      Buffer.from("Stellar Signed Message:\n"), Buffer.from(message),
    ]));
    const ok = kp.verify(sep53, sig) || kp.verify(Buffer.from(message), sig)
      || kp.verify(StellarSdk.hash(Buffer.from(message)), sig);
    if (!ok) return json({ error: "Signature does not match this wallet." }, 401);

    // Deterministic internal email per wallet (never shown to users).
    const email = wallet_address.toLowerCase() + "@wallet.orbitescrow.local";
    let { data: profile } = await admin.from("profiles")
      .select("*").eq("wallet_address", wallet_address).maybeSingle();
    let userId = profile?.auth_user_id;
    if (!userId) {
      const { data: created, error } = await admin.auth.admin.createUser({
        email, email_confirm: true, user_metadata: { wallet_address },
      });
      if (error && !String(error.message).includes("already")) return json({ error: error.message }, 500);
      userId = created?.user?.id;
      if (!userId) {
        const { data: list } = await admin.auth.admin.listUsers();
        userId = list.users.find((u) => u.email === email)?.id;
      }
      if (profile) await admin.from("profiles").update({ auth_user_id: userId })
        .eq("wallet_address", wallet_address);
      else await admin.from("profiles").insert({
        auth_user_id: userId, wallet_address,
        username: "wallet_" + wallet_address.slice(1, 9).toLowerCase(),
      });
    }
    // Mint a session via magic-link token exchange.
    const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (linkErr) return json({ error: linkErr.message }, 500);
    const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
    const { data: session, error: sessErr } = await anon.auth.verifyOtp({
      email, token: link.properties.email_otp, type: "email",
    });
    if (sessErr || !session.session) return json({ error: sessErr?.message || "Session failed." }, 500);
    return json({ access_token: session.session.access_token, wallet_address });
  }
  return json({ error: "Unknown action." }, 400);
});
