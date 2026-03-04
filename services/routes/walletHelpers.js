/**
 * walletHelpers.js — Shared constants, utilities and helper functions
 * used by walletRoutes, convertRoutes and currencyLinesRoutes.
 */

const crypto = require('crypto');

const { xrplRequestOnServer } = require('../xrplClient');
const {
  decodeXrplCurrencyHex,
  xrplDateToJsDate,
  parsePaymentForAddress,
  shouldTrackPayment,
} = require('../xrplPayments');
const {
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT,
  XCANNES_MEMO_SCHEMAS,
} = require('../../utils/xcannesMemoSchemas');
const { mongoClient } = require('../../utils/mongoClient');
const { isValidXrplAddress } = require('../../utils/xrplHelpers');
const { normalizeCurrencyCode } = require('../../utils/currency');
const {
  extractRlusdBalanceFromAccountLines,
  computeCurrencyLineSummary,
} = require('../walletCurrencyLines');
const { buildCurrencyStatement } = require('../walletStatement');
const {
  extractXcannesMemoEntries,
  replayWalletTransactions,
  replayWalletTransactionsDetailed,
} = require('../walletOnchainReplay');
const settings = require('../../config/settings.json');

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

const MOONPAY_TAG_XRP_RAW = process.env.MOONPAY_TAG_XRP || process.env.MOONPAY_TAG;
const MOONPAY_TAG_RLUSD_RAW = process.env.MOONPAY_TAG_RLUSD;
const MOONPAY_TAG_XRP = Number.isFinite(Number.parseInt(MOONPAY_TAG_XRP_RAW, 10))
  ? Number.parseInt(MOONPAY_TAG_XRP_RAW, 10)
  : 589;
const MOONPAY_TAG_RLUSD = Number.isFinite(Number.parseInt(MOONPAY_TAG_RLUSD_RAW, 10))
  ? Number.parseInt(MOONPAY_TAG_RLUSD_RAW, 10)
  : 590;

const DEFAULT_RLUSD_ISSUER =
  (settings.pairs || []).find((p) => p.base === 'RLUSD' && (p.issuer || p.baseIssuer))?.issuer ||
  (settings.pairs || []).find((p) => p.base === 'RLUSD' && (p.issuer || p.baseIssuer))?.baseIssuer ||
  'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De';
const RLUSD_ISSUER = process.env.RLUSD_ISSUER || DEFAULT_RLUSD_ISSUER;

const WALLET_SESSION_TTL_MS = resolveTtlEnv('WALLET_SESSION_TTL_MS', 60 * 60 * 1000);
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

// ─── Rate limiters ───────────────────────────────────────────────────────────

function createRateLimiter({ windowMs, max, envWindowVar, envMaxVar, label }) {
  const resolvedWindow = resolveIntEnv(envWindowVar, windowMs);
  const resolvedMax = resolveIntEnv(envMaxVar, max);
  const hits = new Map();
  let lastCleanup = Date.now();

  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || 'unknown';
    const now = Date.now();
    const windowDuration = resolveIntEnv(envWindowVar, resolvedWindow);
    const maxHits = resolveIntEnv(envMaxVar, resolvedMax);
    const entry = hits.get(ip) || { count: 0, reset: now + windowDuration };

    if (now > entry.reset) {
      entry.count = 0;
      entry.reset = now + windowDuration;
    }

    entry.count += 1;
    hits.set(ip, entry);

    if (hits.size > 1000 || now - lastCleanup > windowDuration) {
      for (const [key, value] of hits.entries()) {
        if (now > value.reset) {
          hits.delete(key);
        }
      }
      lastCleanup = now;
    }

    if (entry.count > maxHits) {
      console.warn(
        `[RateLimit] ${label || 'endpoint'} threshold exceeded`,
        {
          ip,
          limit: maxHits,
          windowMs: windowDuration,
          retryAfter: Math.ceil((entry.reset - now) / 1000),
        }
      );
      return res.status(429).json({ error: 'Too many requests', retryAfter: Math.ceil((entry.reset - now) / 1000) });
    }

    next();
  };
}

const rateLimiters = {
  balance: createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    envWindowVar: 'RATE_LIMIT_BALANCE_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_BALANCE_MAX',
    label: 'wallet_balance',
  }),
  walletCurrencyLines: createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    envWindowVar: 'RATE_LIMIT_WALLET_CURRENCY_LINES_WINDOW_MS',
    envMaxVar: 'RATE_LIMIT_WALLET_CURRENCY_LINES_MAX',
    label: 'wallet_currency_lines',
  }),
};

// ─── Session token helpers ───────────────────────────────────────────────────

function createSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function matchSessionToken(token, storedHash) {
  if (!token || !storedHash) return false;
  const computed = hashSessionToken(token);
  if (computed.length !== storedHash.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(storedHash));
  } catch {
    return false;
  }
}

function normalizeSessionTokenValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0 ? value[0] : null;
  }
  return value;
}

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

