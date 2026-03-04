/**
 * walletRoutes.js — Express Router for wallet endpoints:
 *   GET  /balance
 *   POST /session/connect
 *   POST /session/disconnect
 *   GET  /memo-schemas
 *   GET  /label
 *   GET  /statement
 *   GET  /onchain/replay
 *   GET  /xrpl/payments
 *
 * Mounted at /wallet in apiServer.js
 */

const express = require('express');
const router = express.Router();

const { decodeXrplCurrencyHex } = require('../../utils/currency');
const {
  rateLimiters,
  XRPL_NETWORK,
  RLUSD_ISSUER,
  MOONPAY_TAG_RLUSD,
  WALLET_SESSION_TTL_MS,
  WALLET_ADDRESSES_COLLECTION,
  WALLET_HISTORY_MONTHS,
  xrplRequestOnServer,
  isValidXrplAddress,
  mongoClient,
  normalizeCurrencyCode,
  parsePaymentForAddress,
  shouldTrackPayment,
  replayWalletTransactions,
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT,
  XCANNES_MEMO_SCHEMAS,
  createSessionToken,
  hashSessionToken,
  matchSessionToken,
  requireWalletOwner,
  setWalletActiveState,
  touchWalletAddressIfAuthenticated,
  collectRlusdMemoTransactions,
  collectRlusdMemoTransactionsFull,
  buildOnchainReplayPayload,
  computeDateMonthsAgo,
  parseBooleanParam,
  parseXrplMarkerParam,
} = require('./walletHelpers');

// ── GET /wallet/balance ──────────────────────────────────────────────────────

router.get('/balance', rateLimiters.balance, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!address.startsWith('r') || address.length < 25) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const accountInfo = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_info',
      account: address,
      ledger_index: 'validated',
    });
    const xrpBalance = parseFloat(accountInfo.result.account_data.Balance) / 1_000_000;

    const accountLines = await xrplRequestOnServer(XRPL_NETWORK, {
      command: 'account_lines',
      account: address,
      ledger_index: 'validated',
    });
    const ACCEPTED_CURRENCIES = new Set(['RLUSD']);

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

    try {
      const walletDb = await mongoClient.connectWallet();
      await touchWalletAddressIfAuthenticated(req, walletDb, address);
    } catch (error) {
      console.warn('⚠️ wallet_addresses touch failed', error?.message || error);
    }

    // XRP available for fees = balance - base reserve (1 XRP) - owner reserve (0.2 × OwnerCount)
    const XRP_BASE_RESERVE = 1;
    const XRP_OWNER_RESERVE = 0.2;
    const XRP_LOW_THRESHOLD = 0.2;
    const ownerCount = Number.parseInt(accountInfo.result.account_data.OwnerCount, 10) || 0;
    const xrpReserved = XRP_BASE_RESERVE + XRP_OWNER_RESERVE * ownerCount;
    const xrpAvailable = xrpBalance - xrpReserved;
    const xrpLowAlert = Number.isFinite(xrpAvailable) && xrpAvailable <= XRP_LOW_THRESHOLD;

    res.json({
      address,
      xrp: xrpBalance,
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
    res.status(500).json({ error: 'Failed to fetch balance', message: error.message });
  }
});

// ── POST /wallet/session/connect ─────────────────────────────────────────────

router.post('/session/connect', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address } = req.body || {};
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const signature = await requireWalletOwner({ req, res, address });
  if (!signature) return;

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const sessionToken = createSessionToken();
    const sessionTokenHash = hashSessionToken(sessionToken);
    await setWalletActiveState(walletDb, address, true, {
      sessionTokenHash,
      sessionTokenCreatedAt: new Date(),
    });
    res.json({
      address,
      active: true,
      sessionToken,
      sessionTtlMs: WALLET_SESSION_TTL_MS,
    });
  } catch (error) {
    console.error('❌ wallet/session/connect failed', error);
    res.status(500).json({ error: 'Failed to update wallet session' });
  }
});

// ── POST /wallet/session/disconnect ──────────────────────────────────────────

router.post('/session/disconnect', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address, sessionToken } = req.body || {};
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }
  if (!sessionToken) {
    return res.status(400).json({ error: 'Missing sessionToken' });
  }

  try {
    const walletDb = await mongoClient.connectWallet();
    if (!walletDb) {
      return res.status(503).json({ error: 'Database unavailable' });
    }

    const record = await walletDb.collection(WALLET_ADDRESSES_COLLECTION).findOne(
      { address },
      { projection: { sessionTokenHash: 1, sessionTokenCreatedAt: 1 } }
    );
    if (!record?.sessionTokenHash) {
      return res.status(401).json({ error: 'Invalid session token' });
    }
    if (WALLET_SESSION_TTL_MS > 0 && record.sessionTokenCreatedAt) {
      const createdAt = new Date(record.sessionTokenCreatedAt).getTime();
      if (Number.isFinite(createdAt) && Date.now() - createdAt > WALLET_SESSION_TTL_MS) {
        return res.status(401).json({ error: 'Session token expired' });
      }
    }
    if (!matchSessionToken(sessionToken, record.sessionTokenHash)) {
      return res.status(403).json({ error: 'Session token mismatch' });
    }

    await setWalletActiveState(walletDb, address, false, { clearSessionToken: true });
    res.json({ address, active: false });
  } catch (error) {
    console.error('❌ wallet/session/disconnect failed', error);
    res.status(500).json({ error: 'Failed to update wallet session' });
  }
});

