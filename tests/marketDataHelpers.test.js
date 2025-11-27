const test = require('node:test');
const assert = require('node:assert/strict');

const { resolveSymbol, formatPairKey } = require('../services/marketDataHelpers');

test('resolveSymbol identifies PYTH feed as external', () => {
  const result = resolveSymbol('EUR_USD');
  assert.equal(result?.type, 'external');
  assert.equal(result?.symbol, 'EUR_USD');
  assert.ok(result?.feed);
});

test('resolveSymbol identifies XRPL pair', () => {
  const result = resolveSymbol('XCS_XRP');
  assert.equal(result?.type, 'xrpl');
  assert.equal(result?.symbol, formatPairKey('XCS', 'XRP'));
});
