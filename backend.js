// OrbitEscrow v64 backend client (Supabase REST/Auth, no SDK dependency).
// v44: Backend Mode by default — config.js ships the live orbitescrow
// Supabase URL + anon public key for every phone. The in-app Backend
// Owner Admin System connection setup can override it in one browser. Normal users never see setup fields.
// NEVER save a service_role / secret key in the browser.
import { SUPABASE_URL as DEFAULT_SUPABASE_URL, SUPABASE_ANON_KEY as DEFAULT_SUPABASE_ANON_KEY } from "./config.js?v=64";

export const BACKEND_CONFIG_KEY = "orbit_backend_config_v43";
function readSavedBackendConfig(){
  try{
    const raw=localStorage.getItem(BACKEND_CONFIG_KEY);
    const parsed=raw?JSON.parse(raw):null;
    if(parsed&&typeof parsed==="object")return parsed;
  }catch(e){}
  return null;
}
export function getBackendConfig(){
  const saved=readSavedBackendConfig();
  if(saved?.url||saved?.anonKey)return{url:String(saved.url||"").trim(),anonKey:String(saved.anonKey||"").trim(),source:"wizard",savedAt:saved.savedAt||null,testedAt:saved.testedAt||null};
  return{url:String(DEFAULT_SUPABASE_URL||"").trim(),anonKey:String(DEFAULT_SUPABASE_ANON_KEY||"").trim(),source:"config",savedAt:null,testedAt:null};
}
function jwtRole(key){
  try{
    const part=String(key||"").split(".")[1];if(!part)return null;
    const b64=part.replace(/-/g,"+").replace(/_/g,"/");
    const json=JSON.parse(atob(b64+"=".repeat((4-b64.length%4)%4)));
    return json.role||null;
  }catch(e){return null}
}
export function validateBackendConfig(url,anonKey){
  const cleanUrl=String(url||"").trim().replace(/\/$/,"");
  const cleanKey=String(anonKey||"").trim();
  if(!cleanUrl)return{ok:false,error:"Paste your Supabase Project URL first."};
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cleanUrl))
    return{ok:false,error:"Project URL must look like https://your-project.supabase.co (Supabase → Project Settings → API)."};
  if(!cleanKey)return{ok:false,error:"Paste your Supabase anon public key first."};
  if(/^sb_secret_/i.test(cleanKey)||jwtRole(cleanKey)==="service_role")
    return{ok:false,error:"That is a service_role / secret key. Never paste it here. Use only the anon public key."};
  const role=jwtRole(cleanKey);
  if(role&&role!=="anon")return{ok:false,error:"That key is not an anon public key. Use Project Settings → API → anon public."};
  if(cleanKey.length<20)return{ok:false,error:"That anon public key looks too short. Copy the full key from Supabase → Project Settings → API."};
  return{ok:true,url:cleanUrl,anonKey:cleanKey};
}
export function saveBackendConfig(url,anonKey,{tested=false}={}){
  const v=validateBackendConfig(url,anonKey);if(!v.ok)throw new Error(v.error);
  const now=new Date().toISOString();
  try{localStorage.setItem(BACKEND_CONFIG_KEY,JSON.stringify({url:v.url,anonKey:v.anonKey,savedAt:now,testedAt:tested?now:null}))}catch(e){}
  return getBackendConfig();
}
export function clearBackendConfig(){
  try{localStorage.removeItem(BACKEND_CONFIG_KEY)}catch(e){}
  setAccessToken(null);
  return getBackendConfig();
}
export async function testBackendConnection(url,anonKey,fetchImpl=fetch){
  const v=validateBackendConfig(url,anonKey);if(!v.ok)throw new Error(v.error);
  const headers={apikey:v.anonKey,Authorization:"Bearer "+v.anonKey};
  // NOTE: GET /rest/v1/ (OpenAPI root) is service_role-only on current
  // Supabase and returns 401 even for a valid anon key — never use it
  // as the anon-key test. Probe a real table instead:
  //  200 = schema + grants ready; 401/403 permission denied for table =
  //  key accepted but v44 migration grants not run yet; 404/400 column
  //  missing = key accepted but schema alignment migration not run yet.
  let probe;
  try{probe=await fetchImpl(v.url+"/rest/v1/profiles?select=wallet_address&limit=1",{headers})}
  catch(e){throw new Error("Could not reach that Supabase project. Check the Project URL and your connection.")}
  let bodyText="";try{bodyText=await probe.text()}catch(e){}
  if(probe.ok)return{ok:true,url:v.url,schemaReady:true,reachable:true,
    message:"Backend connected: Supabase reachable and OrbitEscrow tables found. Connect wallet, then invites deliver across phones."};
  if(/Invalid API key|No API key/i.test(bodyText))
    throw new Error("Supabase rejected that key. Use the anon public key, not service_role.");
  const migrationNeeded=/permission denied for table|does not exist|Could not find the table/i.test(bodyText);
  return{ok:true,url:v.url,schemaReady:false,reachable:true,migrationNeeded,
    message:migrationNeeded
      ?"Supabase reachable and anon key accepted, but the v44 alignment migration has not run yet (tables/grants incomplete). Run supabase-migration-v44.sql in the SQL Editor, then test again."
      :"Supabase reachable, but OrbitEscrow tables were not confirmed ("+probe.status+"). Run supabase-migration-v44.sql, then test again."};
}
const backendUrl=()=>getBackendConfig().url.replace(/\/$/,"");
const backendAnonKey=()=>getBackendConfig().anonKey;
export const backendConfigured = () => validateBackendConfig(backendUrl(),backendAnonKey()).ok;

