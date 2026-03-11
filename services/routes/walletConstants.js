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

// ─── Constants ───────────────────────────────────────────────────────────────

const MOONPAY_TAG_RLUSD_RAW = process.env.MOONPAY_TAG_RLUSD;
const MOONPAY_TAG_RLUSD_PARSED = Number.parseInt(MOONPAY_TAG_RLUSD_RAW, 10);
const MOONPAY_TAG_RLUSD = Number.isFinite(MOONPAY_TAG_RLUSD_PARSED)
  ? MOONPAY_TAG_RLUSD_PARSED
  : 590;

const RLUSD_ISSUER = process.env.RLUSD_ISSUER || 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De';

const WALLET_HISTORY_MONTHS = 13;
const WALLET_REPLAY_FULL_MAX_PAGES = 300;
const WALLET_REPLAY_FULL_MAX_LIMIT = 60000;

// Sources FX acceptées (configurable via env var, comma-separated)
const FX_ACCEPTED_SOURCES = new Set(
  (process.env.FX_ACCEPTED_SOURCES || 'FAWAZ').split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
);

// Re-export des listes de devises depuis utils/currency (source unique)
const { XRPL_ASSET_CODES, ACCEPTED_CURRENCIES } = require('../../utils/currency');

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  // Helpers
  resolveIntEnv,

  // Constants
  MOONPAY_TAG_RLUSD,
  RLUSD_ISSUER,
  WALLET_HISTORY_MONTHS,
  WALLET_REPLAY_FULL_MAX_PAGES,
  WALLET_REPLAY_FULL_MAX_LIMIT,
  FX_ACCEPTED_SOURCES,

  // Currency lists (re-exported from utils/currency.js)
  XRPL_ASSET_CODES,
  ACCEPTED_CURRENCIES,
};
