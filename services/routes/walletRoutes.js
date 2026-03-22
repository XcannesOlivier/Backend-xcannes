/**
 * walletRoutes.js — Express Router for wallet endpoints:
 *   GET  /balance
 *   GET  /label
 *   GET  /statement
 *
 * Mounted at /wallet in apiServer.js
 */

const express = require('express');
const router = express.Router();

const { decodeXrplCurrencyHex } = require('../../utils/currency');
const { xrplRequest } = require('../xrplClient');
const {
  rateLimiters,
  WALLET_HISTORY_MONTHS,
  ACCEPTED_CURRENCIES,
  isValidXrplAddress,
  normalizeCurrencyCode,
  replayWalletTransactions,
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,
  buildOnchainReplayPayload,
  computeDateMonthsAgo,
  parseBooleanParam,
} = require('./walletHelpers');

// ── XRPL reserves cache (server_info, TTL 5 min) ────────────────────────────
const RESERVES_CACHE_TTL_MS = 5 * 60 * 1000;
let _reservesCache = { base: 1, inc: 0.2, ts: 0 };

async function getXrplReserves() {
  if (Date.now() - _reservesCache.ts < RESERVES_CACHE_TTL_MS) {
    return _reservesCache;
  }
  try {
    const info = await xrplRequest({ command: 'server_info' });
    const ledger = info.result?.info?.validated_ledger;
    if (ledger) {
      _reservesCache = {
        base: Number(ledger.reserve_base_xrp) || 1,
        inc:  Number(ledger.reserve_inc_xrp)  || 0.2,
        ts:   Date.now(),
      };
    }
  } catch (err) {
    console.warn('⚠️ server_info failed for reserves, using cached/fallback:', err.message);
  }
  return _reservesCache;
}

// ── GET /wallet/balance ──────────────────────────────────────────────────────

router.get('/balance', rateLimiters.balance, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const accountInfo = await xrplRequest({
      command: 'account_info',
      account: address,
      ledger_index: 'validated',
    });
    const xrpBalance = parseFloat(accountInfo.result.account_data.Balance) / 1_000_000;

    const accountLines = await xrplRequest({
      command: 'account_lines',
      account: address,
      ledger_index: 'validated',
    });
    const tokens = accountLines.result.lines
      .map(line => {
        const decoded = decodeXrplCurrencyHex(line.currency);
        return {
          currency: decoded,
          value: parseFloat(line.balance),
          issuer: line.account,
          limit: parseFloat(line.limit),
        };
      })
      .filter(token => {
        return ACCEPTED_CURRENCIES.has(token.currency);
      });

    // XRP available for fees = balance - base reserve - owner reserve (× OwnerCount)
    const reserves = await getXrplReserves();
    const XRP_LOW_THRESHOLD = 0.2;
    const ownerCount = Number.parseInt(accountInfo.result.account_data.OwnerCount, 10) || 0;
    const xrpReserved = reserves.base + reserves.inc * ownerCount;
    const xrpAvailable = xrpBalance - xrpReserved;
    const xrpLowAlert = Number.isFinite(xrpAvailable) && xrpAvailable <= XRP_LOW_THRESHOLD;

    res.json({
      address,
      xrp: xrpBalance,
      xrpReserveBase: reserves.base,
      xrpReserveInc: reserves.inc,
      xrpOwnerCount: ownerCount,
      xrpReserved,
      xrpAvailable: Number.isFinite(xrpAvailable) ? Math.max(0, xrpAvailable) : 0,
      xrpLowAlert,
      tokens,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    if (error.data?.error === 'actNotFound') {
      return res.status(404).json({ error: 'Account not found', message: 'This XRPL address is not activated' });
    }
    console.error('❌ wallet/balance failed', error);
    res.status(500).json({
      error: 'Failed to fetch balance',
      ...(process.env.NODE_ENV !== 'production' && { message: error.message }),
    });
  }
});

// ── GET /wallet/label ────────────────────────────────────────────────────────

