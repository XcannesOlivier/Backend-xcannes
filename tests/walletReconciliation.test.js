const test = require('node:test');
const assert = require('node:assert/strict');

const {
  detectReconciliationDeficit,
  computeReconciliationOperations,
  computeReconciliation,
  RECONCILE_DEFICIT_THRESHOLD,
} = require('../services/walletCurrencyLines');

// ═══════════════════════════════════════════════════════════════════════════════
// detectReconciliationDeficit
// ═══════════════════════════════════════════════════════════════════════════════

test('detectReconciliationDeficit returns needed:false when on-chain ≥ total allocated', () => {
  const result = detectReconciliationDeficit(100, [
    { currencyCode: 'USD', allocatedRlusd: 50 },
    { currencyCode: 'EUR', allocatedRlusd: 40 },
  ]);
  assert.equal(result.needed, false);
  assert.equal(result.deficit, 0);
});

test('detectReconciliationDeficit returns needed:false when exactly equal', () => {
  const result = detectReconciliationDeficit(100, [
    { currencyCode: 'USD', allocatedRlusd: 60 },
    { currencyCode: 'EUR', allocatedRlusd: 40 },
  ]);
  assert.equal(result.needed, false);
});

test('detectReconciliationDeficit returns needed:true when allocations exceed on-chain', () => {
  const result = detectReconciliationDeficit(80, [
    { currencyCode: 'USD', allocatedRlusd: 60 },
    { currencyCode: 'EUR', allocatedRlusd: 40 },
  ]);
  assert.equal(result.needed, true);
  assert.equal(result.deficit, 20);
});

test('detectReconciliationDeficit ignores tiny rounding errors below threshold', () => {
  const result = detectReconciliationDeficit(99.9998, [
    { currencyCode: 'USD', allocatedRlusd: 100 },
  ]);
  assert.equal(result.needed, false);
});

test('detectReconciliationDeficit returns needed:false when rlusdOnChain is null/NaN', () => {
  assert.equal(detectReconciliationDeficit(null, [{ currencyCode: 'USD', allocatedRlusd: 50 }]).needed, false);
  assert.equal(detectReconciliationDeficit(NaN, [{ currencyCode: 'USD', allocatedRlusd: 50 }]).needed, false);
  assert.equal(detectReconciliationDeficit(undefined, []).needed, false);
});

test('detectReconciliationDeficit handles empty currency lines', () => {
  const result = detectReconciliationDeficit(100, []);
  assert.equal(result.needed, false);
});

test('detectReconciliationDeficit handles zero on-chain with allocations', () => {
  const result = detectReconciliationDeficit(0, [
    { currencyCode: 'USD', allocatedRlusd: 50 },
  ]);
  assert.equal(result.needed, true);
  assert.equal(result.deficit, 50);
});

// ═══════════════════════════════════════════════════════════════════════════════
// computeReconciliationOperations
// ═══════════════════════════════════════════════════════════════════════════════

test('computeReconciliationOperations deducts from USD first', () => {
  const { operations, lineStates } = computeReconciliationOperations(30, [
    { currencyCode: 'USD', allocatedRlusd: 50 },
    { currencyCode: 'EUR', allocatedRlusd: 80 },
  ]);
  assert.equal(operations.length, 1);
  assert.equal(operations[0].currencyCode, 'USD');
  assert.equal(operations[0].deductedRlusd, 30);

  const usdLine = lineStates.find(l => l.currencyCode === 'USD');
  assert.equal(usdLine.allocatedRlusdAfter, 20);
});

