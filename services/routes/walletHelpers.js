/**
 * walletHelpers.js — Hub module re-exporting from thematic sub-modules.
 *
 * This file maintains backward compatibility for existing consumers while
 * the implementation is split into focused modules:
 *   - walletConstants.js      — Environment helpers and constants
 *   - walletRateLimiters.js   — Rate-limiter factory and pre-built limiters
 *   - walletDbHelpers.js      — Database helpers for wallet addresses
 *   - walletReplayHelpers.js  — XRPL transaction parsing and replay builders
 */

// ─── Re-exports from walletConstants ─────────────────────────────────────────
const {
  resolveIntEnv,
  resolveTtlEnv,
  XRPL_NETWORK,
  MOONPAY_TAG_RLUSD,
  RLUSD_ISSUER,
  WALLET_ADDRESSES_COLLECTION,
  WALLET_ADDRESSES_INACTIVE_TTL_MS,
  WALLET_ADDRESSES_CLEANUP_INTERVAL_MS,
  WALLET_HISTORY_MONTHS,
  WALLET_REPLAY_FULL_MAX_PAGES,
  WALLET_REPLAY_FULL_MAX_LIMIT,
} = require('./walletConstants');

// ─── Re-exports from walletRateLimiters ──────────────────────────────────────
const { createRateLimiter, rateLimiters } = require('./walletRateLimiters');

// ─── Re-exports from walletDbHelpers ─────────────────────────────────────────
const {
  requireWalletOwner,
  cleanupInactiveWalletAddresses,
  touchWalletAddress,
  touchWalletAddressIfAuthenticated,
} = require('./walletDbHelpers');

// ─── Re-exports from walletReplayHelpers ─────────────────────────────────────
const {
  computeDateMonthsAgo,
  parseBooleanParam,
  buildStatementMonths,
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,
  collectExternalCurrencyMovements,
  buildOnchainReplayPayload,
  buildOnchainCurrencyLinesPayload,
  enforceOnchainInvariant,
  replayWalletTransactions,
} = require('./walletReplayHelpers');

// ─── Re-exports from external modules ────────────────────────────────────────
const { isValidXrplAddress } = require('../../utils/xrplHelpers');
const { xrplRequestOnServer } = require('../xrplClient');
const { mongoClient } = require('../../utils/mongoClient');
const { decodeXrplCurrencyHex } = require('../../utils/currency');

/**
 * Normalize a currency code to uppercase 3-letter format.
 * Handles hex-encoded codes from XRPL.
 */
function normalizeCurrencyCode(code) {
  if (!code || typeof code !== 'string') return null;
  const trimmed = code.trim();
  // If hex-encoded (40+ chars), decode it
  if (/^[A-Fa-f0-9]{40}$/.test(trimmed)) {
    return decodeXrplCurrencyHex(trimmed);
  }
  // Otherwise uppercase and return
  return trimmed.toUpperCase();
}

// ─── Module exports ──────────────────────────────────────────────────────────
module.exports = {
  // Constants
  XRPL_NETWORK,
  MOONPAY_TAG_RLUSD,
  RLUSD_ISSUER,
  WALLET_ADDRESSES_COLLECTION,
  WALLET_ADDRESSES_INACTIVE_TTL_MS,
  WALLET_ADDRESSES_CLEANUP_INTERVAL_MS,
  WALLET_HISTORY_MONTHS,
  WALLET_REPLAY_FULL_MAX_PAGES,
  WALLET_REPLAY_FULL_MAX_LIMIT,

  // Rate limiters
  createRateLimiter,
  rateLimiters,

  // DB helpers
  requireWalletOwner,
  cleanupInactiveWalletAddresses,
  touchWalletAddress,
  touchWalletAddressIfAuthenticated,

  // External modules re-exports
  isValidXrplAddress,
  xrplRequestOnServer,
  mongoClient,
  normalizeCurrencyCode,

  // Parsing helpers
  computeDateMonthsAgo,
  parseBooleanParam,
  buildStatementMonths,

  // Transaction collection
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,
  collectExternalCurrencyMovements,

  // Replay payload builders
  buildOnchainReplayPayload,
  buildOnchainCurrencyLinesPayload,
  enforceOnchainInvariant,
  replayWalletTransactions,
};
