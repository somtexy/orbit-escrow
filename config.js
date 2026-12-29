// OrbitEscrow backend config — fill these two values after creating your
// Supabase project (see BACKEND-SETUP.md). Both are safe to publish:
// the anon key is protected by Row Level Security in supabase-schema.sql.
// NEVER put the service_role key here.
// Leave empty = Local Mode (browser-only records, labelled in the UI).
export const SUPABASE_URL = "";       // e.g. "https://abcd1234.supabase.co"
export const SUPABASE_ANON_KEY = "";  // Project Settings → API → anon public

// WalletConnect (Varial MOBILE app connection). Varial mobile has no in-page
// signer: dApps connect over WalletConnect v2. Create a free project at
// cloud.reown.com, paste its Project ID here (safe to publish), redeploy.
// Empty = Varial mobile shows a clear setup panel; Albedo/Demo still work.
export const WALLETCONNECT_PROJECT_ID = "";
