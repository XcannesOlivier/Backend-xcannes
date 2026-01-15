const express = require('express');
const router = express.Router();
const buyController = require('../controllers/buyController');
const axios = require('axios');
const MoonPayTransaction = require('../models/moonpayTransaction');
const logger = require('../utils/logger');

const XUMM_CHECK_URL = process.env.XUMM_CHECK_URL;
const XUMM_CHECK_TIMEOUT_MS = Number(process.env.XUMM_CHECK_TIMEOUT_MS || 8000);

function resolveXummPayloadUuid(req) {
  const headerValue = req?.headers?.['xumm-uuid'] || req?.headers?.['xumm-payload-uuid'];
  const bodyValue = req?.body?.xummUuid || req?.body?.xummPayloadUuid;
  const queryValue = req?.query?.xummUuid || req?.query?.xummPayloadUuid;
  const value = headerValue || bodyValue || queryValue;
  const trimmed = String(value || '').trim();
  return trimmed ? trimmed : null;
}

function resolveWalletAddress(req) {
  const paramValue = req?.params?.walletAddress;
  const bodyValue = req?.body?.walletAddress;
  const queryValue = req?.query?.walletAddress;
  const value = paramValue || bodyValue || queryValue;
  const trimmed = String(value || '').trim();
  return trimmed ? trimmed : null;
}

async function requireXummAuth(req, res, next) {
  if (!XUMM_CHECK_URL) {
    logger.error('Missing XUMM_CHECK_URL for XUMM auth');
    return res.status(503).json({
      success: false,
      error: 'XUMM auth not configured',
    });
  }

  const uuid = resolveXummPayloadUuid(req);
  if (!uuid) {
    return res.status(401).json({
      success: false,
      error: 'Missing XUMM payload uuid',
    });
  }

  try {
    const response = await axios.get(XUMM_CHECK_URL, {
      params: { uuid },
      timeout: XUMM_CHECK_TIMEOUT_MS,
    });
    const signed = Boolean(response?.data?.signed);
    const expired = Boolean(response?.data?.expired);
    const wallet = response?.data?.wallet;

    if (!signed || expired || !wallet) {
      return res.status(401).json({
        success: false,
        error: 'Invalid XUMM signature',
      });
    }

    const walletParam = resolveWalletAddress(req);
    if (walletParam && walletParam !== wallet) {
      return res.status(403).json({
        success: false,
        error: 'XUMM wallet mismatch',
      });
    }

    req.xummWallet = wallet;
    req.xummUuid = uuid;
    return next();
  } catch (error) {
    logger.error('XUMM auth check failed', {
      message: error?.message,
      status: error?.response?.status,
    });
    return res.status(502).json({
      success: false,
      error: 'Failed to verify XUMM signature',
    });
  }
}

async function ensureTransactionAccess(req, res, next) {
  const transactionId = String(req.params?.transactionId || '').trim();
  if (!transactionId) {
    return res.status(400).json({
      success: false,
      error: 'Transaction ID is required',
    });
  }

  try {
    const tx = await MoonPayTransaction.findOne({
      moonpayTransactionId: transactionId,
    });
    if (!tx) {
      return res.status(404).json({
        success: false,
        error: 'Transaction not found',
      });
    }
    if (tx.walletAddress !== req.xummWallet) {
      return res.status(403).json({
        success: false,
        error: 'XUMM wallet mismatch',
      });
    }
    return next();
  } catch (error) {
    logger.error('Transaction access check failed', {
      message: error?.message,
      transactionId,
    });
    return res.status(500).json({
      success: false,
      error: 'Failed to verify transaction access',
    });
  }
}

/**
 * Routes Buy/Sell MoonPay
 */

// Routes utilisateur: génération d'URL widget (auth XUMM)
router.post('/buy/generate-url', requireXummAuth, buyController.generateBuyUrl);

// Générer l'URL du widget Sell
router.post('/sell/generate-url', requireXummAuth, buyController.generateSellUrl);

// Liste officielle des devises fiat MoonPay
router.get('/fiat-currencies', buyController.getFiatCurrencies);

// Routes utilisateur: historique MoonPay (auth XUMM obligatoire)
router.get('/transactions/:walletAddress', requireXummAuth, buyController.getTransactions);

// Récupérer une transaction spécifique
router.get(
  '/transactions/details/:transactionId',
  requireXummAuth,
  ensureTransactionAccess,
  buyController.getTransactionDetails
);

// Obtenir les statistiques de transactions
router.get(
  '/transactions/stats/:walletAddress',
  requireXummAuth,
  buyController.getTransactionStats
);

module.exports = router;
