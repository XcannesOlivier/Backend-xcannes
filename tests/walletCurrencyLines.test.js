/**
 * walletCurrencyLines.test.js — Tests for extractRlusdBalanceFromAccountLines
 * and computeCurrencyLineSummary.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  extractRlusdBalanceFromAccountLines,
  computeCurrencyLineSummary,
} = require('../services/walletCurrencyLines');

// ═══════════════════════════════════════════════════════════════════════════════
// extractRlusdBalanceFromAccountLines
// ═══════════════════════════════════════════════════════════════════════════════

test('extractRlusdBalance returns balance for matching issuer and currency', () => {
  const lines = [
    { account: 'rISSUER123', currency: 'RLUSD', balance: '150.5' },
    { account: 'rOTHER456', currency: 'USD', balance: '99' },
  ];
  const balance = extractRlusdBalanceFromAccountLines(lines, {
    issuer: 'rISSUER123',
    currencyCode: 'RLUSD',
  });
  assert.equal(balance, 150.5);
});

test('extractRlusdBalance returns 0 when no matching issuer', () => {
  const lines = [
    { account: 'rNOTMATCH', currency: 'RLUSD', balance: '100' },
  ];
  assert.equal(
    extractRlusdBalanceFromAccountLines(lines, { issuer: 'rOTHER' }),
    0
  );
});

test('extractRlusdBalance returns 0 when no matching currency', () => {
  const lines = [
    { account: 'rISSUER', currency: 'USD', balance: '100' },
  ];
  assert.equal(
    extractRlusdBalanceFromAccountLines(lines, { issuer: 'rISSUER', currencyCode: 'RLUSD' }),
    0
  );
});

test('extractRlusdBalance returns 0 for empty lines', () => {
  assert.equal(extractRlusdBalanceFromAccountLines([], { issuer: 'r1' }), 0);
  assert.equal(extractRlusdBalanceFromAccountLines(null, { issuer: 'r1' }), 0);
  assert.equal(extractRlusdBalanceFromAccountLines(undefined, { issuer: 'r1' }), 0);
});

test('extractRlusdBalance is case-insensitive on issuer', () => {
  const lines = [
    { account: 'rMyIssuer', currency: 'RLUSD', balance: '42' },
  ];
  assert.equal(
    extractRlusdBalanceFromAccountLines(lines, { issuer: 'RMYISSUER' }),
    42
  );
});

test('extractRlusdBalance handles hex-40 currency codes', () => {
  // "RLUSD" in hex-40
  const hex40 = Buffer.from('RLUSD', 'utf8').toString('hex').toUpperCase().padEnd(40, '0');
  const lines = [
    { account: 'rIssuer', currency: hex40, balance: '77.3' },
  ];
  assert.equal(
    extractRlusdBalanceFromAccountLines(lines, { issuer: 'rIssuer', currencyCode: 'RLUSD' }),
    77.3
  );
});

test('extractRlusdBalance defaults currencyCode to RLUSD', () => {
  const lines = [
    { account: 'rIssuer', currency: 'RLUSD', balance: '10' },
  ];
  assert.equal(
    extractRlusdBalanceFromAccountLines(lines, { issuer: 'rIssuer' }),
    10
  );
});

test('extractRlusdBalance returns 0 for non-numeric balance', () => {
  const lines = [
    { account: 'rIssuer', currency: 'RLUSD', balance: 'abc' },
  ];
  assert.equal(
    extractRlusdBalanceFromAccountLines(lines, { issuer: 'rIssuer' }),
    0
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// computeCurrencyLineSummary
// ═══════════════════════════════════════════════════════════════════════════════

test('computeCurrencyLineSummary calculates totals correctly', () => {
  const result = computeCurrencyLineSummary({
    rlusdOnChain: 200,
    currencyLines: [
      { allocatedRlusd: 80 },
      { allocatedRlusd: 50 },
      { allocatedRlusd: 20 },
    ],
    feeRlusd: 0.5,
  });
  assert.equal(result.rlusdOnChain, 200);
  assert.equal(result.totalAllocatedRlusd, 150);
  assert.equal(result.unallocatedRlusd, 50);
  assert.equal(result.totalFeesRlusd, 0.5);
});

test('computeCurrencyLineSummary handles empty lines', () => {
  const result = computeCurrencyLineSummary({
    rlusdOnChain: 100,
    currencyLines: [],
  });
  assert.equal(result.totalAllocatedRlusd, 0);
  assert.equal(result.unallocatedRlusd, 100);
  assert.equal(result.totalFeesRlusd, 0);
});

test('computeCurrencyLineSummary clamps unallocated to 0 (no negative)', () => {
  const result = computeCurrencyLineSummary({
    rlusdOnChain: 50,
    currencyLines: [
      { allocatedRlusd: 80 },
    ],
  });
  assert.equal(result.unallocatedRlusd, 0);
});

test('computeCurrencyLineSummary returns null fields when rlusdOnChain is not finite', () => {
  const result = computeCurrencyLineSummary({
    rlusdOnChain: NaN,
    currencyLines: [{ allocatedRlusd: 10 }],
  });
  assert.equal(result.rlusdOnChain, null);
  assert.equal(result.unallocatedRlusd, null);
  assert.equal(result.totalAllocatedRlusd, 10);
});

test('computeCurrencyLineSummary handles null/undefined inputs', () => {
  const result = computeCurrencyLineSummary();
  assert.equal(result.rlusdOnChain, null);
  assert.equal(result.totalAllocatedRlusd, 0);
  assert.equal(result.totalFeesRlusd, 0);
});

test('computeCurrencyLineSummary ignores non-finite allocatedRlusd values', () => {
  const result = computeCurrencyLineSummary({
    rlusdOnChain: 100,
    currencyLines: [
      { allocatedRlusd: 30 },
      { allocatedRlusd: 'not-a-number' },
      { allocatedRlusd: null },
    ],
  });
  assert.equal(result.totalAllocatedRlusd, 30);
  assert.equal(result.unallocatedRlusd, 70);
});

test('computeCurrencyLineSummary treats negative feeRlusd as 0', () => {
  const result = computeCurrencyLineSummary({
    rlusdOnChain: 100,
    currencyLines: [],
    feeRlusd: -5,
  });
  assert.equal(result.totalFeesRlusd, 0);
});
