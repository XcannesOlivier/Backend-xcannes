const express = require('express');
const router = express.Router();
const buyController = require('../controllers/buyController');

/**
 * Routes Buy/Sell MoonPay
 *
 * Aucune auth session côté moonpay-service :
 * - Les routes generate-url construisent un lien vers le widget MoonPay
 *   (clé publique + adresse wallet publique). MoonPay gère KYC/paiement.
 * - L'historique off-chain est secondaire ; le solde RLUSD vient du ledger XRPL.
 */

// Génération d'URL widget
router.post('/buy/generate-url', buyController.generateBuyUrl);
router.post('/sell/generate-url', buyController.generateSellUrl);

// Quotes temps réel (frais, montants exacts) — server-to-server
router.post('/buy/quote', buyController.getBuyQuote);
router.post('/sell/quote', buyController.getSellQuote);

// Liste officielle des devises fiat MoonPay
router.get('/fiat-currencies', buyController.getFiatCurrencies);

// Historique MoonPay (off-chain)
router.get('/transactions/:walletAddress', buyController.getTransactions);
router.get('/transactions/details/:transactionId', buyController.getTransactionDetails);
router.get('/transactions/stats/:walletAddress', buyController.getTransactionStats);

module.exports = router;