function extractWalletAddressFromRequest(req) {
  const candidate =
    normalizeSessionTokenValue(req?.body?.address) ||
    normalizeSessionTokenValue(req?.query?.address) ||
    normalizeSessionTokenValue(req?.params?.address) ||
    normalizeSessionTokenValue(req?.body?.walletAddress) ||
    normalizeSessionTokenValue(req?.query?.walletAddress);
  const trimmed = String(candidate || '').trim();
  return trimmed ? trimmed : null;
}

async function touchWalletAddressIfAuthenticated(req, walletDb, address) {
  await touchWalletAddress(walletDb, address);
  return true;
}

async function setWalletActiveState(walletDb, address, isActive, options = {}) {
  if (!walletDb || !address) return;
  const now = new Date();
  const patch = {
    address,
    isActive: Boolean(isActive),
    lastSeenAt: now,
    ...(isActive ? { lastConnectedAt: now } : { lastDisconnectedAt: now }),
  };
  const update = { $set: patch, $setOnInsert: { createdAt: now } };
  if (options.sessionTokenHash) {
    update.$set.sessionTokenHash = options.sessionTokenHash;
    update.$set.sessionTokenCreatedAt = options.sessionTokenCreatedAt || now;
  }
  if (options.clearSessionToken) {
    update.$unset = { sessionTokenHash: '', sessionTokenCreatedAt: '' };
  }
  await walletDb.collection(WALLET_ADDRESSES_COLLECTION).updateOne({ address }, update, { upsert: true });
}

async function fetchRlusdOnChainBalance(address) {
  const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
    command: 'account_lines',
    account: address,
    ledger_index: 'validated',
  });
  const lines = accountLines?.result?.lines || [];
  return extractRlusdBalanceFromAccountLines(lines, {
    issuer: RLUSD_ISSUER,
    currencyCode: 'RLUSD',
  });
}

async function fetchAccountLinesStatus(address) {
  try {
    const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_lines',
      account: address,
      ledger_index: 'validated',
    });
    return { activated: true, lines: accountLines?.result?.lines || [] };
  } catch (error) {
    if (error?.data?.error === 'actNotFound') {
      return { activated: false, lines: [] };
    }
    throw error;
  }
}

function hasTrustline(lines, { issuer, currencyCode }) {
  const issuerNormalized = String(issuer || '').trim().toLowerCase();
  const currencyNormalized = normalizeCurrencyCode(currencyCode);
  if (!currencyNormalized) return false;
  const entries = Array.isArray(lines) ? lines : [];
  for (const line of entries) {
    const lineIssuer = String(line?.account || '').trim().toLowerCase();
    if (issuerNormalized && lineIssuer !== issuerNormalized) continue;
    const lineCurrency = decodeXrplCurrencyHex(line?.currency);
    if (!lineCurrency || lineCurrency !== currencyNormalized) continue;
    return true;
  }
  return false;
}

// ─── XRPL transaction parsing helpers ────────────────────────────────────────

function parseXrplMarkerParam(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return String(value);
  }
}

function computeDateMonthsAgo(months) {
  const date = new Date();
  const safeMonths = Number.isFinite(Number(months)) ? Number(months) : 0;
  if (safeMonths > 0) {
    date.setMonth(date.getMonth() - safeMonths);
  }
  return date;
}

function formatReplayDate(value) {
  if (!(value instanceof Date)) return null;
  const ts = value.getTime();
  return Number.isFinite(ts) ? value.toISOString() : null;
}

function buildMonthKeyUtc(date) {
  if (!(date instanceof Date)) return null;
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  if (!Number.isFinite(year) || !Number.isFinite(month)) return null;
  return `${year}-${String(month).padStart(2, '0')}`;
}

function buildStatementMonths({ sinceDate, untilDate }) {
  if (!(sinceDate instanceof Date) || !(untilDate instanceof Date)) return [];
  const start = new Date(Date.UTC(sinceDate.getUTCFullYear(), sinceDate.getUTCMonth(), 1));
  const end = new Date(Date.UTC(untilDate.getUTCFullYear(), untilDate.getUTCMonth(), 1));
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return [];

  const months = [];
  const maxMonths = 240;
  let cursor = end;
  while (cursor >= start && months.length < maxMonths) {
    const key = buildMonthKeyUtc(cursor);
    if (key) months.push(key);
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() - 1, 1));
  }
  return months;
}

