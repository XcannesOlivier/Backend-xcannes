const test = require('node:test');
const assert = require('node:assert/strict');

const {
  extractXcannesMemoEntries,
  replayWalletTransactions,
  replayWalletTransactionsDetailed,
} = require('../services/walletOnchainReplay');

function toHex(value) {
  return Buffer.from(String(value ?? ''), 'utf8').toString('hex').toUpperCase();
}

function buildMemo(payload, { memoType = 'XCANNES', memoFormat = 'application/json' } = {}) {
  const memo = {
    MemoData: toHex(JSON.stringify(payload ?? {})),
  };
  if (memoType) memo.MemoType = toHex(memoType);
  if (memoFormat) memo.MemoFormat = toHex(memoFormat);
  return [{ Memo: memo }];
}

test('extractXcannesMemoEntries detects wallet_label memos', () => {
  const memos = buildMemo({
    xcannes: 'wallet_label',
    schema: 'xcannes-wallet-label-v1',
    v: 1,
    label: 'MON WALLET',
  });

  const entries = extractXcannesMemoEntries(memos);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].type, 'wallet_label');
  assert.equal(entries[0].payload.label, 'MON WALLET');
  assert.equal(entries[0].memoType, 'XCANNES');
});

test('extractXcannesMemoEntries ignores non-XCANNES memo types', () => {
  const memos = buildMemo(
    { xcannes: 'wallet_label', schema: 'xcannes-wallet-label-v1', v: 1 },
    { memoType: 'OTHER' }
  );

  const entries = extractXcannesMemoEntries(memos, { allowMissingType: false });
  assert.equal(entries.length, 0);
});

test('extractXcannesMemoEntries accepts plain JSON memo data', () => {
  const memos = [
    {
      Memo: {
        MemoData: JSON.stringify({
          xcannes: 'wallet_label',
          schema: 'xcannes-wallet-label-v1',
          v: 1,
          label: 'PLAIN',
        }),
        MemoType: 'XCANNES',
        MemoFormat: 'application/json',
      },
    },
  ];

  const entries = extractXcannesMemoEntries(memos);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].type, 'wallet_label');
  assert.equal(entries[0].payload.label, 'PLAIN');
});

