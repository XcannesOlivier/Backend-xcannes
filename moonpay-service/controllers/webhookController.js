const moonpayClient = require('../services/moonpayClient');
const MoonPayTransaction = require('../models/moonpayTransaction');
const KycStatus = require('../models/kycStatus');
const WebhookLog = require('../models/webhookLog');
const {
  normalizeBuyTransaction,
  normalizeSellTransaction,
} = require('../utils/moonpayTransactionNormalization');
const logger = require('../utils/logger');
const { ErrorHandler, asyncHandler } = require('../utils/errorHandler');

/**
 * Controller pour la gestion des webhooks MoonPay
 */

function compactPayload(value) {
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined && entry !== null)
  );
}

function pickTransactionPayload(data = {}) {
  return compactPayload({
    id: data.id,
    externalTransactionId: data.externalTransactionId || data.id,
    status: data.status,
    type: data.type,
    baseCurrencyCode: data.baseCurrencyCode,
    baseCurrencyAmount: data.baseCurrencyAmount,
    quoteCurrencyAmount: data.quoteCurrencyAmount,
    quoteCurrencyCode: data.quoteCurrencyCode,
    currencyCode: data.currencyCode || data.currency?.code,
    feeAmount: data.feeAmount,
    paymentMethod: data.paymentMethod,
    kycStatus: data.kycStatus,
    externalCustomerId: data.externalCustomerId || data.walletAddress,
    depositWalletAddress: data.depositWalletAddress,
    cryptoTransactionId: data.cryptoTransactionId,
  });
}

function pickCustomerPayload(data = {}) {
  return compactPayload({
    id: data.id,
    externalCustomerId: data.externalCustomerId || data.externalId,
    kycStatus: data.kycStatus,
  });
}

function sanitizeWebhookPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { type: 'unknown' };
  }

  const type = payload?.type || 'unknown';
  const id = payload?.id || 'unknown';
  const data = payload?.data || {};
  let sanitizedData = {};

  switch (type) {
    case 'transaction_created':
    case 'transaction_updated':
      sanitizedData = pickTransactionPayload(data);
      break;
    case 'customer_created':
    case 'customer_updated':
      sanitizedData = pickCustomerPayload(data);
      break;
    default:
      sanitizedData = compactPayload({ id: data?.id });
  }

  return compactPayload({
    id,
    type,
    externalTransactionId: sanitizedData?.externalTransactionId,
    data: sanitizedData,
  });
}

function resolveTransactionType(data, fallbackType = 'buy') {
  const value = String(data?.type || '').toLowerCase();
  if (value === 'buy' || value === 'sell') {
    return value;
  }
  return fallbackType;
}

/**
 * Recevoir et traiter les webhooks MoonPay
 * POST /webhook
 */
exports.handleWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['moonpay-signature'] || req.headers['x-moonpay-signature'];
  let payload = req.body;
  let rawBody = req.body;

  if (Buffer.isBuffer(req.body)) {
    rawBody = req.body;
    try {
      payload = JSON.parse(req.body.toString('utf8'));
    } catch (error) {
      logger.error('Invalid webhook payload (JSON parse failed)', {
        error: error.message,
      });
      throw new ErrorHandler(400, 'Invalid webhook payload');
    }
  } else if (typeof req.body === 'string') {
    rawBody = Buffer.from(req.body, 'utf8');
    try {
      payload = JSON.parse(req.body);
    } catch (_) {
      payload = req.body;
    }
  } else {
    rawBody = Buffer.from(JSON.stringify(req.body || {}), 'utf8');
  }

  const eventType = payload?.type || 'unknown';
  const eventId = payload?.id || 'unknown';

  logger.info('Webhook received from MoonPay', {
    type: eventType,
    eventId: eventId,
  });

  // Vérifier la signature du webhook
  const isValid = moonpayClient.verifyWebhookSignature(rawBody, signature);

  const sanitizedPayload = sanitizeWebhookPayload(payload);

  // Logger le webhook (payload minimal, sans headers complets)
  const webhookLog = await WebhookLog.create({
    eventId: eventId,
    eventType: eventType,
    payload: sanitizedPayload,
    signature,
    verified: isValid,
  });

  if (!isValid) {
    logger.error('Invalid webhook signature from MoonPay', {
      eventId: payload.id,
      signature,
    });
    await webhookLog.markProcessed(new Error('Invalid signature'));
    throw new ErrorHandler(401, 'Invalid webhook signature');
  }

  // Traiter le webhook selon son type
  try {
    await processWebhook(payload);
    await webhookLog.markProcessed();

    // Répondre rapidement à MoonPay
    res.status(200).json({ success: true, received: true });
  } catch (error) {
    logger.error('Error processing webhook:', error);
    await webhookLog.markProcessed(error);
    throw error;
  }
});

