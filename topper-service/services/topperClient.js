const { createPrivateKey, randomUUID } = require('crypto');
const { promisify } = require('util');
const jsonwebtoken = require('jsonwebtoken');
const config = require('../config/topper.config');
const logger = require('../utils/logger');
const { ErrorHandler } = require('../utils/errorHandler');

function normalizeEnvString(value) {
  if (value == null) return '';
  return String(value).trim();
}

function formatAmount(value) {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  // Topper examples use string amounts; keep as normalized string.
  return parsed.toString();
}

function tryParseJson(value) {
  const raw = normalizeEnvString(value);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function createBootstrapTokenSigner({ widgetId, keyId, privateJwk }) {
  const jwkObject = typeof privateJwk === 'string' ? tryParseJson(privateJwk) : privateJwk;
  if (!widgetId || !keyId || !jwkObject) return null;

  const privateKey = createPrivateKey({ format: 'jwk', key: jwkObject });
  const options = {
    algorithm: jwkObject.alg,
    keyid: keyId,
    header: { typ: 'JWT' },
  };
  const signJwt = promisify(jsonwebtoken.sign);

  return async (claims) => {
    const payload = {
      ...(claims || {}),
      sub: widgetId,
      jti: claims?.jti || randomUUID(),
    };
    return await signJwt(payload, privateKey, options);
  };
}

class TopperClient {
  constructor() {
    this.enabled = Boolean(config.topper.enabled);
    this.environment = config.topper.environment;
    this.appUrl = config.topper.appUrl;

    this.partnerDisplayName = config.topper.partnerDisplayName;
    this.continueUrlBase = config.topper.continueUrlBase;
    this.continueUrlTarget = config.topper.continueUrlTarget;
    this.simulationCountry = config.topper.simulationCountry;

    this.defaults = {
      fiatAsset: config.topper.defaultFiatAsset,
      cryptoAsset: config.topper.defaultCryptoAsset,
      cryptoNetwork: config.topper.defaultCryptoNetwork,
      recipientEditMode: config.topper.defaultRecipientEditMode,
    };

    this.signOnramp = createBootstrapTokenSigner({
      widgetId: config.topper.onrampWidgetId,
      keyId: config.topper.onrampKeyId,
      privateJwk: config.topper.onrampPrivateJwk,
    });
    this.signOfframp = createBootstrapTokenSigner({
      widgetId: config.topper.offrampWidgetId,
      keyId: config.topper.offrampKeyId,
      privateJwk: config.topper.offrampPrivateJwk,
    });
  }

  assertEnabled() {
    if (!this.enabled) {
      throw new ErrorHandler(503, 'Topper is disabled');
    }
  }

  assertOnrampConfigured() {
    this.assertEnabled();
    if (!this.signOnramp) {
      throw new ErrorHandler(503, 'Topper on-ramp is not configured (missing widget id / key id / private JWK)');
    }
  }

  assertOfframpConfigured() {
    this.assertEnabled();
    if (!this.signOfframp) {
      throw new ErrorHandler(503, 'Topper off-ramp is not configured (missing widget id / key id / private JWK)');
    }
  }

  buildPartner({ flow } = {}) {
    const displayName = this.partnerDisplayName || null;
    const continueUrlBase = this.continueUrlBase || null;
    if (!displayName && !continueUrlBase) return null;

    const partner = {};
    if (displayName) partner.displayName = displayName;
    if (continueUrlBase) {
      const url = new URL(`${continueUrlBase.replace(/\/+$/, '')}/wallet`);
      if (flow) url.searchParams.set('topper', String(flow));
      partner.continueUrl = url.toString();
      partner.continueUrlTarget = this.continueUrlTarget || 'parent-tab';
    }
    return partner;
  }

  buildSimulation() {
    const country = normalizeEnvString(this.simulationCountry);
    if (!country) return null;
    return { country };
  }

  buildWidgetUrl({ bootstrapTokens, activeFlow, locale, theme, initialScreen, userEmail } = {}) {
    const url = new URL(this.appUrl);
    const bt = Array.isArray(bootstrapTokens) ? bootstrapTokens.filter(Boolean) : [];
    if (bt.length === 0) {
      throw new ErrorHandler(500, 'No bootstrap token provided');
    }
    // Multiple sessions can be initialized by joining with ';'
    url.searchParams.set('bt', bt.join(';'));
    if (activeFlow) url.searchParams.set('active_flow', String(activeFlow));
    if (locale) url.searchParams.set('locale', String(locale));
    if (theme) url.searchParams.set('theme', String(theme));
    if (initialScreen) url.searchParams.set('initial_screen', String(initialScreen));
    if (userEmail) url.searchParams.set('user_email', String(userEmail));
    return url.toString();
  }

  async generateBuyUrl(walletAddress, input = {}) {
    this.assertOnrampConfigured();
    const address = normalizeEnvString(walletAddress);
    if (!address) throw new ErrorHandler(400, 'Wallet address is required');

    const {
      currencyCode,
      baseCurrencyCode,
      baseCurrencyAmount,
      quoteCurrencyAmount,
      options = {},
      walletLabel,
    } = input || {};

    const fiatAsset = normalizeEnvString(baseCurrencyCode || options?.sourceAsset || this.defaults.fiatAsset).toUpperCase();
    const cryptoAsset = normalizeEnvString(currencyCode || options?.targetAsset || this.defaults.cryptoAsset).toUpperCase();
    const cryptoNetwork = normalizeEnvString(options?.targetNetwork || this.defaults.cryptoNetwork);

    const sourceAmount = formatAmount(baseCurrencyAmount ?? options?.sourceAmount);
    const targetAmount = sourceAmount ? null : formatAmount(quoteCurrencyAmount ?? options?.targetAmount);

    const recipientEditMode = normalizeEnvString(options?.recipientEditMode || this.defaults.recipientEditMode);
    const tagValue = normalizeEnvString(options?.destinationTag);
    const tagType = normalizeEnvString(options?.destinationTagType || 'destination-tag');
    const label = normalizeEnvString(walletLabel || options?.label) || null;
    const locale = normalizeEnvString(options?.locale);
    const theme = normalizeEnvString(options?.theme);
    const initialScreen = normalizeEnvString(options?.initialScreen || options?.initial_screen);
    const userEmail = normalizeEnvString(options?.userEmail || options?.user_email);

    const claims = {};
    const partner = this.buildPartner({ flow: 'buy' });
    if (partner) claims.partner = partner;
    const simulation = this.buildSimulation();
    if (simulation) claims.simulation = simulation;

    if (fiatAsset) {
      const source = { asset: fiatAsset };
      if (sourceAmount) source.amount = sourceAmount;
      const paymentNetwork = normalizeEnvString(options?.paymentNetwork);
      if (paymentNetwork) {
        source.paymentMethod = { network: paymentNetwork };
      }
      claims.source = source;
    }

    const target = {};
    if (cryptoAsset) target.asset = cryptoAsset;
    if (cryptoNetwork) target.network = cryptoNetwork;
    if (address) target.address = address;
    if (label) target.label = label;
    if (recipientEditMode) target.recipientEditMode = recipientEditMode;
    if (targetAmount) target.amount = targetAmount;
    if (tagValue) {
      target.tag = { type: tagType || 'destination-tag', value: tagValue };
    }
    claims.target = target;

    const bootstrapToken = await this.signOnramp({
      jti: normalizeEnvString(options?.jti) || undefined,
      ...claims,
    });

    logger.info('Generated Topper on-ramp URL', {
      environment: this.environment,
      targetAsset: cryptoAsset || null,
      sourceAsset: fiatAsset || null,
    });

    return this.buildWidgetUrl({
      bootstrapTokens: [bootstrapToken],
      activeFlow: 'crypto_onramp',
      locale,
      theme,
      initialScreen,
      userEmail,
    });
  }

  async generateSellUrl(input = {}) {
    this.assertOfframpConfigured();
    const {
      walletAddress,
      baseCurrencyCode,
      quoteCurrencyCode,
      baseCurrencyAmount,
      quoteCurrencyAmount,
      options = {},
    } = input || {};

    const refundAddress = normalizeEnvString(walletAddress);
    if (!refundAddress) throw new ErrorHandler(400, 'Wallet address is required');

    const cryptoAsset = normalizeEnvString(baseCurrencyCode || options?.sourceAsset || this.defaults.cryptoAsset).toUpperCase();
    const cryptoNetwork = normalizeEnvString(options?.sourceNetwork || this.defaults.cryptoNetwork);
    const fiatAsset = normalizeEnvString(quoteCurrencyCode || options?.targetAsset || this.defaults.fiatAsset).toUpperCase();

    const sourceAmount = formatAmount(baseCurrencyAmount ?? options?.sourceAmount);
    const targetAmount = sourceAmount ? null : formatAmount(quoteCurrencyAmount ?? options?.targetAmount);

    const claims = {};
    const partner = this.buildPartner({ flow: 'sell' });
    if (partner) claims.partner = partner;
    const simulation = this.buildSimulation();
    if (simulation) claims.simulation = simulation;
    const locale = normalizeEnvString(options?.locale);
    const theme = normalizeEnvString(options?.theme);
    const initialScreen = normalizeEnvString(options?.initialScreen || options?.initial_screen);
    const userEmail = normalizeEnvString(options?.userEmail || options?.user_email);

    const refund = options?.refund === false ? null : { address: refundAddress };
    if (refund) claims.refund = refund;

    const source = {};
    if (cryptoAsset) source.asset = cryptoAsset;
    if (cryptoNetwork) source.network = cryptoNetwork;
    const editMode = normalizeEnvString(options?.sourceEditMode);
    if (editMode) source.editMode = editMode;
    if (sourceAmount) source.amount = sourceAmount;
    if (Object.keys(source).length) claims.source = source;

    const target = {};
    if (fiatAsset) target.asset = fiatAsset;
    if (targetAmount) target.amount = targetAmount;
    if (Object.keys(target).length) claims.target = target;

    const bootstrapToken = await this.signOfframp({
      jti: normalizeEnvString(options?.jti) || undefined,
      ...claims,
    });

    logger.info('Generated Topper off-ramp URL', {
      environment: this.environment,
      sourceAsset: cryptoAsset || null,
      targetAsset: fiatAsset || null,
    });

    return this.buildWidgetUrl({
      bootstrapTokens: [bootstrapToken],
      activeFlow: 'crypto_offramp',
      locale,
      theme,
      initialScreen,
      userEmail,
    });
  }
}

module.exports = new TopperClient();
