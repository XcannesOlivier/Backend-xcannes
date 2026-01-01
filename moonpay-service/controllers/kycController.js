const moonpayClient = require('../services/moonpayClient');
const KycStatus = require('../models/kycStatus');
const logger = require('../utils/logger');
const { ErrorHandler, asyncHandler } = require('../utils/errorHandler');

/**
 * Controller pour la gestion du KYC MoonPay
 */

/**
 * Vérifier le statut KYC d'un utilisateur
 * GET /kyc/status/:walletAddress
 */
exports.getKycStatus = asyncHandler(async (req, res) => {
  const { walletAddress } = req.params;

  if (!walletAddress) {
    throw new ErrorHandler(400, 'Wallet address is required');
  }

  logger.info(`Checking KYC status for wallet: ${walletAddress}`);

  // Vérifier le cache d'abord
  const cachedStatus = await KycStatus.findByWallet(walletAddress);
  
  // Si cache valide (< 5 minutes) et statut approuvé, retourner le cache
  if (cachedStatus && 
      cachedStatus.status === 'approved' && 
      KycStatus.isCacheValid(cachedStatus, 60)) {
    logger.info(`Returning cached KYC status for wallet: ${walletAddress}`);
    return res.json({
      success: true,
      data: {
        status: cachedStatus.status,
        moonpayCustomerId: cachedStatus.moonpayCustomerId,
        details: cachedStatus.moonpayStatus,
        cached: true,
      },
    });
  }

  // Sinon, interroger MoonPay
  try {
    const kycData = await moonpayClient.getKycStatus(walletAddress);

    // Mettre à jour le cache
    if (cachedStatus) {
      await cachedStatus.updateStatus(kycData.status, kycData.rawCustomer);
    } else {
      await KycStatus.create({
        walletAddress,
        status: kycData.status,
        moonpayCustomerId: kycData.moonpayCustomerId,
        moonpayStatus: kycData.details,
        rawData: kycData.rawCustomer,
      });
    }

    res.json({
      success: true,
      data: {
        status: kycData.status,
        moonpayCustomerId: kycData.moonpayCustomerId,
        details: kycData.details,
        cached: false,
      },
    });
  } catch (error) {
    logger.error(`Error checking KYC status for wallet ${walletAddress}:`, error);
    throw error;
  }
});

/**
 * Générer l'URL du widget KYC MoonPay
 * POST /kyc/generate-url
 */
exports.generateKycUrl = asyncHandler(async (req, res) => {
  const { walletAddress, options = {} } = req.body;

  if (!walletAddress) {
    throw new ErrorHandler(400, 'Wallet address is required');
  }

  logger.info(`Generating KYC URL for wallet: ${walletAddress}`);

  try {
    const url = moonpayClient.generateKycUrl(walletAddress, options);

    res.json({
      success: true,
      data: { url },
    });
  } catch (error) {
    logger.error(`Error generating KYC URL for wallet ${walletAddress}:`, error);
    throw error;
  }
});

/**
 * Forcer le rafraîchissement du statut KYC depuis MoonPay
 * POST /kyc/refresh/:walletAddress
 */
exports.refreshKycStatus = asyncHandler(async (req, res) => {
  const { walletAddress } = req.params;

  if (!walletAddress) {
    throw new ErrorHandler(400, 'Wallet address is required');
  }

  logger.info(`Force refreshing KYC status for wallet: ${walletAddress}`);

  try {
    const kycData = await moonpayClient.getKycStatus(walletAddress);

    // Mettre à jour le cache
    const cachedStatus = await KycStatus.findByWallet(walletAddress);
    if (cachedStatus) {
      await cachedStatus.updateStatus(kycData.status, kycData.rawCustomer);
    } else {
      await KycStatus.create({
        walletAddress,
        status: kycData.status,
        moonpayCustomerId: kycData.moonpayCustomerId,
        moonpayStatus: kycData.details,
        rawData: kycData.rawCustomer,
      });
    }

    res.json({
      success: true,
      data: {
        status: kycData.status,
        moonpayCustomerId: kycData.moonpayCustomerId,
        details: kycData.details,
        refreshed: true,
      },
    });
  } catch (error) {
    logger.error(`Error refreshing KYC status for wallet ${walletAddress}:`, error);
    throw error;
  }
});

/**
 * Obtenir l'historique KYC d'un wallet
 * GET /kyc/history/:walletAddress
 */
exports.getKycHistory = asyncHandler(async (req, res) => {
  const { walletAddress } = req.params;

  if (!walletAddress) {
    throw new ErrorHandler(400, 'Wallet address is required');
  }

  logger.info(`Fetching KYC history for wallet: ${walletAddress}`);

  const kycStatus = await KycStatus.findByWallet(walletAddress);

  if (!kycStatus) {
    return res.json({
      success: true,
      data: {
        status: 'not_started',
        history: [],
      },
    });
  }

  res.json({
    success: true,
    data: {
      status: kycStatus.status,
      moonpayCustomerId: kycStatus.moonpayCustomerId,
      lastChecked: kycStatus.lastCheckedAt,
      approvedAt: kycStatus.approvedAt,
      failedAt: kycStatus.failedAt,
      createdAt: kycStatus.createdAt,
      updatedAt: kycStatus.updatedAt,
    },
  });
});