function parseBooleanParam(value, defaultValue = true) {
  if (value == null || value === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n', 'off'].includes(normalized)) return false;
  return defaultValue;
}

function buildReplayMeta({
  collectedCount,
  pagesUsed,
  nextMarker,
  safeLimit,
  safeMaxPages,
  anchorPartial,
  fallbackSkipped,
  fullReplayUsed,
  sinceUsed,
} = {}) {
  const markerExists = Boolean(nextMarker);
  const limitReached =
    Number.isFinite(safeLimit) && Number.isFinite(collectedCount)
      ? collectedCount >= safeLimit && markerExists
      : false;
  const maxPagesReached =
    Number.isFinite(safeMaxPages) && Number.isFinite(pagesUsed)
      ? pagesUsed >= safeMaxPages && markerExists
      : false;

  const partialReasons = [];
  if (anchorPartial) partialReasons.push('missing_anchor');
  if (limitReached) partialReasons.push('limit_reached');
  if (maxPagesReached) partialReasons.push('maxPages_reached');
  if (fallbackSkipped) partialReasons.push('full_replay_skipped');

  return {
    statePartial: partialReasons.length > 0,
    partialReasons,
    fullReplayUsed: Boolean(fullReplayUsed),
    pagesUsed: Number.isFinite(pagesUsed) ? pagesUsed : 0,
    maxPages: Number.isFinite(safeMaxPages) ? safeMaxPages : null,
    limit: Number.isFinite(safeLimit) ? safeLimit : null,
    sinceUsed: formatReplayDate(sinceUsed),
  };
}

// ─── Memo-transaction collection ─────────────────────────────────────────────

async function collectRlusdMemoTransactions({
  address,
  limit,
  marker,
  maxPages,
  sinceDate,
  fallbackLimit = 200,
  fallbackMaxPages = 5,
  maxLimit = 1000,
  maxPageLimit = 10,
  includeRaw = false,
} = {}) {
  const parsedLimit = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), maxLimit)
    : Math.min(Math.max(fallbackLimit, 1), maxLimit);

  const parsedPages = Number.parseInt(maxPages, 10);
  const safeMaxPages = Number.isFinite(parsedPages)
    ? Math.min(Math.max(parsedPages, 1), maxPageLimit)
    : Math.min(Math.max(fallbackMaxPages, 1), maxPageLimit);

  const collected = [];
  let nextMarker = parseXrplMarkerParam(marker);
  let pagesUsed = 0;
  let stopEarly = false;

  while (collected.length < safeLimit && pagesUsed < safeMaxPages) {
    const pageLimit = Math.min(200, safeLimit - collected.length);
    const response = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_tx',
      account: address,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: pageLimit,
      marker: nextMarker || undefined,
      binary: false,
      forward: false,
    });

    const txs = Array.isArray(response?.result?.transactions)
      ? response.result.transactions
      : [];

    for (const entry of txs) {
      const tx = entry?.tx || entry?.tx_json || {};
      const meta = entry?.meta || null;

      // ── TrustSet with XCANNES memo (wallet_label at activation) ──────
      if (tx.TransactionType === 'TrustSet') {
        const memos = Array.isArray(tx.Memos) ? tx.Memos : [];
        const memoEntries = extractXcannesMemoEntries(memos, { allowLegacySchema: true });
        const hasWalletLabelMemo = memoEntries.some((m) => m?.type === 'wallet_label');
        if (hasWalletLabelMemo) {
          const result = String(meta?.TransactionResult || '').trim();
          if (!result || result === 'tesSUCCESS') {
            const txHash = String(tx.hash || '').trim();
            const ledgerIndex = Number.parseInt(tx.ledger_index, 10);
            const createdAt = xrplDateToJsDate(tx.date) || null;
            if (sinceDate && createdAt && createdAt < sinceDate) {
              stopEarly = true;
              break;
            }
            collected.push({
              txHash,
              ledgerIndex: Number.isFinite(ledgerIndex) ? ledgerIndex : null,
              memos,
              direction: null,
              createdAt,
              amountRlusd: 0,
              destinationTag: null,
              moonpayTag: false,
              ...(includeRaw ? { rawTx: tx, rawMeta: meta } : {}),
            });
            if (collected.length >= safeLimit) break;
          }
        }
        continue;
      }

      // ── Payment transactions (existing logic) ────────────────────────
      const payment = parsePaymentForAddress(entry, address);
      if (!payment) continue;
      const createdAt = payment.createdAt instanceof Date
        ? payment.createdAt
        : payment.createdAt
        ? new Date(payment.createdAt)
        : null;
      if (sinceDate && createdAt && createdAt < sinceDate) {
        stopEarly = true;
        break;
      }
      const memoEntries = extractXcannesMemoEntries(payment.memos, { allowLegacySchema: true });
      const hasMemos = Array.isArray(payment.memos) && payment.memos.length > 0;
      const hasCurrencyLineMemo = memoEntries.some((memoEntry) => memoEntry?.type === 'currency_line');
      const hasMoonpayTag =
        Number.isFinite(MOONPAY_TAG_RLUSD) &&
        Number.isFinite(payment.destinationTag) &&
        payment.destinationTag === MOONPAY_TAG_RLUSD;

      const isRlusdPayment =
        payment.currencyCode === 'RLUSD' &&
        (!RLUSD_ISSUER || payment.issuer === RLUSD_ISSUER);
      if (!isRlusdPayment && !hasCurrencyLineMemo) continue;
      if (isRlusdPayment && !hasMemos && !hasMoonpayTag) continue;

      collected.push({
        txHash: payment.txHash,
        ledgerIndex: payment.ledgerIndex,
        memos: payment.memos,
        direction: payment.direction,
        createdAt: payment.createdAt || null,
        amountRlusd:
          isRlusdPayment && Number.isFinite(payment.value)
            ? payment.value
            : 0,
        destinationTag: payment.destinationTag ?? null,
        moonpayTag: hasMoonpayTag,
        ...(includeRaw
          ? {
              rawTx: entry?.tx || null,
              rawMeta: entry?.meta || null,
            }
          : {}),
      });

      if (collected.length >= safeLimit) break;
    }

    pagesUsed += 1;
    nextMarker = response?.result?.marker || null;
    if (stopEarly || !nextMarker || txs.length === 0) break;
  }

  if (stopEarly) {
    nextMarker = null;
  }

  return {
    collected,
    pagesUsed,
    nextMarker,
    safeLimit,
    safeMaxPages,
  };
}