router.get('/label', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const allowFullReplay = parseBooleanParam(req.query?.allowFullReplay, true);
    const sinceDate = computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
    const { collected } = await collectRlusdMemoTransactions({
      address,
      limit: req.query?.limit,
      marker: req.query?.marker,
      maxPages: req.query?.maxPages,
      sinceDate,
      fallbackLimit: 200,
      fallbackMaxPages: 5,
    });

    let state = replayWalletTransactions(collected);
    if (!state?.walletLabel && allowFullReplay) {
      const fullCollected = await collectRlusdMemoTransactionsFull({ address });
      state = replayWalletTransactions(fullCollected?.collected || []);
    }
    const ledgerIndex = Number(state?.walletLabelLedgerIndex);

    res.json({
      address,
      label: state?.walletLabel || '',
      defaultCurrency: state?.defaultCurrency || null,
      labelTxHash: state?.walletLabelTxHash || null,
      labelLedgerIndex: Number.isFinite(ledgerIndex) ? ledgerIndex : null,
      labelUpdatedAt: state?.walletLabelUpdatedAt || null,
    });
  } catch (error) {
    console.error('❌ wallet/label GET failed', error);
    res.status(500).json({ error: 'Failed to fetch wallet label' });
  }
});

// ── GET /wallet/saved-addresses ─────────────────────────────────────────────

router.get('/saved-addresses', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const allowFullReplay = parseBooleanParam(req.query?.allowFullReplay, true);
    const sinceDate = computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
    const { collected } = await collectRlusdMemoTransactions({
      address,
      limit: req.query?.limit,
      marker: req.query?.marker,
      maxPages: req.query?.maxPages,
      sinceDate,
      fallbackLimit: 200,
      fallbackMaxPages: 5,
    });

    let state = replayWalletTransactions(collected);
    const savedMap = state?.savedAddresses instanceof Map ? state.savedAddresses : new Map();
    if (savedMap.size === 0 && allowFullReplay) {
      const fullCollected = await collectRlusdMemoTransactionsFull({ address });
      state = replayWalletTransactions(fullCollected?.collected || []);
    }

    const entries = Array.from(
      state?.savedAddresses instanceof Map ? state.savedAddresses.values() : [],
    );

    res.json({
      address,
      savedAddresses: entries,
    });
  } catch (error) {
    console.error('❌ wallet/saved-addresses GET failed', error);
    res.status(500).json({
      error: 'Failed to fetch saved addresses',
      ...(process.env.NODE_ENV !== 'production' && { message: error.message }),
    });
  }
});

// ── GET /wallet/statement ────────────────────────────────────────────────────

router.get('/statement', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address, currencyCode, limit, cursor } = req.query || {};

  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const normalizedCurrency = currencyCode ? normalizeCurrencyCode(currencyCode) : null;
  if (currencyCode && (!normalizedCurrency || normalizedCurrency.length < 2 || normalizedCurrency.length > 12)) {
    return res.status(400).json({ error: 'Invalid currencyCode format' });
  }

  try {
    const allowFullReplay = parseBooleanParam(req.query?.allowFullReplay, true);
    const forceFullReplay = parseBooleanParam(req.query?.forceFullReplay, false);
    const includeRaw = parseBooleanParam(req.query?.includeRaw, false);
    const sinceDate = computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
    const payload = await buildOnchainReplayPayload({
      address,
      currencyCode: normalizedCurrency,
      limit,
      marker: req.query?.marker ?? cursor,
      maxPages: req.query?.maxPages,
      sinceDate,
      includeReplayMeta: true,
      allowFullReplay,
      forceFullReplay,
      includeRaw,
    });
    return res.json({ source: 'onchain', ...payload });
  } catch (error) {
    console.error('❌ wallet/statement GET failed', error);
    res.status(500).json({ error: 'Failed to fetch wallet statement' });
  }
});

// ── GET /wallet/tx-status ────────────────────────────────────────────────────
// Lightweight endpoint to check if a transaction hash is validated on the XRPL.
// Used by the TransactionProgressModal to show real confirmation.
//
// Query: ?hash=<64-char hex>
// Returns: { validated: boolean, resultCode?: string }

router.get('/tx-status', rateLimiters.txStatus, async (req, res) => {
  const hash = String(req.query.hash || '').trim().toUpperCase();
  if (!hash || !/^[A-F0-9]{64}$/.test(hash)) {
    return res.status(400).json({ error: 'Invalid transaction hash' });
  }

  try {
    const result = await xrplRequest({
      command: 'tx',
      transaction: hash,
    });
    const validated = Boolean(result?.result?.validated);
    const resultCode = result?.result?.meta?.TransactionResult || '';
    return res.json({ validated, resultCode });
  } catch (err) {
    // Transaction not yet in ledger — this is normal during polling
    if (err?.data?.error === 'txnNotFound' || err?.message?.includes('txnNotFound')) {
      return res.json({ validated: false, resultCode: '' });
    }
    console.error('❌ wallet/tx-status failed:', err.message);
    return res.status(500).json({ error: 'Failed to check transaction status' });
  }
});

module.exports = router;
