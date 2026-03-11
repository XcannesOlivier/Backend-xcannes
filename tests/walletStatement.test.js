const test = require('node:test');
const assert = require('node:assert/strict');

const { buildCurrencyStatement } = require('../services/walletStatement');

// ═══════════════════════════════════════════════════════════════════════════════
// EXISTING TESTS
// ═══════════════════════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════════════════════
// T1 — movementDeltaForCurrency (via buildCurrencyStatement enrichment)
// ═══════════════════════════════════════════════════════════════════════════════

test('delta is positive when toCurrencyCode matches', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      { kind: 'PAYMENT_IN', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR', amountRlusd: 25 },
    ],
  });
  assert.equal(result.movements[0].deltaRlusd, 25);
});

test('delta is negative when fromCurrencyCode matches', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      { kind: 'PAYMENT_OUT', fromCurrencyCode: 'EUR', toCurrencyCode: 'RLUSD', amountRlusd: 10 },
    ],
  });
  assert.equal(result.movements[0].deltaRlusd, -10);
});

test('delta is zero when neither from nor to matches', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'USD',
    currentBalanceRlusd: 50,
    movements: [
      { kind: 'PAYMENT_IN', fromCurrencyCode: 'EUR', toCurrencyCode: 'MAD', amountRlusd: 15 },
    ],
  });
  assert.equal(result.movements[0].deltaRlusd, 0);
});

test('delta is zero for self-to-self currency (from === to === target)', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 50,
    movements: [
      { kind: 'PAYMENT_IN', fromCurrencyCode: 'EUR', toCurrencyCode: 'EUR', amountRlusd: 10 },
    ],
  });
  assert.equal(result.movements[0].deltaRlusd, 0);
});

test('delta handles NaN amountRlusd gracefully (returns 0)', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 50,
    movements: [
      { kind: 'PAYMENT_IN', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR', amountRlusd: 'not-a-number' },
    ],
  });
  assert.equal(result.movements[0].deltaRlusd, 0);
});

// ═══════════════════════════════════════════════════════════════════════════════
// T1 — attachRunningBalances (via buildCurrencyStatement.movements)
// ═══════════════════════════════════════════════════════════════════════════════

test('running balance decreases backwards from currentBalanceRlusd', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      { kind: 'PAYMENT_IN', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR', amountRlusd: 30 },
      { kind: 'PAYMENT_IN', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR', amountRlusd: 20 },
    ],
  });
  // Most recent first: balanceAfter=100 (current), balanceBefore=70
  assert.equal(result.movements[0].balanceAfterRlusd, 100);
  assert.equal(result.movements[0].balanceBeforeRlusd, 70);
  // Second: balanceAfter=70, balanceBefore=50
  assert.equal(result.movements[1].balanceAfterRlusd, 70);
  assert.equal(result.movements[1].balanceBeforeRlusd, 50);
});

test('running balance handles zero currentBalanceRlusd', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 0,
    movements: [
      { kind: 'PAYMENT_OUT', fromCurrencyCode: 'EUR', toCurrencyCode: 'RLUSD', amountRlusd: 10 },
    ],
  });
  assert.equal(result.movements[0].balanceAfterRlusd, 0);
  assert.equal(result.movements[0].balanceBeforeRlusd, 10);
});

test('running balance handles empty movements', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [],
  });
  assert.equal(result.movements.length, 0);
  assert.equal(result.transactions.length, 0);
});

test('running balance treats null/missing currentBalanceRlusd as 0', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: null,
    movements: [
      { kind: 'PAYMENT_IN', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR', amountRlusd: 5 },
    ],
  });
  assert.equal(result.movements[0].balanceAfterRlusd, 0);
  assert.equal(result.movements[0].balanceBeforeRlusd, -5);
});

// ═══════════════════════════════════════════════════════════════════════════════
// T1 — movementToTransaction (via buildCurrencyStatement.transactions)
// ═══════════════════════════════════════════════════════════════════════════════

test('PAYMENT_IN produces category=receive, type=credit', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      {
        kind: 'PAYMENT_IN', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR',
        amountRlusd: 50, createdAt: '2026-03-01T10:00:00Z',
      },
    ],
  });
  const tx = result.transactions[0];
  assert.equal(tx.category, 'receive');
  assert.equal(tx.type, 'credit');
  assert.equal(tx.amount, 50);
  assert.ok(tx.description.includes('Payment received'));
});

test('PAYMENT_OUT produces category=send, type=debit', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      {
        kind: 'PAYMENT_OUT', fromCurrencyCode: 'EUR', toCurrencyCode: 'RLUSD',
        amountRlusd: 20, createdAt: '2026-02-15T10:00:00Z',
      },
    ],
  });
  const tx = result.transactions[0];
  assert.equal(tx.category, 'send');
  assert.equal(tx.type, 'debit');
  assert.equal(tx.amount, 20);
});

test('XRPL_PAYMENT_IN produces category=receive', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'RLUSD',
    currentBalanceRlusd: 200,
    movements: [
      {
        kind: 'XRPL_PAYMENT_IN', fromCurrencyCode: '', toCurrencyCode: 'RLUSD',
        amountRlusd: 30, createdAt: '2026-01-10T10:00:00Z',
      },
    ],
  });
  assert.equal(result.transactions[0].category, 'receive');
  assert.ok(result.transactions[0].description.includes('XRPL payment received'));
});

test('XRPL_PAYMENT_OUT produces category=send', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'RLUSD',
    currentBalanceRlusd: 200,
    movements: [
      {
        kind: 'XRPL_PAYMENT_OUT', fromCurrencyCode: 'RLUSD', toCurrencyCode: '',
        amountRlusd: 5, createdAt: '2026-01-10T10:00:00Z',
      },
    ],
  });
  assert.equal(result.transactions[0].category, 'send');
});

