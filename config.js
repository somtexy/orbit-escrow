// OrbitEscrow backend config — v49 stablecoin-first · v48 audit · v47 owner Admin Dashboard. v44 LIVE Supabase backend defaults for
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

// v49 stablecoin-first · v48 audit · v47 owner Admin Dashboard. This list only controls who SEES the Admin
// nav/screen in the browser — it is NOT the security boundary. Real
// protection is backend RLS: public.admin_users + public.is_admin()
// (supabase-migration-v47-admin.sql). Never put service_role here.
export const OWNER_WALLETS = ["GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE"];
export const ADMIN_CLAIM_HINT = "Owner wallet must Backend sign-in (Albedo signature) and be listed in public.admin_users.";

export const PLATFORM_FEE_WALLET = "GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE";

// v49 stablecoin-first assets. Order is product order: USDT0, USDC, XLM last.
// Mainnet issuers verified 2026-12-30: USDT0 Stellar docs
// https://developers.stellar.org/docs/tokens/usdt0-layerzero
// USDC Circle https://developers.circle.com/stablecoins/usdc-contract-addresses
// Testnet USDC issuer + Circle faucet: Stellar docs x402 quickstart.
// USDT0 is mainnet-only (no official testnet issuer) — testnet signing blocked, never faked.
export const ASSETS=[
 {code:"USDT0",label:"USDT0 — Tether USDT on Stellar",stable:true,mainnetIssuer:"GATISXX6BZ6NC7IKQBY37CJD4SOZL3CYZJWXEDG6JVIY4WBS6KXJHN6Q",testnetIssuer:null,sac:"CBSJZEIO5C7KC2SF3MKSNXXJSW5G3VTNBX4ATMKUI3B2MR4JKM4R26YF"},
 {code:"USDC",label:"USDC — Circle dollar",stable:true,mainnetIssuer:"GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",testnetIssuer:"GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",sac:"CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75"},
 {code:"XLM",label:"XLM — Stellar network asset",stable:false,mainnetIssuer:null,testnetIssuer:null}];
export const DEFAULT_ASSET="USDT0";