test('computeReconciliationOperations cascades to largest line after USD', () => {
  const { operations, lineStates } = computeReconciliationOperations(70, [
    { currencyCode: 'USD', allocatedRlusd: 30 },
    { currencyCode: 'EUR', allocatedRlusd: 80 },
    { currencyCode: 'GBP', allocatedRlusd: 20 },
  ]);
  // USD covers 30, then EUR covers remaining 40
  assert.equal(operations.length, 2);
  assert.equal(operations[0].currencyCode, 'USD');
  assert.equal(operations[0].deductedRlusd, 30);
  assert.equal(operations[1].currencyCode, 'EUR');
  assert.equal(operations[1].deductedRlusd, 40);

  const eurLine = lineStates.find(l => l.currencyCode === 'EUR');
  assert.equal(eurLine.allocatedRlusdAfter, 40);
});

test('computeReconciliationOperations cascades through multiple lines', () => {
  const { operations } = computeReconciliationOperations(120, [
    { currencyCode: 'USD', allocatedRlusd: 30 },
    { currencyCode: 'EUR', allocatedRlusd: 50 },
    { currencyCode: 'GBP', allocatedRlusd: 40 },
    { currencyCode: 'CHF', allocatedRlusd: 20 },
  ]);
  // USD: 30, then EUR: 50, then GBP: 40 → total deducted: 120
  assert.equal(operations.length, 3);
  assert.equal(operations[0].currencyCode, 'USD');
  assert.equal(operations[0].deductedRlusd, 30);
  assert.equal(operations[1].currencyCode, 'EUR');
  assert.equal(operations[1].deductedRlusd, 50);
  assert.equal(operations[2].currencyCode, 'GBP');
  assert.equal(operations[2].deductedRlusd, 40);
});

test('computeReconciliationOperations handles deficit larger than all balances', () => {
  const { operations, lineStates } = computeReconciliationOperations(200, [
    { currencyCode: 'USD', allocatedRlusd: 30 },
    { currencyCode: 'EUR', allocatedRlusd: 50 },
  ]);
  // Can only deduct 80 total, all lines go to 0
  assert.equal(operations.length, 2);
  assert.equal(operations[0].deductedRlusd, 30);
  assert.equal(operations[1].deductedRlusd, 50);
  lineStates.forEach(ls => assert.equal(ls.allocatedRlusdAfter, 0));
});

test('computeReconciliationOperations returns empty for zero deficit', () => {
  const { operations } = computeReconciliationOperations(0, [
    { currencyCode: 'USD', allocatedRlusd: 50 },
  ]);
  assert.equal(operations.length, 0);
});

test('computeReconciliationOperations returns empty for negative deficit', () => {
  const { operations } = computeReconciliationOperations(-5, [
    { currencyCode: 'USD', allocatedRlusd: 50 },
  ]);
  assert.equal(operations.length, 0);
});

test('computeReconciliationOperations skips lines with 0 allocation', () => {
  const { operations } = computeReconciliationOperations(20, [
    { currencyCode: 'USD', allocatedRlusd: 0 },
    { currencyCode: 'EUR', allocatedRlusd: 50 },
  ]);
  assert.equal(operations.length, 1);
  assert.equal(operations[0].currencyCode, 'EUR');
  assert.equal(operations[0].deductedRlusd, 20);
});

// ═══════════════════════════════════════════════════════════════════════════════
// computeReconciliation (full flow)
// ═══════════════════════════════════════════════════════════════════════════════

test('computeReconciliation returns null when no deficit', () => {
  const result = computeReconciliation(100, [
    { currencyCode: 'USD', allocatedRlusd: 60 },
    { currencyCode: 'EUR', allocatedRlusd: 40 },
  ]);
  assert.equal(result, null);
});

test('computeReconciliation returns full reconciliation object when deficit exists', () => {
  const result = computeReconciliation(80, [
    { currencyCode: 'USD', allocatedRlusd: 60 },
    { currencyCode: 'EUR', allocatedRlusd: 40 },
  ]);
  assert.ok(result);
  assert.equal(result.needed, true);
  assert.equal(result.deficit, 20);
  assert.ok(result.operations.length > 0);
  assert.ok(result.lineStates.length > 0);
  // Should deduct from USD first
  assert.equal(result.operations[0].currencyCode, 'USD');
  assert.equal(result.operations[0].deductedRlusd, 20);
});

