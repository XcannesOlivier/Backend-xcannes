const test = require('node:test');
const assert = require('node:assert/strict');

const { buildCurrencyStatement } = require('../services/walletStatement');

test('buildCurrencyStatement excludes currency line operations when no fee movement exists', () => {
  const movements = [
    {
      kind: 'CURRENCY_LINE_ACTIVATE',
      fromCurrencyCode: 'RLUSD',
      toCurrencyCode: 'XCANNES',
      amountRlusd: 0,
      targetCurrencyCode: 'EUR',
    },
  ];

  const rlusdStatement = buildCurrencyStatement({
    currencyCode: 'RLUSD',
    currentBalanceRlusd: 10,
    movements,
  });

  assert.equal(rlusdStatement.transactions.length, 0);
});
