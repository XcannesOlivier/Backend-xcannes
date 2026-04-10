const { normalizeCurrencyCode, XRPL_ASSET_CODES } = require('../../utils/currency');

function isMissing(value) {
  return value === undefined || value === null || value === '';
}

function validateAmount(value, label, errors, allowPartial) {
  if (isMissing(value)) {
    if (!allowPartial) {
      errors.push(`Missing ${label}`);
    }
    return;
  }
  if (!Number.isFinite(Number(value))) {
    errors.push(`Invalid ${label}`);
  }
}

function normalizeBuyTransaction(data = {}, options = {}) {
  const allowPartial = options.allowPartial === true;
  const baseCode = data.baseCurrencyCode;
  const quoteCode = data.quoteCurrencyCode;

  const baseNorm = normalizeCurrencyCode(baseCode);
  const quoteNorm = normalizeCurrencyCode(quoteCode);

  const looksLikeXrplAsset = (code) => {
    const normalized = normalizeCurrencyCode(code);
    if (!normalized) return false;
    if (XRPL_ASSET_CODES.has(normalized)) return true;
    // MoonPay can suffix assets with network identifiers (ex: RLUSD_XRP).
    if (normalized === 'RLUSD_XRP') return true;
    if (normalized.startsWith('RLUSD')) return true;
    return false;
  };

  // MoonPay BUY payloads can be ambiguous across API versions:
  // - Some use base=fiat, quote=crypto
  // - Others use base=crypto, quote=fiat (same convention as SELL)
  const isBaseCryptoQuoteFiat = !!(baseNorm && quoteNorm && looksLikeXrplAsset(baseNorm) && !looksLikeXrplAsset(quoteNorm));

  const fiatCurrency = isBaseCryptoQuoteFiat ? quoteCode : baseCode;
  const cryptoCurrency = isBaseCryptoQuoteFiat
    ? (baseCode || data.currencyCode || data.currency?.code)
    : (data.currencyCode || data.currency?.code || quoteCode);
  const fiatAmount = isBaseCryptoQuoteFiat ? data.quoteCurrencyAmount : data.baseCurrencyAmount;
  const cryptoAmount = isBaseCryptoQuoteFiat ? data.baseCurrencyAmount : data.quoteCurrencyAmount;
  const errors = [];

  if (!allowPartial && isMissing(fiatCurrency)) {
    errors.push('Missing baseCurrencyCode (fiat)');
  }
  if (!allowPartial && isMissing(cryptoCurrency)) {
    errors.push('Missing crypto currencyCode');
  }
  validateAmount(
    fiatAmount,
    isBaseCryptoQuoteFiat ? 'quoteCurrencyAmount (fiat)' : 'baseCurrencyAmount (fiat)',
    errors,
    allowPartial
  );
  validateAmount(
    cryptoAmount,
    isBaseCryptoQuoteFiat ? 'baseCurrencyAmount (crypto)' : 'quoteCurrencyAmount (crypto)',
    errors,
    allowPartial
  );

  const fiatCode = normalizeCurrencyCode(fiatCurrency);
  const cryptoCode = normalizeCurrencyCode(cryptoCurrency);
  if (fiatCode && cryptoCode && fiatCode === cryptoCode) {
    errors.push('fiatCurrency equals cryptoCurrency');
  }
  if (data.currencyCode && fiatCurrency && normalizeCurrencyCode(data.currencyCode) === normalizeCurrencyCode(fiatCurrency)) {
    errors.push('currencyCode matches fiat currency in buy');
  }

  return {
    type: 'buy',
    fiatCurrency,
    fiatAmount,
    cryptoCurrency,
    cryptoAmount,
    errors,
  };
}

function normalizeSellTransaction(data = {}, options = {}) {
  const allowPartial = options.allowPartial === true;
  const cryptoCurrency = data.baseCurrencyCode || data.currencyCode || data.currency?.code;
  const fiatCurrency = data.quoteCurrencyCode;
  const cryptoAmount = data.baseCurrencyAmount;
  const fiatAmount = data.quoteCurrencyAmount;
  const errors = [];

  if (!allowPartial && isMissing(cryptoCurrency)) {
    errors.push('Missing baseCurrencyCode (crypto)');
  }
  if (!allowPartial && isMissing(fiatCurrency)) {
    errors.push('Missing quoteCurrencyCode (fiat)');
  }
  validateAmount(cryptoAmount, 'baseCurrencyAmount (crypto)', errors, allowPartial);
  validateAmount(fiatAmount, 'quoteCurrencyAmount (fiat)', errors, allowPartial);

  const fiatCode = normalizeCurrencyCode(fiatCurrency);
  const cryptoCode = normalizeCurrencyCode(cryptoCurrency);
  if (fiatCode && cryptoCode && fiatCode === cryptoCode) {
    errors.push('fiatCurrency equals cryptoCurrency');
  }
  if (
    data.currencyCode &&
    data.quoteCurrencyCode &&
    normalizeCurrencyCode(data.currencyCode) === normalizeCurrencyCode(data.quoteCurrencyCode)
  ) {
    errors.push('currencyCode matches quoteCurrencyCode in sell');
  }

  return {
    type: 'sell',
    fiatCurrency,
    fiatAmount,
    cryptoCurrency,
    cryptoAmount,
    errors,
  };
}

module.exports = {
  normalizeBuyTransaction,
  normalizeSellTransaction,
};