/**
 * Traiter les différents types de webhooks
 */
async function processWebhook(payload) {
  const { type, data } = payload;

  switch (type) {
    case 'transaction_created':
      await handleTransactionCreated(data);
      break;

    case 'transaction_updated':
      await handleTransactionUpdated(data);
      break;

    case 'customer_created':
      await handleCustomerCreated(data);
      break;

    case 'customer_updated':
      await handleCustomerUpdated(data);
      break;

    default:
      logger.info(`Unhandled webhook type: ${type}`);
  }
}

/**
 * Gérer la création d'une transaction
 */
async function handleTransactionCreated(data) {
  logger.info(`Transaction created: ${data.id}`);

  const resolvedType = resolveTransactionType(data, 'buy');
  const normalized = resolvedType === 'sell'
    ? normalizeSellTransaction(data)
    : normalizeBuyTransaction(data);

  if (normalized.errors.length > 0) {
    logger.error('MoonPay transaction normalization failed', {
      transactionId: data.id,
      type: resolvedType,
      errors: normalized.errors,
    });
    throw new ErrorHandler(422, 'Invalid MoonPay transaction payload', {
      errors: normalized.errors,
    });
  }

  const transaction = await MoonPayTransaction.create({
    moonpayTransactionId: data.id,
    walletAddress: data.walletAddress || data.externalCustomerId,
    externalCustomerId: data.externalCustomerId,
    type: normalized.type, // 'buy' or 'sell'
    status: mapTransactionStatus(data.status),
    fiatCurrency: normalized.fiatCurrency,
    fiatAmount: normalized.fiatAmount,
    fiatFee: data.feeAmount,
    cryptoCurrency: normalized.cryptoCurrency,
    cryptoAmount: normalized.cryptoAmount,
    paymentMethod: data.paymentMethod,
    kycStatus: data.kycStatus,
    rawData: data,
  });

  logger.info(`Transaction saved to database: ${transaction._id}`);
  return transaction;
}

/**
 * Gérer la mise à jour d'une transaction
 */
async function handleTransactionUpdated(data) {
  logger.info(`Transaction updated: ${data.id}, status: ${data.status}`);

  let transaction = await MoonPayTransaction.findOne({
    moonpayTransactionId: data.id,
  });

  if (!transaction) {
    // Si la transaction n'existe pas, la créer
    logger.warn(`Transaction ${data.id} not found in database, creating...`);
    return await handleTransactionCreated(data);
  }

  const resolvedType = resolveTransactionType(data, transaction.type || 'buy');
  const normalized = resolvedType === 'sell'
    ? normalizeSellTransaction(data, { allowPartial: true })
    : normalizeBuyTransaction(data, { allowPartial: true });

  if (normalized.errors.length > 0) {
    logger.error('MoonPay transaction update normalization failed', {
      transactionId: data.id,
      type: resolvedType,
      errors: normalized.errors,
    });
    throw new ErrorHandler(422, 'Invalid MoonPay transaction payload', {
      errors: normalized.errors,
    });
  }

  // Mettre à jour la transaction
  const newStatus = mapTransactionStatus(data.status);
  transaction.status = newStatus;
  transaction.type = normalized.type;
  if (normalized.fiatCurrency) {
    transaction.fiatCurrency = normalized.fiatCurrency;
  }
  if (normalized.fiatAmount !== undefined && normalized.fiatAmount !== null) {
    transaction.fiatAmount = normalized.fiatAmount;
  }
  if (normalized.cryptoCurrency) {
    transaction.cryptoCurrency = normalized.cryptoCurrency;
  }
  if (normalized.cryptoAmount !== undefined && normalized.cryptoAmount !== null) {
    transaction.cryptoAmount = normalized.cryptoAmount;
  }
  if (data.feeAmount !== undefined && data.feeAmount !== null) {
    transaction.fiatFee = data.feeAmount;
  }
  transaction.depositAddress = data.depositWalletAddress || transaction.depositAddress;
  transaction.depositHash = data.cryptoTransactionId || transaction.depositHash;
  transaction.rawData = data;

  // Marquer comme complétée ou échouée si applicable
  if (newStatus === 'completed') {
    transaction.completedAt = new Date();
    logger.info(`Transaction ${data.id} completed`);
  } else if (newStatus === 'failed') {
    transaction.failedAt = new Date();
    logger.warn(`Transaction ${data.id} failed`);
  }

  await transaction.save();

  // TODO: Notifier l'utilisateur via WebSocket
  // await notifyUser(transaction.walletAddress, {
  //   type: 'transaction_updated',
  //   transaction,
  // });

  return transaction;
}

