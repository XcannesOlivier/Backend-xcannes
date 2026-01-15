function normalizeCurrencyCode(value) {
  return String(value || '').trim().toUpperCase();
}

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
  const fiatCurrency = data.baseCurrencyCode;
  const cryptoCurrency = data.currencyCode || data.currency?.code || data.quoteCurrencyCode;
  const fiatAmount = data.baseCurrencyAmount;
  const cryptoAmount = data.quoteCurrencyAmount;
  const errors = [];

  if (!allowPartial && isMissing(fiatCurrency)) {
    errors.push('Missing baseCurrencyCode (fiat)');
  }
  if (!allowPartial && isMissing(cryptoCurrency)) {
    errors.push('Missing crypto currencyCode');
  }
  validateAmount(fiatAmount, 'baseCurrencyAmount (fiat)', errors, allowPartial);
  validateAmount(cryptoAmount, 'quoteCurrencyAmount (crypto)', errors, allowPartial);

  const fiatCode = normalizeCurrencyCode(fiatCurrency);
  const cryptoCode = normalizeCurrencyCode(cryptoCurrency);
  if (fiatCode && cryptoCode && fiatCode === cryptoCode) {
    errors.push('fiatCurrency equals cryptoCurrency');
  }
  if (
    data.currencyCode &&
    data.baseCurrencyCode &&
    normalizeCurrencyCode(data.currencyCode) === normalizeCurrencyCode(data.baseCurrencyCode)
  ) {
    errors.push('currencyCode matches baseCurrencyCode in buy');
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
