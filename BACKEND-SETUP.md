# OrbitEscrow Backend Setup (Supabase) — ~15 minutes

The site works **without** a backend (Local Mode, labelled in the dashboard).
Adding Supabase turns on: @username profiles, invite by username/email,
workspace sync across devices, live CS appeal chat, notifications,
reputation, and global public proof pages.

## Step 1 — Create the Supabase project
1. Go to https://supabase.com → Sign in → **New project**.
2. Name: `orbitescrow`. Choose a strong database password (save it in your
   password manager — never in chat or code). Region: closest to your users.
3. Wait for the project to finish provisioning.

## Step 2 — Run the schema
1. Left sidebar → **SQL Editor** → **New query**.
2. Open `supabase-schema.sql` from this repo, copy everything, paste, **Run**.
3. You should see "Success. No rows returned." Tables created: profiles,
   workspaces, workspace_members, tasks, escrows, invites, appeals,
   appeal_messages, settlement_proposals, deliverables, ratings,
   notifications, activity, login_nonces — all with Row Level Security on.

## Step 3 — Paste your keys into the frontend
1. Supabase → **Project Settings → API**.
2. Copy **Project URL** and the **anon public** key.
3. In this repo open `config.js` and fill:
   ```js
   export const SUPABASE_URL = "https://YOURPROJECT.supabase.co";
   export const SUPABASE_ANON_KEY = "eyJ...anon key...";
   ```
4. Commit + push. GitHub Pages redeploys; the dashboard pill flips from
   **Local Mode** to **Backend Mode**.
5. ⚠️ **Never** paste the `service_role` key into config.js or anywhere
   public. It bypasses all security. It only lives in Edge Function secrets.

## Step 4 — Deploy the wallet-login Edge Function
Wallet signature login must be verified server-side (a browser can't be
trusted to verify its own signature). The function code is in
`supabase-functions-verify-wallet.ts` in this repo.

1. Supabase → **Edge Functions** → **Deploy a new function** → name it
   exactly `verify-wallet`.
2. Paste the contents of `supabase-functions-verify-wallet.ts`, deploy.
3. It uses the built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   secrets Supabase injects automatically — nothing to configure.
4. Flow: site requests a nonce → wallet signs
   `OrbitEscrow login / Wallet: G… / Nonce: …` → function verifies the
   Stellar ed25519 signature, creates/links the auth user + profile,
   returns a session token the site stores for REST calls.

## Step 5 — Test it end to end
1. Open the site → Launch App → Connect Wallet (Varial/Freighter, Testnet).
2. Dashboard → **Profile, invites & backend** → claim your @username.
3. Tap **Sign in with wallet signature** → approve in wallet.
4. **Sync workspaces to backend**, then open the site on another
   browser/phone, connect, sign in, **Pull workspaces from backend**.
5. Invite a freelancer by `@username` — they get an invite link
   (`#invite/<token>`, expires in 7 days).

## What is live vs. what needs your keys
- **Live now (no keys):** everything from v13 + templates, deliverable
  links, ratings, deadline reminders, notifications panel, public proof
  links, invite by wallet address/link, local @username.
- **Needs your Supabase keys (steps above):** global @username directory,
  invite by username/email, cross-device sync, server CS chat,
  backend notifications, global proof lookup.
- **Roadmap:** Soroban arbitration escrow (CS co-signer, 2-of-3),
  USDC settlement, mainnet, email sending for email invites
  (Supabase Auth email templates / Resend).

## Security notes
- RLS is on for every table; anon can only read profiles + escrow proof.
- Invite tokens are looked up server-side, never enumerable via REST.
- Login nonces expire in 5 minutes and are single-use.
- Before mainnet: audit RLS policies, add rate limiting, rotate keys if
  the service_role key was ever shared.
