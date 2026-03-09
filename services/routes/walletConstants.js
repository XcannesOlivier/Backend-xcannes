/**
 * walletConstants.js — Shared constants and environment helpers
 * for wallet routes.
 */

// ─── Environment helpers ─────────────────────────────────────────────────────

function resolveIntEnv(name, fallback) {
  const value = process.env[name];
  if (!value) return fallback;
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveTtlEnv(name, fallback) {
  const value = process.env[name];
  if (value == null || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const XRPL_NETWORK = process.env.XRPL_NETWORK || 'wss://xrplcluster.com';

const MOONPAY_TAG_RLUSD_RAW = process.env.MOONPAY_TAG_RLUSD;
const MOONPAY_TAG_RLUSD_PARSED = Number.parseInt(MOONPAY_TAG_RLUSD_RAW, 10);
const MOONPAY_TAG_RLUSD = Number.isFinite(MOONPAY_TAG_RLUSD_PARSED)
  ? MOONPAY_TAG_RLUSD_PARSED
  : 590;

const RLUSD_ISSUER = process.env.RLUSD_ISSUER || 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De';

const WALLET_ADDRESSES_COLLECTION = 'wallet_addresses';
const WALLET_ADDRESSES_INACTIVE_TTL_MS = resolveTtlEnv(
  'WALLET_ADDRESSES_INACTIVE_TTL_MS',
  48 * 60 * 60 * 1000
);
const WALLET_ADDRESSES_CLEANUP_INTERVAL_MS = resolveTtlEnv(
  'WALLET_ADDRESSES_CLEANUP_INTERVAL_MS',
  60 * 60 * 1000
);

const WALLET_HISTORY_MONTHS = 13;
const WALLET_REPLAY_FULL_MAX_PAGES = 300;
const WALLET_REPLAY_FULL_MAX_LIMIT = 60000;

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  // Helpers
  resolveIntEnv,
  resolveTtlEnv,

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
};