async function collectRlusdMemoTransactionsFull({ address, limit, maxPages, includeRaw = false } = {}) {
  return collectRlusdMemoTransactions({
    address,
    limit: limit ?? WALLET_REPLAY_FULL_MAX_LIMIT,
    marker: null,
    maxPages: maxPages ?? WALLET_REPLAY_FULL_MAX_PAGES,
    sinceDate: null,
    fallbackLimit: WALLET_REPLAY_FULL_MAX_LIMIT,
    fallbackMaxPages: WALLET_REPLAY_FULL_MAX_PAGES,
    maxLimit: WALLET_REPLAY_FULL_MAX_LIMIT,
    maxPageLimit: WALLET_REPLAY_FULL_MAX_PAGES,
    includeRaw,
  });
}

function hasXcannesMemo(memos) {
  const entries = extractXcannesMemoEntries(memos, { allowLegacySchema: true });
  return Array.isArray(entries) && entries.length > 0;
}

function parseTrustlineEvent(entry, { currencyCode, issuer } = {}) {
  const tx = entry?.tx || entry?.tx_json || {};
  if (tx.TransactionType !== 'TrustSet') return null;
  const limit = tx.LimitAmount || null;
  if (!limit || typeof limit !== 'object') return null;
  const limitCurrency = decodeXrplCurrencyHex(limit.currency);
  if (!limitCurrency || limitCurrency !== currencyCode) return null;
  const limitIssuer = String(limit.issuer || '').trim();
  if (issuer && limitIssuer !== issuer) return null;
  const limitValue = Number.parseFloat(limit.value);
  const action = Number.isFinite(limitValue) && limitValue <= 0 ? 'remove' : 'add';
  const createdAt = xrplDateToJsDate(tx.date) || null;
  const ledgerIndex = Number.parseInt(tx.ledger_index, 10);
  const txHash = String(tx.hash || '').trim();
  if (txHash && entry?.validated === false) return null;
  return {
    kind: action === 'remove' ? 'XRPL_TRUSTLINE_REMOVE' : 'XRPL_TRUSTLINE_ADD',
    currencyCode: limitCurrency,
    issuer: limitIssuer || null,
    createdAt,
    ledgerIndex: Number.isFinite(ledgerIndex) ? ledgerIndex : null,
    txHash: txHash || null,
  };
}

// ─── External currency movements ─────────────────────────────────────────────

