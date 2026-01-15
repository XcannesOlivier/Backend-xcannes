const crypto = require('crypto');
const axios = require('axios');
const config = require('../config/moonpay.config');
const logger = require('../utils/logger');
const { ErrorHandler } = require('../utils/errorHandler');

/**
 * Client centralisé pour communiquer avec l'API MoonPay
 */
class MoonPayClient {
  constructor() {
    this.apiKey = config.moonpay.apiKey;
    this.secretKey = config.moonpay.secretKey;
    this.baseUrl = config.moonpay.baseUrl;
    this.widgetUrl = config.moonpay.widgetUrl;
    this.webhookSecret = config.security?.webhookSecret;

    logger.info('MoonPay webhook secret env var required: MOONPAY_WEBHOOK_SECRET');
    if (!this.webhookSecret) {
      logger.error('Missing MOONPAY_WEBHOOK_SECRET: webhook signature verification cannot start');
      throw new Error('MOONPAY_WEBHOOK_SECRET is required');
    }

    if (!this.apiKey || !this.secretKey) {
      throw new Error('MoonPay API credentials are not configured');
    }
  }

  /**
   * Générer une signature HMAC-SHA256 pour authentifier les requêtes
   */
  generateSignature(data) {
    return crypto
      .createHmac('sha256', this.secretKey)
      .update(data)
      .digest('base64');
  }

  /**
   * Générer une signature pour les URLs de widget
   */
  generateUrlSignature(params) {
    const queryString = new URLSearchParams(params).toString();
    return this.generateSignature(queryString);
  }

  /**
   * Générer une signature pour les appels API
   */
  generateApiSignature(method, path, body = '') {
    const timestamp = Date.now();
    const message = `${timestamp}${method}${path}${body}`;
    const signature = crypto
      .createHmac('sha256', this.secretKey)
      .update(message)
      .digest('hex');

    return { signature, timestamp };
  }