test('computeReconciliation returns null for NaN on-chain balance', () => {
  const result = computeReconciliation(NaN, [
    { currencyCode: 'USD', allocatedRlusd: 50 },
  ]);
  assert.equal(result, null);
});

test('computeReconciliation real-world scenario: user spent 150 RLUSD externally', () => {
  // User had 1000 RLUSD, spent 150 via Xumm
  const result = computeReconciliation(850, [
    { currencyCode: 'USD', allocatedRlusd: 300 },
    { currencyCode: 'EUR', allocatedRlusd: 400 },
    { currencyCode: 'GBP', allocatedRlusd: 200 },
    { currencyCode: 'CHF', allocatedRlusd: 100 },
  ]);
  assert.ok(result);
  assert.equal(result.deficit, 150);
  // USD covers 150 entirely (it has 300)
  assert.equal(result.operations.length, 1);
  assert.equal(result.operations[0].currencyCode, 'USD');
  assert.equal(result.operations[0].deductedRlusd, 150);
  // USD after = 150
  const usdState = result.lineStates.find(l => l.currencyCode === 'USD');
  assert.equal(usdState.allocatedRlusdAfter, 150);
  // Others unchanged
  const eurState = result.lineStates.find(l => l.currencyCode === 'EUR');
  assert.equal(eurState.allocatedRlusdAfter, 400);
});

test('computeReconciliation cascade: USD insufficient, then largest', () => {
  const result = computeReconciliation(700, [
    { currencyCode: 'USD', allocatedRlusd: 100 },
    { currencyCode: 'EUR', allocatedRlusd: 400 },
    { currencyCode: 'GBP', allocatedRlusd: 200 },
    { currencyCode: 'CHF', allocatedRlusd: 300 },
  ]);
  assert.ok(result);
  assert.equal(result.deficit, 300);
  // USD: -100, then EUR (largest=400): -200
  assert.equal(result.operations[0].currencyCode, 'USD');
  assert.equal(result.operations[0].deductedRlusd, 100);
  assert.equal(result.operations[1].currencyCode, 'EUR');
  assert.equal(result.operations[1].deductedRlusd, 200);
});

// ═══════════════════════════════════════════════════════════════════════════════
// Replay: per-currency RECONCILE movements + statement integration
// ═══════════════════════════════════════════════════════════════════════════════

const { replayWalletTransactionsDetailed } = require('../services/walletOnchainReplay');
const { buildCurrencyStatement } = require('../services/walletStatement');

