// OrbitEscrow v76 backend client (2-of-3 escrow sync; v68 base) (Supabase REST/Auth, no SDK dependency).
// v44: Backend Mode by default — config.js?v=79 ships the live orbitescrow
// Supabase URL + anon public key for every phone. The in-app Backend
// Owner Admin System connection setup can override it in one browser. Normal users never see setup fields.
// NEVER save a service_role / secret key in the browser.
import { SUPABASE_URL as DEFAULT_SUPABASE_URL, SUPABASE_ANON_KEY as DEFAULT_SUPABASE_ANON_KEY } from "./config.js?v=79";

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


// ---------- v65 legacy-schema alias layer ----------
// Live tables predate the canonical schema and carry legacy alias
// columns, some NOT NULL (invites.from_wallet, Chinonso 2026-12-31).
// Payloads fill EVERY known alias non-null; if a given schema lacks an
// alias column, PostgREST names it and restWrite strips + retries, so
// the aliases that DO exist (e.g. from_wallet) are still filled.
export function plainDbError(raw, code) {
  const m = String(raw || "");
  if (/ON CONFLICT|unique or exclusion constraint|duplicate key|violates unique/i.test(m) || code === "42P10" || code === "23505")
    return "That record already exists or the space sync hit a conflict — nothing was duplicated.";
  if (/permission denied|row-level security/i.test(m) || code === "42501")
    return "Sync permission was refused. Connect Wallet again, then retry.";
  if (/null value in column|violates not-null|foreign key constraint|invalid input syntax/i.test(m)
      || ["23502","23503","22P02"].includes(code))
    return "Space sync hit a record problem — nothing was duplicated.";
  if (/does not exist|Could not find|schema cache/i.test(m) || /^PGRST/.test(code || "") || code === "42703" || code === "42P01")
    return "Sync is temporarily unavailable. Please retry in a moment.";
  if (/Supabase \d/i.test(m)) return "Sync is temporarily unavailable. Please retry in a moment.";
  return m;
}
export const unknownColumnOf = e => {
  const m = String(e?.rawMessage || e?.message || "");
  const a = m.match(/Could not find the '([a-zA-Z0-9_]+)' column/i);
  if (a) return a[1];
  const b = m.match(/column (?:[a-zA-Z0-9_]+\.)?"?([a-zA-Z0-9_]+)"? (?:of relation "[^"]+" )?does not exist/i);
  return b ? b[1] : null;
};
const firstOf = (...vals) => vals.find(v => v !== null && v !== undefined && v !== "") ?? null;
const fillAliases = (out, cols, value) => { if (value !== null && value !== undefined)
  for (const c of cols) if (out[c] === null || out[c] === undefined) out[c] = value; return out; };

export function invitePayload(invite = {}) {
  const sender = firstOf(invite.invited_by, invite.from_wallet, invite.inviter_wallet,
    invite.sender_wallet, invite.creator_wallet, invite.created_by, invite.inviter);
  const recipient = firstOf(invite.invitee_wallet, invite.to_wallet, invite.invited_wallet,
    invite.freelancer_wallet, invite.recipient_wallet, invite.wallet, invite.invitee, invite.address);
  const wsId = firstOf(invite.workspace_id, invite.space_id, invite.group_id);
  const wsClient = firstOf(invite.workspace_client_id, invite.client_workspace_id, invite.workspace_client);
  const wsName = firstOf(invite.workspace_name, invite.space_name, invite.group_name);
  const senderName = firstOf(invite.invited_by_name, invite.from_name, invite.inviter_name,
    invite.sender_name, invite.creator_name) || "OrbitEscrow user";
  const recipientName = firstOf(invite.invitee_name, invite.to_name, invite.recipient_name,
    invite.freelancer_name) || "Freelancer";
  const out = { ...invite };
  fillAliases(out, ["invited_by","from_wallet","inviter_wallet","sender_wallet","creator_wallet","created_by","inviter"], sender);
  fillAliases(out, ["invitee_wallet","to_wallet","invited_wallet","freelancer_wallet","recipient_wallet","wallet","invitee","address"], recipient);
  fillAliases(out, ["workspace_id","space_id","group_id"], wsId);
  fillAliases(out, ["workspace_client_id","client_workspace_id"], wsClient || wsId);
  fillAliases(out, ["workspace_name","space_name","group_name"], wsName);
  fillAliases(out, ["invited_by_name","from_name","inviter_name","sender_name","creator_name"], senderName);
  fillAliases(out, ["invitee_name","to_name","recipient_name","freelancer_name"], recipientName);
  if (!out.status) out.status = "pending";
  if (!out.role) out.role = "freelancer";
  if (!out.expires_at && !out.expiresAt)
    out.expires_at = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  return out;
}
export function workspacePayload(ws = {}, ownerWallet) {
  const owner = firstOf(ownerWallet, ws.owner_wallet, ws.owner, ws.owner_address,
    ws.creator_wallet, ws.created_by, ws.wallet, ws.from_wallet);
  const name = firstOf(ws.name, ws.title, ws.workspace_name, ws.space_name);
  const out = { client_id: ws.id || ws.client_id || null, name,
    description: ws.description || "", archived: !!ws.archived,
    close_proposal: ws.closeProposal ?? ws.close_proposal ?? null,
    cs_close_decision: ws.csCloseDecision ?? ws.cs_close_decision ?? null,
    updated_at: new Date().toISOString() };
  const asset = ["USDC","XLM"].includes(String(ws.asset||ws.asset_code||"").toUpperCase()) ? String(ws.asset||ws.asset_code).toUpperCase() : "XLM";
  out.asset_code = asset; out.asset = asset;
  out.asset_issuer = asset === "USDC" ? "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" : null;
  fillAliases(out, ["owner_wallet","owner","owner_address","creator_wallet","created_by","wallet","from_wallet"], owner);
  fillAliases(out, ["name","title","workspace_name","space_name"], name);
  return out;
}
export function memberPayload(m = {}, workspaceId, ownerWallet) {
  const wallet = firstOf(m.address, m.wallet_address, m.wallet, m.member_wallet,
    m.freelancer_wallet, m.to_wallet, m.invitee_wallet);
  const inviter = firstOf(m.invitedBy, m.invited_by, m.from_wallet, m.inviter_wallet,
    m.sender_wallet, ownerWallet, wallet);
  const name = firstOf(m.name, m.display_name, m.username) || "Member";
  const out = { workspace_id: workspaceId, role: m.role || "freelancer",
    status: m.status === "pending" ? "invited"
      : m.status === "declined" || m.status === "cancelled" ? "removed"
      : m.status || "active" };
  fillAliases(out, ["workspace_id","space_id","group_id"], workspaceId);
  fillAliases(out, ["wallet_address","wallet","member_wallet","freelancer_wallet","to_wallet","invitee_wallet","address"], wallet);
  fillAliases(out, ["invited_by","from_wallet","inviter_wallet","sender_wallet","creator_wallet","created_by"], inviter);
  fillAliases(out, ["display_name","name","username"], name);
  return out;
}
export function notificationPayload(n = {}) {
  const recipient = firstOf(n.wallet_address, n.to_wallet, n.recipient_wallet,
    n.wallet, n.address, n.user_wallet);
  const sender = firstOf(n.sender_wallet, n.from_wallet, n.sender, n.created_by, recipient);
  const out = { ...n, kind: n.kind || n.type || "workspace-invite",
    title: n.title || "Workspace invite", body: n.body || n.message || "" };
  fillAliases(out, ["wallet_address","to_wallet","recipient_wallet","wallet","address","user_wallet"], recipient);
  fillAliases(out, ["sender_wallet","from_wallet","sender","created_by"], sender);
  fillAliases(out, ["kind","type","category"], out.kind);
  fillAliases(out, ["body","message","detail"], out.body);
  return out;
}
export function profilePayload(walletAddress, displayName, username) {
  const wallet = firstOf(walletAddress);
  const name = firstOf(displayName) || "OrbitEscrow user";
  const user = firstOf(username) || (wallet ? "wallet_" + wallet.slice(1, 9).toLowerCase() : null);
  const out = { role: "both", last_seen_at: new Date().toISOString(),
    updated_at: new Date().toISOString() };
  fillAliases(out, ["wallet_address","wallet","address","user_wallet"], wallet);
  fillAliases(out, ["display_name","name"], name);
  fillAliases(out, ["username","handle"], user);
  return out;
}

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
  if (!r.ok) {
    const raw = (data && (data.message || data.hint)) || ("Supabase " + r.status);
    // v65: plain user errors at the source — raw DB wording is kept only
    // on err.rawMessage/err.details for internal retry logic, never shown.
    const err = new Error(plainDbError(raw, data && data.code));
    err.code = data && data.code; err.status = r.status;
    err.rawMessage = raw; err.details = data && data.details; err.hint = data && data.hint;
    throw err; }
  return data;
}



