const express = require('express');
const router = express.Router();
const rampController = require('../controllers/rampController');

// Align endpoint shape with moonpay-service to avoid breaking existing patterns.
router.post('/buy/generate-url', rampController.generateBuyUrl);
router.post('/sell/generate-url', rampController.generateSellUrl);

module.exports = router;

