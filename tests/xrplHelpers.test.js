const test = require('node:test');
const assert = require('node:assert/strict');

const { matchesPair, parseAmount, calculatePairPrice } = require('../utils/xrplHelpers');

const pair = {
  base: 'XCS',
  counter: 'XRP',
  issuer: 'rBXXYQ3e4JmLtDaSUgmLvtKC5dYvmCggxX',
  counterIssuer: null
};

test('matchesPair detects base/counter directions', () => {
  const takerGetsBase = { currency: 'XCS', issuer: pair.issuer, value: '10' };
  const takerPaysCounter = '20000000'; // 20 XRP drops
  assert.equal(matchesPair(takerGetsBase, takerPaysCounter, pair), true);

  const takerGetsCounter = '3000000'; // 3 XRP
  const takerPaysBase = { currency: 'XCS', issuer: pair.issuer, value: '1' };
  assert.equal(matchesPair(takerGetsCounter, takerPaysBase, pair), true);
});

test('calculatePairPrice normalizes price regardless of direction', () => {
  const takerGetsBase = { currency: 'XCS', issuer: pair.issuer, value: '5' };
  const takerPaysCounter = '10000000'; // 10 XRP
  const price = calculatePairPrice(takerGetsBase, takerPaysCounter, pair);
  assert.equal(price, 2);

  const takerGetsCounter = '5000000'; // 5 XRP
  const takerPaysBase = { currency: 'XCS', issuer: pair.issuer, value: '2.5' };
  const inversePrice = calculatePairPrice(takerGetsCounter, takerPaysBase, pair);
  assert.equal(inversePrice, 2);
});

test('parseAmount converts XRP drops and IOU values', () => {
  assert.equal(parseAmount('1230000'), 1.23);
  assert.equal(parseAmount({ currency: 'USD', issuer: pair.issuer, value: '42.5' }), 42.5);
});
