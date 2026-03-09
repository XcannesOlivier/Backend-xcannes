const express = require('express');
const router = express.Router();
const buyController = require('../controllers/buyController');
const crypto = require('crypto');
const mongoose = require('mongoose');
const MoonPayTransaction = require('../models/moonpayTransaction');
const logger = require('../utils/logger');

const WALLET_SESSION_TTL_MS = Number(process.env.WALLET_SESSION_TTL_MS || 60 * 60 * 1000);
const WALLET_ADDRESSES_COLLECTION = 'wallet_addresses';
const WALLET_DB_NAME = process.env.MONGODB_WALLET_DB_NAME || 'xcannes_wallet';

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

function resolveWalletAuthToken(req) {
  const headerValue = req?.headers?.['x-wallet-auth-token'] || req?.headers?.['wallet-auth-token'];
  const bodyValue = req?.body?.walletAuthToken;
  const queryValue = req?.query?.walletAuthToken;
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

async function requireWalletAuth(req, res, next) {
  const walletAddress = resolveWalletAddress(req);
  if (!walletAddress) {
    return res.status(400).json({
      success: false,
      error: 'Missing wallet address',
    });
  }

  const token = resolveWalletAuthToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Missing wallet auth token',
    });
  }

  try {
    const db = mongoose.connection.useDb(WALLET_DB_NAME);
    const record = await db.collection(WALLET_ADDRESSES_COLLECTION).findOne(
      { address: walletAddress },
      { projection: { sessionTokenHash: 1, sessionTokenCreatedAt: 1, active: 1 } }
    );

    if (!record?.sessionTokenHash) {
      return res.status(401).json({
        success: false,
        error: 'No active wallet session',
      });
    }

    if (WALLET_SESSION_TTL_MS > 0 && record.sessionTokenCreatedAt) {
      const createdAt = new Date(record.sessionTokenCreatedAt).getTime();
      if (Number.isFinite(createdAt) && Date.now() - createdAt > WALLET_SESSION_TTL_MS) {
        return res.status(401).json({
          success: false,
          error: 'Wallet session expired',
        });
      }
    }

    if (!matchSessionToken(token, record.sessionTokenHash)) {
      return res.status(403).json({
        success: false,
        error: 'Invalid wallet auth token',
      });
    }

    req.walletAddress = walletAddress;
    req.walletAuthToken = token;
    return next();
  } catch (error) {
    logger.error('Wallet auth check failed', {
      message: error?.message,
    });
    return res.status(502).json({
      success: false,
      error: 'Failed to verify wallet session',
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
    if (tx.walletAddress !== req.walletAddress) {
      return res.status(403).json({
        success: false,
        error: 'Wallet address mismatch',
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

// Routes utilisateur: génération d'URL widget (wallet session auth)
router.post('/buy/generate-url', requireWalletAuth, buyController.generateBuyUrl);

// Générer l'URL du widget Sell
router.post('/sell/generate-url', requireWalletAuth, buyController.generateSellUrl);

// Liste officielle des devises fiat MoonPay
router.get('/fiat-currencies', buyController.getFiatCurrencies);

// Routes utilisateur: historique MoonPay (wallet session auth)
router.get('/transactions/:walletAddress', requireWalletAuth, buyController.getTransactions);

// Récupérer une transaction spécifique
router.get(
  '/transactions/details/:transactionId',
  requireWalletAuth,
  ensureTransactionAccess,
  buyController.getTransactionDetails
);

// Obtenir les statistiques de transactions
router.get(
  '/transactions/stats/:walletAddress',
  requireWalletAuth,
  buyController.getTransactionStats
);

module.exports = router;
