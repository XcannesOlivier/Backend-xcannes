const moonpayClient = require('../services/moonpayClient');
const MoonPayTransaction = require('../models/moonpayTransaction');
const logger = require('../utils/logger');
const { ErrorHandler, asyncHandler } = require('../utils/errorHandler');
const { normalizeCurrencyCode, XRPL_ASSET_CODES } = require('../../utils/currency');

/**
 * Controller pour la gestion des achats/ventes MoonPay
 */

/**
 * Générer l'URL du widget Buy MoonPay
 * POST /buy/generate-url
 */
exports.generateBuyUrl = asyncHandler(async (req, res) => {
  const {
    walletAddress,
    currencyCode,
    baseCurrencyCode,
    baseCurrencyAmount,
    quoteCurrencyAmount,
    options = {},
  } = req.body;

  if (!walletAddress) {
    throw new ErrorHandler(400, 'Wallet address is required');
  }
  if (!baseCurrencyCode) {
    throw new ErrorHandler(400, 'Base currency code (fiat) is required');
  }
  const normalizedBaseCurrencyCode = normalizeCurrencyCode(String(baseCurrencyCode));
  if (normalizedBaseCurrencyCode && XRPL_ASSET_CODES.has(normalizedBaseCurrencyCode)) {
    throw new ErrorHandler(400, 'Base currency code must be a fiat currency (e.g. USD, EUR)');
  }

  logger.info(`Generating Buy URL for wallet: ${walletAddress}, crypto: ${currencyCode || 'xrp'}`);

  // KYC géré par MoonPay dans le widget: ne pas bloquer la génération d'URL

  try {
    const url = moonpayClient.generateBuyUrl(walletAddress, {
      currencyCode,
      baseCurrencyCode,
      baseCurrencyAmount,
      quoteCurrencyAmount,
      ...options,
    });

    // Logger l'initiation de l'achat (optionnel)
    logger.info(`Buy URL generated successfully for wallet: ${walletAddress}`);

    res.json({
      success: true,
      url,
    });
  } catch (error) {
    logger.error(`Error generating Buy URL for wallet ${walletAddress}:`, error);
    throw error;
  }
});

/**
 * Récupérer la liste des devises fiat MoonPay
 * GET /fiat-currencies
 */
exports.getFiatCurrencies = asyncHandler(async (req, res) => {
  const currencies = await moonpayClient.getFiatCurrencies();

  res.json({
    success: true,
    currencies,
  });
});

/**
 * Get a real-time BUY quote.
 * POST /buy/quote
 */
exports.getBuyQuote = asyncHandler(async (req, res) => {
  const {
    currencyCode = 'xrp',
    baseCurrencyCode,
    quoteCurrencyAmount,
    baseCurrencyAmount,
    paymentMethod,
    areFeesIncluded = true,
    extraFeePercentage = 0,
  } = req.body || {};

  if (!baseCurrencyCode) {
    throw new ErrorHandler(400, 'baseCurrencyCode is required');
  }
  const hasBaseAmount =
    baseCurrencyAmount != null &&
    baseCurrencyAmount !== '' &&
    Number.isFinite(Number(baseCurrencyAmount));
  const hasQuoteAmount =
    quoteCurrencyAmount != null &&
    quoteCurrencyAmount !== '' &&
    Number.isFinite(Number(quoteCurrencyAmount));
  if (hasBaseAmount === hasQuoteAmount) {
    throw new ErrorHandler(400, 'Provide exactly one of baseCurrencyAmount or quoteCurrencyAmount');
  }

  const quote = await moonpayClient.getBuyQuote(currencyCode, {
    baseCurrencyCode: String(baseCurrencyCode).toLowerCase(),
    ...(hasBaseAmount ? { baseCurrencyAmount: Number(baseCurrencyAmount) } : null),
    ...(hasQuoteAmount ? { quoteCurrencyAmount: Number(quoteCurrencyAmount) } : null),
    ...(paymentMethod ? { paymentMethod } : null),
    areFeesIncluded: areFeesIncluded ? 'true' : 'false',
    extraFeePercentage: Number(extraFeePercentage) || 0,
  });

  res.json({ success: true, quote });
});

/**
 * Get a real-time SELL quote.
 * POST /sell/quote
 */
exports.getSellQuote = asyncHandler(async (req, res) => {
  const {
    currencyCode = 'xrp',
    quoteCurrencyCode,
    quoteCurrencyAmount,
    baseCurrencyAmount,
    paymentMethod,
    areFeesIncluded = true,
    extraFeePercentage = 0,
  } = req.body || {};

  if (!quoteCurrencyCode) {
    throw new ErrorHandler(400, 'quoteCurrencyCode is required');
  }
  const hasBaseAmount =
    baseCurrencyAmount != null &&
    baseCurrencyAmount !== '' &&
    Number.isFinite(Number(baseCurrencyAmount));
  const hasQuoteAmount =
    quoteCurrencyAmount != null &&
    quoteCurrencyAmount !== '' &&
    Number.isFinite(Number(quoteCurrencyAmount));
  if (hasBaseAmount === hasQuoteAmount) {
    throw new ErrorHandler(400, 'Provide exactly one of baseCurrencyAmount or quoteCurrencyAmount');
  }

  const quote = await moonpayClient.getSellQuote(currencyCode, {
    quoteCurrencyCode: String(quoteCurrencyCode).toLowerCase(),
    ...(hasBaseAmount ? { baseCurrencyAmount: Number(baseCurrencyAmount) } : null),
    ...(hasQuoteAmount ? { quoteCurrencyAmount: Number(quoteCurrencyAmount) } : null),
    ...(paymentMethod ? { paymentMethod } : null),
    areFeesIncluded: areFeesIncluded ? 'true' : 'false',
    extraFeePercentage: Number(extraFeePercentage) || 0,
  });

  res.json({ success: true, quote });
});

