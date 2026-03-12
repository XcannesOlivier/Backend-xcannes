const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const webhookController = require('../controllers/webhookController');
const logger = require('../utils/logger');

const ADMIN_TOKEN = process.env.MOONPAY_ADMIN_TOKEN;

/** Timing-safe token comparison to prevent character-by-character guessing */
function tokenEquals(received, expected) {
  const a = Buffer.from(received, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function requireAdminAuth(req, res, next) {
  if (!ADMIN_TOKEN) {
    logger.error('Missing MOONPAY_ADMIN_TOKEN for admin webhook routes');
    return res.status(503).json({
      success: false,
      error: 'Service temporarily unavailable',
    });
  }

  const authHeader = String(req.headers.authorization || '').trim();
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';
  const headerToken = String(req.headers['x-admin-token'] || '').trim();
  const token = bearerToken || headerToken;

  if (!token || !tokenEquals(token, ADMIN_TOKEN)) {
    return res.status(401).json({
      success: false,
      error: 'Admin access required',
    });
  }

  return next();
}

/**
 * Routes Webhook MoonPay
 */

// Routes publiques: réception webhook MoonPay
router.post('/', webhookController.handleWebhook);

// Routes admin: logs et retry (auth admin uniquement)
router.get('/logs', requireAdminAuth, webhookController.getWebhookLogs);

// Retraiter un webhook échoué (admin)
router.post('/retry/:logId', requireAdminAuth, webhookController.retryWebhook);

module.exports = router;