export const backendMode = () => backendConfigured() ? "backend" : "local";

let accessToken = null; // v56 connect-wallet-only: stale sign-in tokens are ignored/cleared
try { localStorage.removeItem("orbit_supabase_token"); localStorage.removeItem("orbit_session_wallet"); } catch (e) {}
export const setAccessToken = (t, wallet) => {
  accessToken = t || null;
  try {
    if (t) { localStorage.setItem("orbit_supabase_token", t);
      if (wallet) localStorage.setItem("orbit_session_wallet", wallet); }
    else { localStorage.removeItem("orbit_supabase_token"); localStorage.removeItem("orbit_session_wallet"); }
  } catch (e) {}
};
// v53: a saved token alone is NOT a session. Expired tokens (Supabase
// access tokens live ~1h) and tokens minted for a different wallet made
// connectWallet skip the sign-in approval entirely while claiming
// "signed in securely" — Chinonso's bug. Validate exp + wallet binding.
export function sessionInfo() {
  if (!accessToken) return null;
  try {
    const part = accessToken.split(".")[1]; if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(b64 + "=".repeat((4 - b64.length % 4) % 4)));
    const emailWallet = typeof claims.email === "string" && claims.email.endsWith("@wallet.orbitescrow.local")
      ? claims.email.split("@")[0].toUpperCase() : null;
    let storedWallet = null;
    try { storedWallet = localStorage.getItem("orbit_session_wallet"); } catch (e) {}
    return { exp: claims.exp || 0, wallet: claims.user_metadata?.wallet_address || emailWallet || storedWallet || null };
  } catch (e) { return null; }
}
export const hasSession = (wallet) => {
  const info = sessionInfo();
  if (!info || !info.exp || info.exp * 1000 < Date.now() + 30000) {
    if (accessToken) setAccessToken(null); // expired/malformed: clear, force fresh approval
    return false;
  }
  if (wallet && info.wallet && info.wallet !== wallet) return false;
  return true;
};

async function rest(path, { method = "GET", body, prefer } = {}) {
  if (!backendConfigured()) throw new Error("Backend not configured (Local Mode). See BACKEND-SETUP.md.");
  const r = await fetch(backendUrl().replace(/\/$/, "") + "/rest/v1/" + path, {
    method,
    headers: {
      apikey: backendAnonKey(),
      Authorization: "Bearer " + backendAnonKey(),
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) { const err = new Error((data && (data.message || data.hint)) || ("Supabase " + r.status));
    err.code = data && data.code; err.status = r.status; throw err; }
  return data;
}


// ---------- v63 robust upsert (invite ON CONFLICT fix) ----------
// Live DB has PARTIAL unique indexes (WHERE client_id IS NOT NULL);
// Postgres ON CONFLICT (client_id) cannot match a partial index, so
// PostgREST upserts failed: "no unique or exclusion constraint
// matching the ON CONFLICT specification" (Chinonso 2026-12-31).
// Fix: try upsert, on that error (42P10) or duplicate (23505) fall
// back to select -> patch existing / plain insert. Retry-safe.
export const isOnConflictError = e =>
  !!e && (e.code === "42P10" || /no unique or exclusion constraint matching the ON CONFLICT/i.test(e.message || ""));
export const isDuplicateError = e =>
  !!e && (e.code === "23505" || /duplicate key value violates unique constraint/i.test(e.message || ""));
export const isNotNullIdError = e =>
  !!e && (e.code === "23502" || /null value in column "id" of relation/i.test(e.message || ""));
export const newRowId = () => globalThis.crypto?.randomUUID
  ? globalThis.crypto.randomUUID()
  : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16);
    });
