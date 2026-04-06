const test = require('node:test');
const assert = require('node:assert/strict');

const { simulateRlusdXrpQuote } = require('../services/xrplDexQuote');

test('simulateRlusdXrpQuote XRP_TO_RLUSD accumulates required XRP', () => {
  const offers = [
    // 10 RLUSD for 5 XRP => 2 RLUSD/XRP
    { TakerGets: { currency: 'RLUSD', issuer: 'rIssuer', value: '10' }, TakerPays: '5000000' },
    // 10 RLUSD for 10 XRP => 1 RLUSD/XRP (worse price for taker, but this is just test data)
    { TakerGets: { currency: 'RLUSD', issuer: 'rIssuer', value: '10' }, TakerPays: '10000000' },
  ];

  const quote = simulateRlusdXrpQuote({ offers, direction: 'XRP_TO_RLUSD', amountRlusd: 15 });
  assert.equal(quote.direction, 'XRP_TO_RLUSD');
  assert.equal(quote.amountRlusdRequested, 15);
  assert.equal(quote.liquidityOk, true);
  assert.equal(quote.offersUsed, 2);
  // Fill first offer fully: 10 RLUSD costs 5 XRP, remaining 5 RLUSD costs 5 XRP (at 10 RLUSD/10 XRP)
  assert.ok(Math.abs(quote.xrpAmount - 10) < 1e-9);
  assert.ok(Math.abs(quote.effectiveRlusdPerXrp - (15 / 10)) < 1e-9);
});

test('simulateRlusdXrpQuote RLUSD_TO_XRP accumulates received XRP', () => {
  const offers = [
    // Pay 10 RLUSD to get 5 XRP => 2 RLUSD/XRP
    { TakerGets: '5000000', TakerPays: { currency: 'RLUSD', issuer: 'rIssuer', value: '10' } },
    // Pay 10 RLUSD to get 10 XRP => 1 RLUSD/XRP
    { TakerGets: '10000000', TakerPays: { currency: 'RLUSD', issuer: 'rIssuer', value: '10' } },
  ];

  const quote = simulateRlusdXrpQuote({ offers, direction: 'RLUSD_TO_XRP', amountRlusd: 15 });
  assert.equal(quote.direction, 'RLUSD_TO_XRP');
  assert.equal(quote.amountRlusdRequested, 15);
  assert.equal(quote.liquidityOk, true);
  assert.equal(quote.offersUsed, 2);
  // First offer: 10 RLUSD -> 5 XRP, next: 5 RLUSD -> 5 XRP
  assert.ok(Math.abs(quote.xrpAmount - 10) < 1e-9);
  assert.ok(Math.abs(quote.effectiveXrpPerRlusd - (10 / 15)) < 1e-9);
});

