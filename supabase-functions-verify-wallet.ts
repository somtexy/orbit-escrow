// OrbitEscrow verify-wallet Edge Function (Supabase / Deno) — v55 (Albedo public_key token sha256(pubkey:nonce) in ONE connect approval; REDEPLOY this file)
// Deploy as function name: verify-wallet with JWT verification OFF
// (dashboard: Verify JWT = off / --no-verify-jwt): this function does
// its own Stellar-signature auth, and the legacy anon JWT is rejected
// by the function gateway ("Invalid auth token", probed live v44).
// REDEPLOY this version after
// running supabase-migration-v44.sql on project orbitescrow
// (jlygnqenyotewffpsgbq): the migration adds login_nonces and
// profiles.id / auth_user_id / wallet_address, which this function uses.
// Verifies a Stellar ed25519 wallet signature over a single-use nonce,
// then creates/links a Supabase auth user + wallet-keyed profile and
// returns a session. Uses only secrets Supabase injects:
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY.
import { createClient } from "jsr:@supabase/supabase-js@2";
import * as StellarSdk from "npm:@stellar/stellar-sdk@12";
import { Buffer } from "node:buffer";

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
  const { action, wallet_address, nonce, signature, signed_message } =
    await req.json().catch(() => ({}));
  if (action === "challenge") {
    // v55: single-use challenge issued before the wallet is known; it
    // becomes the Albedo public_key token in the connect approval.
    const fresh = crypto.randomUUID();
    const { error } = await admin.from("login_nonces").upsert({
      wallet_address: "challenge:" + fresh, nonce: fresh,
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });
    if (error) return json({ error: "login_nonces: " + error.message }, 500);
    return json({ nonce: fresh });
  }
  if (!wallet_address || !StellarSdk.StrKey.isValidEd25519PublicKey(wallet_address))
    return json({ error: "Invalid Stellar wallet address." }, 400);

  if (action === "nonce") {
    const fresh = crypto.randomUUID();
    const { error } = await admin.from("login_nonces").upsert({
      wallet_address, nonce: fresh,
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });
    if (error) return json({ error: "login_nonces: " + error.message +
      " — run supabase-migration-v44.sql in the SQL Editor." }, 500);
    return json({ nonce: fresh });
  }

  if (action === "verify") {
    const { data: row, error: nonceErr } = await admin.from("login_nonces")
      .select("*").eq("nonce", nonce).maybeSingle();
    if (nonceErr) return json({ error: "login_nonces: " + nonceErr.message +
      " — run supabase-migration-v44.sql in the SQL Editor." }, 500);
    if (!row || new Date(row.expires_at) < new Date() ||
        (row.wallet_address !== wallet_address &&
         row.wallet_address !== "challenge:" + nonce))
      return json({ error: "Nonce expired or invalid. Try signing in again." }, 401);
    await admin.from("login_nonces").delete().eq("nonce", nonce);

    const message =
      `OrbitEscrow login\nWallet: ${wallet_address}\nNonce: ${nonce}\n` +
      `Signing proves you own this wallet. It moves no funds.`;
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
    // Albedo sign_message signs sha256("<pubkey>:<message>") — see
    // @albedo-link/signature-verification verifyMessageSignature.
    const albedo = StellarSdk.hash(Buffer.from(wallet_address + ":" + message));
    // v55 public_key token: Albedo signs sha256("<pubkey>:<token>")
    // where token is our nonce; signed_message returns "<pubkey>:<nonce>".
    const tokenHash = StellarSdk.hash(Buffer.from(wallet_address + ":" + nonce));
    const signedOk = !signed_message ||
      signed_message === wallet_address + ":" + nonce ||
      signed_message === Buffer.from(wallet_address + ":" + nonce).toString("hex");
    const ok = signedOk && (kp.verify(tokenHash, sig) || kp.verify(albedo, sig) || kp.verify(sep53, sig)
      || kp.verify(Buffer.from(message), sig)
      || kp.verify(StellarSdk.hash(Buffer.from(message)), sig));
    if (!ok) return json({ error: "Signature does not match this wallet." }, 401);

    // Deterministic internal email per wallet (never shown to users).
    const email = wallet_address.toLowerCase() + "@wallet.orbitescrow.local";
    const { data: profile, error: profErr } = await admin.from("profiles")
      .select("*").eq("wallet_address", wallet_address).maybeSingle();
    if (profErr) return json({ error: "profiles: " + profErr.message +
      " — run supabase-migration-v44.sql in the SQL Editor." }, 500);
    let userId = profile?.auth_user_id;
    if (!userId) {
      const { data: created, error } = await admin.auth.admin.createUser({
        email, email_confirm: true, user_metadata: { wallet_address },
      });
      if (error && !String(error.message).toLowerCase().includes("already"))
        return json({ error: error.message }, 500);
      userId = created?.user?.id;
      if (!userId) {
        // Auth user already exists (profile link was missing): find it.
        for (let page = 1; page <= 10 && !userId; page++) {
          const { data: list, error: listErr } =
            await admin.auth.admin.listUsers({ page, perPage: 200 });
          if (listErr) return json({ error: listErr.message }, 500);
          userId = list.users.find((u) => u.email === email)?.id;
          if (!list.users.length) break;
        }
      }
      if (!userId) return json({ error: "Could not create/link auth user for this wallet." }, 500);
      if (profile) {
        const { error: updErr } = await admin.from("profiles")
          .update({ auth_user_id: userId, last_seen_at: new Date().toISOString() })
          .eq("wallet_address", wallet_address);
        if (updErr) return json({ error: "profiles link: " + updErr.message }, 500);
      } else {
        const { error: insErr } = await admin.from("profiles").insert({
          auth_user_id: userId, wallet_address,
          username: "wallet_" + wallet_address.slice(1, 9).toLowerCase(),
          role: "both", last_seen_at: new Date().toISOString(),
        });
        if (insErr) return json({ error: "profiles insert: " + insErr.message }, 500);
      }
    }
    // Mint a session via magic-link token exchange.
    const { data: link, error: linkErr } =
      await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (linkErr) return json({ error: linkErr.message }, 500);
    const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
    const { data: session, error: sessErr } = await anon.auth.verifyOtp({
      email, token: link.properties.email_otp, type: "email",
    });
    if (sessErr || !session.session)
      return json({ error: sessErr?.message || "Session failed." }, 500);
    return json({
      access_token: session.session.access_token,
      refresh_token: session.session.refresh_token,
      wallet_address,
    });
  }
  return json({ error: "Unknown action." }, 400);
});
