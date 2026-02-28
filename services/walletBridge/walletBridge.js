/**
 * Xcannes Wallet — Bridge Adapter
 *
 * Unified interface for wallet providers. Supports 2 providers:
 *
 *   1. "pwa"    — Xcannes Wallet PWA (embedded iframe / postMessage bridge)
 *   2. "native" — Xcannes Wallet React Native app (relay protocol)
 *
 * Both providers use the same /wallet-relay/* challenge/sign protocol.
 *
 * Frontend contexts: NativeWalletContext.js + PwaEmbeddedContext.js,
 * unified by WalletContext.js which auto-selects the active provider.
 */

/**
 * Wallet provider types.
 */
const PROVIDERS = {
  PWA: 'pwa',
  NATIVE: 'native',
};

/**
 * Create a wallet bridge for the given provider.
 * Both providers use the relay protocol.
 *
 * @param {'pwa' | 'native'} provider
 * @param {object} config
 * @param {string} config.apiBaseUrl - API server URL
 * @returns {WalletBridge}
 */
function createWalletBridge(provider, config = {}) {
  const apiBase = config.apiBaseUrl || '';

  // PWA and Native use the same relay protocol
  return createRelayBridge(apiBase, provider);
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
  if (typeof window === 'undefined') return PROVIDERS.NATIVE;
  return localStorage.getItem(STORAGE_KEY) || PROVIDERS.NATIVE;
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
