const topperClient = require('../services/topperClient');
const logger = require('../utils/logger');
const { ErrorHandler, asyncHandler } = require('../utils/errorHandler');

exports.generateBuyUrl = asyncHandler(async (req, res) => {
  const { walletAddress, currencyCode, baseCurrencyCode, baseCurrencyAmount, quoteCurrencyAmount, options, walletLabel } =
    req.body || {};

  if (!walletAddress) throw new ErrorHandler(400, 'Wallet address is required');
  if (!baseCurrencyCode) throw new ErrorHandler(400, 'Base currency code (fiat) is required');

  logger.info('Generating Topper Buy URL', { walletAddress });

  const url = await topperClient.generateBuyUrl(walletAddress, {
    currencyCode,
    baseCurrencyCode,
    baseCurrencyAmount,
    quoteCurrencyAmount,
    options,
    walletLabel,
  });

  res.json({ success: true, url });
});

exports.generateSellUrl = asyncHandler(async (req, res) => {
  const { walletAddress, baseCurrencyCode, quoteCurrencyCode, baseCurrencyAmount, quoteCurrencyAmount, options } = req.body || {};

  if (!walletAddress) throw new ErrorHandler(400, 'Wallet address is required');
  if (!baseCurrencyCode) throw new ErrorHandler(400, 'Base currency code (crypto) is required');
  if (!quoteCurrencyCode) throw new ErrorHandler(400, 'Quote currency code (fiat) is required');

  logger.info('Generating Topper Sell URL', { walletAddress });

  const url = await topperClient.generateSellUrl({
    walletAddress,
    baseCurrencyCode,
    quoteCurrencyCode,
    baseCurrencyAmount,
    quoteCurrencyAmount,
    options,
  });

  res.json({ success: true, url });
});