/**
 * Générer l'URL du widget Sell MoonPay
 * POST /sell/generate-url
 */
exports.generateSellUrl = asyncHandler(async (req, res) => {
  const { 
    walletAddress, 
    baseCurrencyCode,      // Crypto à vendre
    quoteCurrencyCode,     // Fiat à recevoir
    baseCurrencyAmount,    // Montant en crypto
    options = {} 
  } = req.body;

  if (!walletAddress) {
    throw new ErrorHandler(400, 'Wallet address is required');
  }
  if (!baseCurrencyCode) {
    throw new ErrorHandler(400, 'Base currency code (crypto) is required');
  }
  if (!quoteCurrencyCode) {
    throw new ErrorHandler(400, 'Quote currency code (fiat) is required');
  }

  logger.info(`Generating Sell URL for wallet: ${walletAddress}, ${baseCurrencyCode} → ${quoteCurrencyCode}`);

  // KYC géré par MoonPay dans le widget: ne pas bloquer la génération d'URL

  try {
    const url = moonpayClient.generateSellUrl({
      walletAddress,
      baseCurrencyCode,
      quoteCurrencyCode,
      baseCurrencyAmount,
      refundWalletAddress: walletAddress,
      ...options,
    });

    logger.info(`Sell URL generated successfully for wallet: ${walletAddress}`);

    res.json({
      success: true,
      url,
      baseCurrencyCode,
      quoteCurrencyCode,
      baseCurrencyAmount,
    });
  } catch (error) {
    logger.error(`Error generating Sell URL for wallet ${walletAddress}:`, error);
    throw error;
  }
});

/**
 * Récupérer l'historique des transactions d'un wallet
 * GET /transactions/:walletAddress
 */
exports.getTransactions = asyncHandler(async (req, res) => {
  const { walletAddress } = req.params;
  const { limit = 50, status, type } = req.query;

  if (!walletAddress) {
    throw new ErrorHandler(400, 'Wallet address is required');
  }

  logger.info(`Fetching transactions for wallet: ${walletAddress}`);

  const query = { walletAddress };
  
  if (status) {
    query.status = status;
  }
  if (type) {
    query.type = type;
  }

  const transactions = await MoonPayTransaction.find(query)
    .sort({ createdAt: -1 })
    .limit(parseInt(limit));

  res.json({
    success: true,
    data: {
      transactions,
      count: transactions.length,
    },
  });
});

/**
 * Récupérer une transaction spécifique
 * GET /transactions/details/:transactionId
 */
exports.getTransactionDetails = asyncHandler(async (req, res) => {
  const { transactionId } = req.params;

  if (!transactionId) {
    throw new ErrorHandler(400, 'Transaction ID is required');
  }

  logger.info(`Fetching transaction details: ${transactionId}`);

  const transaction = await MoonPayTransaction.findOne({
    moonpayTransactionId: transactionId,
  });

  if (!transaction) {
    throw new ErrorHandler(404, 'Transaction not found');
  }

  res.json({
    success: true,
    data: transaction,
  });
});

/**
 * Obtenir les statistiques de transactions d'un wallet
 * GET /transactions/stats/:walletAddress
 */
exports.getTransactionStats = asyncHandler(async (req, res) => {
  const { walletAddress } = req.params;

  if (!walletAddress) {
    throw new ErrorHandler(400, 'Wallet address is required');
  }

  logger.info(`Fetching transaction stats for wallet: ${walletAddress}`);

  const transactions = await MoonPayTransaction.find({ walletAddress });

  const stats = {
    total: transactions.length,
    buy: transactions.filter(t => t.type === 'buy').length,
    sell: transactions.filter(t => t.type === 'sell').length,
    completed: transactions.filter(t => t.status === 'completed').length,
    pending: transactions.filter(t => ['pending', 'waitingPayment', 'waitingAuthorization'].includes(t.status)).length,
    failed: transactions.filter(t => t.status === 'failed').length,
    totalFiatSpent: transactions
      .filter(t => t.type === 'buy' && t.status === 'completed')
      .reduce((sum, t) => sum + (t.fiatAmount || 0), 0),
    totalCryptoReceived: transactions
      .filter(t => t.type === 'buy' && t.status === 'completed')
      .reduce((sum, t) => sum + (t.cryptoAmount || 0), 0),
  };

  res.json({
    success: true,
    data: stats,
  });
});