async function collectExternalCurrencyMovements({
  address,
  currencyCode,
  sinceDate,
  limit,
  maxPages,
  marker,
  fallbackLimit = 100,
  fallbackMaxPages = 5,
  maxLimit = 200,
  maxPageLimit = 10,
} = {}) {
  const normalizedCurrency = normalizeCurrencyCode(currencyCode);
  if (!normalizedCurrency) return [];

  const parsedLimit = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), maxLimit)
    : Math.min(Math.max(fallbackLimit, 1), maxLimit);

  const parsedPages = Number.parseInt(maxPages, 10);
  const safeMaxPages = Number.isFinite(parsedPages)
    ? Math.min(Math.max(parsedPages, 1), maxPageLimit)
    : Math.min(Math.max(fallbackMaxPages, 1), maxPageLimit);

  const movements = [];
  let nextMarker = parseXrplMarkerParam(marker);
  let pagesUsed = 0;
  let stopEarly = false;
  let totalFeesDrops = 0;
  let feesFirstDate = null;
  let feesLastDate = null;
  let feesCount = 0;

  while (movements.length < safeLimit && pagesUsed < safeMaxPages) {
    const pageLimit = Math.min(200, safeLimit - movements.length);
    const response = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_tx',
      account: address,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: pageLimit,
      marker: nextMarker || undefined,
      binary: false,
      forward: false,
    });

    const entries = Array.isArray(response?.result?.transactions)
      ? response.result.transactions
      : [];
    const responseMarker = response?.result?.marker || null;

    if (entries.length === 0) {
      nextMarker = null;
      break;
    }

    for (const entry of entries) {
    const tx = entry?.tx || entry?.tx_json || {};
      const txType = String(tx.TransactionType || '').trim();

      // Accumulate XRP fees for all validated outgoing transactions
      if (normalizedCurrency === 'XRP') {
        const account = String(tx.Account || '').trim();
        const meta = entry?.meta || null;
        const txResult = String(meta?.TransactionResult || '').trim();
        if (account === address && (!txResult || txResult === 'tesSUCCESS')) {
          const feeDrops = Number.parseInt(tx.Fee, 10);
          if (Number.isFinite(feeDrops) && feeDrops > 0) {
            totalFeesDrops += feeDrops;
            feesCount += 1;
            const feeDate = xrplDateToJsDate(tx.date) || null;
            if (feeDate) {
              if (!feesFirstDate || feeDate < feesFirstDate) feesFirstDate = feeDate;
              if (!feesLastDate || feeDate > feesLastDate) feesLastDate = feeDate;
            }
          }
        }
      }

      if (txType === 'Payment') {
        const parsed = parsePaymentForAddress(entry, address);
        if (!parsed || !parsed.validated || !parsed.txHash) continue;
        if (!shouldTrackPayment(parsed, { rlusdIssuer: RLUSD_ISSUER })) continue;
        if (parsed.currencyCode !== normalizedCurrency) continue;
        if (hasXcannesMemo(parsed.memos) && normalizedCurrency !== 'XRP' && normalizedCurrency !== 'RLUSD') {
          continue;
        }
        if (
          normalizedCurrency === 'RLUSD' &&
          Number.isFinite(MOONPAY_TAG_RLUSD) &&
          Number.isFinite(parsed.destinationTag) &&
          parsed.destinationTag === MOONPAY_TAG_RLUSD
        ) {
          continue;
        }

        const createdAt = parsed.createdAt ? new Date(parsed.createdAt) : null;
        if (sinceDate && createdAt && createdAt < sinceDate) {
          stopEarly = true;
          break;
        }

        const direction = parsed.direction === 'receive' ? 'receive' : 'send';
        movements.push({
          kind: direction === 'receive' ? 'XRPL_PAYMENT_IN' : 'XRPL_PAYMENT_OUT',
          fromCurrencyCode: direction === 'receive' ? 'EXTERNAL' : normalizedCurrency,
          toCurrencyCode: direction === 'receive' ? normalizedCurrency : 'EXTERNAL',
          amountRlusd: Number.isFinite(parsed.value) ? parsed.value : null,
          createdAt,
          ledgerIndex: parsed.ledgerIndex,
          txHash: parsed.txHash,
          counterparty: parsed.counterparty || null,
          direction,
        });
        if (movements.length >= safeLimit) break;
        continue;
      }

      if (txType === 'TrustSet') {
        if (normalizedCurrency !== 'XRP') continue;
        const trustlineTargets = [
          { currencyCode: 'RLUSD', issuer: RLUSD_ISSUER },
        ];

        for (const target of trustlineTargets) {
          const trustline = parseTrustlineEvent(entry, {
            currencyCode: target.currencyCode,
            issuer: target.issuer,
          });
          if (!trustline) continue;
          const createdAt = trustline.createdAt ? new Date(trustline.createdAt) : null;
          if (sinceDate && createdAt && createdAt < sinceDate) {
            stopEarly = true;
            break;
          }

          movements.push({
            kind: trustline.kind,
            fromCurrencyCode: normalizedCurrency,
            toCurrencyCode: normalizedCurrency,
            trustlineCurrencyCode: trustline.currencyCode,
            amountRlusd: 0,
            createdAt,
            ledgerIndex: trustline.ledgerIndex,
            txHash: trustline.txHash,
            counterparty: null,
            includeInTransactions: true,
          });
          if (movements.length >= safeLimit) break;
          break;
        }
        if (stopEarly || movements.length >= safeLimit) break;
      }
    }

    pagesUsed += 1;
    nextMarker = responseMarker;

    if (stopEarly || movements.length >= safeLimit || !nextMarker) {
      break;
    }
  }

  // Append a single summary movement for accumulated XRP fees
  if (normalizedCurrency === 'XRP' && totalFeesDrops > 0) {
    movements.push({
      kind: 'XRPL_FEES_TOTAL',
      fromCurrencyCode: 'XRP',
      toCurrencyCode: 'EXTERNAL',
      amountRlusd: totalFeesDrops / 1_000_000,
      createdAt: feesLastDate || new Date(),
      ledgerIndex: null,
      txHash: null,
      counterparty: 'XRPL Network',
      direction: 'send',
      feesCount,
      feesFirstDate,
      feesLastDate,
      includeInTransactions: true,
    });
  }

  return movements;
}

// ─── On-chain replay payload builders ────────────────────────────────────────