test('replayWalletTransactions keeps the latest wallet label', () => {
  const txs = [
    {
      txHash: 'A1',
      ledgerIndex: 10,
      memos: buildMemo({
        xcannes: 'wallet_label',
        schema: 'xcannes-wallet-label-v1',
        v: 1,
        label: 'FIRST',
      }),
    },
    {
      txHash: 'A2',
      ledgerIndex: 20,
      memos: buildMemo({
        xcannes: 'wallet_label',
        schema: 'xcannes-wallet-label-v1',
        v: 1,
        label: 'SECOND',
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  assert.equal(state.walletLabel, 'SECOND');
});

test('replayWalletTransactions applies currency_line activate/delete', () => {
  const txs = [
    {
      txHash: 'B1',
      ledgerIndex: 5,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'eur',
      }),
    },
    {
      txHash: 'B2',
      ledgerIndex: 6,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'delete',
        currencyCode: 'EUR',
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const line = state.lines.get('EUR');
  assert.ok(line);
  assert.equal(line.active, false);
  assert.equal(line.allocatedRlusd, 0);
});

test('replayWalletTransactions applies payreq receive + conversion allocations', () => {
  const txs = [
    {
      txHash: 'C1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'C2',
      ledgerIndex: 2,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 200,
      }),
    },
    {
      txHash: 'C3',
      ledgerIndex: 3,
      memos: buildMemo({
        xcannes: 'conversion',
        schema: 'xcannes-convert-v1',
        v: 1,
        base: 'EUR',
        quote: 'USD',
        amountBase: 100,
        amountQuote: 108.5,
        amountRlusd: 108.5,
        amountRlusdGross: 110,
        fxRate: 1.1,
        spreadRlusd: 1.5,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  const usd = state.lines.get('USD');
  assert.ok(eur);
  assert.ok(usd);
  assert.equal(eur.allocatedRlusd, 90);
  assert.equal(usd.allocatedRlusd, 108.5);
  assert.equal(state.totalConversionFeesRlusd, 1.5);
});

test('replayWalletTransactions applies manual payreq receive when line active', () => {
  const txs = [
    {
      txHash: 'M1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'M2',
      ledgerIndex: 2,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'manual',
        targetCurrencyCode: 'EUR',
        amountRlusd: 25,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  assert.ok(eur);
  assert.equal(eur.allocatedRlusd, 25);
});

test('replayWalletTransactions debits line on spread payreq send', () => {
  const txs = [
    {
      txHash: 'S1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'S2',
      ledgerIndex: 2,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 50,
      }),
    },
    {
      txHash: 'S3',
      ledgerIndex: 3,
      direction: 'send',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'spread',
        targetCurrencyCode: 'EUR',
        amountRlusd: 5,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  assert.ok(eur);
  assert.equal(eur.allocatedRlusd, 45);
});

test('replayWalletTransactions uses amountBase * fxRate when amountRlusdGross is missing', () => {
  const txs = [
    {
      txHash: 'C4',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'C5',
      ledgerIndex: 2,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 200,
      }),
    },
    {
      txHash: 'C6',
      ledgerIndex: 3,
      memos: buildMemo({
        xcannes: 'conversion',
        schema: 'xcannes-convert-v1',
        v: 1,
        base: 'EUR',
        quote: 'USD',
        amountBase: 100,
        fxRate: 1.1,
        amountRlusd: 108.5,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  const usd = state.lines.get('USD');
  assert.ok(eur);
  assert.ok(usd);
  assert.equal(eur.allocatedRlusd, 90);
  assert.equal(usd.allocatedRlusd, 108.5);
});

test('replayWalletTransactions ignores conversion missing gross and base/fxRate for non-XRPL pair', () => {
  const txs = [
    {
      txHash: 'C7',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'C8',
      ledgerIndex: 2,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 100,
      }),
    },
    {
      txHash: 'C9',
      ledgerIndex: 3,
      memos: buildMemo({
        xcannes: 'conversion',
        schema: 'xcannes-convert-v1',
        v: 1,
        base: 'EUR',
        quote: 'USD',
        amountRlusd: 10,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  const usd = state.lines.get('USD');
  assert.ok(eur);
  assert.equal(eur.allocatedRlusd, 100);
  assert.equal(usd, undefined);
});

test('replayWalletTransactions accepts XRPL asset conversion without gross/base/fxRate', () => {
  const txs = [
    {
      txHash: 'X1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'allocation_adjust',
        schema: 'xcannes-allocation-v1',
        v: 1,
        action: 'allocate',
        currencyCode: 'XRP',
        amountRlusd: 20,
      }),
    },
    {
      txHash: 'X2',
      ledgerIndex: 2,
      memos: buildMemo({
        xcannes: 'conversion',
        schema: 'xcannes-convert-v1',
        v: 1,
        base: 'XRP',
        quote: 'XCS',
        amountRlusd: 5,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const xrp = state.lines.get('XRP');
  const xcs = state.lines.get('XCS');
  assert.ok(xrp);
  assert.ok(xcs);
  assert.equal(xrp.allocatedRlusd, 15);
  assert.equal(xcs.allocatedRlusd, 5);
});

test('replayWalletTransactions ignores payreq receive when line inactive', () => {
  const txs = [
    {
      txHash: 'D1',
      ledgerIndex: 1,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'MXN',
        amountRlusd: 50,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const mxn = state.lines.get('MXN');
  assert.ok(mxn);
  assert.equal(mxn.active, false);
  assert.equal(mxn.allocatedRlusd, 0);
});

test('replayWalletTransactions computes invariants with rlusdOnChain', () => {
  const txs = [
    {
      txHash: 'E1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'E2',
      ledgerIndex: 2,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 50,
      }),
    },
  ];

  const state = replayWalletTransactions(txs, { rlusdOnChain: 60 });
  assert.ok(state.invariants);
  assert.equal(state.invariants.totalAllocatedRlusd, 50);
  assert.equal(state.invariants.poolRlusd, 10);
  assert.equal(state.invariants.invariantOk, true);
});

test('replayWalletTransactionsDetailed emits PAYMENT_IN movement when line active', () => {
  const txs = [
    {
      txHash: 'H1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'H2',
      ledgerIndex: 2,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 25,
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs);
  const paymentIn = result.movements.find((m) => m.kind === 'PAYMENT_IN');
  assert.ok(paymentIn);
  assert.equal(paymentIn.fromCurrencyCode, 'RLUSD');
  assert.equal(paymentIn.toCurrencyCode, 'EUR');
  assert.equal(paymentIn.amountRlusd, 25);
});

test('replayWalletTransactionsDetailed emits currency line fee movement', () => {
  const txs = [
    {
      txHash: 'CL1',
      ledgerIndex: 1,
      direction: 'send',
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs);
  const movement = result.movements.find((m) => m.kind === 'CURRENCY_LINE_ACTIVATE');
  assert.ok(movement);
  assert.equal(movement.amountRlusd, 1);
  assert.equal(movement.fromCurrencyCode, 'RLUSD');
  assert.equal(movement.toCurrencyCode, 'XCANNES');
  assert.equal(movement.targetCurrencyCode, 'EUR');
});

test('replayWalletTransactionsDetailed tracks pending payreq and consumes on allocation_adjust', () => {
  const txs = [
    {
      txHash: 'HP1',
      ledgerIndex: 1,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 50,
        displayAmount: 45,
        displayCurrencyCode: 'EUR',
        fxRate: 1.11,
      }),
    },
    {
      txHash: 'HP2',
      ledgerIndex: 2,
      memos: buildMemo({
        xcannes: 'allocation_adjust',
        schema: 'xcannes-allocation-v1',
        v: 1,
        action: 'allocate',
        currencyCode: 'EUR',
        amountRlusd: 30,
        reason: 'pending_payreq',
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs);
  assert.equal(result.pending.length, 1);
  assert.equal(result.pending[0].currencyCode, 'EUR');
  assert.ok(Math.abs(result.pending[0].amountRlusd - 20) < 1e-9);
});

test('replayWalletTransactionsDetailed keeps payreq pending when line deactivated before receive', () => {
  const txs = [
    {
      txHash: 'HPD1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'HPD2',
      ledgerIndex: 2,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'delete',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'HPD3',
      ledgerIndex: 3,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 42,
        displayAmount: 38,
        displayCurrencyCode: 'EUR',
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs);
  const eur = result.state.lines.get('EUR');
  assert.ok(eur);
  assert.equal(eur.active, false);
  assert.equal(eur.allocatedRlusd, 0);
  assert.equal(result.pending.length, 1);
  assert.equal(result.pending[0].currencyCode, 'EUR');
  assert.equal(result.pending[0].amountRlusd, 42);
  const paymentIn = result.movements.find((m) => m.kind === 'PAYMENT_IN');
  assert.equal(paymentIn, undefined);
  const pendingMovement = result.movements.find((m) => m.kind === 'PAYMENT_IN_PENDING');
  assert.ok(pendingMovement);
  assert.equal(pendingMovement.fromCurrencyCode, 'RLUSD');
  assert.equal(pendingMovement.toCurrencyCode, 'RLUSD');
  assert.equal(pendingMovement.amountRlusd, 42);
  assert.equal(pendingMovement.targetCurrencyCode, 'EUR');
  assert.equal(pendingMovement.displayAmount, 38);
  assert.equal(pendingMovement.displayCurrencyCode, 'EUR');
  assert.equal(pendingMovement.allocationStatus, 'pending');
  assert.equal(pendingMovement.lineActiveAtTx, false);
});

test('replayWalletTransactionsDetailed emits CONVERSION movement', () => {
  const txs = [
    {
      txHash: 'I1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'conversion',
        schema: 'xcannes-convert-v1',
        v: 1,
        base: 'EUR',
        quote: 'USD',
        amountRlusd: 100,
        amountRlusdGross: 102,
        fxRate: 1.2,
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs);
  const conversion = result.movements.find((m) => m.kind === 'CONVERSION');
  assert.ok(conversion);
  assert.equal(conversion.fromCurrencyCode, 'EUR');
  assert.equal(conversion.toCurrencyCode, 'USD');
  assert.equal(conversion.amountRlusd, 100);
});

test('replayWalletTransactions applies allocation_adjust per currency', () => {
  const txs = [
    {
      txHash: 'F1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'F2',
      ledgerIndex: 2,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 100,
      }),
    },
    {
      txHash: 'F3',
      ledgerIndex: 3,
      memos: buildMemo({
        xcannes: 'allocation_adjust',
        schema: 'xcannes-allocation-v1',
        v: 1,
        action: 'deallocate',
        currencyCode: 'EUR',
        amountRlusd: 30,
        reason: 'external_rlusd_spend',
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  assert.ok(eur);
  assert.equal(eur.allocatedRlusd, 70);
});

test('replayWalletTransactions applies allocation_adjust adjustments array', () => {
  const txs = [
    {
      txHash: 'G1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'G2',
      ledgerIndex: 2,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'USD',
      }),
    },
    {
      txHash: 'G3',
      ledgerIndex: 3,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 50,
      }),
    },
    {
      txHash: 'G4',
      ledgerIndex: 4,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'USD',
        amountRlusd: 20,
      }),
    },
    {
      txHash: 'G5',
      ledgerIndex: 5,
      memos: buildMemo({
        xcannes: 'allocation_adjust',
        schema: 'xcannes-allocation-v1',
        v: 1,
        action: 'deallocate',
        adjustments: [
          { currencyCode: 'EUR', amountRlusd: 10 },
          { currencyCode: 'USD', amountRlusd: 5 },
        ],
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  const usd = state.lines.get('USD');
  assert.ok(eur);
  assert.ok(usd);
  assert.equal(eur.allocatedRlusd, 40);
  assert.equal(usd.allocatedRlusd, 15);
});

test('replayWalletTransactions tracks last* on state changes only (option B)', () => {
  const txs = [
    {
      txHash: 'L1',
      ledgerIndex: 1,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'L2',
      ledgerIndex: 2,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'delete',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'L3',
      ledgerIndex: 3,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'EUR',
        amountRlusd: 25,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  assert.ok(eur);
  assert.equal(eur.active, false);
  assert.equal(eur.allocatedRlusd, 0);
  assert.equal(eur.lastLedgerIndex, 2);
  assert.equal(eur.lastTxHash, 'L2');
});

test('replayWalletTransactions updates last* for conversion base and quote', () => {
  const txs = [
    {
      txHash: 'C10',
      ledgerIndex: 10,
      memos: buildMemo({
        xcannes: 'conversion',
        schema: 'xcannes-convert-v1',
        v: 1,
        base: 'EUR',
        quote: 'USD',
        amountRlusd: 90,
        amountRlusdGross: 100,
        fxRate: 1.1,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  const usd = state.lines.get('USD');
  assert.ok(eur);
  assert.ok(usd);
  assert.equal(eur.lastLedgerIndex, 10);
  assert.equal(eur.lastTxHash, 'C10');
  assert.equal(usd.lastLedgerIndex, 10);
  assert.equal(usd.lastTxHash, 'C10');
});

test('replayWalletTransactions updates last* for allocation_adjust adjustments', () => {
  const txs = [
    {
      txHash: 'A10',
      ledgerIndex: 5,
      memos: buildMemo({
        xcannes: 'allocation_adjust',
        schema: 'xcannes-allocation-v1',
        v: 1,
        action: 'allocate',
        adjustments: [
          { currencyCode: 'EUR', amountRlusd: 10 },
          { currencyCode: 'MXN', amountRlusd: 5 },
        ],
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  const mxn = state.lines.get('MXN');
  assert.ok(eur);
  assert.ok(mxn);
  assert.equal(eur.lastLedgerIndex, 5);
  assert.equal(eur.lastTxHash, 'A10');
  assert.equal(mxn.lastLedgerIndex, 5);
  assert.equal(mxn.lastTxHash, 'A10');
});
