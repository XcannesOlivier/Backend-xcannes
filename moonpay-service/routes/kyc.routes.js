const express = require('express');
const router = express.Router();
const kycController = require('../controllers/kycController');

/**
 * Routes KYC MoonPay
 */

// Vérifier le statut KYC
router.get('/status/:walletAddress', kycController.getKycStatus);

// Générer l'URL du widget KYC
router.post('/generate-url', kycController.generateKycUrl);

// Forcer le rafraîchissement du statut KYC
router.post('/refresh/:walletAddress', kycController.refreshKycStatus);

// Obtenir l'historique KYC
router.get('/history/:walletAddress', kycController.getKycHistory);

module.exports = router;
