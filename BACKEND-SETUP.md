# OrbitEscrow Backend Setup (Supabase) — v35, step by step

Chinonso approved the backend build on 30 Dec 2026, mainly so workspace
**chat** works across devices. The code is complete in this repo. What
remains is connecting **your** Supabase project (steps below, ~15 minutes).
Until then the site runs in honest **Local Mode** (browser records,
labelled in-app, no fake realtime).

Backend gives: wallet-signature identity + @username profiles, workspace /
member / task / deliverable / chat sync across devices, **realtime
workspace chat**, notifications, transactions record, and a private
storage bucket for deliverable files.

## Step 1 — Create the Supabase project
1. Go to https://supabase.com, sign in, **New project**.
2. Name: `orbitescrow`. Set a strong database password and save it in
   your password manager — never in chat or code.
3. Region: closest to your users. Wait for provisioning to finish.

## Step 2 — Run the schema (one paste)
1. Left sidebar → **SQL Editor** → **New query**.
2. Open `supabase-schema.sql` in this repo, copy **everything**, paste, **Run**.
3. Expect "Success. No rows returned." This one paste creates:
   profiles, login_nonces, workspaces (with signed-budget fields),
   workspace_members, tasks, escrows, invites, appeals, appeal_messages,
   settlement_proposals, deliverables (typed: figma/drive/github/preview/
   document/image/final-file/other), ratings, notifications, activity,
   **chat_messages, chat_reads, transactions**, Row Level Security
   (members-only) on every table, realtime publication for chat /
   deliverables / notifications / appeal messages / tasks, and the
   private **`deliverables` storage bucket** with member-only policies.
4. Safe to re-run if you need to update later.

## Step 3 — Enable realtime (verify)
The schema already adds the tables to the `supabase_realtime`
publication. To verify: **Database → Replication → supabase_realtime**
should list `chat_messages`, `deliverables`, `notifications`,
`appeal_messages`, `tasks`. If a table is missing, toggle it on there.

## Step 4 — Storage bucket (verify)
**Storage** should show a **private** bucket named `deliverables`
(created by the schema). Files use path
`<workspace_id>/<task_id>/<filename>`; only workspace members can
read/write (RLS policies on `storage.objects`). Downloads use signed
URLs. Do **not** make the bucket public.

## Step 5 — Deploy the wallet-login Edge Function
Wallet signature login must be verified server-side.
1. **Edge Functions → Deploy a new function**, name it exactly
   `verify-wallet`.
2. Paste all of `supabase-functions-verify-wallet.ts`, deploy.
3. No secrets to set: Supabase injects `SUPABASE_URL`,
   `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` automatically.
   The service-role key lives **only** there — never in the frontend.
4. Flow: site requests a nonce, Albedo signs the login message, the
   function verifies the Stellar ed25519 signature (base64 or hex,
   SEP-53 or raw), creates/links the auth user + profile, and returns
   a session token.

## Step 6 — Paste URL + anon key into the frontend
1. **Project Settings → API**: copy **Project URL** and **anon public** key.
2. In this repo, edit `config.js`:
   ```js
   export const SUPABASE_URL = "https://YOURPROJECT.supabase.co";
   export const SUPABASE_ANON_KEY = "eyJ...anon public key...";
   ```
3. Commit + push (Muse can do this deploy for you). The dashboard pill
   flips from **Local Mode** to **Backend Mode**.
4. **Never** paste the `service_role` key into `config.js` or anywhere
   public — it bypasses all security. The anon key is safe to publish
   because RLS decides what each signed-in wallet can access.

## Step 7 — Test with two wallets (chat proof)
1. Wallet A (you): open site, Connect Wallet (Albedo, testnet),
   Dashboard → Profile → **Sign in with wallet signature**, approve.
2. Create a workspace (sign budget), add Wallet B as a member,
   **Sync workspaces to backend** (Profile screen).
3. Wallet B (second browser/phone): Connect Wallet, sign in with
   wallet signature, **Pull workspaces from backend**.
4. Both open **Dashboard → Chat** for the space. Send a message from A —
   it should appear on B in realtime, and vice versa.
5. Freelancer submits a deliverable (any type) on a task — a system
   message appears in chat; payer requests revision / accepts — system
   messages appear too.

## Security model
- **Anon key is public, RLS is the lock.** Every table has RLS;
  workspace data, chat, deliverables and files are **members-only**.
- **Signed wallet ownership:** sessions are issued only after the Edge
  Function verifies a Stellar signature over a single-use 5-minute nonce.
  `my_wallet()` maps the session to the profile wallet; policies check
  membership against it. Chat inserts must come from your own wallet
  (or be system messages from a member session).
- **Service role never in frontend.** Only the Edge Function uses it.
- Invites are addressed to one wallet; RLS lets only creator/members
  and that invitee wallet read/respond. Before mainnet: audit RLS,
  add rate limiting, rotate keys if service role was ever shared.

## What is live vs. what needs your project
- **Live now (Local Mode, no keys):** everything in v37 — typed
  deliverables, workspace chat (browser-local), optional tasks, signed
  budget, Albedo escrow, faucet, demo.
- **Needs your Supabase project (steps above):** cross-device sync,
  realtime chat, wallet-address invite notifications across phones,
  backend notifications, deliverable file storage, global proof lookup.
- **Roadmap:** Soroban 2-of-3 arbitration escrow, USDC settlement, mainnet.

## Identity model (simple, no extra burden)
Your **connected wallet address is your identity**. Albedo asks for your
Albedo password inside Albedo when connecting/signing — that proves
ownership and is enough. OrbitEscrow adds **no extra password, no KYC,
no separate identity verification form**, and never sees your Albedo
password or keys. The backend records the wallet address as member
identity. The one backend sign-in signature (Step 5 flow) exists only
so the backend session is tied to that address; it is approved in
Albedo like any signing, with no OrbitEscrow password field.

## Wallet profiles
On wallet connect the site loads the backend profile for that Stellar address; after Backend sign-in (Albedo signature) it creates one if missing, keyed unique by wallet address, and updates last-seen. Display name/avatar/bio/role edited in Profile save to backend; members, chat and deliverables show profile name + short address + avatar/initials.

## v37 invites
No invite links/tokens. `invites.invitee_wallet` is the address the
freelancer registered with; status pending/accepted/declined/
cancelled; a `notifications` row tells that wallet "<creator> wants
to add you to <space>. Agree or Cancel?" Re-running the schema adds
the v37 columns/indexes/realtime safely.

## v39 profile pictures bucket

The one-paste `supabase-schema.sql` now also creates public Storage bucket `profile-pictures` (2 MB, jpeg/png/webp) with owner-only insert/update/delete policies (folder = wallet address linked to the signed-in profile) and public read so avatars display in Members, Chat and invites. Verify in Supabase → Storage that `profile-pictures` exists after running SQL. Users just tap **Upload profile picture**.