test('XRPL_FEES_TOTAL produces category=fee with transaction count', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'RLUSD',
    currentBalanceRlusd: 200,
    movements: [
      {
        kind: 'XRPL_FEES_TOTAL', fromCurrencyCode: 'RLUSD', toCurrencyCode: '',
        amountRlusd: 0.000012, feesCount: 3, createdAt: '2026-01-10T10:00:00Z',
      },
    ],
  });
  const tx = result.transactions[0];
  assert.equal(tx.category, 'fee');
  assert.ok(tx.description.includes('3 transactions'));
});

test('conversion produces category=exchange', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      {
        kind: 'CONVERSION', fromCurrencyCode: 'EUR', toCurrencyCode: 'USD',
        amountRlusd: 15, createdAt: '2026-02-01T10:00:00Z',
      },
    ],
  });
  const tx = result.transactions[0];
  assert.equal(tx.category, 'exchange');
  assert.ok(tx.description.includes('Conversion'));
  assert.ok(tx.description.includes('EUR'));
});

test('MOONPAY_BUY produces category=receive, MOONPAY_SELL produces category=send', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'RLUSD',
    currentBalanceRlusd: 500,
    movements: [
      {
        kind: 'MOONPAY_BUY', fromCurrencyCode: '', toCurrencyCode: 'RLUSD',
        amountRlusd: 100, createdAt: '2026-03-01T10:00:00Z',
      },
      {
        kind: 'MOONPAY_SELL', fromCurrencyCode: 'RLUSD', toCurrencyCode: '',
        amountRlusd: 50, createdAt: '2026-02-28T10:00:00Z',
      },
    ],
  });
  assert.equal(result.transactions[0].category, 'receive');
  assert.ok(result.transactions[0].description.includes('bank payment'));
  assert.equal(result.transactions[1].category, 'send');
  assert.ok(result.transactions[1].description.includes('bank account'));
});

test('internal allocations (ALLOCATE/DEALLOCATE) are filtered out unless adjustment=true', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      { kind: 'ALLOCATE', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR', amountRlusd: 10 },
      { kind: 'DEALLOCATE', fromCurrencyCode: 'EUR', toCurrencyCode: 'RLUSD', amountRlusd: 5 },
      { kind: 'ALLOCATE', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR', amountRlusd: 8, adjustment: true, note: 'Manual fix' },
    ],
  });
  // Only the adjustment one should appear
  assert.equal(result.transactions.length, 1);
  assert.equal(result.transactions[0].category, 'operation');
  assert.ok(result.transactions[0].description.includes('Manual fix'));
});

test('WALLET_LABEL, CURRENCY_LINE_ACTIVATE, XRPL_TRUSTLINE_ADD are hidden', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'RLUSD',
    currentBalanceRlusd: 100,
    movements: [
      { kind: 'WALLET_LABEL', fromCurrencyCode: '', toCurrencyCode: 'RLUSD', amountRlusd: 0.001, includeInTransactions: true },
      { kind: 'CURRENCY_LINE_ACTIVATE', fromCurrencyCode: '', toCurrencyCode: 'RLUSD', amountRlusd: 0.001, includeInTransactions: true },
      { kind: 'XRPL_TRUSTLINE_ADD', fromCurrencyCode: '', toCurrencyCode: 'RLUSD', amountRlusd: 0.001, includeInTransactions: true },
    ],
  });
  assert.equal(result.transactions.length, 0);
});

test('movement with zero delta is excluded (unless includeInTransactions)', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'USD',
    currentBalanceRlusd: 50,
    movements: [
      { kind: 'PAYMENT_IN', fromCurrencyCode: 'EUR', toCurrencyCode: 'MAD', amountRlusd: 10 },
    ],
  });
  assert.equal(result.transactions.length, 0);
});

test('displayAmount overrides delta for transaction amount', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      {
        kind: 'PAYMENT_IN', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR',
        amountRlusd: 25, displayAmount: 230.50, displayCurrencyCode: 'MAD',
        createdAt: '2026-03-01T10:00:00Z',
      },
    ],
  });
  const tx = result.transactions[0];
  assert.equal(tx.amount, 230.50);
  assert.equal(tx.displayAmount, 230.50);
  assert.equal(tx.displayCurrencyCode, 'MAD');
});

test('transaction date formatted as YYYY-MM-DD', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      {
        kind: 'PAYMENT_IN', fromCurrencyCode: 'RLUSD', toCurrencyCode: 'EUR',
        amountRlusd: 10, createdAt: '2026-03-11T14:30:00Z',
      },
    ],
  });
  assert.equal(result.transactions[0].date, '2026-03-11');
});

test('transaction includes spreadRlusd and fxRate when present', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 100,
    movements: [
      {
        kind: 'CONVERSION', fromCurrencyCode: 'EUR', toCurrencyCode: 'USD',
        amountRlusd: 15, spreadRlusd: 0.5, fxRate: 1.08,
        createdAt: '2026-03-01T10:00:00Z',
      },
    ],
  });
  const tx = result.transactions[0];
  assert.equal(tx.spreadRlusd, 0.5);
  assert.equal(tx.fxRate, 1.08);
});

test('buildCurrencyStatement returns normalized currencyCode', () => {
  const result = buildCurrencyStatement({
    currencyCode: 'eur',
    currentBalanceRlusd: 50,
    movements: [],
  });
  assert.equal(result.currencyCode, 'EUR');
  assert.equal(result.currentBalanceRlusd, 50);
});
