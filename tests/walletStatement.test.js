const test = require('node:test');
const assert = require('node:assert/strict');

const { buildCurrencyStatement } = require('../services/walletStatement');

test('buildCurrencyStatement includes PAYMENT_IN_PENDING for RLUSD only', () => {
  const movements = [
    {
      kind: 'PAYMENT_IN_PENDING',
      fromCurrencyCode: 'RLUSD',
      toCurrencyCode: 'RLUSD',
      amountRlusd: 50,
      targetCurrencyCode: 'PESO',
      displayAmount: 300,
      displayCurrencyCode: 'PESO',
    },
  ];

  const rlusdStatement = buildCurrencyStatement({
    currencyCode: 'RLUSD',
    currentBalanceRlusd: 100,
    movements,
  });

  assert.equal(rlusdStatement.transactions.length, 1);
  assert.equal(rlusdStatement.transactions[0].type, 'credit');
  assert.ok(
    String(rlusdStatement.transactions[0].description || '').includes('line inactive')
  );

  const pesoStatement = buildCurrencyStatement({
    currencyCode: 'PESO',
    currentBalanceRlusd: 0,
    movements,
  });

  assert.equal(pesoStatement.transactions.length, 0);
});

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