const withoutNullId = body => {
  const out = { ...body };
  if (out.id === null || out.id === undefined || out.id === "") delete out.id;
  return out;
};
const eqQuery = (cols, body) => cols.filter(c => body[c] !== null && body[c] !== undefined)
  .map(c => c + "=eq." + encodeURIComponent(body[c])).join("&");
export async function upsertRow(table, cols, rawBody, { returnRep = true } = {}) {
  const body = withoutNullId(rawBody || {});
  const prefer = "resolution=merge-duplicates" + (returnRep ? ",return=representation" : "");
  try {
    const rows = await rest(table + "?on_conflict=" + cols.join(","),
      { method: "POST", prefer, body });
    return returnRep ? (rows && rows[0]) : rows;
  } catch (e) {
    if (!isOnConflictError(e) && !isDuplicateError(e) && !isNotNullIdError(e)) throw e;
  }
  const q = eqQuery(cols, body);
  const find = async () => q
    ? (await rest(table + "?select=*&" + q + "&limit=1").catch(() => []))?.[0] || null : null;
  let existing = await find();
  if (existing) {
    const patchQ = existing.id ? table + "?id=eq." + encodeURIComponent(existing.id)
      : table + "?" + q;
    const patchBody = { ...body }; delete patchBody.id; // never move a PK
    const rows = await rest(patchQ, { method: "PATCH",
      prefer: returnRep ? "return=representation" : undefined, body: patchBody })
      .catch(() => null);
    return returnRep ? ((rows && rows[0]) || existing) : rows;
  }
  const insert = async payload => rest(table, { method: "POST",
    prefer: returnRep ? "return=representation" : undefined, body: payload });
  try {
    const rows = await insert(body);
    return returnRep ? (rows && rows[0]) : rows;
  } catch (e) {
    if (isNotNullIdError(e) && !body.id) {
      // Live tables created before the canonical schema may have
      // id uuid/text NOT NULL with NO default (workspaces, Chinonso
      // 2026-12-31). Supply a UUID; valid for uuid and text ids.
      const rows = await insert({ ...body, id: newRowId() });
      return returnRep ? (rows && rows[0]) : rows;
    }
    if (!isDuplicateError(e)) throw e;
    existing = await find();           // raced duplicate: return it
    if (existing) return existing;
    throw e;
  }
}