  /**
   * Effectuer une requête à l'API MoonPay
   */
  async apiRequest(method, endpoint, data = null) {
    const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${this.baseUrl}${path}`;
    const body = data ? JSON.stringify(data) : '';
    const { signature, timestamp } = this.generateApiSignature(method, path, body);

    try {
      logger.info(`MoonPay API Request: ${method} ${endpoint}`);

      const response = await axios({
        method,
        url,
        data,
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': this.apiKey,
          'X-Signature': signature,
          'X-Timestamp': timestamp.toString(),
        },
      });

      logger.info(`MoonPay API Response: ${method} ${endpoint} - Status ${response.status}`);
      return response.data;
    } catch (error) {
      logger.error(`MoonPay API Error: ${method} ${endpoint}`, {
        status: error.response?.status,
        message: error.response?.data?.message || error.message,
        data: error.response?.data,
      });

      throw new ErrorHandler(
        error.response?.status || 500,
        `MoonPay API Error: ${error.response?.data?.message || error.message}`,
        error.response?.data
      );
    }
  }

  /**
   * Récupérer les informations d'un customer par son ID externe
   */
  async getCustomer(externalCustomerId) {
    try {
      return await this.apiRequest('GET', `/v3/customers/${encodeURIComponent(externalCustomerId)}`);
    } catch (error) {
      if (error.statusCode === 404) {
        // Customer n'existe pas encore
        return null;
      }
      throw error;
    }
  }

  /**
   * Récupérer le statut KYC d'un customer
   */
  async getKycStatus(walletAddress) {
    const customer = await this.getCustomer(walletAddress);
    
    if (!customer) {
      return {
        status: 'not_started',
        message: 'Customer not found',
      };
    }

    return {
      status: this.mapKycStatus(customer.kycStatus),
      moonpayCustomerId: customer.id,
      details: customer.kycStatus,
      rawCustomer: customer,
    };
  }

  /**
   * Mapper les statuts KYC MoonPay vers nos statuts internes
   */
  mapKycStatus(moonpayStatus) {
    const statusMap = {
      not_started: 'not_started',
      pending: 'pending',
      manual_review: 'pending',
      approved: 'approved',
      verified: 'approved',
      failed: 'failed',
      rejected: 'failed',
    };

    return statusMap[moonpayStatus] || 'not_started';
  }

  /**
   * Générer une URL signée pour le widget KYC
   */
  generateKycUrl(walletAddress, options = {}) {
    const params = {
      apiKey: this.apiKey,
      externalCustomerId: walletAddress,
      mode: 'kyc_only',
      colorCode: options.colorCode || config.moonpay.colorCode,
      theme: options.theme || config.moonpay.theme,
      language: options.language || config.moonpay.language,
      redirectURL: `${config.moonpay.redirectUrl}/wallet?kyc=complete`,
      showWalletAddressForm: 'false',
    };

    const signature = this.generateUrlSignature(params);
    params.signature = signature;

    const url = `${this.widgetUrl}?${new URLSearchParams(params).toString()}`;
    
    logger.info(`Generated KYC URL for wallet: ${walletAddress}`);
    return url;
  }

  /**
   * Générer une URL signée pour le widget Buy
   */
  generateBuyUrl(walletAddress, options = {}) {
    const {
      currencyCode = 'xrp',
      baseCurrencyCode,
      baseCurrencyAmount,
      quoteCurrencyAmount,
    } = options;

    const params = {
      apiKey: this.apiKey,
      externalCustomerId: walletAddress,
      currencyCode: currencyCode.toLowerCase(),
      walletAddress: walletAddress,
      colorCode: options.colorCode || config.moonpay.colorCode,
      theme: options.theme || config.moonpay.theme,
      language: options.language || config.moonpay.language,
      redirectURL: `${config.moonpay.redirectUrl}/wallet?buy=success`,
      showWalletAddressForm: 'false',
    };

    // Ajouter le montant si spécifié
    if (!baseCurrencyCode) {
      throw new Error('baseCurrencyCode is required for MoonPay buy');
    }
    params.baseCurrencyCode = baseCurrencyCode.toLowerCase();
    if (baseCurrencyAmount) {
      params.baseCurrencyAmount = baseCurrencyAmount;
    }
    if (quoteCurrencyAmount) {
      params.quoteCurrencyAmount = quoteCurrencyAmount;
    }

    const signature = this.generateUrlSignature(params);
    params.signature = signature;

    const url = `${this.widgetUrl}?${new URLSearchParams(params).toString()}`;
    
    logger.info(`Generated Buy URL for wallet: ${walletAddress}, currency: ${currencyCode}`);
    return url;
  }

  /**
   * Générer une URL signée pour le widget Sell
   */
  generateSellUrl(options = {}) {
    const {
      walletAddress,
      baseCurrencyCode = 'xrp',       // Crypto à vendre
      quoteCurrencyCode = 'usd',       // Fiat à recevoir
      baseCurrencyAmount,              // Montant en crypto
      refundWalletAddress,
    } = options;

    const params = {
      apiKey: this.apiKey,
      externalCustomerId: walletAddress,
      baseCurrencyCode: baseCurrencyCode.toLowerCase(),
      quoteCurrencyCode: quoteCurrencyCode.toLowerCase(),
      refundWalletAddress: refundWalletAddress || walletAddress,
      colorCode: options.colorCode || config.moonpay.colorCode,
      theme: options.theme || config.moonpay.theme,
      language: options.language || config.moonpay.language,
      redirectURL: `${config.moonpay.redirectUrl}/wallet?sell=success`,
    };

    if (baseCurrencyAmount) {
      params.baseCurrencyAmount = baseCurrencyAmount;
    }

    const signature = this.generateUrlSignature(params);
    params.signature = signature;

    // URL pour sell est différente
    const sellUrl = this.widgetUrl.replace('buy', 'sell');
    const url = `${sellUrl}?${new URLSearchParams(params).toString()}`;
    
    logger.info(`Generated Sell URL for wallet: ${walletAddress}, currency: ${baseCurrencyCode} → ${quoteCurrencyCode}`);
    return url;
  }

  /**
   * Récupérer la liste officielle des devises fiat MoonPay
   */
  async getFiatCurrencies() {
    const response = await this.apiRequest('GET', '/v3/currencies?type=fiat');
    const list = Array.isArray(response)
      ? response
      : response?.data || response?.currencies || [];
    const items = Array.isArray(list) ? list : [];
    const hasType = items.some(
      (item) =>
        item?.type ||
        item?.isFiat !== undefined ||
        item?.is_fiat !== undefined
    );
    const fiatItems = hasType
      ? items.filter(
          (item) =>
            item?.type === 'fiat' ||
            item?.isFiat === true ||
            item?.is_fiat === true
        )
      : items;

    return fiatItems
      .map((item) => ({
        code: item.code,
        name: item.name,
        type: item.type || (item.isFiat || item.is_fiat ? 'fiat' : undefined),
        minBuyAmount:
          item.minBuyAmount ??
          item.min_buy_amount ??
          item.minAmount ??
          item.min_amount,
        maxBuyAmount:
          item.maxBuyAmount ??
          item.max_buy_amount ??
          item.maxAmount ??
          item.max_amount,
        minSellAmount: item.minSellAmount ?? item.min_sell_amount,
        maxSellAmount: item.maxSellAmount ?? item.max_sell_amount,
        precision: item.precision,
        symbol: item.symbol,
      }))
      .filter((item) => item.code);
  }

  /**
   * Vérifier la signature d'un webhook MoonPay
   */
  verifyWebhookSignature(rawBody, signatureHeader) {
    if (!rawBody || !signatureHeader) return false;
    const bodyBuffer = Buffer.isBuffer(rawBody)
      ? rawBody
      : Buffer.from(String(rawBody), 'utf8');
    const expectedSignature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(bodyBuffer)
      .digest('hex');
    const signatures = this.extractSignatureValues(signatureHeader);
    return signatures.some((candidate) =>
      this.timingSafeEqualHex(expectedSignature, candidate)
    );
  }

  extractSignatureValues(signatureHeader) {
    if (!signatureHeader) return [];
    const raw = String(signatureHeader).trim();
    if (!raw) return [];
    const parts = raw.split(',').map((part) => part.trim()).filter(Boolean);
    const values = [];
    for (const part of parts) {
      const [key, value] = part.split('=');
      if (value && /^(v1|signature|sig)$/i.test(key.trim())) {
        values.push(value.trim());
      }
    }
    if (values.length === 0) {
      values.push(raw);
    }
    return values;
  }

  timingSafeEqualHex(expected, candidate) {
    const expectedClean = String(expected || '').trim().toLowerCase();
    const candidateClean = String(candidate || '').trim().toLowerCase();
    if (!expectedClean || !candidateClean) return false;
    if (!/^[0-9a-f]+$/i.test(candidateClean)) return false;
    if (expectedClean.length !== candidateClean.length) return false;
    const expectedBuf = Buffer.from(expectedClean, 'hex');
    const candidateBuf = Buffer.from(candidateClean, 'hex');
    if (expectedBuf.length !== candidateBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, candidateBuf);
  }
}

// Export singleton
module.exports = new MoonPayClient();
