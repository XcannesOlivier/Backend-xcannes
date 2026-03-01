/**
 * convertRoutes.js — Express Router for wallet conversion endpoint:
 *   POST /convert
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
} = require('./walletHelpers');

// ── POST /wallet/convert ─────────────────────────────────────────────────────

router.post('/convert', rateLimiters.walletCurrencyLines, async (req, res) => {
  const {
    address,
    fromCurrencyCode,
    toCurrencyCode,
    amountRlusd,
    fromFxRate,
    fromFxSource,
    toFxRate,
    toFxSource,
  } = req.body || {};

  if (!address || !fromCurrencyCode || !toCurrencyCode) {
    return res.status(400).json({ error: 'Missing address, fromCurrencyCode or toCurrencyCode' });
  }
  if (!isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format' });
  }

  const fromCurrency = normalizeCurrencyCode(fromCurrencyCode);
  const toCurrency = normalizeCurrencyCode(toCurrencyCode);
  if (!fromCurrency || !toCurrency || fromCurrency.length < 2 || toCurrency.length < 2) {
    return res.status(400).json({ error: 'Invalid currency codes' });
  }
  if (fromCurrency === toCurrency) {
    return res.status(400).json({ error: 'fromCurrencyCode and toCurrencyCode must be different' });
  }

  const amount = Number.parseFloat(amountRlusd);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Invalid amountRlusd value' });
  }

  const parseOptionalPositiveNumber = (value) => {
    if (value == null || value === '') return null;
    const parsed = Number.parseFloat(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return NaN;
    return parsed;
  };

  const resolveFxRateFrom = parseOptionalPositiveNumber(fromFxRate);
  if (resolveFxRateFrom !== null && !Number.isFinite(resolveFxRateFrom)) {
    return res.status(400).json({ error: 'Invalid fromFxRate value' });
  }

  const resolveFxRateTo = parseOptionalPositiveNumber(toFxRate);
  if (resolveFxRateTo !== null && !Number.isFinite(resolveFxRateTo)) {
    return res.status(400).json({ error: 'Invalid toFxRate value' });
  }

  const normalizeOptionalFxSource = (value) => {
    if (value == null || value === '') return null;
    const normalized = normalizeCurrencyCode(value);
    if (normalized !== 'FAWAZ') return NaN;
    return normalized;
  };

  const resolvedFromFxSource = normalizeOptionalFxSource(fromFxSource);
  if (resolvedFromFxSource !== null && resolvedFromFxSource !== 'FAWAZ') {
    return res.status(400).json({ error: 'Invalid fromFxSource value (expected FAWAZ)' });
  }

  const resolvedToFxSource = normalizeOptionalFxSource(toFxSource);
  if (resolvedToFxSource !== null && resolvedToFxSource !== 'FAWAZ') {
    return res.status(400).json({ error: 'Invalid toFxSource value (expected FAWAZ)' });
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
    if (!enforceOnchainInvariant(payload, res, { action: 'wallet:convert' })) {
      return;
    }

    const epsilon = 1e-9;
    const linesByCurrency = new Map(
      (payload?.lines || []).map((line) => [String(line?.currencyCode || '').toUpperCase(), line])
    );

    if (fromCurrency === 'RLUSD') {
      const unallocated = Number(payload?.unallocatedRlusd);
      if (Number.isFinite(unallocated) && unallocated + epsilon < amount) {
        return res.status(409).json({
          error: 'Insufficient unallocated RLUSD to allocate',
          rlusdOnChain: payload?.rlusdOnChain ?? null,
          totalAllocatedRlusd: Number(payload?.totalAllocatedRlusd ?? 0),
          unallocatedRlusd: unallocated,
          totalFeesRlusd: payload?.totalFeesRlusd ?? null,
          requestedAmountRlusd: amount,
          excessRequestedRlusd: amount - unallocated,
        });
      }
    } else {
      const line = linesByCurrency.get(fromCurrency);
      if (!line || line.active === false) {
        return res.status(409).json({ error: 'Source currency line is not active' });
      }
      const available = Number(line?.allocatedRlusd ?? 0);
      if (Number.isFinite(available) && available + epsilon < amount) {
        return res.status(409).json({
          error: 'Insufficient allocated RLUSD in fromCurrencyCode',
          fromCurrencyCode: fromCurrency,
          availableAllocatedRlusd: available,
          requestedAmountRlusd: amount,
        });
      }
    }

    if (toCurrency !== 'RLUSD') {
      const line = linesByCurrency.get(toCurrency);
      if (!line || line.active === false) {
        return res.status(409).json({ error: 'Target currency line is not active' });
      }
    }

    return res.json({
      success: true,
      address,
      fromCurrencyCode: fromCurrency,
      toCurrencyCode: toCurrency,
      amountRlusd: amount,
      ...payload,
    });
  } catch (error) {
    console.error('❌ wallet/convert POST failed', error);
    res.status(500).json({ error: 'Failed to convert wallet allocations' });
  }
});

module.exports = router;
