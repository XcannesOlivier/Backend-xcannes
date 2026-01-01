const express = require('express');
const router = express.Router();
const webhookController = require('../controllers/webhookController');

/**
 * Routes Webhook MoonPay
 */

// Recevoir les webhooks MoonPay
router.post('/', webhookController.handleWebhook);

// Récupérer les logs de webhooks (admin/debug)
router.get('/logs', webhookController.getWebhookLogs);

// Retraiter un webhook échoué (admin)
router.post('/retry/:logId', webhookController.retryWebhook);

module.exports = router;
