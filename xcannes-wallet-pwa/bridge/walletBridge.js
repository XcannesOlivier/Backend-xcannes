/**
 * Xcannes Wallet — Bridge Adapter
 * 
 * THIS IS THE ONLY FILE THAT TOUCHES THE EXISTING INFRASTRUCTURE.
 * 
 * It provides a unified interface that the existing XummContext and components
 * can switch to when ready. It supports 3 wallet providers simultaneously:
 * 
 *   1. "xumm"   — Current Xaman/XUMM integration (default, unchanged)
 *   2. "pwa"    — Xcannes Wallet PWA (wallet.xcannes.com)
 *   3. "native" — Xcannes Wallet React Native app
 * 
 * The PWA and Native providers use the SAME relay protocol.
 * Xumm uses its own protocol (unchanged).
 * 
 * --- BRANCHEMENT ---
 * 
 * To activate, add this single line in apiServer.js:
 * 
 *   const walletRelay = require('./xcannes-wallet-pwa/relay/walletRelayRouter');
 *   app.use('/wallet-relay', walletRelay);
 *   walletRelay.setXrplSubmitter(async (tx_blob) => {
 *     return xrplRequestOnServer({ command: 'submit', tx_blob });
 *   });
 *   // Optional: walletRelay.setWebSocketNotifier(yourWsNotifyFn);
 * 
 * On the frontend, replace in XummContext.js:
 *   import { createWalletBridge } from '../bridge/walletBridge';
 *   const bridge = createWalletBridge(provider); // 'xumm' | 'pwa' | 'native'
 *   // Then use bridge.connect(), bridge.signTransaction(), etc.
 * 
 * OR keep XummContext.js as-is and create a new NativeWalletContext.js
 * that uses the relay endpoints. The user picks which to use.
 */

/**
 * Wall provider types.
 */
const PROVIDERS = {
  XUMM: 'xumm',
  PWA: 'pwa',
  NATIVE: 'native',
};

/**
 * Create a wallet bridge for the given provider.
 * All providers expose the same interface.
 *
 * @param {'xumm' | 'pwa' | 'native'} provider
 * @param {object} config
 * @param {string} config.apiBaseUrl - API server URL
 * @param {string} [config.wsUrl] - WebSocket URL for real-time updates
 * @returns {WalletBridge}
 */
function createWalletBridge(provider, config = {}) {
  const apiBase = config.apiBaseUrl || '';

  if (provider === PROVIDERS.XUMM) {
    return createXummBridge(apiBase);
  }

  // PWA and Native use the same relay protocol
  return createRelayBridge(apiBase, provider);
}

/**
 * Xumm bridge — wraps existing /xumm/* endpoints.
 * This is exactly what XummContext.js does today.
 * Provided for completeness; you can keep using XummContext directly.
 */
function createXummBridge(apiBase) {
  return {
    provider: PROVIDERS.XUMM,

    async connect(options = {}) {
      const res = await fetch(`${apiBase}/xumm/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options),
      });
      return res.json(); // { uuid, qrUrl, deepLink }
    },

    async checkStatus(uuid) {
      const res = await fetch(`${apiBase}/xumm/check?uuid=${uuid}`);
      return res.json(); // { signed, wallet, ... }
    },

    async signTransaction(txjson, options = {}) {
      const res = await fetch(`${apiBase}/xumm/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ txjson, ...options }),
      });
      return res.json(); // { uuid, qrUrl, deepLink }
    },

    getQRType() {
      return 'xumm'; // Xumm's own QR format
    },
  };
}

/**
 * Relay bridge — used by both PWA and Native wallet apps.
 * Uses the /wallet-relay/* endpoints.
 */
function createRelayBridge(apiBase, providerType) {
  return {
    provider: providerType,

    /**
     * Create a connect challenge — returns QR data for mobile to scan.
     */
    async connect(options = {}) {
      const res = await fetch(`${apiBase}/wallet-relay/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'connect', ...options }),
      });
      const data = await res.json();
      return {
        challengeId: data.challengeId,
        qrData: data.qrData,    // JSON to encode as QR
        expiresAt: data.expiresAt,
      };
    },

    /**
     * Check status of a challenge (polling).
     */
    async checkStatus(challengeId) {
      const res = await fetch(`${apiBase}/wallet-relay/status/${challengeId}`);
      const data = await res.json();
      return {
        signed: data.status === 'signed' || data.status === 'submitted',
        status: data.status,
        wallet: data.result?.address || null,
        hash: data.result?.hash || null,
        txResult: data.result?.txResult || null,
      };
    },

    /**
     * Create a sign challenge — returns QR data for mobile to scan and sign.
     */
    async signTransaction(txjson, options = {}) {
      const res = await fetch(`${apiBase}/wallet-relay/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'sign',
          txjson,
          action: options.action || null,
          returnAddress: options.returnAddress || null,
        }),
      });
      const data = await res.json();
      return {
        challengeId: data.challengeId,
        qrData: data.qrData,
        expiresAt: data.expiresAt,
      };
    },

    getQRType() {
      return 'relay'; // Xcannes relay QR format
    },
  };
}

// --- Storage helper for provider preference ---

const STORAGE_KEY = 'xcannes_wallet_provider';

function getPreferredProvider() {
  if (typeof window === 'undefined') return PROVIDERS.XUMM;
  return localStorage.getItem(STORAGE_KEY) || PROVIDERS.XUMM;
}

function setPreferredProvider(provider) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, provider);
  }
}

// --- Exports ---

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PROVIDERS,
    createWalletBridge,
    getPreferredProvider,
    setPreferredProvider,
  };
}

if (typeof window !== 'undefined') {
  window.XcannesWalletBridge = {
    PROVIDERS,
    createWalletBridge,
    getPreferredProvider,
    setPreferredProvider,
  };
}

export { PROVIDERS, createWalletBridge, getPreferredProvider, setPreferredProvider };
