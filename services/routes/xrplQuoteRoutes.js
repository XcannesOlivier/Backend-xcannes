/**
 * xrplQuoteRoutes.js — XRPL DEX indicative quotes for RLUSD/XRP.
 *
 *   GET /wallet/rlusd-xrp-quote?amountRlusd=123.45&direction=XRP_TO_RLUSD|RLUSD_TO_XRP
 *   GET /wallet/rlusd-xrp-quote?amountXrp=25&direction=XRP_TO_RLUSD|RLUSD_TO_XRP
 */

const express = require('express');
const router = express.Router();

const { RLUSD_ISSUER } = require('./walletConstants');
const { rateLimiters } = require('./walletHelpers');
const { simulateRlusdXrpQuote, normalizeDirection } = require('../xrplDexQuote');
const { fetchRlusdXrpBookOffers } = require('../xrplRlusdXrpBook');

function nowIso() {
  return new Date().toISOString();
}

router.get('/rlusd-xrp-quote', rateLimiters.xrplQuote, async (req, res) => {
  let direction;
  try {
    direction = normalizeDirection(req.query?.direction || 'XRP_TO_RLUSD');
  } catch (error) {
    return res.status(400).json({ error: error.message, timestamp: nowIso() });
  }

  const amountRlusd =
    req.query?.amountRlusd != null && req.query?.amountRlusd !== ''
      ? Number(req.query?.amountRlusd)
      : null;
  const amountXrp =
    req.query?.amountXrp != null && req.query?.amountXrp !== ''
      ? Number(req.query?.amountXrp)
      : null;

  const hasAmountRlusd = Number.isFinite(amountRlusd) && amountRlusd > 0;
  const hasAmountXrp = Number.isFinite(amountXrp) && amountXrp > 0;
  if (hasAmountRlusd === hasAmountXrp) {
    return res.status(400).json({
      error: 'Provide exactly one of amountRlusd or amountXrp',
      timestamp: nowIso(),
    });
  }
  if ((req.query?.amountRlusd != null && !hasAmountRlusd) || (req.query?.amountXrp != null && !hasAmountXrp)) {
    return res.status(400).json({
      error: 'Invalid quote amount',
      timestamp: nowIso(),
    });
  }

  try {
    const book = await fetchRlusdXrpBookOffers({ direction, rlusdIssuer: RLUSD_ISSUER });
    const quote = simulateRlusdXrpQuote({
      offers: book.offers,
      direction,
      amountRlusd: hasAmountRlusd ? amountRlusd : null,
      amountXrp: hasAmountXrp ? amountXrp : null,
    });

    res.json({
      pair: 'RLUSD/XRP',
      direction: quote.direction,
      requestAmountKind: quote.requestAmountKind,
      rlusdIssuer: RLUSD_ISSUER,
      amountRlusdRequested: quote.amountRlusdRequested,
      amountRlusdFilled: quote.amountRlusdFilled,
      amountXrpRequested: quote.amountXrpRequested,
      amountXrpFilled: quote.amountXrpFilled,
      xrpAmount: quote.xrpAmount,
      liquidityOk: quote.liquidityOk,
      offersUsed: quote.offersUsed,
      bestRlusdPerXrp: quote.bestRlusdPerXrp,
      bestXrpPerRlusd: quote.bestXrpPerRlusd,
      effectiveRlusdPerXrp: quote.effectiveRlusdPerXrp,
      effectiveXrpPerRlusd: quote.effectiveXrpPerRlusd,
      ledgerIndex: book.ledgerIndex,
      timestamp: nowIso(),
    });
  } catch (error) {
    const status = Number(error?.status) || 500;
    if (status >= 500) {
      console.error('❌ wallet/rlusd-xrp-quote failed', error);
    }
    res.status(status).json({
      error: 'Failed to quote RLUSD/XRP',
      ...(process.env.NODE_ENV !== 'production' && { message: error?.message }),
      timestamp: nowIso(),
    });
  }
});

module.exports = router;
