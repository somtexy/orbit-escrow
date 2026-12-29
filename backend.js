// OrbitEscrow v14 backend client (Supabase REST/Auth, no SDK dependency).
// Local Mode when config.js is empty: everything keeps working in-browser
// and the UI labels it. Backend Mode when SUPABASE_URL + ANON_KEY are set:
// profiles/invites/workspaces/appeals/notifications sync via PostgREST,
// protected by the RLS policies in supabase-schema.sql.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=21";

export const backendConfigured = () =>
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(SUPABASE_URL || "") &&
  typeof SUPABASE_ANON_KEY === "string" && SUPABASE_ANON_KEY.length > 20;

export const backendMode = () => backendConfigured() ? "backend" : "local";

let accessToken = null;
try { accessToken = localStorage.getItem("orbit_supabase_token") || null; } catch (e) {}
export const setAccessToken = t => {
  accessToken = t || null;
  try { t ? localStorage.setItem("orbit_supabase_token", t)
          : localStorage.removeItem("orbit_supabase_token"); } catch (e) {}
};
export const hasSession = () => !!accessToken;

async function rest(path, { method = "GET", body, prefer } = {}) {
  if (!backendConfigured()) throw new Error("Backend not configured (Local Mode). See BACKEND-SETUP.md.");
  const r = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" + path, {
    method,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: "Bearer " + (accessToken || SUPABASE_ANON_KEY),
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) throw new Error((data && (data.message || data.hint)) || ("Supabase " + r.status));
  return data;
}

// Wallet signature login: 1) ask Edge Function for a nonce,
// 2) wallet signs the login message, 3) Edge Function verifies the
// Stellar signature server-side and returns a Supabase session token.
// The signature can never be verified safely in the browser alone.
export async function requestLoginNonce(walletAddress) {
  if (!backendConfigured()) throw new Error("Backend not configured (Local Mode).");
  const r = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/verify-wallet", {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "nonce", wallet_address: walletAddress })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.nonce) throw new Error(j.error || "Could not get login nonce. Is the verify-wallet Edge Function deployed? (BACKEND-SETUP.md step 4)");
  return j.nonce;
}
export async function verifyWalletSignature(walletAddress, nonce, signature) {
  const r = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/verify-wallet", {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "verify", wallet_address: walletAddress, nonce, signature })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(j.error || "Signature verification failed.");
  setAccessToken(j.access_token);
  return j;
}

export const findProfileByUsername = username =>
  rest("profiles?select=*&username=eq." + encodeURIComponent(username.toLowerCase()) + "&limit=1")
    .then(rows => rows && rows[0] || null);
export const findProfileByWallet = wallet =>
  rest("profiles?select=*&wallet_address=eq." + encodeURIComponent(wallet) + "&limit=1")
    .then(rows => rows && rows[0] || null);
export const claimUsername = (username, walletAddress, displayName) =>
  rest("profiles", { method: "POST", prefer: "return=representation",
    body: { username: username.toLowerCase(), wallet_address: walletAddress, display_name: displayName || null } })
    .then(rows => rows && rows[0]);

// Workspace sync: upsert by client_id so local + backend ids reconcile.
export const pushWorkspace = (ws, ownerWallet) =>
  rest("workspaces?on_conflict=client_id", { method: "POST",
    prefer: "resolution=merge-duplicates,return=representation",
    body: { client_id: ws.id, name: ws.name, description: ws.description || "",
            owner_wallet: ownerWallet, archived: !!ws.archived,
            close_proposal: ws.closeProposal || null,
            cs_close_decision: ws.csCloseDecision || null,
            updated_at: new Date().toISOString() } })
    .then(rows => rows && rows[0]);
export const pullWorkspaces = () =>
  rest("workspaces?select=*,workspace_members(*),tasks(*,escrows(*),deliverables(*))&order=created_at.desc");

export const createInvite = invite =>
  rest("invites", { method: "POST", prefer: "return=representation", body: invite })
    .then(rows => rows && rows[0]);
export const myNotifications = wallet =>
  rest("notifications?select=*&wallet_address=eq." + encodeURIComponent(wallet) + "&order=created_at.desc&limit=30");
export const markNotificationRead = id =>
  rest("notifications?id=eq." + encodeURIComponent(id),
    { method: "PATCH", body: { read_at: new Date().toISOString() } });
export const postRating = rating =>
  rest("ratings", { method: "POST", prefer: "return=representation", body: rating });
export const postDeliverable = d =>
  rest("deliverables", { method: "POST", prefer: "return=representation", body: d });
export const postAppealMessage = m =>
  rest("appeal_messages", { method: "POST", prefer: "return=representation", body: m });
export const publicEscrowProof = balanceId =>
  rest("escrows?select=*,tasks(title,amount_xlm,status,payer_wallet,freelancer_wallet,deadline_unix)&balance_id=eq."
    + encodeURIComponent(balanceId) + "&limit=1").then(rows => rows && rows[0] || null);
