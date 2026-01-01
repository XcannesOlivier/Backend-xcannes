const express = require('express');
const router = express.Router();
const moonpayClient = require('../services/moonpayClient');
const logger = require('../utils/logger');

/**
 * POST /api/sell/generate-url
 * Génère une URL signée pour vendre des cryptos avec MoonPay
 */
router.post('/sell/generate-url', async (req, res, next) => {
  try {
    const { 
      walletAddress, 
      baseCurrencyCode,      // Crypto à vendre (ex: XRP, BTC)
      quoteCurrencyCode,     // Fiat à recevoir (ex: USD, EUR)
      baseCurrencyAmount,    // Montant en crypto
      options = {}
    } = req.body;

    // Validation
    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Wallet address is required',
      });
    }

    if (!baseCurrencyCode) {
      return res.status(400).json({
        success: false,
        error: 'Base currency code (crypto) is required',
      });
    }

    logger.info('Generating MoonPay sell URL', {
      walletAddress,
      baseCurrencyCode,
      quoteCurrencyCode,
      baseCurrencyAmount,
    });

    // Générer l'URL de vente avec MoonPay
    const sellUrl = await moonpayClient.generateSellUrl({
      walletAddress,
      baseCurrencyCode: baseCurrencyCode.toLowerCase(),
      quoteCurrencyCode: quoteCurrencyCode?.toLowerCase() || 'usd',
      baseCurrencyAmount,
      refundWalletAddress: walletAddress, // Adresse de retour en cas d'échec
      ...options,
    });

    logger.info('MoonPay sell URL generated successfully', { walletAddress });

    return res.status(200).json({
      success: true,
      url: sellUrl,
      baseCurrencyCode,
      quoteCurrencyCode,
      baseCurrencyAmount,
    });
  } catch (error) {
    logger.error('Error generating sell URL:', error);
    next(error);
  }
});

module.exports = router;
