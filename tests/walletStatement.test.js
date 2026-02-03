const test = require('node:test');
const assert = require('node:assert/strict');

const { buildCurrencyStatement } = require('../services/walletStatement');

test('buildCurrencyStatement includes currency line activation fee in RLUSD', () => {
  const movements = [
    {
      kind: 'CURRENCY_LINE_ACTIVATE',
      fromCurrencyCode: 'RLUSD',
      toCurrencyCode: 'XCANNES',
      amountRlusd: 1,
      targetCurrencyCode: 'EUR',
    },
  ];

  const rlusdStatement = buildCurrencyStatement({
    currencyCode: 'RLUSD',
    currentBalanceRlusd: 10,
    movements,
  });

  assert.equal(rlusdStatement.transactions.length, 1);
  assert.equal(rlusdStatement.transactions[0].type, 'debit');
  assert.ok(
    String(rlusdStatement.transactions[0].description || '').includes('Currency line activated')
  );
});
