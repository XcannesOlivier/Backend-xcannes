/**
 * walletDbHelpers.js — Database helpers for wallet address management.
 */

const { mongoClient } = require('../../utils/mongoClient');
const {
  WALLET_ADDRESSES_COLLECTION,
  WALLET_ADDRESSES_INACTIVE_TTL_MS,
} = require('./walletConstants');

// ─── Wallet owner check ─────────────────────────────────────────────────────

async function requireWalletOwner({ req, res, address }) {
  if (!address || typeof address !== 'string' || !address.startsWith('r') || address.length < 25) {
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
      console.log(`🧹 wallet_addresses purgés: ${result.deletedCount}`);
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
    console.warn('⚠️ wallet_addresses up hookup failed', error?.message || error);
  }
}

async function touchWalletAddressIfAuthenticated(req, walletDb, address) {
  await touchWalletAddress(walletDb, address);
  return true;
}

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  requireWalletOwner,
  cleanupInactiveWalletAddresses,
  touchWalletAddress,
  touchWalletAddressIfAuthenticated,
};
