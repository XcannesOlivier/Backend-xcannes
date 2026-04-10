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
   * Normalize MoonPay widget currency codes.
   *
   * MoonPay distinguishes assets by network via suffixes, e.g.:
   * - rlusd      (Ethereum)
   * - rlusd_xrp  (XRPL / Ripple)
   *
   * XCANNES uses XRPL addresses (r...), so we must target the XRPL variant.
   */
  normalizeWidgetCurrencyCode(value) {
    const code = String(value ?? '').trim().toLowerCase();
    if (!code) return code;
    if (code === 'rlusd') return 'rlusd_xrp';
    return code;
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
    // MoonPay expects the URL query string (including the leading "?") as the HMAC message.
    // Also ensure that all parameter values are URL-encoded *before* signing.
    const queryString = new URLSearchParams(params).toString();
    return this.generateSignature(`?${queryString}`);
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
   * Get a real-time BUY quote for a given crypto currencyCode.
   *
   * MoonPay endpoint:
   *   GET /v3/currencies/{currencyCode}/buy_quote
   *
   * Typical params:
   *   - baseCurrencyCode (fiat) e.g. "usd"
   *   - baseCurrencyAmount (fiat) OR quoteCurrencyAmount (crypto)
   *   - paymentMethod (e.g. "credit_debit_card", "sepa_bank_transfer", "moonpay_balance")
   *   - areFeesIncluded (boolean)
   *   - extraFeePercentage (number)
   */
  async getBuyQuote(currencyCode, params = {}) {
    const code = this.normalizeWidgetCurrencyCode(currencyCode);
    if (!code) throw new Error('currencyCode is required for MoonPay buy quote');
    const search = new URLSearchParams();

    for (const [key, value] of Object.entries(params || {})) {
      if (value === undefined || value === null || value === '') continue;
      search.set(key, String(value));
    }

    const endpoint = `/v3/currencies/${encodeURIComponent(String(code).toLowerCase())}/buy_quote${
      search.toString() ? `?${search.toString()}` : ''
    }`;
    return this.apiRequest('GET', endpoint);
  }

  /**
   * Get a real-time SELL quote for a given crypto currencyCode.
   *
   * MoonPay endpoint:
   *   GET /v3/currencies/{currencyCode}/sell_quote
   *
   * Typical params:
   *   - quoteCurrencyCode (fiat) e.g. "usd"
   *   - baseCurrencyAmount (crypto) OR quoteCurrencyAmount (fiat)
   *   - paymentMethod / payoutMethod (depending on MoonPay capability)
   *   - areFeesIncluded (boolean)
   *   - extraFeePercentage (number)
   */
  async getSellQuote(currencyCode, params = {}) {
    const code = this.normalizeWidgetCurrencyCode(currencyCode);
    if (!code) throw new Error('currencyCode is required for MoonPay sell quote');
    const search = new URLSearchParams();

    for (const [key, value] of Object.entries(params || {})) {
      if (value === undefined || value === null || value === '') continue;
      search.set(key, String(value));
    }

    const endpoint = `/v3/currencies/${encodeURIComponent(String(code).toLowerCase())}/sell_quote${
      search.toString() ? `?${search.toString()}` : ''
    }`;
    return this.apiRequest('GET', endpoint);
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

    const normalizedCurrencyCode = this.normalizeWidgetCurrencyCode(currencyCode);

    const redirect = new URL(`${config.moonpay.redirectUrl}/wallet`);
    redirect.searchParams.set('buy', 'success');
    redirect.searchParams.set('moonpay', 'buy');
    if (options.xcannesFlowId) {
      redirect.searchParams.set('flowId', String(options.xcannesFlowId));
    }

    const params = {
      apiKey: this.apiKey,
      externalCustomerId: walletAddress,
      currencyCode: normalizedCurrencyCode,
      walletAddress: walletAddress,
      colorCode: options.colorCode || config.moonpay.colorCode,
      theme: options.theme || config.moonpay.theme,
      language: options.language || config.moonpay.language,
      redirectURL: redirect.toString(),
      showWalletAddressForm: 'false',
    };

    const walletAddressTag = options.walletAddressTag ?? config.moonpay.walletAddressTag;
    if (walletAddressTag != null && walletAddressTag !== '') {
      params.walletAddressTag = String(walletAddressTag);
    }

    // Amounts: only one side should be prefilled.
    if (baseCurrencyAmount != null && quoteCurrencyAmount != null) {
      throw new Error('Provide either baseCurrencyAmount or quoteCurrencyAmount, not both');
    }

    // Base currency code in MoonPay BUY refers to the fiat currency (ex: USD, EUR).
    if (!baseCurrencyCode) {
      throw new Error('baseCurrencyCode is required for MoonPay buy');
    }
    params.baseCurrencyCode = String(baseCurrencyCode).toLowerCase();
    if (baseCurrencyAmount != null && baseCurrencyAmount !== '') params.baseCurrencyAmount = baseCurrencyAmount;
    if (quoteCurrencyAmount != null && quoteCurrencyAmount !== '') params.quoteCurrencyAmount = quoteCurrencyAmount;

    const queryString = new URLSearchParams(params).toString();
    const signature = this.generateUrlSignature(params);
    // signature must be appended at the end of the URL (MoonPay requirement).
    const url = `${this.widgetUrl}?${queryString}&signature=${encodeURIComponent(signature)}`;
    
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

    const normalizedBaseCurrencyCode = this.normalizeWidgetCurrencyCode(baseCurrencyCode);

    const redirect = new URL(`${config.moonpay.redirectUrl}/wallet`);
    redirect.searchParams.set('sell', 'success');
    redirect.searchParams.set('moonpay', 'sell');
    if (options.xcannesFlowId) {
      redirect.searchParams.set('flowId', String(options.xcannesFlowId));
    }

    const params = {
      apiKey: this.apiKey,
      externalCustomerId: walletAddress,
      baseCurrencyCode: normalizedBaseCurrencyCode,
      quoteCurrencyCode: quoteCurrencyCode.toLowerCase(),
      refundWalletAddress: refundWalletAddress || walletAddress,
      colorCode: options.colorCode || config.moonpay.colorCode,
      theme: options.theme || config.moonpay.theme,
      language: options.language || config.moonpay.language,
      redirectURL: redirect.toString(),
    };

    if (baseCurrencyAmount) {
      params.baseCurrencyAmount = baseCurrencyAmount;
    }

    const queryString = new URLSearchParams(params).toString();
    const signature = this.generateUrlSignature(params);

    // URL pour sell est différente
    const sellUrl = this.widgetUrl.replace('buy', 'sell');
    // signature must be appended at the end of the URL (MoonPay requirement).
    const url = `${sellUrl}?${queryString}&signature=${encodeURIComponent(signature)}`;
    
    logger.info(`Generated Sell URL for wallet: ${walletAddress}, currency: ${baseCurrencyCode} → ${quoteCurrencyCode}`);
    return url;
  }

  /**
   * Récupérer la liste officielle des devises fiat MoonPay
   */
  async getFiatCurrencies() {
    // Public endpoint: do not send API-key/signature headers.
    // Some MoonPay edges return 4xx if "auth" headers are present but invalid,
    // even though the endpoint is otherwise public.
    const url = `${this.baseUrl}/v3/currencies?type=fiat`;
    let response;
    try {
      const res = await axios.get(url, {
        headers: {
          Accept: "application/json",
        },
      });
      response = res.data;
    } catch (error) {
      logger.error("MoonPay API Error: GET /v3/currencies?type=fiat", {
        status: error.response?.status,
        message: error.response?.data?.message || error.message,
        data: error.response?.data,
      });
      throw new ErrorHandler(
        error.response?.status || 500,
        `MoonPay API Error: ${error.response?.data?.message || error.message}`,
        error.response?.data,
      );
    }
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
