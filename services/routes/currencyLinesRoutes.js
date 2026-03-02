/**
 * currencyLinesRoutes.js — Express Router for wallet currency-lines endpoints:
 *   GET  /currency-lines
 *   POST /currency-lines
 *
 * Mounted at /wallet in apiServer.js
 */

const express = require('express');
const router = express.Router();

const {
  rateLimiters,
  isValidXrplAddress,
  normalizeCurrencyCode,
  requireWalletOwner,
  buildOnchainCurrencyLinesPayload,
  enforceOnchainInvariant,
  parseBooleanParam,
} = require('./walletHelpers');

// ── GET /wallet/currency-lines ───────────────────────────────────────────────

router.get('/currency-lines', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address } = req.query;
  if (!address) {
    return res.status(400).json({ error: 'Missing address parameter' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  try {
    const includeInactive =
      String(req.query.includeInactive || '').trim().toLowerCase() === 'true';
    const allowFullReplay = parseBooleanParam(req.query?.allowFullReplay, true);
    const payload = await buildOnchainCurrencyLinesPayload({
      address,
      includeInactive,
      limit: req.query?.limit,
      marker: req.query?.marker,
      maxPages: req.query?.maxPages,
      allowFullReplay,
    });
    res.json(payload);
  } catch (error) {
    console.error('❌ wallet/currency-lines GET failed', error);
    res.status(500).json({ error: 'Failed to fetch wallet currency lines' });
  }
});

// ── POST /wallet/currency-lines ──────────────────────────────────────────────

router.post('/currency-lines', rateLimiters.walletCurrencyLines, async (req, res) => {
  const { address, currencyCode, allocatedRlusd, fxRate, fxSource } = req.body || {};

  if (!address || !currencyCode) {
    return res.status(400).json({ error: 'Missing address or currencyCode' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const normalizedCurrency = normalizeCurrencyCode(currencyCode);
  if (!normalizedCurrency || normalizedCurrency.length < 2 || normalizedCurrency.length > 12) {
    return res.status(400).json({ error: 'Invalid currencyCode format' });
  }

  const allocated = Number.parseFloat(allocatedRlusd);
  if (!Number.isFinite(allocated) || allocated < 0) {
    return res.status(400).json({ error: 'Invalid allocatedRlusd value' });
  }

  const resolvedFxRate =
    fxRate == null || fxRate === ''
      ? null
      : Number.isFinite(Number.parseFloat(fxRate))
      ? Number.parseFloat(fxRate)
      : NaN;

  if (resolvedFxRate !== null && (!Number.isFinite(resolvedFxRate) || resolvedFxRate <= 0)) {
    return res.status(400).json({ error: 'Invalid fxRate value' });
  }

  const resolvedFxSource =
    fxSource == null || fxSource === '' ? null : normalizeCurrencyCode(fxSource);
  if (resolvedFxSource !== null && resolvedFxSource !== 'FAWAZ') {
    return res.status(400).json({ error: 'Invalid fxSource value (expected FAWAZ)' });
  }

  const signature = await requireWalletOwner({ req, res, address });
  if (!signature) return;

  try {
    const payload = await buildOnchainCurrencyLinesPayload({
      address,
      includeInactive: true,
      limit: req.query?.limit,
      marker: req.query?.marker,
      maxPages: req.query?.maxPages,
    });
    if (!enforceOnchainInvariant(payload, res, { action: 'wallet:currency-lines:upsert' })) {
      return;
    }

    res.json({
      success: true,
      address,
      currencyCode: normalizedCurrency,
      ...payload,
    });
  } catch (error) {
    console.error('❌ wallet/currency-lines POST failed', error);
    res.status(500).json({ error: 'Failed to upsert wallet currency line' });
  }
});

module.exports = router;
