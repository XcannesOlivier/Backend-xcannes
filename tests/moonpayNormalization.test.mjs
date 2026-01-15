import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  normalizeBuyTransaction,
  normalizeSellTransaction,
} = require('../moonpay-service/utils/moonpayTransactionNormalization');

test('normalize BUY: fiat -> crypto', () => {
  const normalized = normalizeBuyTransaction({
    type: 'buy',
    baseCurrencyCode: 'USD',
    baseCurrencyAmount: '100',
    currencyCode: 'XRP',
    quoteCurrencyAmount: '250',
  });

  assert.equal(normalized.type, 'buy');
  assert.equal(normalized.fiatCurrency, 'USD');
  assert.equal(normalized.fiatAmount, '100');
  assert.equal(normalized.cryptoCurrency, 'XRP');
  assert.equal(normalized.cryptoAmount, '250');
  assert.deepEqual(normalized.errors, []);
});

test('normalize SELL: crypto -> fiat', () => {
  const normalized = normalizeSellTransaction({
    type: 'sell',
    baseCurrencyCode: 'XRP',
    baseCurrencyAmount: '50',
    quoteCurrencyCode: 'EUR',
    quoteCurrencyAmount: '40',
    currencyCode: 'XRP',
  });

  assert.equal(normalized.type, 'sell');
  assert.equal(normalized.cryptoCurrency, 'XRP');
  assert.equal(normalized.cryptoAmount, '50');
  assert.equal(normalized.fiatCurrency, 'EUR');
  assert.equal(normalized.fiatAmount, '40');
  assert.deepEqual(normalized.errors, []);
});

test('SELL guard: reject inverted currency hints', () => {
  const normalized = normalizeSellTransaction({
    type: 'sell',
    baseCurrencyCode: 'USD',
    baseCurrencyAmount: '100',
    quoteCurrencyCode: 'XRP',
    quoteCurrencyAmount: '200',
    currencyCode: 'XRP',
  });

  assert.ok(normalized.errors.length > 0);
});

test('BUY guard: reject fiat/crypto inversion', () => {
  const normalized = normalizeBuyTransaction({
    type: 'buy',
    baseCurrencyCode: 'XRP',
    baseCurrencyAmount: '25',
    currencyCode: 'XRP',
    quoteCurrencyAmount: '100',
  });

  assert.ok(normalized.errors.length > 0);
});