async function buildOnchainReplayPayload({
  address,
  limit,
  marker,
  maxPages,
  currencyCode,
  sinceDate,
  includeReplayMeta = false,
  allowFullReplay = true,
  forceFullReplay = false,
  includeRaw = false,
} = {}) {
  const normalizedCurrency = currencyCode ? normalizeCurrencyCode(currencyCode) : null;
  const resolvedSinceDate = sinceDate || computeDateMonthsAgo(WALLET_HISTORY_MONTHS);

  const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
    command: 'account_lines',
    account: address,
    ledger_index: 'validated',
  });

  const rlusdOnChain = extractRlusdBalanceFromAccountLines(accountLines?.result?.lines, {
    issuer: RLUSD_ISSUER,
    currencyCode: 'RLUSD',
  });
  let xrpOnChain = null;
  if (normalizedCurrency === 'XRP') {
    try {
      const accountInfo = await xrplRequestOnServer(XRPL_NETWORK, {
        command: 'account_info',
        account: address,
        ledger_index: 'validated',
      });
      const drops = Number.parseFloat(accountInfo?.result?.account_data?.Balance);
      xrpOnChain = Number.isFinite(drops) ? drops / 1_000_000 : null;
    } catch {
      xrpOnChain = null;
    }
  }

  const {
    collected,
    pagesUsed,
    nextMarker,
    safeLimit,
    safeMaxPages,
  } = await collectRlusdMemoTransactions({
    address,
    limit,
    marker,
    maxPages,
    sinceDate: resolvedSinceDate,
    fallbackLimit: 200,
    fallbackMaxPages: 5,
    includeRaw,
  });

  const initialReplay = replayWalletTransactionsDetailed(collected, {
    rlusdOnChain,
    anchorMode: true,
  });
  let effectiveState = initialReplay.state;
  let movements = initialReplay.movements;
  let replayMeta = buildReplayMeta({
    collectedCount: collected.length,
    pagesUsed,
    nextMarker,
    safeLimit,
    safeMaxPages,
    anchorPartial: Boolean(effectiveState?.partial),
    fullReplayUsed: false,
    sinceUsed: resolvedSinceDate,
  });
  const missingRequestedLine =
    normalizedCurrency && !effectiveState.lines.has(normalizedCurrency);
  const needsFullReplay =
    Boolean(forceFullReplay) ||
    effectiveState?.partial ||
    (resolvedSinceDate && collected.length === 0) ||
    missingRequestedLine;
  let rawTransactions = includeRaw ? collected : null;
  if (needsFullReplay && allowFullReplay) {
    const fullCollected = await collectRlusdMemoTransactionsFull({ address, includeRaw });
    const fullReplay = replayWalletTransactionsDetailed(fullCollected?.collected || [], {
      rlusdOnChain,
      anchorMode: true,
    });
    effectiveState = fullReplay.state;
    movements = fullReplay.movements;
    rawTransactions = includeRaw ? fullCollected?.collected || [] : null;
    replayMeta = buildReplayMeta({
      collectedCount: fullCollected?.collected?.length ?? 0,
      pagesUsed: fullCollected?.pagesUsed ?? 0,
      nextMarker: fullCollected?.nextMarker ?? null,
      safeLimit: fullCollected?.safeLimit ?? null,
      safeMaxPages: fullCollected?.safeMaxPages ?? null,
      anchorPartial: false,
      fullReplayUsed: true,
      sinceUsed: null,
    });
  } else if (needsFullReplay && !allowFullReplay) {
    replayMeta = buildReplayMeta({
      collectedCount: collected.length,
      pagesUsed,
      nextMarker,
      safeLimit,
      safeMaxPages,
      anchorPartial: Boolean(effectiveState?.partial),
      fallbackSkipped: true,
      fullReplayUsed: false,
      sinceUsed: resolvedSinceDate,
    });
  }

  const sortMovementsDesc = (list) => {
    const sorted = Array.isArray(list) ? list.slice() : [];
    sorted.sort((a, b) => {
      const left = Number.isFinite(a?.ledgerIndex) ? a.ledgerIndex : -Infinity;
      const right = Number.isFinite(b?.ledgerIndex) ? b.ledgerIndex : -Infinity;
      if (left !== right) return right - left;
      const leftDate = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
      const rightDate = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (leftDate !== rightDate) return rightDate - leftDate;
      return String(b?.txHash || '').localeCompare(String(a?.txHash || ''));
    });
    return sorted;
  };

  const dedupeMovements = (list) => {
    const items = Array.isArray(list) ? list : [];
    const seen = new Set();
    const unique = [];
    for (const movement of items) {
      const explicitId = movement?.movementId || movement?.id;
      const key = explicitId
        ? `id:${explicitId}`
        : [
            normalizeCurrencyCode(movement?.kind),
            movement?.txHash || '',
            Number.isFinite(Number(movement?.ledgerIndex)) ? Number(movement.ledgerIndex) : '',
            normalizeCurrencyCode(movement?.fromCurrencyCode),
            normalizeCurrencyCode(movement?.toCurrencyCode),
            normalizeCurrencyCode(movement?.trustlineCurrencyCode),
            normalizeCurrencyCode(movement?.targetCurrencyCode),
            Number.isFinite(Number(movement?.amountRlusd)) ? Number(movement.amountRlusd) : '',
            Number.isFinite(Number(movement?.displayAmount)) ? Number(movement.displayAmount) : '',
            movement?.counterparty || '',
            movement?.direction || '',
          ].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(movement);
    }
    return unique;
  };

  const lines = Array.from(effectiveState.lines.entries()).map(([code, line]) => ({
    currencyCode: code,
    active: Boolean(line?.active),
    allocatedRlusd: Number.parseFloat(line?.allocatedRlusd ?? 0) || 0,
    lastLedgerIndex: line?.lastLedgerIndex ?? null,
    lastTxHash: line?.lastTxHash ?? null,
  }));

  const markerValue = nextMarker || null;
  const cursorNext = markerValue
    ? typeof markerValue === 'string'
      ? markerValue
      : JSON.stringify(markerValue)
    : null;
  const hasMore = Boolean(cursorNext);

  let hasCurrencyLine = null;
  let currentAllocatedRlusd = null;
  let statementMovements = null;
  let statementTransactions = null;
  let balanceAfterRlusdNext = null;
  let statementMonths = null;
  if (normalizedCurrency) {
    const line = effectiveState.lines.get(normalizedCurrency);
    hasCurrencyLine = Boolean(line);
    const value = Number.parseFloat(line?.allocatedRlusd ?? 0);
    currentAllocatedRlusd = Number.isFinite(value) ? value : 0;

    const filteredMovements = (movements || []).filter((movement) => {
      const from = normalizeCurrencyCode(movement?.fromCurrencyCode);
      const to = normalizeCurrencyCode(movement?.toCurrencyCode);
      return from === normalizedCurrency || to === normalizedCurrency;
    });

    let externalMovements = [];
    if (normalizedCurrency === 'RLUSD' || normalizedCurrency === 'USD') {
      const useFullExternal = Boolean(includeRaw || forceFullReplay);
      externalMovements = await collectExternalCurrencyMovements({
        address,
        currencyCode: 'RLUSD',
        sinceDate: resolvedSinceDate,
        limit,
        maxPages,
        marker,
        fallbackLimit: useFullExternal ? 1000 : 100,
        fallbackMaxPages: useFullExternal ? 50 : 5,
        maxLimit: useFullExternal ? 1000 : 200,
        maxPageLimit: useFullExternal ? 50 : 10,
      });
      if (normalizedCurrency === 'RLUSD') {
        const deficit = Number(effectiveState?.invariants?.excessAllocatedRlusd ?? 0);
        const adjustmentRequired = Number.isFinite(deficit) && deficit > 1e-9;
        if (adjustmentRequired) {
          externalMovements = externalMovements.map((movement) => ({
            ...movement,
            adjustmentRequired: true,
            adjustmentDeficitRlusd: deficit,
          }));
        }
      }
      if (normalizedCurrency === 'USD') {
        externalMovements = externalMovements.map((movement) => {
          const from = normalizeCurrencyCode(movement?.fromCurrencyCode);
          const to = normalizeCurrencyCode(movement?.toCurrencyCode);
          return {
            ...movement,
            fromCurrencyCode: from === 'RLUSD' ? 'USD' : from,
            toCurrencyCode: to === 'RLUSD' ? 'USD' : to,
          };
        });
      }
    }

    const combinedMovements = sortMovementsDesc([
      ...(filteredMovements || []),
      ...(externalMovements || []),
    ]);
    const uniqueMovements = dedupeMovements(combinedMovements);

    const poolRlusd = Number(effectiveState?.invariants?.poolRlusd ?? NaN);
    let currentBalanceForStatement = currentAllocatedRlusd;
    if (normalizedCurrency === 'RLUSD' && Number.isFinite(poolRlusd)) {
      currentBalanceForStatement = poolRlusd;
    } else if (normalizedCurrency === 'XRP' && Number.isFinite(xrpOnChain)) {
      currentBalanceForStatement = xrpOnChain;
    } else if (normalizedCurrency === 'RLUSD' && Number.isFinite(rlusdOnChain)) {
      currentBalanceForStatement = rlusdOnChain;
    }

    const statement = buildCurrencyStatement({
      currencyCode: normalizedCurrency,
      currentBalanceRlusd: currentBalanceForStatement,
      movements: uniqueMovements,
    });

    statementMovements = statement.movements || [];
    statementTransactions = statement.transactions || [];
    statementMonths = buildStatementMonths({
      sinceDate: resolvedSinceDate,
      untilDate: new Date(),
    });
    balanceAfterRlusdNext =
      hasMore && statementMovements.length > 0
        ? Number.parseFloat(statementMovements[statementMovements.length - 1]?.balanceBeforeRlusd ?? 0) || 0
        : null;
  }

  return {
    address,
    currencyCode: normalizedCurrency,
    hasCurrencyLine,
    currentAllocatedRlusd,
    rlusdOnChain,
    txCount: collected.length,
    pagesUsed,
    markerNext: cursorNext,
    hasMore,
    cursorNext,
    walletLabel: effectiveState.walletLabel,
    totalConversionFeesRlusd: effectiveState.totalConversionFeesRlusd || 0,
    invariants: effectiveState.invariants || null,
    lines,
    movements: normalizedCurrency ? statementMovements : sortMovementsDesc(movements || []),
    transactions: normalizedCurrency ? statementTransactions : undefined,
    statementMonths: normalizedCurrency ? statementMonths : undefined,
    rawTransactions: includeRaw ? rawTransactions || [] : undefined,
    balanceAfterRlusdNext,
    replayMeta: includeReplayMeta ? replayMeta : undefined,
  };
}

