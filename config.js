// OrbitEscrow backend config — v58 Wallet/faucet/fees · v52 faucet visibility · v51 profile cleanup · v50 USDC/XLM · v48 audit · v47 owner Admin Dashboard. v44 LIVE Supabase backend defaults for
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

// v52 faucet visibility · v51 profile cleanup · v50 USDC/XLM · v48 audit · v47 owner Admin Dashboard. This list only controls who SEES the Admin
// nav/screen in the browser — it is NOT the security boundary. Real
// protection is backend RLS: public.admin_users + public.is_admin()
// (supabase-migration-v47-admin.sql). Never put service_role here.
export const OWNER_WALLETS = ["GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE"];
export const ADMIN_CLAIM_HINT = "Admin shows only for the owner wallet. v56 connect-wallet-only MVP; signed admin auth returns after the hackathon.";

export const PLATFORM_FEE_WALLET = "GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE";

// v50 assets — only USDC and XLM. Creator locks whichever they hold.
// USDC mainnet issuer verified 2026-12-30: Circle
// https://developers.circle.com/stablecoins/usdc-contract-addresses
// Testnet USDC issuer + Circle faucet: Stellar docs x402 quickstart,
// faucet https://faucet.circle.com (Stellar Testnet).
export const ASSETS=[
 {code:"USDC",label:"USDC — Circle dollar",stable:true,mainnetIssuer:"GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",testnetIssuer:"GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",sac:"CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75"},
 {code:"XLM",label:"XLM — Stellar network asset",stable:false,mainnetIssuer:null,testnetIssuer:null}];
export const DEFAULT_ASSET="USDC";
export const USDC_TESTNET_ISSUER="GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const CIRCLE_FAUCET_URL="https://faucet.circle.com";

// v58 network architecture: one config switch drives Horizon, passphrase,
// USDC issuer, explorer and faucet visibility. Mainnet SEND stays locked
// until testnet proof + owner approval (MAINNET_SEND_ENABLED=false).
export const NETWORK_CONFIGS={
 testnet:{id:"testnet",name:"Stellar Testnet",short:"Testnet",horizon:"https://horizon-testnet.stellar.org",passphrase:"Test SDF Network ; September 2015",explorer:"https://stellar.expert/explorer/testnet",usdcIssuer:"GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",faucetsEnabled:true,sendEnabled:true,warning:"Testnet funds have no real value."},
 mainnet:{id:"mainnet",name:"Stellar Mainnet",short:"Mainnet",horizon:"https://horizon.stellar.org",passphrase:"Public Global Stellar Network ; September 2015",explorer:"https://stellar.expert/explorer/public",usdcIssuer:"GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",faucetsEnabled:false,sendEnabled:false,warning:"Mainnet moves real funds. Verify recipient, asset issuer and network before signing."}};
export const DEFAULT_NETWORK="testnet";
export const MAINNET_SEND_ENABLED=false;
// v58 OrbitEscrow faucet: distributes testnet USDC from a funded treasury
// wallet. It cannot mint Circle USDC. Treasury secret lives ONLY in the
// Supabase Edge Function env (FAUCET_TREASURY_SECRET) — never here.
export const FAUCET_CONFIG={claimAmounts:[1,2,3,4,5],defaultAmount:5,cooldownHours:24,dailyCapUsdc:100,edgeFunction:"orbit-faucet",asset:"USDC"};
