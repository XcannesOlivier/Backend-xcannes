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
  MOONPAY_TAG_RLUSD,
  RLUSD_ISSUER,
  WALLET_HISTORY_MONTHS,
  WALLET_REPLAY_FULL_MAX_PAGES,
  WALLET_REPLAY_FULL_MAX_LIMIT,
} = require('./walletConstants');

// ─── Re-exports from walletRateLimiters ──────────────────────────────────────
const { createRateLimiter, rateLimiters } = require('./walletRateLimiters');

// ─── Re-exports from walletDbHelpers ─────────────────────────────────────────
const {
  requireWalletOwner,
} = require('./walletDbHelpers');

// ─── Re-exports from walletReplayHelpers ─────────────────────────────────────
const {
  computeDateMonthsAgo,
  parseBooleanParam,
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,
  collectExternalCurrencyMovements,
  buildOnchainReplayPayload,
  buildOnchainCurrencyLinesPayload,
  replayWalletTransactions,
} = require('./walletReplayHelpers');

// ─── Re-exports from external modules ────────────────────────────────────────
const { isValidXrplAddress } = require('../../utils/xrplHelpers');
const { xrplRequestOnServer } = require('../xrplClient');
const { mongoClient } = require('../../utils/mongoClient');
const { decodeXrplCurrencyHex, normalizeCurrencyCode } = require('../../utils/currency');

// ─── Module exports ──────────────────────────────────────────────────────────
module.exports = {
  // Constants
  XRPL_NETWORK,
  MOONPAY_TAG_RLUSD,
  RLUSD_ISSUER,
  WALLET_HISTORY_MONTHS,
  WALLET_REPLAY_FULL_MAX_PAGES,
  WALLET_REPLAY_FULL_MAX_LIMIT,

  // Rate limiters
  createRateLimiter,
  rateLimiters,

  // DB helpers
  requireWalletOwner,

  // External modules re-exports
  isValidXrplAddress,
  xrplRequestOnServer,
  mongoClient,
  normalizeCurrencyCode,

  // Parsing helpers
  computeDateMonthsAgo,
  parseBooleanParam,

  // Transaction collection
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,
  collectExternalCurrencyMovements,

  // Replay payload builders
  buildOnchainReplayPayload,
  buildOnchainCurrencyLinesPayload,
  replayWalletTransactions,
};