async function buildOnchainCurrencyLinesPayload({
  address,
  includeInactive = false,
  limit,
  marker,
  maxPages,
  sinceDate,
  allowFullReplay = true,
} = {}) {
  const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
    command: 'account_lines',
    account: address,
    ledger_index: 'validated',
  });

  const rlusdOnChain = extractRlusdBalanceFromAccountLines(accountLines?.result?.lines, {
    issuer: RLUSD_ISSUER,
    currencyCode: 'RLUSD',
  });

  const resolvedSinceDate = sinceDate || computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
  const { collected } = await collectRlusdMemoTransactions({
    address,
    limit,
    marker,
    maxPages,
    sinceDate: resolvedSinceDate,
    fallbackLimit: 200,
    fallbackMaxPages: 5,
  });
  let effectiveState = replayWalletTransactions(collected, { rlusdOnChain, anchorMode: true });
  const needsFullReplay =
    (resolvedSinceDate && collected.length === 0) || effectiveState?.partial;
  if (needsFullReplay && allowFullReplay) {
    const fullCollected = await collectRlusdMemoTransactionsFull({ address, maxPages });
    effectiveState = replayWalletTransactions(fullCollected?.collected || [], { rlusdOnChain });
  }

  const allLines = Array.from(effectiveState.lines.entries()).map(([code, line]) => ({
    currencyCode: code,
    active: Boolean(line?.active),
    allocatedRlusd: Number.parseFloat(line?.allocatedRlusd ?? 0) || 0,
    lastLedgerIndex: line?.lastLedgerIndex ?? null,
    lastTxHash: line?.lastTxHash ?? null,
  }));

  const lines = (includeInactive ? allLines : allLines.filter((line) => line.active !== false))
    .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode));

  const summary = computeCurrencyLineSummary({
    rlusdOnChain,
    currencyLines: lines,
    feeRlusd: effectiveState.totalConversionFeesRlusd || 0,
  });

  return {
    address,
    ...summary,
    lines,
  };
}

