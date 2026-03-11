/**
 * walletDbHelpers.js — Database helpers for wallet address validation.
 */

const { isValidXrplAddress } = require('../../utils/xrplHelpers');

// ─── Wallet address validation ──────────────────────────────────────────────

/**
 * Validate the wallet address format and return a normalized account object.
 * NOTE: This does NOT verify ownership — only format.
 *
 * SECURITY NOTE (CRIT-01): This is intentionally format-only validation.
 * Ownership proof happens at the transaction layer:
 * - /wallet-relay/submit verifies tx_blob signature + Account match
 * - /wallet-relay/submit-blob verifies tx_blob signature + Account match
 * - /wallet-relay/connect verifies challenge signature (CRIT-02)
 * Write operations (convert, currency-lines) construct a txjson that is
 * then signed client-side and submitted via the relay — the signature
 * itself proves ownership.
 */
async function validateWalletAddress({ req, res, address }) {
  if (!address || typeof address !== 'string' || !isValidXrplAddress(address)) {
    res.status(400).json({ error: 'Invalid wallet address' });
    return null;
  }
  return { account: address };
}

// Backward-compatible alias
const requireWalletOwner = validateWalletAddress;

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  validateWalletAddress,
  requireWalletOwner, // alias — deprecated, use validateWalletAddress
};
