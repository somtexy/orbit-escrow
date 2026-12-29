// OrbitEscrow v24 — ONE wallet integration, branded picker, fresh logic, no patching.
//
// The whole wallet layer is this file: configure Stellar Wallets Kit once
// and expose connect / sign / restore / disconnect. The kit owns the wallet
// picker modal, detection, install labels, WalletConnect QR + mobile deep
// links, and session persistence.
//
// Why this works on a phone where the old hand-rolled paths did not:
//   * The kit is BUNDLED LOCALLY (wallet-kit.bundle.js, built from pinned
//     @creit.tech/stellar-wallets-kit@2.6.0 with only the modules below).
//     No CDN subpath guessing — the code tested here is the code the
//     phone runs.
//   * Lazy-loaded on first Connect tap, so the landing page stays light;
//     the button spins while it loads once, then the cache serves it.
//   * Mobile Chrome: Albedo (web signer, no install) connects in-page;
//     WalletConnect opens Varial / LOBSTR / Hana apps to approve.
//   * Inside Varial's browser: Freighter module + WalletConnect in picker.
//   * Desktop: extensions + Albedo + WalletConnect QR.
//
// Deliberately NO fallback wallet list, NO per-wallet connect functions,
// NO detection polling. If the kit cannot load, Connect says so plainly
// and Demo Mode remains available.
import { WALLETCONNECT_PROJECT_ID } from "./config.js?v=24";

let kitPromise = null;

function loadKit() {
  if (!kitPromise) {
    kitPromise = (async () => {
      const {
        StellarWalletsKit, Networks,
        FreighterModule, AlbedoModule, LobstrModule, HanaModule,
        RabetModule, xBullModule,
        WalletConnectModule, WalletConnectTargetChain,
      } = await import("./wallet-kit.bundle.js?v=24");
      const base = location.origin + location.pathname.replace(/[^/]*$/, "");
      // v24 picker design: OrbitEscrow-branded theme (navy / violet / teal,
      // matching styles.css) instead of the kit's plain gray dark theme.
      const orbitTheme = {
        background: "#0c1326",
        "background-secondary": "#101a34",
        "foreground-strong": "#ffffff",
        foreground: "#f2f5fd",
        "foreground-secondary": "#9fb0d4",
        primary: "#7c5cff",
        "primary-foreground": "#ffffff",
        transparent: "rgba(0, 0, 0, 0)",
        lighter: "#16224a",
        light: "#121c3a",
        "light-gray": "#7286ad",
        gray: "#4a5a82",
        danger: "#ff5c7a",
        border: "rgba(124, 140, 200, 0.22)",
        shadow: "0 24px 60px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(124, 92, 255, 0.25)",
        "border-radius": "1.25rem",
        "font-family": '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      };
      // v24 icons: local inline SVG monograms. The kit defaults point at
      // remote stellar.creit.tech PNGs, which render as broken alt text
      // when that host is slow/blocked — these always show, even offline.
      const icon = (letter, c1, c2) => "data:image/svg+xml," + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
        `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
        `<stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>` +
        `</linearGradient></defs>` +
        `<rect width="96" height="96" rx="24" fill="url(#g)"/>` +
        `<ellipse cx="48" cy="48" rx="36" ry="15" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="3" transform="rotate(-18 48 48)"/>` +
        `<circle cx="80" cy="34" r="5" fill="#fff"/>` +
        `<text x="48" y="62" font-family="Arial,Helvetica,sans-serif" font-size="40" font-weight="700" fill="#fff" text-anchor="middle">${letter}</text></svg>`);
      const withIcon = (mod, letter, c1, c2) => { mod.productIcon = icon(letter, c1, c2); return mod; };
      StellarWalletsKit.init({
        network: Networks.TESTNET,
        theme: orbitTheme,
        authModal: { showInstallLabel: true, hideUnsupportedWallets: false },
        modules: [
          withIcon(new FreighterModule(), "F", "#7c5cff", "#5a3df0"), // Varial (Freighter)
          withIcon(new AlbedoModule(), "A", "#00d4a6", "#009e7a"),    // web signer, no install
          withIcon(new LobstrModule(), "L", "#2f7bff", "#1756c9"),
          withIcon(new HanaModule(), "H", "#ff5c8a", "#d6336c"),
          withIcon(new xBullModule(), "X", "#ff8a3d", "#e85d04"),
          withIcon(new RabetModule(), "R", "#a78bff", "#7c3aed"),
          withIcon(new WalletConnectModule({ // Varial / LOBSTR / Hana mobile apps
            projectId: WALLETCONNECT_PROJECT_ID,
            allowedChains: [WalletConnectTargetChain.TESTNET],
            metadata: {
              name: "OrbitEscrow",
              description: "Project workspaces with on-chain escrow on Stellar",
              url: location.origin + location.pathname,
              icons: [base + "logo.png"],
            },
          }), "W", "#3b9eff", "#2563eb"),
        ],
      });
      return StellarWalletsKit;
    })().catch(err => { kitPromise = null; throw err; });
  }
  return kitPromise;
}

/** Warm the bundle in the background (idle / hover). */
export function preloadWallet() { loadKit().catch(() => {}); }

function selected(kit) {
  try {
    const mod = kit.selectedModule;
    return { walletId: mod.productId || null, walletName: mod.productName || "Wallet" };
  } catch (e) { return { walletId: null, walletName: "Wallet" }; }
}

/** Open the kit picker and connect. {address, walletId, walletName}. */
export async function connectWallet() {
  const kit = await loadKit();
  const { address } = await kit.authModal();
  if (!address) throw new Error("Wallet did not return an address.");
  return { address, ...selected(kit) };
}

/** Restore the kit's persisted session on reload. Result or null. */
export async function restoreWallet() {
  try {
    const kit = await loadKit();
    const { address } = await kit.getAddress();
    if (!address) return null;
    const sel = selected(kit);
    if (!sel.walletId) return null; // address without a module cannot sign
    return { address, ...sel };
  } catch (e) { return null; }
}

/** Sign a transaction XDR with the connected wallet. Returns signed XDR. */
export async function signTransaction(xdr, address, networkPassphrase) {
  const kit = await loadKit();
  const { signedTxXdr } = await kit.signTransaction(xdr, { address, networkPassphrase });
  if (!signedTxXdr) throw new Error("Wallet did not return a signed transaction.");
  return signedTxXdr;
}

/** Sign a message (backend wallet login). Returns the signature. */
export async function signMessage(message, address) {
  const kit = await loadKit();
  const { signedMessage } = await kit.signMessage(message, { address });
  if (!signedMessage) throw new Error("Wallet did not return a signature.");
  return signedMessage;
}

export async function disconnectWallet() {
  try { const kit = await loadKit(); await kit.disconnect(); } catch (e) {}
}