// Write with legacy-alias tolerance: strip columns this schema does not
// have (named by PostgREST) and retry, keeping every alias that exists.
async function restWrite(path, opts = {}) {
  let body = opts.body ? { ...opts.body } : opts.body;
  for (let i = 0; i < 48; i++) {
    try { return await rest(path, { ...opts, body }); }
    catch (e) {
      const col = unknownColumnOf(e);
      if (!col || !body || !(col in body)) throw e;
      body = { ...body }; delete body[col];
    }
  }
  return rest(path, { ...opts, body });
}

// ---------- v63 robust upsert (invite ON CONFLICT fix) ----------
// Live DB has PARTIAL unique indexes (WHERE client_id IS NOT NULL);
// Postgres ON CONFLICT (client_id) cannot match a partial index, so
// PostgREST upserts failed: "no unique or exclusion constraint
// matching the ON CONFLICT specification" (Chinonso 2026-12-31).
// Fix: try upsert, on that error (42P10) or duplicate (23505) fall
// back to select -> patch existing / plain insert. Retry-safe.
export const isOnConflictError = e =>
  !!e && (e.code === "42P10" || /no unique or exclusion constraint matching the ON CONFLICT/i.test(e.rawMessage || e.message || ""));
export const isDuplicateError = e =>
  !!e && (e.code === "23505" || /duplicate key value violates unique constraint/i.test(e.rawMessage || e.message || ""));