// ── GET /wallet/memo-schemas ─────────────────────────────────────────────────

router.get('/memo-schemas', rateLimiters.walletCurrencyLines, (_req, res) => {
  res.json({
    type: XCANNES_MEMO_TYPE,
    format: XCANNES_MEMO_FORMAT,
    schemas: XCANNES_MEMO_SCHEMAS,
    updatedAt: new Date().toISOString(),
  });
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

// ── GET /wallet/onchain/replay ───────────────────────────────────────────────

router.get('/onchain/replay', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address, limit, marker, maxPages } = req.query || {};

  try {
    const allowFullReplay = parseBooleanParam(req.query?.allowFullReplay, true);
    const forceFullReplay = parseBooleanParam(req.query?.forceFullReplay, false);
    const includeRaw = parseBooleanParam(req.query?.includeRaw, false);
    const payload = await buildOnchainReplayPayload({
      address,
      limit,
      marker,
      maxPages,
      currencyCode: null,
      allowFullReplay,
      forceFullReplay,
      includeRaw,
    });
    res.json(payload);
  } catch (error) {
    console.error('❌ wallet/onchain/replay GET failed', error);
    res.status(500).json({ error: 'Failed to replay wallet on-chain history' });
  }
});

// ── GET /wallet/xrpl/payments ────────────────────────────────────────────────

router.get('/xrpl/payments', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address, currencyCode, direction, limit, cursor, marker, days, since, maxPages } = req.query || {};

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

  const normalizedDirection = direction ? String(direction).trim().toLowerCase() : null;
  if (normalizedDirection && normalizedDirection !== 'send' && normalizedDirection !== 'receive') {
    return res.status(400).json({ error: 'Invalid direction (expected send or receive)' });
  }

  const parsedLimit = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 100;

  const parsedPages = Number.parseInt(maxPages, 10);
  const safeMaxPages = Number.isFinite(parsedPages) ? Math.min(Math.max(parsedPages, 1), 10) : 5;

  let sinceDate = null;
  const sinceRaw = since != null ? String(since).trim() : '';
  if (sinceRaw) {
    if (/^\d+$/.test(sinceRaw)) {
      const parsed = Number.parseInt(sinceRaw, 10);
      const msValue = sinceRaw.length <= 10 ? parsed * 1000 : parsed;
      const date = new Date(msValue);
      if (!Number.isFinite(date.getTime())) {
        return res.status(400).json({ error: 'Invalid since parameter' });
      }
      sinceDate = date;
    } else {
      const date = new Date(sinceRaw);
      if (!Number.isFinite(date.getTime())) {
        return res.status(400).json({ error: 'Invalid since parameter' });
      }
      sinceDate = date;
    }
  }

  if (!sinceDate) {
    const daysRaw = days != null ? String(days).trim() : '';
    if (daysRaw) {
      const parsedDays = Number.parseInt(daysRaw, 10);
      if (!Number.isFinite(parsedDays)) {
        return res.status(400).json({ error: 'Invalid days parameter' });
      }
      const safeDays = Math.min(Math.max(parsedDays, 1), 3650);
      sinceDate = new Date(Date.now() - safeDays * 24 * 3600 * 1000);
    }
  }
  if (!sinceDate) {
    sinceDate = computeDateMonthsAgo(WALLET_HISTORY_MONTHS);
  }

  try {
    const payments = [];
    let nextMarker = parseXrplMarkerParam(marker ?? cursor);
    let pagesUsed = 0;
    let stopEarly = false;

    while (payments.length < safeLimit && pagesUsed < safeMaxPages) {
      const pageLimit = Math.min(200, safeLimit - payments.length);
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
        const parsed = parsePaymentForAddress(entry, address);
        if (!parsed) continue;
        if (!parsed.validated) continue;
        if (!parsed.txHash) continue;
        if (!shouldTrackPayment(parsed, { rlusdIssuer: RLUSD_ISSUER })) continue;

        if (normalizedCurrency && parsed.currencyCode !== normalizedCurrency) continue;
        if (normalizedDirection && parsed.direction !== normalizedDirection) continue;

        const createdAt = parsed.createdAt ? new Date(parsed.createdAt) : null;
        if (sinceDate && createdAt && createdAt < sinceDate) {
          stopEarly = true;
          break;
        }

        payments.push(parsed);
        if (payments.length >= safeLimit) break;
      }

      pagesUsed += 1;
      nextMarker = responseMarker;

      if (stopEarly || payments.length >= safeLimit || !nextMarker) {
        break;
      }
    }

    const cursorNext =
      !stopEarly && nextMarker
        ? typeof nextMarker === 'string'
          ? nextMarker
          : JSON.stringify(nextMarker)
        : null;
    const hasMore = Boolean(cursorNext);

    res.json({
      address,
      currencyCode: normalizedCurrency,
      direction: normalizedDirection,
      payments,
      hasMore,
      cursorNext,
      markerNext: cursorNext,
    });
  } catch (error) {
    console.error('❌ wallet/xrpl/payments GET failed', error);
    res.status(500).json({ error: 'Failed to fetch XRPL payments' });
  }
});

module.exports = router;
