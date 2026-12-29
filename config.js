// OrbitEscrow backend config — fill these two values after creating your
// Supabase project (see BACKEND-SETUP.md). Both are safe to publish:
// the anon key is protected by Row Level Security in supabase-schema.sql.
// NEVER put the service_role key here.
// Leave empty = Local Mode (browser-only records, labelled in the UI).
export const SUPABASE_URL = "";       // e.g. "https://abcd1234.supabase.co"
export const SUPABASE_ANON_KEY = "";  // Project Settings → API → anon public

// WalletConnect (Varial/LOBSTR/Hana MOBILE app connection). Mobile wallets
// have no in-page signer: dApps connect over WalletConnect v2
// (stellar:testnet, stellar_signXDR). Project ID from cloud.reown.com —
// public identifier, safe to publish (not a secret). Configured in v21.
export const WALLETCONNECT_PROJECT_ID = "3ec5ec74d2a7c5287d380527d18f2087";