// Wallet signature login: 1) ask Edge Function for a nonce,
// 2) wallet signs the login message, 3) Edge Function verifies the
// Stellar signature server-side and returns a Supabase session token.
// The signature can never be verified safely in the browser alone.
export async function requestLoginNonce(walletAddress) {
  if (!backendConfigured()) throw new Error("Backend not configured (Local Mode).");
  const r = await fetch(backendUrl().replace(/\/$/, "") + "/functions/v1/verify-wallet", {
    method: "POST",
    headers: { apikey: backendAnonKey(), Authorization: "Bearer " + backendAnonKey(), "Content-Type": "application/json" },
    body: JSON.stringify({ action: "nonce", wallet_address: walletAddress })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.nonce) throw new Error(j.error || "Could not get login nonce. Is the verify-wallet Edge Function deployed? (BACKEND-SETUP.md step 4)");
  return j.nonce;
}
export async function requestLoginChallenge() {
  // v55: challenge issued BEFORE the wallet is known, so it can ride
  // inside the single Albedo public_key connect approval as token.
  if (!backendConfigured()) throw new Error("Backend not configured (Local Mode).");
  const r = await fetch(backendUrl().replace(/\/$/, "") + "/functions/v1/verify-wallet", {
    method: "POST",
    headers: { apikey: backendAnonKey(), Authorization: "Bearer " + backendAnonKey(), "Content-Type": "application/json" },
    body: JSON.stringify({ action: "challenge" })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.nonce) throw new Error(j.error || "Could not get login challenge. Is the verify-wallet Edge Function deployed?");
  return j.nonce;
}
export async function verifyWalletSignature(walletAddress, nonce, signature, signedMessage) {
  const r = await fetch(backendUrl().replace(/\/$/, "") + "/functions/v1/verify-wallet", {
    method: "POST",
    headers: { apikey: backendAnonKey(), Authorization: "Bearer " + backendAnonKey(), "Content-Type": "application/json" },
    body: JSON.stringify({ action: "verify", wallet_address: walletAddress, nonce, signature, signed_message: signedMessage || null, mode: "public_key_token" })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(j.error || "Signature verification failed.");
  setAccessToken(j.access_token, walletAddress);
  return j;
}

export const findProfileByUsername = username =>
  rest("profiles?select=*&username=eq." + encodeURIComponent(username.toLowerCase()) + "&limit=1")
    .then(rows => rows && rows[0] || null);
export const findProfileByWallet = wallet =>
  rest("profiles?select=*&wallet_address=eq." + encodeURIComponent(wallet) + "&limit=1")
    .then(rows => rows && rows[0] || null);
export async function claimUsername(username, walletAddress, displayName) {
  const body = { username: username.toLowerCase(), wallet_address: walletAddress,
    display_name: displayName || null };
  try {
    const rows = await rest("profiles", { method: "POST", prefer: "return=representation", body });
    return rows && rows[0];
  } catch (e) {
    if (!isNotNullIdError(e)) throw e;
    const rows = await rest("profiles", { method: "POST", prefer: "return=representation",
      body: { ...body, id: newRowId() } });
    return rows && rows[0];
  }
}

// Workspace sync: lookup first (backendId -> client_id -> name+owner),
// patch existing without touching its PK, insert new with a generated
// UUID id so a live table with no id default cannot fail invite sync.
export async function findWorkspaceBackend(ws, ownerWallet) {
  const tries = [];
  if (ws?.backendId) tries.push("workspaces?select=*&id=eq." + encodeURIComponent(ws.backendId) + "&limit=1");
  if (ws?.id) tries.push("workspaces?select=*&client_id=eq." + encodeURIComponent(ws.id) + "&limit=1");
  if (ws?.name && ownerWallet) tries.push("workspaces?select=*&name=eq."
    + encodeURIComponent(ws.name) + "&owner_wallet=eq." + encodeURIComponent(ownerWallet)
    + "&order=created_at.desc&limit=1");
  for (const q of tries) {
    const rows = await rest(q).catch(() => []);
    if (rows && rows[0]?.id) return rows[0];
  }
  return null;
}
export async function pushWorkspace(ws, ownerWallet) {
  const fields = { client_id: ws.id || null, name: ws.name,
    description: ws.description || "", owner_wallet: ownerWallet,
    archived: !!ws.archived, close_proposal: ws.closeProposal || null,
    cs_close_decision: ws.csCloseDecision || null,
    updated_at: new Date().toISOString() };
  const existing = await findWorkspaceBackend(ws, ownerWallet).catch(() => null);
  if (existing?.id) {
    const rows = await rest("workspaces?id=eq." + encodeURIComponent(existing.id),
      { method: "PATCH", prefer: "return=representation", body: fields }).catch(() => null);
    return (rows && rows[0]) || existing;
  }
  try {
    const rows = await rest("workspaces", { method: "POST",
      prefer: "return=representation", body: { ...fields, id: newRowId() } });
    if (rows && rows[0]?.id) return rows[0];
  } catch (e) {
    if (isDuplicateError(e)) {
      const raced = await findWorkspaceBackend(ws, ownerWallet).catch(() => null);
      if (raced?.id) return raced;
    }
    // id column may be another generated type: retry letting DB default.
    if (!isNotNullIdError(e)) {
      const rows = await rest("workspaces", { method: "POST",
        prefer: "return=representation", body: fields }).catch(() => null);
      if (rows && rows[0]?.id) return rows[0];
    }
    throw e;
  }
  const found = await findWorkspaceBackend(ws, ownerWallet).catch(() => null);
  if (found?.id) return found;
  throw new Error("Workspace sync failed.");
}
export const pullWorkspaces = () =>
  rest("workspaces?select=*,workspace_members(*),tasks(*,escrows(*),deliverables(*)),chat_messages(*)&order=created_at.desc");

// v37: wallet-address invites only — no invite links/tokens to send.
// Creator inserts invite for invitee_wallet; invitee sees it in
// Notifications (myInvites) and Agrees/Cancels (respondInviteBackend);
// creator is notified of accepted/declined via notifications table.
export async function createInvite(invite) {
  // Duplicate pending invite (retry / double tap): return existing.
  if (invite.workspace_id && invite.invitee_wallet && (invite.status || "pending") === "pending") {
    const rows = await rest("invites?select=*&workspace_id=eq."
      + encodeURIComponent(invite.workspace_id)
      + "&invitee_wallet=eq." + encodeURIComponent(invite.invitee_wallet)
      + "&status=eq.pending&order=created_at.desc&limit=1").catch(() => []);
    if (rows && rows[0]) return rows[0];
  }
  return upsertRow("invites", ["client_id"],
    { ...invite, client_id: invite.client_id || newRowId() });
}
export const myInvites = wallet =>
  rest("invites?select=*&invitee_wallet=eq." + encodeURIComponent(wallet)
    + "&status=eq.pending&order=created_at.desc");
export async function respondInviteBackend({ clientId, backendId, workspaceBackendId, inviteeWallet, status }) {
  const patch = { status, responded_at: new Date().toISOString(),
    accepted_at: status === "accepted" ? new Date().toISOString() : null };
  let q = null;
  if (backendId) q = "invites?id=eq." + encodeURIComponent(backendId);
  else if (clientId) q = "invites?client_id=eq." + encodeURIComponent(clientId);
  else if (workspaceBackendId && inviteeWallet)
    q = "invites?workspace_id=eq." + encodeURIComponent(workspaceBackendId)
      + "&invitee_wallet=eq." + encodeURIComponent(inviteeWallet) + "&status=eq.pending";
  if (q) await rest(q, { method: "PATCH", body: patch });
  if (workspaceBackendId && inviteeWallet) {
    const memberStatus = status === "accepted" ? "active" : status === "pending" ? "invited" : "removed";
    try { await rest("workspace_members?workspace_id=eq." + encodeURIComponent(workspaceBackendId)
      + "&wallet_address=eq." + encodeURIComponent(inviteeWallet),
      { method: "PATCH", body: { status: memberStatus } }); } catch (e) {}
  }
}
export async function postNotification(n) {
  try {
    const rows = await rest("notifications", { method: "POST",
      prefer: "return=representation", body: withoutNullId(n) });
    return rows && rows[0];
  } catch (e) {
    if (!isNotNullIdError(e)) throw e;
    const rows = await rest("notifications", { method: "POST",
      prefer: "return=representation", body: { ...withoutNullId(n), id: newRowId() } });
    return rows && rows[0];
  }
}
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

// ---------- v35: workspace chat, full record sync, realtime, storage ----------
export const postChatMessageBackend = m =>
  upsertRow("chat_messages", ["client_id"], m);
export const pullChatMessages = workspaceBackendId =>
  rest("chat_messages?select=*&workspace_id=eq." + encodeURIComponent(workspaceBackendId)
    + "&order=created_at.asc&limit=500");
export const markChatReadBackend = (workspaceBackendId, wallet) =>
  upsertRow("chat_reads", ["workspace_id", "wallet_address"],
    { workspace_id: workspaceBackendId, wallet_address: wallet,
      last_read_at: new Date().toISOString() }, { returnRep: false });
export const postTransactionRecord = t =>
  upsertRow("transactions", ["client_id"], t);

// Realtime chat via Supabase Realtime (Phoenix channel protocol, no SDK).
// Returns an unsubscribe function. Only call when backendConfigured()
// and the user has a session — RLS still decides what rows arrive.
export function subscribeChatMessages(workspaceBackendId, onInsert) {
  if (!backendConfigured() || !workspaceBackendId) return () => {};
  const base = backendUrl().replace(/^https:/, "wss:").replace(/\/$/, "");
  const url = base + "/realtime/v1/websocket?apikey=" + encodeURIComponent(backendAnonKey())
    + "&vsn=1.0.0";
  let sock, heartbeat, closed = false, ref = 0;
  const topic = "realtime:public:chat_messages:workspace_id=eq." + workspaceBackendId;
  try { sock = new WebSocket(url); } catch (e) { return () => {}; }
  sock.onopen = () => {
    sock.send(JSON.stringify({ topic, event: "phx_join", ref: String(++ref), payload: {
      config: { broadcast: { self: false }, presence: { key: "" },
        postgres_changes: [{ event: "INSERT", schema: "public", table: "chat_messages",
          filter: "workspace_id=eq." + workspaceBackendId }] },
      access_token: backendAnonKey() } }));
    heartbeat = setInterval(() => { if (sock.readyState === 1)
      sock.send(JSON.stringify({ topic: "phoenix", event: "heartbeat",
        ref: String(++ref), payload: {} })); }, 25000);
  };
  sock.onmessage = ev => {
    try { const m = JSON.parse(ev.data);
      const rec = m.payload && m.payload.data && m.payload.data.record;
      if (rec && rec.workspace_id === workspaceBackendId) onInsert(rec);
    } catch (e) {}
  };
  sock.onclose = () => { clearInterval(heartbeat);
    if (!closed) setTimeout(() => { if (!closed) subscribeChatMessages(workspaceBackendId, onInsert); }, 4000); };
  return () => { closed = true; clearInterval(heartbeat); try { sock.close(); } catch (e) {} };
}

// Full workspace record sync: workspace + members + tasks + deliverables
// + chat. Client ids make every upsert idempotent (safe to re-run).
export async function syncWorkspaceRecords(ws, ownerWallet) {
  const row = await pushWorkspace({ ...ws,
    budget_xlm: ws.budget || null }, ownerWallet);
  const wid = row && row.id; if (!wid) throw new Error("Workspace sync failed.");
  // budget fields (separate patch so older schemas still sync the core)
  try { await rest("workspaces?id=eq." + wid, { method: "PATCH", body: {
    budget_xlm: ws.budget ? Number(ws.budget) : null,
    budget_balance_id: ws.budgetBalanceId || null,
    budget_tx: ws.budgetTx || null, budget_funded: !!ws.budgetBalanceId } }); } catch (e) {}
  for (const m of ws.members || []) {
    try { await upsertRow("workspace_members", ["workspace_id", "wallet_address"],
        { workspace_id: wid, wallet_address: m.address,
                display_name: m.name || null, role: "freelancer",
                status: m.status === "pending" ? "invited" : m.status === "declined" || m.status === "cancelled" ? "removed" : "active",
                invited_by: m.invitedBy || null }, { returnRep: false }); } catch (e) {}
  }
  for (const inv of ws.invites || []) {
    try { await createInvite({ client_id: inv.id, workspace_id: wid, workspace_name: ws.name,
      invitee_wallet: inv.inviteeWallet, invitee_name: inv.inviteeName || null,
      invited_by: inv.invitedBy || ownerWallet, invited_by_name: inv.invitedByName || null,
      status: inv.status || "pending",
      responded_at: inv.respondedAt ? new Date(inv.respondedAt).toISOString() : null }); } catch (e) {}
  }
  const taskBackendIds = {};
  for (const t of ws.tasks || []) {
    if (!t.freelancer || !t.payer) continue;
    let taskRow;
    try { taskRow = await upsertRow("tasks", ["client_id"],
      { client_id: t.id, workspace_id: wid, title: t.title,
        description: t.description || "", terms: t.terms || "",
        payer_wallet: t.payer, freelancer_wallet: t.freelancer,
        freelancer_name: t.freelancerName || null,
        amount_xlm: Number(t.amount), deadline_unix: t.deadlineUnix,
        status: t.closedAs || (t.balanceId ? "locked" : "draft"),
        deliverable_status: t.deliverableStatus || null,
        is_example: !!t.templateDraft, template_name: t.templateName || null });
    } catch (e) { continue; } // one task row must not block invites
    const tid = taskRow && taskRow.id; if (!tid) continue;
    taskBackendIds[t.id] = tid; t.backendId = tid;
    for (const d of t.deliverables || []) {
      try { await postDeliverable({ client_id: t.id + ":" + (d.version || "") + ":" + (d.at || ""),
        task_id: tid, submitted_by: d.by || t.freelancer, label: d.label,
        url: d.url || null, type: d.type || "other", version: d.version || null,
        note: d.notes || "", storage_path: d.storagePath || null }); } catch (e) {}
    }
  }
  for (const m of ws.chat || []) {
    try { await postChatMessageBackend({ client_id: m.id, workspace_id: wid,
      task_id: m.taskId ? (taskBackendIds[m.taskId] || null) : null,
      task_title: m.taskTitle || null, sender_wallet: m.by || null,
      sender_name: m.name || null, kind: m.kind || "message", body: m.text,
      created_at: m.at ? new Date(m.at).toISOString() : undefined }); } catch (e) {}
  }
  return { workspaceBackendId: wid, taskBackendIds };
}

// Deliverable file storage (private bucket, members-only via RLS).
// Path: <workspace_id>/<task_id>/<filename>. Returns storage path.
export async function uploadDeliverableFile(workspaceBackendId, taskBackendId, file) {
  if (!backendConfigured()) throw new Error("Backend not configured (Local Mode).");
  const safe = String(file.name || "deliverable").replace(/[^\w.\-]+/g, "_");
  const path = workspaceBackendId + "/" + (taskBackendId || "task") + "/"
    + Date.now() + "-" + safe;
  const r = await fetch(backendUrl().replace(/\/$/, "")
    + "/storage/v1/object/deliverables/" + path.split("/").map(encodeURIComponent).join("/"), {
    method: "POST",
    headers: { apikey: backendAnonKey(),
      Authorization: "Bearer " + backendAnonKey(),
      "Content-Type": file.type || "application/octet-stream" },
    body: file });
  if (!r.ok) throw new Error("Upload failed (" + r.status + "). Check the deliverables bucket + policies (BACKEND-SETUP.md).");
  return path;
}
export async function signedDeliverableUrl(storagePath, expiresIn = 3600) {
  const r = await fetch(backendUrl().replace(/\/$/, "")
    + "/storage/v1/object/sign/deliverables/"
    + storagePath.split("/").map(encodeURIComponent).join("/"), {
    method: "POST",
    headers: { apikey: backendAnonKey(),
      Authorization: "Bearer " + backendAnonKey(),
      "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.signedURL) throw new Error(j.message || "Could not sign download URL.");
  return backendUrl().replace(/\/$/, "") + "/storage/v1" + j.signedURL;
}

// ---------- v35 wallet profiles (one per Stellar address) ----------
export async function ensureWalletProfile(walletAddress, displayName) {
  const existing = await findProfileByWallet(walletAddress);
  if (existing) {
    try { await rest("profiles?wallet_address=eq." + encodeURIComponent(walletAddress),
      { method: "PATCH", body: { last_seen_at: new Date().toISOString() } }); } catch (e) {}
    return { profile: existing, created: false };
  }
  const username = "wallet_" + walletAddress.slice(1, 9).toLowerCase();
  const profile = await upsertRow("profiles", ["wallet_address"],
    { username, wallet_address: walletAddress,
      display_name: displayName || null, role: "both",
      last_seen_at: new Date().toISOString() });
  return { profile, created: true };
}
export const updateWalletProfile = (walletAddress, fields) =>
  rest("profiles?wallet_address=eq." + encodeURIComponent(walletAddress),
    { method: "PATCH", prefer: "return=representation", body: {
      display_name: fields.displayName, avatar_url: fields.avatarUrl,
      bio: fields.bio, role: fields.role,
      last_seen_at: new Date().toISOString(),
      updated_at: new Date().toISOString() } })
    .then(rows => rows && rows[0]);

// ---------- v39 profile picture upload (upload only, no image link) ----------
// Bucket: profile-pictures (public read so avatars show in members/chat/
// invites; authenticated owner-only write by wallet-address folder).
// Path convention: <wallet_address>/avatar.jpg  (upsert replaces old picture)
export async function uploadProfilePicture(walletAddress, blob) {
  if (!backendConfigured()) throw new Error("Backend not configured (Local Mode).");
  if (!blob) throw new Error("Choose a profile picture to upload first.");
  const path = encodeURIComponent(walletAddress) + "/avatar.jpg";
  const r = await fetch(backendUrl().replace(/\/$/, "")
    + "/storage/v1/object/profile-pictures/" + path, {
    method: "POST",
    headers: { apikey: backendAnonKey(),
      Authorization: "Bearer " + backendAnonKey(),
      "Content-Type": blob.type || "image/jpeg",
      "x-upsert": "true" },
    body: blob });
  if (!r.ok) throw new Error("Profile picture upload failed (" + r.status + "). Check the profile-pictures bucket + policies (BACKEND-SETUP.md).");
  return backendUrl().replace(/\/$/, "")
    + "/storage/v1/object/public/profile-pictures/" + path
    + "?v=" + Date.now();
}

// ---------- v48 audit · v47 owner Admin Dashboard (RLS protected) ----------
// v56: Admin visibility is owner-wallet-only in the UI; live data uses
// anon policies from supabase-migration-v56-connect-only.sql for the
// hackathon MVP. Honest limit: anon API access is not owner-proof —
// restore signed admin auth after the hackathon.
export const ADMIN_TABLES=["profiles","workspaces","workspace_members","invites","tasks","escrows","deliverables","appeals","appeal_messages","chat_messages","transactions","notifications","admin_audit_log","platform_settings","platform_fees","faucet_claims"];
export async function adminCheck(){
  try{const rows=await rest("admin_users?select=wallet_address,role&limit=5");return{isAdmin:Array.isArray(rows)&&rows.length>0,rows:rows||[]}}
  catch(e){return{isAdmin:false,error:e.message}}
}
export async function adminFetchAll(){
  const out={};const errors={};
  await Promise.all(ADMIN_TABLES.map(async t=>{
    try{out[t]=await rest(t+"?select=*&order=created_at.desc&limit=500")}catch(e){
      try{out[t]=await rest(t+"?select=*&limit=500")}catch(e2){out[t]=[];errors[t]=e2.message}
    }}));
  return{tables:out,errors};
}
export const adminUpdateRow=(table,id,fields)=>rest(table+"?id=eq."+encodeURIComponent(id),{method:"PATCH",prefer:"return=representation",body:fields});
export const adminUpdateByWallet=(table,wallet,fields)=>rest(table+"?wallet_address=eq."+encodeURIComponent(wallet),{method:"PATCH",prefer:"return=representation",body:fields});
export const adminAudit=(actorWallet,action,targetType,targetId,detail={})=>
  rest("admin_audit_log",{method:"POST",prefer:"return=representation",body:{actor_wallet:actorWallet,action,target_type:targetType,target_id:String(targetId||""),detail}});
export const adminSaveSetting=(key,value,actorWallet)=>
  upsertRow("platform_settings",["key"],{key,value,updated_by:actorWallet,updated_at:new Date().toISOString()});

export const fetchPlatformSettings=()=>rest("platform_settings?select=*").catch(()=>[]);
export const recordPlatformFee=f=>rest("platform_fees",{method:"POST",prefer:"return=representation",body:f});

// ---------- v58 OrbitEscrow faucet (Edge Function orbit-faucet) ----------
// Treasury signer secret lives ONLY in Edge Function env. Browser only
// asks: status (configured? treasury balance? limits) and claim.
// Any non-OK answer is surfaced honestly — never fake claim success.
async function faucetCall(payload){
  if(!backendConfigured())throw new Error("Backend not configured.");
  const r=await fetch(backendUrl().replace(/\/$/,"")+"/functions/v1/orbit-faucet",{
    method:"POST",
    headers:{apikey:backendAnonKey(),Authorization:"Bearer "+backendAnonKey(),"Content-Type":"application/json"},
    body:JSON.stringify(payload)});
  const text=await r.text();let data=null;try{data=text?JSON.parse(text):null}catch(e){}
  if(!r.ok)throw new Error((data&&(data.error||data.message))||("Faucet service "+r.status));
  return data;
}
export const faucetStatus=wallet=>faucetCall({action:"status",wallet:wallet||null});
export const faucetClaim=(wallet,amount,deviceId)=>faucetCall({action:"claim",wallet,amount,device_id:deviceId||null});
