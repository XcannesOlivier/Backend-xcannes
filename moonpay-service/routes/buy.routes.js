const express = require('express');
const router = express.Router();
const buyController = require('../controllers/buyController');

/**
 * Routes Buy/Sell MoonPay
 */

// Générer l'URL du widget Buy
router.post('/buy/generate-url', buyController.generateBuyUrl);

// Générer l'URL du widget Sell
router.post('/sell/generate-url', buyController.generateSellUrl);

// Récupérer l'historique des transactions
router.get('/transactions/:walletAddress', buyController.getTransactions);

// Récupérer une transaction spécifique
router.get('/transactions/details/:transactionId', buyController.getTransactionDetails);

// Obtenir les statistiques de transactions
router.get('/transactions/stats/:walletAddress', buyController.getTransactionStats);

module.exports = router;