/**
 * Gérer la création d'un customer
 */
async function handleCustomerCreated(data) {
  logger.info(`Customer created: ${data.id}`);

  // Créer ou mettre à jour le statut KYC
  const walletAddress = data.externalId || data.externalCustomerId;

  if (!walletAddress) {
    logger.warn('Customer created without externalCustomerId');
    return;
  }

  const kycStatus = moonpayClient.mapKycStatus(data.kycStatus);

  await KycStatus.findOneAndUpdate(
    { walletAddress },
    {
      walletAddress,
      moonpayCustomerId: data.id,
      status: kycStatus,
      moonpayStatus: data.kycStatus,
      rawData: data,
      lastCheckedAt: new Date(),
    },
    { upsert: true, new: true }
  );

  logger.info(`KYC status saved for wallet: ${walletAddress}`);
}

/**
 * Gérer la mise à jour d'un customer (notamment le KYC)
 */
async function handleCustomerUpdated(data) {
  logger.info(`Customer updated: ${data.id}, KYC status: ${data.kycStatus}`);

  const walletAddress = data.externalId || data.externalCustomerId;

  if (!walletAddress) {
    logger.warn('Customer updated without externalCustomerId');
    return;
  }

  const kycStatus = moonpayClient.mapKycStatus(data.kycStatus);

  const updated = await KycStatus.findOneAndUpdate(
    { walletAddress },
    {
      moonpayCustomerId: data.id,
      status: kycStatus,
      moonpayStatus: data.kycStatus,
      rawData: data,
      lastCheckedAt: new Date(),
      ...(kycStatus === 'approved' && { approvedAt: new Date() }),
      ...(kycStatus === 'failed' && { failedAt: new Date() }),
    },
    { upsert: true, new: true }
  );

  logger.info(`KYC status updated for wallet: ${walletAddress}, new status: ${kycStatus}`);

  // TODO: Notifier l'utilisateur via WebSocket
  // await notifyUser(walletAddress, {
  //   type: 'kyc_updated',
  //   status: kycStatus,
  // });

  return updated;
}

/**
 * Mapper les statuts de transaction MoonPay vers nos statuts internes
 */
function mapTransactionStatus(moonpayStatus) {
  const statusMap = {
    pending: 'pending',
    waitingPayment: 'waitingPayment',
    waitingAuthorization: 'waitingAuthorization',
    completed: 'completed',
    failed: 'failed',
    cancelled: 'cancelled',
  };

  return statusMap[moonpayStatus] || 'pending';
}

/**
 * Récupérer les logs de webhooks (pour debug/audit)
 * GET /webhook/logs
 */
exports.getWebhookLogs = asyncHandler(async (req, res) => {
  const { limit = 50, eventType, processed } = req.query;

  const query = {};
  if (eventType) query.eventType = eventType;
  if (processed !== undefined) query.processed = processed === 'true';

  const logs = await WebhookLog.find(query)
    .sort({ createdAt: -1 })
    .limit(parseInt(limit));

  res.json({
    success: true,
    data: {
      logs,
      count: logs.length,
    },
  });
});

/**
 * Retraiter un webhook échoué
 * POST /webhook/retry/:logId
 */
exports.retryWebhook = asyncHandler(async (req, res) => {
  const { logId } = req.params;

  const log = await WebhookLog.findById(logId);

  if (!log) {
    throw new ErrorHandler(404, 'Webhook log not found');
  }

  if (log.processed && !log.processingError) {
    throw new ErrorHandler(400, 'Webhook already processed successfully');
  }

  logger.info(`Retrying webhook: ${logId}`);

  try {
    await processWebhook(log.payload);
    await log.markProcessed();

    res.json({
      success: true,
      message: 'Webhook reprocessed successfully',
    });
  } catch (error) {
    await log.markProcessed(error);
    throw error;
  }
});
