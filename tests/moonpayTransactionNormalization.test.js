const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeBuyTransaction,
} = require('../moonpay-service/utils/moonpayTransactionNormalization');

test('normalizeBuyTransaction: base=fiat, quote=crypto', () => {
  const normalized = normalizeBuyTransaction({
    type: 'buy',
    baseCurrencyCode: 'USD',
    baseCurrencyAmount: 100,
    currencyCode: 'XRP',
    quoteCurrencyAmount: 250,
  });

  assert.equal(normalized.type, 'buy');
  assert.equal(normalized.fiatCurrency, 'USD');
  assert.equal(normalized.fiatAmount, 100);
  assert.equal(normalized.cryptoCurrency, 'XRP');
  assert.equal(normalized.cryptoAmount, 250);
  assert.deepEqual(normalized.errors, []);
});

test('normalizeBuyTransaction: base=crypto, quote=fiat', () => {
  const normalized = normalizeBuyTransaction({
    type: 'buy',
    baseCurrencyCode: 'XRP',
    baseCurrencyAmount: 250,
    quoteCurrencyCode: 'USD',
    quoteCurrencyAmount: 100,
    currencyCode: 'XRP',
  });

  assert.equal(normalized.type, 'buy');
  assert.equal(normalized.fiatCurrency, 'USD');
  assert.equal(normalized.fiatAmount, 100);
  assert.equal(normalized.cryptoCurrency, 'XRP');
  assert.equal(normalized.cryptoAmount, 250);
  assert.deepEqual(normalized.errors, []);
});

