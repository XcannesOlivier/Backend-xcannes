/**
 * xrplSwapRoutes.js — Prepare XRPL OfferCreate IOC swaps for XRP↔RLUSD.
 *
 *   POST /wallet/xrpl-swap/prepare
 */

const express = require('express');
const router = express.Router();

const { xrplRequest } = require('../xrplClient');
const { RLUSD_ISSUER } = require('./walletConstants');
const { rateLimiters, isValidXrplAddress } = require('./walletHelpers');
const { decodeXrplCurrencyHex } = require('../../utils/currency');
const { simulateRlusdXrpQuote, normalizeDirection } = require('../xrplDexQuote');
const { fetchRlusdXrpBookOffers } = require('../xrplRlusdXrpBook');
const { buildRlusdXrpSwapTx } = require('../xrplSwapExecution');

function nowIso() {
  return new Date().toISOString();
}

function parsePositiveNumber(value) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : Number.NaN;
}

function checkRlusdTrustline(lines) {
  const entries = Array.isArray(lines) ? lines : [];
  for (const line of entries) {
    const issuer = String(line?.account || '').trim();
    if (issuer !== RLUSD_ISSUER) continue;
    const currency = decodeXrplCurrencyHex(line?.currency);
    if (currency !== 'RLUSD') continue;
    return true;
  }
  return false;
}

router.post('/xrpl-swap/prepare', rateLimiters.xrplQuote, async (req, res) => {
  const address = String(req.body?.address || '').trim();
  const slippageBps = req.body?.slippageBps;
  const amountRlusd = parsePositiveNumber(req.body?.amountRlusd);
  const amountXrp = parsePositiveNumber(req.body?.amountXrp);

  let direction;
  try {
    direction = normalizeDirection(req.body?.direction || 'XRP_TO_RLUSD');
  } catch (error) {
    return res.status(400).json({ error: error.message, timestamp: nowIso() });
  }

  if (!address || !isValidXrplAddress(address)) {
    return res.status(400).json({ error: 'Invalid XRPL address format', timestamp: nowIso() });
  }

  const hasAmountRlusd = Number.isFinite(amountRlusd) && amountRlusd > 0;
  const hasAmountXrp = Number.isFinite(amountXrp) && amountXrp > 0;
  if (hasAmountRlusd === hasAmountXrp) {
    return res.status(400).json({
      error: 'Provide exactly one of amountRlusd or amountXrp',
      timestamp: nowIso(),
    });
  }
  if ((req.body?.amountRlusd != null && !hasAmountRlusd) || (req.body?.amountXrp != null && !hasAmountXrp)) {
    return res.status(400).json({ error: 'Invalid swap amount', timestamp: nowIso() });
  }

  try {
    const accountInfo = await xrplRequest({
      command: 'account_info',
      account: address,
      ledger_index: 'validated',
    });
    const accountData = accountInfo?.result?.account_data;
    if (!accountData) {
      return res.status(404).json({ error: 'Account not found', timestamp: nowIso() });
    }

    if (direction === 'XRP_TO_RLUSD') {
      const accountLines = await xrplRequest({
        command: 'account_lines',
        account: address,
        ledger_index: 'validated',
      });
      if (!checkRlusdTrustline(accountLines?.result?.lines)) {
        return res.status(409).json({
          error: 'Missing RLUSD trustline',
          message: 'Create the RLUSD trustline before swapping XRP to RLUSD.',
          timestamp: nowIso(),
        });
      }
    }

    const book = await fetchRlusdXrpBookOffers({
      direction,
      rlusdIssuer: RLUSD_ISSUER,
      requestFn: xrplRequest,
    });
    const quote = simulateRlusdXrpQuote({
      offers: book.offers,
      direction,
      amountRlusd: hasAmountRlusd ? amountRlusd : null,
      amountXrp: hasAmountXrp ? amountXrp : null,
    });

    if (!quote.liquidityOk || !(Number(quote.xrpAmount) > 0) || !(Number(quote.amountRlusdFilled) > 0)) {
      return res.status(409).json({
        error: 'Insufficient XRPL liquidity',
        quote,
        ledgerIndex: book.ledgerIndex,
        timestamp: nowIso(),
      });
    }

    const prepared = buildRlusdXrpSwapTx({
      account: address,
      direction,
      amountRlusd: hasAmountRlusd ? amountRlusd : null,
      amountXrp: hasAmountXrp ? amountXrp : null,
      slippageBps,
      quote,
      sequence: accountData.Sequence,
      lastLedgerSequence: Number(book.ledgerIndex) > 0 ? Number(book.ledgerIndex) + 4 : null,
      fee: '12',
      rlusdIssuer: RLUSD_ISSUER,
    });

    return res.json({
      success: true,
      direction: prepared.direction,
      mode: prepared.mode,
      slippageBps: prepared.slippageBps,
      ledgerIndex: book.ledgerIndex,
      quote,
      txjson: prepared.txjson,
      timestamp: nowIso(),
    });
  } catch (error) {
    console.error('❌ wallet/xrpl-swap/prepare failed', error);
    const status = Number(error?.status) || 500;
    return res.status(status).json({
      error: 'Failed to prepare XRPL swap',
      ...(process.env.NODE_ENV !== 'production' && { message: error?.message }),
      timestamp: nowIso(),
    });
  }
});

module.exports = router;
