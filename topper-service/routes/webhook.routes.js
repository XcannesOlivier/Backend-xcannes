const express = require('express');
const router = express.Router();

const webhookController = require('../controllers/webhookController');

// NOTE: This endpoint expects a RAW body buffer (see server.js body-parser setup).
router.post('/', webhookController.handleTopperWebhook);

module.exports = router;

