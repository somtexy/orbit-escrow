// OrbitEscrow v39 backend client (Supabase REST/Auth, no SDK dependency).
// Local Mode when config.js is empty: everything keeps working in-browser
// and the UI labels it. Backend Mode when SUPABASE_URL + ANON_KEY are set:
// profiles/invites/workspaces/appeals/notifications sync via PostgREST,
// protected by the RLS policies in supabase-schema.sql.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=41";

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
  const base = SUPABASE_URL.replace(/^https:/, "wss:").replace(/\/$/, "");
  const url = base + "/realtime/v1/websocket?apikey=" + encodeURIComponent(SUPABASE_ANON_KEY)
    + "&vsn=1.0.0";
  let sock, heartbeat, closed = false, ref = 0;
  const topic = "realtime:public:chat_messages:workspace_id=eq." + workspaceBackendId;
  try { sock = new WebSocket(url); } catch (e) { return () => {}; }
  sock.onopen = () => {
    sock.send(JSON.stringify({ topic, event: "phx_join", ref: String(++ref), payload: {
      config: { broadcast: { self: false }, presence: { key: "" },
        postgres_changes: [{ event: "INSERT", schema: "public", table: "chat_messages",
          filter: "workspace_id=eq." + workspaceBackendId }] },
      access_token: accessToken || SUPABASE_ANON_KEY } }));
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
  const r = await fetch(SUPABASE_URL.replace(/\/$/, "")
    + "/storage/v1/object/deliverables/" + path.split("/").map(encodeURIComponent).join("/"), {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY,
      Authorization: "Bearer " + (accessToken || SUPABASE_ANON_KEY),
      "Content-Type": file.type || "application/octet-stream" },
    body: file });
  if (!r.ok) throw new Error("Upload failed (" + r.status + "). Check the deliverables bucket + policies (BACKEND-SETUP.md).");
  return path;
}
export async function signedDeliverableUrl(storagePath, expiresIn = 3600) {
  const r = await fetch(SUPABASE_URL.replace(/\/$/, "")
    + "/storage/v1/object/sign/deliverables/"
    + storagePath.split("/").map(encodeURIComponent).join("/"), {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY,
      Authorization: "Bearer " + (accessToken || SUPABASE_ANON_KEY),
      "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.signedURL) throw new Error(j.message || "Could not sign download URL.");
  return SUPABASE_URL.replace(/\/$/, "") + "/storage/v1" + j.signedURL;
}

// ---------- v35 wallet profiles (one per Stellar address) ----------
export async function ensureWalletProfile(walletAddress, displayName) {
  const existing = await findProfileByWallet(walletAddress);
  if (existing) {
    if (hasSession()) {
      try { await rest("profiles?wallet_address=eq." + encodeURIComponent(walletAddress),
        { method: "PATCH", body: { last_seen_at: new Date().toISOString() } }); } catch (e) {}
    }
    return { profile: existing, created: false };
  }
  if (!hasSession()) return { profile: null, created: false, needsSignIn: true };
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
  if (!hasSession()) throw new Error("Backend sign-in required before picture upload.");
  if (!blob) throw new Error("Choose a profile picture to upload first.");
  const path = encodeURIComponent(walletAddress) + "/avatar.jpg";
  const r = await fetch(SUPABASE_URL.replace(/\/$/, "")
    + "/storage/v1/object/profile-pictures/" + path, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY,
      Authorization: "Bearer " + accessToken,
      "Content-Type": blob.type || "image/jpeg",
      "x-upsert": "true" },
    body: blob });
  if (!r.ok) throw new Error("Profile picture upload failed (" + r.status + "). Check the profile-pictures bucket + policies (BACKEND-SETUP.md).");
  return SUPABASE_URL.replace(/\/$/, "")
    + "/storage/v1/object/public/profile-pictures/" + path
    + "?v=" + Date.now();
}