test('applyReconcileMemo emits one movement per debited currency', () => {
  // Build a minimal reconcile transaction with 2 operations (USD, EUR)
  const zlib = require('node:zlib');
  const { buildReconcileMemo: buildReconcile } = require('../utils/xcannesMemoSchemas');
  const payload = buildReconcile({
    deficit: 30,
    operations: [
      { currencyCode: 'USD', deductedRlusd: 20 },
      { currencyCode: 'EUR', deductedRlusd: 10 },
    ],
    lineStates: [
      { currencyCode: 'USD', allocatedRlusdAfter: 80 },
      { currencyCode: 'EUR', allocatedRlusdAfter: 90 },
    ],
  });

  function toHex(str) {
    return Buffer.from(str, 'utf8').toString('hex').toUpperCase();
  }
  function buildZlibMemo(obj) {
    const compressed = zlib.deflateSync(Buffer.from(JSON.stringify(obj)));
    return [{
      Memo: {
        MemoType: toHex('XCANNES'),
        MemoFormat: toHex('application/x-xcannes-zlib'),
        MemoData: compressed.toString('hex').toUpperCase(),
      },
    }];
  }
  function buildJsonMemo(obj) {
    return [{
      Memo: {
        MemoType: toHex('XCANNES'),
        MemoFormat: toHex('application/json'),
        MemoData: toHex(JSON.stringify(obj)),
      },
    }];
  }

  const txs = [
    // Setup: payreq that allocates 100 to USD
    {
      txHash: 'SETUP_USD',
      ledgerIndex: 1,
      direction: 'receive',
      memos: buildJsonMemo({
        xcannes: 'payreq', v: 2, direction: 'receive', currencyCode: 'USD',
        amountBase: 100, fxRate: 1, amountRlusdGross: 100, amountRlusdNet: 100,
      }),
    },
    // Setup: payreq that allocates 100 to EUR
    {
      txHash: 'SETUP_EUR',
      ledgerIndex: 2,
      direction: 'receive',
      memos: buildJsonMemo({
        xcannes: 'payreq', v: 2, direction: 'receive', currencyCode: 'EUR',
        amountBase: 100, fxRate: 1, amountRlusdGross: 100, amountRlusdNet: 100,
      }),
    },
    // Reconcile self-payment (zlib compressed)
    {
      txHash: 'RECONCILE_TX',
      ledgerIndex: 3,
      direction: 'send',
      memos: buildZlibMemo(payload),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs);
  const reconMov = result.movements.filter(m => m.kind === 'RECONCILE');

  // Should have 2 RECONCILE movements (one per debited currency)
  assert.equal(reconMov.length, 2, 'Expected 2 RECONCILE movements');
  assert.equal(reconMov[0].fromCurrencyCode, 'USD');
  assert.equal(reconMov[0].amountRlusd, 20);
  assert.equal(reconMov[1].fromCurrencyCode, 'EUR');
  assert.equal(reconMov[1].amountRlusd, 10);
});

test('RECONCILE movement appears in the currency statement of each debited line', () => {
  // 2 movements: RECONCILE from USD (-20), RECONCILE from EUR (-10)
  const movements = [
    {
      kind: 'RECONCILE',
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'EXTERNAL',
      amountRlusd: 20,
      createdAt: '2026-03-12T10:00:00.000Z',
    },
    {
      kind: 'RECONCILE',
      fromCurrencyCode: 'EUR',
      toCurrencyCode: 'EXTERNAL',
      amountRlusd: 10,
      createdAt: '2026-03-12T10:00:00.000Z',
    },
  ];

  // USD statement should show the -20 reconcile deduction
  const usdStatement = buildCurrencyStatement({
    currencyCode: 'USD',
    currentBalanceRlusd: 80,
    movements,
  });
  const usdTxs = usdStatement.transactions.filter(t => t.kind === 'RECONCILE');
  assert.equal(usdTxs.length, 1, 'USD statement should have 1 RECONCILE transaction');
  assert.equal(usdTxs[0].type, 'debit');
  assert.equal(usdTxs[0].amount, 20);
  assert.equal(usdTxs[0].category, 'reconcile');
  assert.equal(usdTxs[0].description, 'External spend adjustment');

  // EUR statement should show the -10 reconcile deduction
  const eurStatement = buildCurrencyStatement({
    currencyCode: 'EUR',
    currentBalanceRlusd: 90,
    movements,
  });
  const eurTxs = eurStatement.transactions.filter(t => t.kind === 'RECONCILE');
  assert.equal(eurTxs.length, 1, 'EUR statement should have 1 RECONCILE transaction');
  assert.equal(eurTxs[0].type, 'debit');
  assert.equal(eurTxs[0].amount, 10);

  // GBP statement should NOT contain any RECONCILE (was not debited)
  const gbpStatement = buildCurrencyStatement({
    currencyCode: 'GBP',
    currentBalanceRlusd: 50,
    movements,
  });
  const gbpTxs = gbpStatement.transactions.filter(t => t.kind === 'RECONCILE');
  assert.equal(gbpTxs.length, 0, 'GBP statement should have no RECONCILE');
});
