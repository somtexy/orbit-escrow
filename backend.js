// OrbitEscrow v44 backend client (Supabase REST/Auth, no SDK dependency).
// v44: Backend Mode by default — config.js ships the live orbitescrow
// Supabase URL + anon public key for every phone. The in-app Backend
// Owner Admin System connection setup can override it in one browser. Normal users never see setup fields.
// NEVER save a service_role / secret key in the browser.
import { SUPABASE_URL as DEFAULT_SUPABASE_URL, SUPABASE_ANON_KEY as DEFAULT_SUPABASE_ANON_KEY } from "./config.js?v=56";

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
  if (!r.ok) throw new Error((data && (data.message || data.hint)) || ("Supabase " + r.status));
  return data;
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
  rest("workspaces?select=*,workspace_members(*),tasks(*,escrows(*),deliverables(*)),chat_messages(*)&order=created_at.desc");

// v37: wallet-address invites only — no invite links/tokens to send.
// Creator inserts invite for invitee_wallet; invitee sees it in
// Notifications (myInvites) and Agrees/Cancels (respondInviteBackend);
// creator is notified of accepted/declined via notifications table.
export const createInvite = invite =>
  rest("invites?on_conflict=client_id", { method: "POST",
    prefer: "resolution=merge-duplicates,return=representation", body: invite })
    .then(rows => rows && rows[0]);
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
export const postNotification = n =>
  rest("notifications", { method: "POST", prefer: "return=representation", body: n })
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

// ---------- v35: workspace chat, full record sync, realtime, storage ----------
export const postChatMessageBackend = m =>
  rest("chat_messages?on_conflict=client_id", { method: "POST",
    prefer: "resolution=merge-duplicates,return=representation", body: m })
    .then(rows => rows && rows[0]);
export const pullChatMessages = workspaceBackendId =>
  rest("chat_messages?select=*&workspace_id=eq." + encodeURIComponent(workspaceBackendId)
    + "&order=created_at.asc&limit=500");
export const markChatReadBackend = (workspaceBackendId, wallet) =>
  rest("chat_reads?on_conflict=workspace_id,wallet_address", { method: "POST",
    prefer: "resolution=merge-duplicates",
    body: { workspace_id: workspaceBackendId, wallet_address: wallet,
            last_read_at: new Date().toISOString() } });
export const postTransactionRecord = t =>
  rest("transactions?on_conflict=client_id", { method: "POST",
    prefer: "resolution=merge-duplicates,return=representation", body: t })
    .then(rows => rows && rows[0]);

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
    try { await rest("workspace_members?on_conflict=workspace_id,wallet_address",
      { method: "POST", prefer: "resolution=merge-duplicates",
        body: { workspace_id: wid, wallet_address: m.address,
                display_name: m.name || null, role: "freelancer",
                status: m.status === "pending" ? "invited" : m.status === "declined" || m.status === "cancelled" ? "removed" : "active",
                invited_by: m.invitedBy || null } }); } catch (e) {}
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
    const rows = await rest("tasks?on_conflict=client_id", { method: "POST",
      prefer: "resolution=merge-duplicates,return=representation",
      body: { client_id: t.id, workspace_id: wid, title: t.title,
        description: t.description || "", terms: t.terms || "",
        payer_wallet: t.payer, freelancer_wallet: t.freelancer,
        freelancer_name: t.freelancerName || null,
        amount_xlm: Number(t.amount), deadline_unix: t.deadlineUnix,
        status: t.closedAs || (t.balanceId ? "locked" : "draft"),
        deliverable_status: t.deliverableStatus || null,
        is_example: !!t.templateDraft, template_name: t.templateName || null } });
    const tid = rows && rows[0] && rows[0].id; if (!tid) continue;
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
  const rows = await rest("profiles?on_conflict=wallet_address", { method: "POST",
    prefer: "resolution=merge-duplicates,return=representation",
    body: { username, wallet_address: walletAddress,
            display_name: displayName || null, role: "both",
            last_seen_at: new Date().toISOString() } });
  return { profile: rows && rows[0], created: true };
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
  rest("platform_settings?on_conflict=key",{method:"POST",prefer:"resolution=merge-duplicates,return=representation",body:{key,value,updated_by:actorWallet,updated_at:new Date().toISOString()}});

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
