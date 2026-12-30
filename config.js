// OrbitEscrow backend config — v48 audit · v47 owner Admin Dashboard. v44 LIVE Supabase backend defaults for
// every phone. Project: orbitescrow (ref jlygnqenyotewffpsgbq).
// The anon public key is safe to publish: Row Level Security in
// supabase-schema.sql / supabase-migration-v44.sql protects the data.
// NEVER put the service_role key here.
export const SUPABASE_URL = "https://jlygnqenyotewffpsgbq.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpseWducWVueW90ZXdmZnBzZ2JxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0OTA4MjYsImV4cCI6MjExNDA2NjgyNn0.J3ypj93qAe9eU4bQ4zmM7MoM2Bv2ZmQceiTJC70r4jk";

// WalletConnect (Varial/LOBSTR/Hana MOBILE app connection). Mobile wallets
// have no in-page signer: dApps connect over WalletConnect v2
// (stellar:testnet, stellar_signXDR). Project ID from cloud.reown.com —
// public identifier, safe to publish (not a secret). Configured in v21.
export const WALLETCONNECT_PROJECT_ID = "3ec5ec74d2a7c5287d380527d18f2087";

// v48 audit · v47 owner Admin Dashboard. This list only controls who SEES the Admin
// nav/screen in the browser — it is NOT the security boundary. Real
// protection is backend RLS: public.admin_users + public.is_admin()
// (supabase-migration-v47-admin.sql). Never put service_role here.
export const OWNER_WALLETS = ["GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE"];
export const ADMIN_CLAIM_HINT = "Owner wallet must Backend sign-in (Albedo signature) and be listed in public.admin_users.";

export const PLATFORM_FEE_WALLET = "GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE";
