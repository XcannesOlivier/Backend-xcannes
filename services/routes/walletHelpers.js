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
  XRPL_NETWORK,
  RLUSD_ISSUER,
  WALLET_HISTORY_MONTHS,
  ACCEPTED_CURRENCIES,
} = require('./walletConstants');

// ─── Re-exports from walletRateLimiters ──────────────────────────────────────
const { rateLimiters } = require('./walletRateLimiters');

// ─── Re-exports from walletDbHelpers ─────────────────────────────────────────
const {
  validateWalletAddressFormat,
} = require('./walletDbHelpers');

// ─── Re-exports from walletReplayHelpers ─────────────────────────────────────
const {
  computeDateMonthsAgo,
  parseBooleanParam,
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,
  buildOnchainReplayPayload,
  buildOnchainCurrencyLinesPayload,
  replayWalletTransactions,
} = require('./walletReplayHelpers');

// ─── Re-exports from external modules ────────────────────────────────────────
const { isValidXrplAddress } = require('../../utils/xrplHelpers');
const { xrplRequestOnServer } = require('../xrplClient');
const { normalizeCurrencyCode } = require('../../utils/currency');

// ─── Module exports ──────────────────────────────────────────────────────────
module.exports = {
  // Constants
  XRPL_NETWORK,
  RLUSD_ISSUER,
  WALLET_HISTORY_MONTHS,
  ACCEPTED_CURRENCIES,

  // Rate limiters
  rateLimiters,

  // DB helpers
  validateWalletAddressFormat,

  // External modules re-exports
  isValidXrplAddress,
  xrplRequestOnServer,
  normalizeCurrencyCode,

  // Parsing helpers
  computeDateMonthsAgo,
  parseBooleanParam,

  // Transaction collection
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,

  // Replay payload builders
  buildOnchainReplayPayload,
  buildOnchainCurrencyLinesPayload,
  replayWalletTransactions,
};