export const isNotNullIdError = e =>
  !!e && (e.code === "23502" || /null value in column "id" of relation/i.test(e.rawMessage || e.message || ""));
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
    const rows = await restWrite(table + "?on_conflict=" + cols.join(","),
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
    const rows = await restWrite(patchQ, { method: "PATCH",
      prefer: returnRep ? "return=representation" : undefined, body: patchBody })
      .catch(() => null);
    return returnRep ? ((rows && rows[0]) || existing) : rows;
  }
  const insert = async payload => restWrite(table, { method: "POST",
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
export async function findProfileByWallet(wallet) {
  for (const col of ["wallet_address", "wallet", "address", "user_wallet"]) {
    try {
      const rows = await rest("profiles?select=*&" + col + "=eq."
        + encodeURIComponent(wallet) + "&limit=1");
      if (rows && rows[0]) return rows[0];
      if (col === "wallet_address") return null; // canonical exists, no row
    } catch (e) { if (!unknownColumnOf(e)) throw e; }
  }
  return null;
}
export async function claimUsername(username, walletAddress, displayName) {
  const body = profilePayload(walletAddress, displayName, username.toLowerCase());
  try {
    const rows = await restWrite("profiles", { method: "POST", prefer: "return=representation", body });
    return rows && rows[0];
  } catch (e) {
    if (!isNotNullIdError(e)) throw e;
    const rows = await restWrite("profiles", { method: "POST", prefer: "return=representation",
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
  const fields = workspacePayload(ws, ownerWallet);
  const existing = await findWorkspaceBackend(ws, ownerWallet).catch(() => null);
  if (existing?.id) {
    const rows = await restWrite("workspaces?id=eq." + encodeURIComponent(existing.id),
      { method: "PATCH", prefer: "return=representation", body: fields }).catch(() => null);
    return (rows && rows[0]) || existing;
  }
  try {
    const rows = await restWrite("workspaces", { method: "POST",
      prefer: "return=representation", body: { ...fields, id: newRowId() } });
    if (rows && rows[0]?.id) return rows[0];
  } catch (e) {
    if (isDuplicateError(e)) {
      const raced = await findWorkspaceBackend(ws, ownerWallet).catch(() => null);
      if (raced?.id) return raced;
    }
    // id column may be another generated type: retry letting DB default.
    if (!isNotNullIdError(e)) {
      const rows = await restWrite("workspaces", { method: "POST",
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
  const payload = invitePayload(invite);
  // Duplicate pending invite (retry / double tap): return existing.
  if (payload.workspace_id && payload.invitee_wallet && payload.status === "pending") {
    for (const col of ["invitee_wallet", "to_wallet", "invited_wallet", "freelancer_wallet"]) {
      try {
        const rows = await rest("invites?select=*&workspace_id=eq."
          + encodeURIComponent(payload.workspace_id)
          + "&" + col + "=eq." + encodeURIComponent(payload.invitee_wallet)
          + "&status=eq.pending&order=created_at.desc&limit=1");
        if (rows && rows[0]) return rows[0];
        break; // canonical query worked, no duplicate
      } catch (e) { if (!unknownColumnOf(e)) break; }
    }
  }
  return upsertRow("invites", ["client_id"],
    { ...payload, client_id: payload.client_id || newRowId() });
}
export async function myInvites(wallet) {
  let lastErr = null;
  for (const col of ["invitee_wallet", "to_wallet", "invited_wallet", "freelancer_wallet", "wallet"]) {
    try {
      const rows = await rest("invites?select=*&" + col + "=eq."
        + encodeURIComponent(wallet) + "&status=eq.pending&order=created_at.desc");
      return (rows || []).map(r => ({ ...r,
        invitee_wallet: r.invitee_wallet || r.to_wallet || r.invited_wallet || wallet,
        invited_by: r.invited_by || r.from_wallet || r.inviter_wallet || r.sender_wallet || null,
        invited_by_name: r.invited_by_name || r.from_name || r.sender_name || null,
        invitee_name: r.invitee_name || r.to_name || r.recipient_name || null,
        workspace_name: r.workspace_name || r.space_name || null }));
    } catch (e) { lastErr = e; if (!unknownColumnOf(e)) throw e; }
  }
  throw lastErr || new Error("Sync is temporarily unavailable. Please retry in a moment.");
}
export async function respondInviteBackend({ clientId, backendId, workspaceBackendId, inviteeWallet, status }) {
  const patch = { status, responded_at: new Date().toISOString(),
    accepted_at: status === "accepted" ? new Date().toISOString() : null };
  let q = null;
  if (backendId) q = "invites?id=eq." + encodeURIComponent(backendId);
  else if (clientId) q = "invites?client_id=eq." + encodeURIComponent(clientId);
  else if (workspaceBackendId && inviteeWallet)
    q = "invites?workspace_id=eq." + encodeURIComponent(workspaceBackendId)
      + "&invitee_wallet=eq." + encodeURIComponent(inviteeWallet) + "&status=eq.pending";
  if (q) await restWrite(q, { method: "PATCH", body: patch });
  if (workspaceBackendId && inviteeWallet) {
    const memberStatus = status === "accepted" ? "active" : status === "pending" ? "invited" : "removed";
    for (const col of ["wallet_address", "wallet", "member_wallet", "to_wallet"]) {
      try { await restWrite("workspace_members?workspace_id=eq." + encodeURIComponent(workspaceBackendId)
        + "&" + col + "=eq." + encodeURIComponent(inviteeWallet),
        { method: "PATCH", body: { status: memberStatus } }); break; }
      catch (e) { if (!unknownColumnOf(e)) break; }
    }
  }
}
export async function postNotification(n) {
  const body = withoutNullId(notificationPayload(n));
  try {
    const rows = await restWrite("notifications", { method: "POST",
      prefer: "return=representation", body });
    return rows && rows[0];
  } catch (e) {
    if (!isNotNullIdError(e)) throw e;
    const rows = await restWrite("notifications", { method: "POST",
      prefer: "return=representation", body: { ...body, id: newRowId() } });
    return rows && rows[0];
  }
}
export async function myNotifications(wallet) {
  for (const col of ["wallet_address", "to_wallet", "recipient_wallet", "wallet"]) {
    try { return await rest("notifications?select=*&" + col + "=eq."
      + encodeURIComponent(wallet) + "&order=created_at.desc&limit=30"); }
    catch (e) { if (!unknownColumnOf(e)) throw e; }
  }
  return [];
}
export const markNotificationRead = id =>
  restWrite("notifications?id=eq." + encodeURIComponent(id),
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
  try { await restWrite("workspaces?id=eq." + wid, { method: "PATCH", body: {
    budget_xlm: ws.budget ? Number(ws.budget) : null,
    asset_code: ["USDC","XLM"].includes(String(ws.asset||"").toUpperCase()) ? String(ws.asset).toUpperCase() : "XLM",
    budget_balance_id: ws.budgetBalanceId || null,
    budget_tx: ws.budgetTx || null, budget_funded: !!ws.budgetBalanceId } }); } catch (e) {}
  for (const m of ws.members || []) {
    try { await upsertRow("workspace_members", ["workspace_id", "wallet_address"],
        memberPayload(m, wid, ownerWallet), { returnRep: false }); } catch (e) {}
  }
  const inviteFailures = [];
  for (const inv of ws.invites || []) {
    try { await createInvite({ client_id: inv.id, workspace_id: wid, workspace_client_id: ws.id || null, workspace_name: ws.name,
      invitee_wallet: inv.inviteeWallet, invitee_name: inv.inviteeName || null,
      invited_by: inv.invitedBy || ownerWallet, invited_by_name: inv.invitedByName || null,
      status: inv.status || "pending",
      responded_at: inv.respondedAt ? new Date(inv.respondedAt).toISOString() : null }); }
    catch (e) { inviteFailures.push({ inviteeWallet: inv.inviteeWallet, error: e }); }
  }
  const taskBackendIds = {}; const lockOwners = {}; for (const t of ws.tasks || []) { const k=t.escrowAccount||t.balanceId||t.lockTx; if(!k) continue; const score=(/usdc/i.test(t.title||"")?-4:0)+(/xlm|task\s*1/i.test(t.title||"")?4:0)+(String(t.asset||"XLM").toUpperCase()==="XLM"?2:-2); if(!lockOwners[k]||score>lockOwners[k].score) lockOwners[k]={id:t.id,score}; }
  for (const t of ws.tasks || []) {
    if (!t.freelancer || !t.payer) continue; const lockKey=t.escrowAccount||t.balanceId||t.lockTx; if(lockKey && lockOwners[lockKey] && lockOwners[lockKey].id!==t.id){ if(/usdc/i.test(t.title||"")) t.asset="USDC"; delete t.balanceId; delete t.escrowAccount; delete t.escrowSeq; delete t.reclaimTxXdr; delete t.releaseTxXdr; delete t.escrowCreateTx; delete t.cosign; delete t.lockTx; delete t.lockFee; delete t.releaseFee; delete t.totalFee; delete t.fee; delete t.feeRecipient; delete t.lockedAt; if(!t.closedAs) t.backendStatus="draft"; }
    // v76 never downgrade: a stale device must not wipe escrow/release/
    // co-sign state another device already synced. Adopt backend state
    // for any escrow field this copy lacks before pushing.
    try {
      const existing = (await rest("tasks?select=*&client_id=eq." + encodeURIComponent(t.id) + "&limit=1").catch(() => []))?.[0];
      if (existing) {
        if (!t.escrowAccount && existing.escrow_account) { t.escrowAccount = existing.escrow_account; t.escrowSeq = existing.escrow_seq != null ? String(existing.escrow_seq) : t.escrowSeq; t.escrowCreateTx = existing.escrow_create_tx || t.escrowCreateTx; t.escrowCs = existing.escrow_cs || t.escrowCs; t.reclaimTxXdr = existing.reclaim_tx_xdr || t.reclaimTxXdr; t.lockTx = t.lockTx || existing.lock_tx || undefined; }
        if (!t.balanceId && existing.balance_id && !t.escrowAccount) t.balanceId = existing.balance_id;
        if (!t.releaseTxXdr && existing.release_tx_xdr) t.releaseTxXdr = existing.release_tx_xdr;
        if (!t.cosign?.xdr && existing.cosign_tx_xdr) t.cosign = { xdr: existing.cosign_tx_xdr, kind: existing.cosign_kind || "split", signers: Array.isArray(existing.cosign_signers) ? existing.cosign_signers : [], ...(existing.cosign_meta && typeof existing.cosign_meta === "object" ? existing.cosign_meta : {}), status: "awaiting-cosign" };
        if (!t.closedAs && ["claimed","reclaimed","refunded","cancelled"].includes(existing.status)) { t.closedAs = existing.status; t.settleTx = t.settleTx || existing.settle_tx || undefined; }
        if (!t.payerConfirmedAt && existing.payer_confirmed_at) t.payerConfirmedAt = Date.parse(existing.payer_confirmed_at);
      }
    } catch (e) {}
    let taskRow;
    try { taskRow = await upsertRow("tasks", ["client_id"],
      { client_id: t.id, workspace_id: wid, title: t.title,
        description: t.description || "", terms: t.terms || "",
        payer_wallet: t.payer, freelancer_wallet: t.freelancer,
        freelancer_name: t.freelancerName || null,
        amount: Number(t.amount), amount_xlm: String(t.asset||ws.asset||"XLM").toUpperCase()==="XLM" ? Number(t.amount) : null,
        asset_code: ["USDC","XLM"].includes(String(t.asset||ws.asset||"").toUpperCase()) ? String(t.asset||ws.asset).toUpperCase() : "XLM",
        asset: ["USDC","XLM"].includes(String(t.asset||ws.asset||"").toUpperCase()) ? String(t.asset||ws.asset).toUpperCase() : "XLM",
        asset_issuer: String(t.asset||ws.asset||"").toUpperCase()==="USDC" ? "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" : null,
        deadline_unix: t.deadlineUnix,
        status: t.closedAs || (t.escrowAccount || t.balanceId || t.lockTx ? "locked" : "draft"),
        balance_id: t.balanceId || null, claimable_balance_id: t.balanceId || null,
        escrow_account: t.escrowAccount || null,
        escrow_seq: t.escrowSeq != null ? String(t.escrowSeq) : null,
        escrow_create_tx: t.escrowCreateTx || null,
        escrow_cs: t.escrowCs || null,
        reclaim_tx_xdr: t.reclaimTxXdr || null,
        release_tx_xdr: t.releaseTxXdr || null,
        release_tx_expires_at: t.releaseTxExpiresAt ? new Date(Number(t.releaseTxExpiresAt) * 1000).toISOString() : null,
        payer_confirmed_at: (t.payerConfirmedAt || t.completion?.payerConfirmedAt) ? new Date(t.payerConfirmedAt || t.completion.payerConfirmedAt).toISOString() : null,
        cosign_tx_xdr: t.cosign?.xdr || null,
        cosign_kind: t.cosign?.kind || null,
        cosign_signers: t.cosign?.signers || null,
        cosign_meta: t.cosign ? { freelancerShare: t.cosign.freelancerShare ?? null, payerShare: t.cosign.payerShare ?? null, releaseFee: t.cosign.releaseFee ?? null, closedAs: t.cosign.closedAs || null, label: t.cosign.label || null, expiresAt: t.cosign.expiresAt || null, createdAt: t.cosign.createdAt || null } : null,
        lock_tx: t.lockTx || null, settle_tx: t.settleTx || null,
        lock_fee: t.lockFee ?? null, release_fee: t.releaseFee ?? null,
        total_fee: t.totalFee ?? null, fee_recipient: t.feeRecipient || null,
        deliverable_status: t.deliverableStatus || null,
        delivered_at: t.completion?.deliveredAt ? new Date(t.completion.deliveredAt).toISOString() : null,
        is_example: !!t.templateDraft, template_name: t.templateName || null });
    } catch (e) { continue; } // one task row must not block invites
    const tid = taskRow && taskRow.id; if (!tid) continue;
    taskBackendIds[t.id] = tid; t.backendId = tid;
    if (t.balanceId || t.escrowAccount) { try { await upsertRow("escrows", ["client_id"],
      { client_id: t.id, workspace_id: wid, task_id: tid, balance_id: t.balanceId || null,
        claimable_balance_id: t.balanceId || null, escrow_account: t.escrowAccount || null,
        escrow_seq: t.escrowSeq != null ? String(t.escrowSeq) : null,
        escrow_create_tx: t.escrowCreateTx || null, escrow_cs: t.escrowCs || null,
        reclaim_tx_xdr: t.reclaimTxXdr || null, release_tx_xdr: t.releaseTxXdr || null,
        lock_tx: t.lockTx || null, tx_hash: t.lockTx || null,
        amount: Number(t.amount), amount_xlm: String(t.asset||ws.asset||"XLM").toUpperCase()==="XLM" ? Number(t.amount) : null,
        asset_code: String(t.asset||ws.asset||"XLM").toUpperCase(),
        payer_wallet: t.payer, freelancer_wallet: t.freelancer,
        status: t.closedAs || "locked", deadline_unix: t.deadlineUnix }); } catch (e) {} }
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
  return { workspaceBackendId: wid, taskBackendIds, inviteFailures };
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
    try { await restWrite("profiles?wallet_address=eq." + encodeURIComponent(walletAddress),
      { method: "PATCH", body: profilePayload(walletAddress, displayName, existing.username) }); } catch (e) {}
    return { profile: existing, created: false };
  }
  const username = "wallet_" + walletAddress.slice(1, 9).toLowerCase();
  const profile = await upsertRow("profiles", ["wallet_address"],
    profilePayload(walletAddress, displayName, username));
  return { profile, created: true };
}
export const updateWalletProfile = (walletAddress, fields) =>
  restWrite("profiles?wallet_address=eq." + encodeURIComponent(walletAddress),
    { method: "PATCH", prefer: "return=representation", body: {
      ...profilePayload(walletAddress, fields.displayName, fields.username),
      avatar_url: fields.avatarUrl, avatar: fields.avatarUrl,
      bio: fields.bio, role: fields.role || "both" } })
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
// v77 sync fix: Admin writes go through restWrite like every other
// write. Root cause of "Sync is temporarily unavailable" on Suspend:
// adminUpdateRow used raw rest(), so a legacy schema missing one
// column (e.g. profiles.status / workspaces.suspended) failed the
// whole PATCH and plainDbError masked it as temporarily unavailable.
// restWrite strips only the unknown column and retries.
export const adminUpdateRow=(table,id,fields)=>restWrite(table+"?id=eq."+encodeURIComponent(id),{method:"PATCH",prefer:"return=representation",body:fields});
export const adminUpdateByWallet=(table,wallet,fields)=>restWrite(table+"?wallet_address=eq."+encodeURIComponent(wallet),{method:"PATCH",prefer:"return=representation",body:fields});
export const adminAudit=(actorWallet,action,targetType,targetId,detail={})=>
  restWrite("admin_audit_log",{method:"POST",prefer:"return=representation",body:{actor_wallet:actorWallet,action,target_type:targetType,target_id:String(targetId||""),detail}});
const adminMissingTable=e=>e&&(e.code==="42P01"||e.code==="PGRST205"||/does not exist|Could not find the table|schema cache/i.test(e.rawMessage||e.message||""));
async function adminDeleteWhere(table,col,vals,warnings){
  const list=[...new Set((vals||[]).filter(v=>v!==null&&v!==undefined&&v!=="").map(String))];
  if(!list.length)return 0;
  const q=list.length===1?col+"=eq."+encodeURIComponent(list[0])
    :col+"=in.("+list.map(v=>'"'+v.replace(/"/g,"")+'"').join(",")+")";
  try{const rows=await restWrite(table+"?"+q,{method:"DELETE",prefer:"return=representation"});
    return Array.isArray(rows)?rows.length:0}
  catch(e){if(adminMissingTable(e)||unknownColumnOf(e)){warnings.push(table+": skipped ("+(e.rawMessage||e.message)+")");return 0}throw e}
}
async function adminIdsWhere(table,col,vals){
  const list=[...new Set((vals||[]).filter(Boolean).map(String))];if(!list.length)return[];
  const q=list.length===1?col+"=eq."+encodeURIComponent(list[0])
    :col+"=in.("+list.map(v=>'"'+v.replace(/"/g,"")+'"').join(",")+")";
  try{const rows=await rest(table+"?select=id&"+q);return(rows||[]).map(r=>r.id).filter(Boolean)}
  catch(e){return[]}
}
// v77 owner Admin delete: cascade child records, workspace last.
// Transactions, platform fees and the audit log are RETAINED as the
// financial/audit record. Caller must pass the locked-escrow guard
// first; this never touches on-chain funds.
export async function adminDeleteSpace(space,actorWallet,opts={}){
  const ids=[space?.id,space?.client_id,space?.clientId].filter(Boolean);
  if(!ids.length)throw new Error("Space id missing — refresh Admin data and retry.");
  const warnings=[];const deleted={};
  const audit=await adminAudit(actorWallet,"delete-space","workspaces",ids[0],
    {name:space.name||null,owner_wallet:space.owner_wallet||space.owner||null,ids,locked:opts.locked||[],network:"testnet",at:new Date().toISOString()})
    .catch(e=>{warnings.push("audit: "+(e.rawMessage||e.message));return null});
  const taskIds=await adminIdsWhere("tasks","workspace_id",ids);
  const appealIds=await adminIdsWhere("appeals","workspace_id",ids);
  const steps=[
    ["appeal_messages","appeal_id",appealIds],
    ["deliverables","task_id",taskIds],
    ["chat_messages","workspace_id",ids],["escrow_messages","workspace_id",ids],
    ["deliverables","workspace_id",ids],["appeals","workspace_id",ids],
    ["escrows","workspace_id",ids],["tasks","workspace_id",ids],
    ["tasks","workspace_client_id",ids],["invites","workspace_id",ids],
    ["invites","workspace_client_id",ids],["workspace_members","workspace_id",ids],
    ["notifications","workspace_id",ids]];
  for(const[table,col,vals]of steps){
    const n=await adminDeleteWhere(table,col,vals,warnings);
    deleted[table]=(deleted[table]||0)+n;
  }
  deleted.workspaces=await adminDeleteWhere("workspaces","id",[space.id||ids[0]],warnings);
  if(!deleted.workspaces&&space.client_id)
    deleted.workspaces=await adminDeleteWhere("workspaces","client_id",[space.client_id],warnings);
  if(!deleted.workspaces)throw new Error("Space row was not deleted — refresh Admin data and retry. Child records removed: "+JSON.stringify(deleted));
  return{deleted,warnings,auditLogged:!!audit};
}
export const adminArchiveSpace=(space,actorWallet)=>
  adminUpdateRow("workspaces",space.id,{archived:true,status:"archived",suspended:false,updated_at:new Date().toISOString()})
    .then(async rows=>{await adminAudit(actorWallet,"archive-space","workspaces",space.id,{name:space.name||null}).catch(()=>{});return rows});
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

// v68 realtime polling state: lightweight rows for known spaces only.
export async function pullRealtimeState(workspaceIds, wallet) {
  const ids=[...new Set((workspaceIds||[]).filter(Boolean))];
  const out={members:[],invites:[],tasks:[],chat:[],notifications:[]};
  if(ids.length){
    const q="workspace_id=in.("+ids.map(encodeURIComponent).join(",")+")";
    const jobs=[["members","workspace_members?select=*&"+q],["invites","invites?select=*&"+q],
      ["tasks","tasks?select=*&"+q]];
    await Promise.all(jobs.map(async([k,path])=>{try{out[k]=await rest(path)||[]}catch(e){out[k]=[]}}));
    // v79: chat per workspace (global limit=100 starved quieter spaces)
    const chats=await Promise.all(ids.map(id=>rest("chat_messages?select=*&workspace_id=eq."+encodeURIComponent(id)+"&order=created_at.desc&limit=100").catch(()=>[])));
    out.chat=chats.flat();
  }
  if(wallet) out.notifications=await myNotifications(wallet).catch(()=>[]);
  return out;
}

// ---------- v72 backend-only audit: preferences, address book, tickets, txs ----------
export const getUserPreferences = wallet =>
  rest("user_preferences?select=*&wallet_address=eq."+encodeURIComponent(wallet)).then(r=>Object.fromEntries((r||[]).map(x=>[x.key,x.value])));
export const setUserPreference = (wallet,key,value) =>
  upsertRow("user_preferences",["wallet_address","key"],{wallet_address:wallet,key,value,updated_at:new Date().toISOString()});
export const pullAddressBook = wallet =>
  rest("address_book?select=*&owner_wallet=eq."+encodeURIComponent(wallet)+"&order=created_at.desc");
export const saveAddressBookEntry = (wallet,name,address) =>
  upsertRow("address_book",["owner_wallet","address"],{owner_wallet:wallet,name:name||null,address});
export const deleteAddressBookEntry = (wallet,address) =>
  restWrite("address_book?owner_wallet=eq."+encodeURIComponent(wallet)+"&address=eq."+encodeURIComponent(address),{method:"DELETE"});
export const postSupportTicket = t =>
  upsertRow("support_tickets",["client_id"],t);
export const pullSupportTickets = wallet =>
  rest("support_tickets?select=*&wallet_address=eq."+encodeURIComponent(wallet)+"&order=created_at.desc");
export const pullTransactions = wallet =>
  rest("transactions?select=*&or=(payer_wallet.eq."+encodeURIComponent(wallet)+",freelancer_wallet.eq."+encodeURIComponent(wallet)+")&order=created_at.desc&limit=100");