function enforceOnchainInvariant(payload, res, { action } = {}) {
  const rlusdOnChain = Number(payload?.rlusdOnChain);
  if (!Number.isFinite(rlusdOnChain)) {
    res.status(503).json({
      error: 'Unable to verify on-chain RLUSD balance',
      action: action || null,
    });
    return false;
  }

  const excessAllocated = Number(payload?.excessAllocatedRlusd ?? 0);
  if (Number.isFinite(excessAllocated) && excessAllocated > 1e-9) {
    res.status(409).json({
      error: 'On-chain invariant violated',
      message: 'totalAllocatedRlusd exceeds rlusdOnChain',
      action: action || null,
      rlusdOnChain: payload?.rlusdOnChain ?? null,
      totalAllocatedRlusd: Number(payload?.totalAllocatedRlusd ?? 0),
      excessAllocatedRlusd: excessAllocated,
    });
    return false;
  }

  return true;
}

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  // Constants
  XRPL_NETWORK,
  RLUSD_ISSUER,
  MOONPAY_TAG_XRP,
  MOONPAY_TAG_RLUSD,
  WALLET_SESSION_TTL_MS,
  WALLET_ADDRESSES_COLLECTION,
  WALLET_ADDRESSES_CLEANUP_INTERVAL_MS,
  WALLET_HISTORY_MONTHS,
  WALLET_REPLAY_FULL_MAX_PAGES,
  WALLET_REPLAY_FULL_MAX_LIMIT,

  // Rate limiters
  rateLimiters,

  // Session helpers
  createSessionToken,
  hashSessionToken,
  matchSessionToken,
  normalizeSessionTokenValue,

  // Wallet owner
  requireWalletOwner,

  // DB helpers
  cleanupInactiveWalletAddresses,
  touchWalletAddress,
  extractWalletAddressFromRequest,
  touchWalletAddressIfAuthenticated,
  setWalletActiveState,
  fetchRlusdOnChainBalance,
  fetchAccountLinesStatus,
  hasTrustline,

  // Parsing / replay
  parseXrplMarkerParam,
  computeDateMonthsAgo,
  formatReplayDate,
  buildMonthKeyUtc,
  buildStatementMonths,
  parseBooleanParam,
  buildReplayMeta,
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,
  hasXcannesMemo,
  parseTrustlineEvent,
  collectExternalCurrencyMovements,
  buildOnchainReplayPayload,
  buildOnchainCurrencyLinesPayload,
  enforceOnchainInvariant,

  // Re-exports from other modules
  xrplRequestOnServer,
  isValidXrplAddress,
  normalizeCurrencyCode,
  mongoClient,
  parsePaymentForAddress,
  shouldTrackPayment,
  decodeXrplCurrencyHex,
  xrplDateToJsDate,
  replayWalletTransactions,
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT,
  XCANNES_MEMO_SCHEMAS,
};
