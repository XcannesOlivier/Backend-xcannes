/**
 * walletDbHelpers.js — Database helpers for wallet address management.
 */

const { mongoClient } = require('../../utils/mongoClient');
const { isValidXrplAddress } = require('../../utils/xrplHelpers');
const {
  WALLET_ADDRESSES_COLLECTION,
  WALLET_ADDRESSES_INACTIVE_TTL_MS,
} = require('./walletConstants');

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

// ─── Wallet address DB helpers ───────────────────────────────────────────────

let walletAddressesCleanupRunning = false;

async function cleanupInactiveWalletAddresses(now = Date.now()) {
  if (WALLET_ADDRESSES_INACTIVE_TTL_MS <= 0) return;
  if (walletAddressesCleanupRunning) return;
  walletAddressesCleanupRunning = true;
  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) return;
    const cutoff = new Date(now - WALLET_ADDRESSES_INACTIVE_TTL_MS);
    const result = await walletDb.collection(WALLET_ADDRESSES_COLLECTION).deleteMany({
      lastSeenAt: { $lt: cutoff },
      isActive: { $ne: true },
    });
    if (result?.deletedCount) {
      console.log(`🧹 wallet_addresses purged: ${result.deletedCount}`);
    }
  } catch (error) {
    console.warn('⚠️ wallet_addresses cleanup failed', error?.message || error);
  } finally {
    walletAddressesCleanupRunning = false;
  }
}

async function touchWalletAddress(walletDb, address) {
  if (!walletDb || !address) return;
  try {
    const now = new Date();
    await walletDb.collection(WALLET_ADDRESSES_COLLECTION).updateOne(
      { address },
      { $set: { address, lastSeenAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
  } catch (error) {
    console.warn('⚠️ wallet_addresses upsert failed', error?.message || error);
  }
}

/**
 * Touch wallet address on access (records activity for cleanup).
 * NOTE: Does not verify authentication — simply records access.
 */
async function touchWalletAddressOnAccess(_req, walletDb, address) {
  await touchWalletAddress(walletDb, address);
  return true;
}

// Backward-compatible aliases
const requireWalletOwner = validateWalletAddress;
const touchWalletAddressIfAuthenticated = touchWalletAddressOnAccess;

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  validateWalletAddress,
  requireWalletOwner, // alias — deprecated, use validateWalletAddress
  cleanupInactiveWalletAddresses,
  touchWalletAddress,
  touchWalletAddressOnAccess,
  touchWalletAddressIfAuthenticated, // alias — deprecated, use touchWalletAddressOnAccess
};
