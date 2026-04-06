/**
 * xrplQuoteRoutes.js — XRPL DEX indicative quotes for RLUSD/XRP.
 *
 *   GET /wallet/rlusd-xrp-quote?amountRlusd=123.45&direction=XRP_TO_RLUSD|RLUSD_TO_XRP
 */

const express = require('express');
const router = express.Router();

const { xrplRequest } = require('../xrplClient');
const { RLUSD_ISSUER } = require('./walletConstants');
const { rateLimiters } = require('./walletHelpers');
const { simulateRlusdXrpQuote } = require('../xrplDexQuote');
const { encodeXrplCurrencyCode } = require('../../utils/currency');

const BOOK_CACHE_TTL_MS = Number.parseInt(process.env.XRPL_BOOK_CACHE_TTL_MS || '3000', 10);
const BOOK_LIMIT = Number.parseInt(process.env.XRPL_BOOK_LIMIT || '40', 10);

const bookCache = new Map(); // key -> { ts, offers, ledgerIndex }

function nowIso() {
  return new Date().toISOString();
}

async function fetchBookOffers(direction) {
  const key = String(direction || '').toUpperCase();
  const cached = bookCache.get(key);
  const now = Date.now();
  if (cached && now - cached.ts < BOOK_CACHE_TTL_MS) {
    return cached;
  }

  const normalized = String(direction || '').trim().toUpperCase();
  const rlusd = { currency: encodeXrplCurrencyCode('RLUSD'), issuer: RLUSD_ISSUER };
  const xrp = { currency: 'XRP' };

  let takerGets;
  let takerPays;

  if (normalized === 'XRP_TO_RLUSD') {
    takerGets = rlusd;
    takerPays = xrp;
  } else if (normalized === 'RLUSD_TO_XRP') {
    takerGets = xrp;
    takerPays = rlusd;
  } else {
    const error = new Error('Invalid direction');
    error.status = 400;
    throw error;
  }

  const result = await xrplRequest({
    command: 'book_offers',
    taker_gets: takerGets,
    taker_pays: takerPays,
    ledger_index: 'validated',
    limit: BOOK_LIMIT,
  });

  const offers = result?.result?.offers || [];
  const ledgerIndex =
    Number(result?.result?.ledger_index ?? result?.result?.ledger_current_index) || null;

  const payload = { ts: now, offers, ledgerIndex };
  bookCache.set(key, payload);
  return payload;
}

router.get('/rlusd-xrp-quote', rateLimiters.xrplQuote, async (req, res) => {
  const direction = String(req.query?.direction || 'XRP_TO_RLUSD').trim().toUpperCase();
  const amountRlusd = Number(req.query?.amountRlusd);

  if (!Number.isFinite(amountRlusd) || amountRlusd <= 0) {
    return res.status(400).json({ error: 'Invalid amountRlusd' });
  }

  try {
    const book = await fetchBookOffers(direction);
    const quote = simulateRlusdXrpQuote({
      offers: book.offers,
      direction,
      amountRlusd,
    });

    res.json({
      pair: 'RLUSD/XRP',
      direction: quote.direction,
      rlusdIssuer: RLUSD_ISSUER,
      amountRlusdRequested: quote.amountRlusdRequested,
      amountRlusdFilled: quote.amountRlusdFilled,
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
