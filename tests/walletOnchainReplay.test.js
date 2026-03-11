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

test('replayWalletTransactions preserves defaultCurrency from wallet_label memo', () => {
  const txs = [
    {
      txHash: 'DC1',
      ledgerIndex: 10,
      memos: buildMemo({
        xcannes: 'wallet_label',
        schema: 'xcannes-wallet-label-v1',
        v: 1,
        label: 'Alice',
        defaultCurrency: 'EUR',
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  assert.equal(state.walletLabel, 'Alice');
  assert.equal(state.defaultCurrency, 'EUR');
});

test('replayWalletTransactions applies currency_line activate', () => {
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
  ];

  const state = replayWalletTransactions(txs);
  const line = state.lines.get('EUR');
  assert.ok(line);
  assert.equal(line.active, true);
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
        quote: 'RLUSD',
        amountRlusd: 5,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const xrp = state.lines.get('XRP');
  const rlusd = state.lines.get('RLUSD');
  assert.ok(xrp);
  assert.ok(rlusd);
  assert.equal(xrp.allocatedRlusd, 15);
  assert.equal(rlusd.allocatedRlusd, 5);
});

test('replayWalletTransactions auto-activates line on payreq receive', () => {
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
  assert.equal(mxn.active, true);
  assert.equal(mxn.allocatedRlusd, 50);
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

test('replayWalletTransactionsDetailed does not emit currency line fee movement', () => {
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
  assert.equal(movement, undefined);
});

test('replayWalletTransactionsDetailed auto-activates line on payreq receive', () => {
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
  ];

  const result = replayWalletTransactionsDetailed(txs);
  const eur = result.state.lines.get('EUR');
  assert.ok(eur);
  assert.equal(eur.active, true);
  assert.equal(eur.allocatedRlusd, 50);
  const paymentIn = result.movements.find((m) => m.kind === 'PAYMENT_IN');
  assert.ok(paymentIn);
  assert.equal(paymentIn.amountRlusd, 50);
});

test('replayWalletTransactionsDetailed auto-activates and credits on payreq receive', () => {
  const txs = [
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
  assert.equal(eur.active, true);
  assert.equal(eur.allocatedRlusd, 42);
  const paymentIn = result.movements.find((m) => m.kind === 'PAYMENT_IN');
  assert.ok(paymentIn);
  assert.equal(paymentIn.amountRlusd, 42);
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
  assert.equal(eur.active, true);
  assert.equal(eur.allocatedRlusd, 25);
  assert.equal(eur.lastLedgerIndex, 3);
  assert.equal(eur.lastTxHash, 'L3');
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

// ── Anchor auto-activation regression tests ──────────────────────────────────

test('anchorMode conversion with lineStates activates new currency lines', () => {
  // Simulate a USD→EUR conversion where EUR line does not exist yet.
  // The lineStates anchor should create AND activate the EUR line.
  const txs = [
    {
      txHash: 'CONV1',
      ledgerIndex: 100,
      memos: buildMemo({
        xcannes: 'conversion',
        schema: 'xcannes-convert-v1',
        v: 1,
        base: 'USD',
        quote: 'EUR',
        amountRlusd: 9.5,
        amountRlusdGross: 10,
        fxRate: 1,
        fxSource: 'FAWAZ',
        spreadRlusd: 0.5,
        lineStates: [
          { currencyCode: 'USD', allocatedRlusdAfter: 90 },
          { currencyCode: 'EUR', allocatedRlusdAfter: 9.5 },
        ],
      }),
    },
  ];

  const state = replayWalletTransactions(txs, { anchorMode: true });
  const eur = state.lines.get('EUR');
  assert.ok(eur, 'EUR line should exist after conversion');
  assert.equal(eur.allocatedRlusd, 9.5);
  assert.equal(eur.active, true, 'EUR line should be auto-activated by anchor with positive allocation');
  assert.equal(eur.anchorSeen, true);

  const usd = state.lines.get('USD');
  assert.ok(usd, 'USD line should exist after conversion');
  assert.equal(usd.allocatedRlusd, 90);
  assert.equal(usd.active, true, 'USD line should be auto-activated by anchor with positive allocation');
});

test('anchorMode conversion with lineStates does not activate lines with zero allocation', () => {
  const txs = [
    {
      txHash: 'CONV2',
      ledgerIndex: 200,
      memos: buildMemo({
        xcannes: 'conversion',
        schema: 'xcannes-convert-v1',
        v: 1,
        base: 'USD',
        quote: 'EUR',
        amountRlusd: 100,
        amountRlusdGross: 100,
        fxRate: 1,
        lineStates: [
          { currencyCode: 'USD', allocatedRlusdAfter: 0 },
          { currencyCode: 'EUR', allocatedRlusdAfter: 100 },
        ],
      }),
    },
  ];

  const state = replayWalletTransactions(txs, { anchorMode: true });
  const usd = state.lines.get('USD');
  assert.ok(usd, 'USD line should exist');
  assert.equal(usd.allocatedRlusd, 0);
  assert.equal(usd.active, false, 'USD line with zero allocation should remain inactive');

  const eur = state.lines.get('EUR');
  assert.ok(eur, 'EUR line should exist');
  assert.equal(eur.allocatedRlusd, 100);
  assert.equal(eur.active, true, 'EUR line with positive allocation should be active');
});

test('anchorMode detailed replay emits movement AND activates new line', () => {
  const txs = [
    {
      txHash: 'CONV3',
      ledgerIndex: 300,
      memos: buildMemo({
        xcannes: 'conversion',
        schema: 'xcannes-convert-v1',
        v: 1,
        base: 'USD',
        quote: 'GBP',
        amountRlusd: 50,
        amountRlusdGross: 50,
        fxRate: 1,
        lineStates: [
          { currencyCode: 'USD', allocatedRlusdAfter: 50 },
          { currencyCode: 'GBP', allocatedRlusdAfter: 50 },
        ],
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs, { anchorMode: true });
  const gbp = result.state.lines.get('GBP');
  assert.ok(gbp, 'GBP line should exist');
  assert.equal(gbp.active, true, 'GBP line should be active');
  assert.equal(gbp.allocatedRlusd, 50);

  const conversion = result.movements.find((m) => m.kind === 'CONVERSION');
  assert.ok(conversion, 'Conversion movement should be emitted');
  assert.equal(conversion.fromCurrencyCode, 'USD');
  assert.equal(conversion.toCurrencyCode, 'GBP');
  assert.equal(conversion.amountRlusd, 50);
});

// ═══════════════════════════════════════════════════════════
// Moonpay memo replay tests
// ═══════════════════════════════════════════════════════════

test('replayWalletTransactionsDetailed processes moonpay BUY memo', () => {
  const txs = [
    {
      txHash: 'MP_BUY_1',
      ledgerIndex: 100,
      memos: buildMemo({
        xcannes: 'moonpay',
        schema: 'xcannes-moonpay-v1',
        v: 1,
        side: 'buy',
        currencyCode: 'RLUSD',
        amountRlusd: 100,
        amount: 100,
        provider: 'MoonPay',
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs, { anchorMode: true });
  const buyMovement = result.movements.find((m) => m.kind === 'MOONPAY_BUY');
  assert.ok(buyMovement, 'MOONPAY_BUY movement should be emitted');
  assert.equal(buyMovement.fromCurrencyCode, 'FIAT');
  assert.equal(buyMovement.toCurrencyCode, 'RLUSD');
  assert.equal(buyMovement.amountRlusd, 100);
});

test('replayWalletTransactionsDetailed processes moonpay SELL memo', () => {
  const txs = [
    {
      txHash: 'MP_SELL_1',
      ledgerIndex: 101,
      memos: buildMemo({
        xcannes: 'moonpay',
        schema: 'xcannes-moonpay-v1',
        v: 1,
        side: 'sell',
        currencyCode: 'RLUSD',
        amountRlusd: 50,
        amount: 50,
        provider: 'MoonPay',
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs, { anchorMode: true });
  const sellMovement = result.movements.find((m) => m.kind === 'MOONPAY_SELL');
  assert.ok(sellMovement, 'MOONPAY_SELL movement should be emitted');
  assert.equal(sellMovement.fromCurrencyCode, 'RLUSD');
  assert.equal(sellMovement.toCurrencyCode, 'FIAT');
  assert.equal(sellMovement.amountRlusd, 50);
});

test('replayWalletTransactionsDetailed ignores moonpay with invalid side', () => {
  const txs = [
    {
      txHash: 'MP_BAD_1',
      ledgerIndex: 102,
      memos: buildMemo({
        xcannes: 'moonpay',
        schema: 'xcannes-moonpay-v1',
        v: 1,
        side: 'invalid',
        currencyCode: 'RLUSD',
        amountRlusd: 100,
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs, { anchorMode: true });
  const moonpayMovements = result.movements.filter(
    (m) => m.kind === 'MOONPAY_BUY' || m.kind === 'MOONPAY_SELL'
  );
  assert.equal(moonpayMovements.length, 0, 'Invalid side should emit no moonpay movement');
});

test('replayWalletTransactionsDetailed ignores moonpay with zero amountRlusd', () => {
  const txs = [
    {
      txHash: 'MP_ZERO_1',
      ledgerIndex: 103,
      memos: buildMemo({
        xcannes: 'moonpay',
        schema: 'xcannes-moonpay-v1',
        v: 1,
        side: 'buy',
        currencyCode: 'RLUSD',
        amountRlusd: 0,
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs, { anchorMode: true });
  const moonpayMovements = result.movements.filter(
    (m) => m.kind === 'MOONPAY_BUY' || m.kind === 'MOONPAY_SELL'
  );
  assert.equal(moonpayMovements.length, 0, 'Zero amountRlusd should emit no moonpay movement');
});

// ═══════════════════════════════════════════════════════════
// Dedup (seenTx) tests
// ═══════════════════════════════════════════════════════════

test('replayWalletTransactions deduplicates identical txHash', () => {
  const txs = [
    {
      txHash: 'DEDUP_1',
      ledgerIndex: 10,
      memos: buildMemo({
        xcannes: 'wallet_label',
        schema: 'xcannes-wallet-label-v1',
        v: 1,
        label: 'FIRST',
      }),
    },
    {
      txHash: 'DEDUP_1',
      ledgerIndex: 10,
      memos: buildMemo({
        xcannes: 'wallet_label',
        schema: 'xcannes-wallet-label-v1',
        v: 1,
        label: 'DUPLICATE',
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  // The second tx with same hash should be skipped — label remains FIRST
  assert.equal(state.walletLabel, 'FIRST');
});

test('replayWalletTransactionsDetailed deduplicates identical txHash in movements', () => {
  const txs = [
    {
      txHash: 'DEDUP_M1',
      ledgerIndex: 10,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'EUR',
      }),
    },
    {
      txHash: 'DEDUP_M1',
      ledgerIndex: 10,
      memos: buildMemo({
        xcannes: 'currency_line',
        schema: 'xcannes-currency-line-v1',
        v: 1,
        action: 'activate',
        currencyCode: 'GBP',
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs, { anchorMode: true });
  // Second tx should be skipped — only EUR line, no GBP
  assert.ok(result.state.lines.has('EUR'), 'EUR should be activated');
  assert.ok(!result.state.lines.has('GBP'), 'GBP should NOT be activated (dedup)');
});

// ═══════════════════════════════════════════════════════════
// extractXcannesMemoEntries edge cases
// ═══════════════════════════════════════════════════════════

test('extractXcannesMemoEntries handles corrupt hex (odd-length MemoData)', () => {
  const memos = [
    {
      Memo: {
        MemoData: 'ABC',  // odd-length hex — invalid
        MemoType: toHex('XCANNES'),
        MemoFormat: toHex('application/json'),
      },
    },
  ];

  const entries = extractXcannesMemoEntries(memos);
  assert.equal(entries.length, 0, 'Corrupt hex should yield no entries');
});

test('extractXcannesMemoEntries handles non-JSON MemoData', () => {
  const memos = [
    {
      Memo: {
        MemoData: toHex('not JSON at all'),
        MemoType: toHex('XCANNES'),
        MemoFormat: toHex('application/json'),
      },
    },
  ];

  const entries = extractXcannesMemoEntries(memos);
  assert.equal(entries.length, 0, 'Non-JSON data should yield no entries');
});

test('extractXcannesMemoEntries handles empty MemoData', () => {
  const memos = [
    {
      Memo: {
        MemoData: '',
        MemoType: toHex('XCANNES'),
        MemoFormat: toHex('application/json'),
      },
    },
  ];

  const entries = extractXcannesMemoEntries(memos);
  assert.equal(entries.length, 0, 'Empty MemoData should yield no entries');
});

test('extractXcannesMemoEntries handles null/undefined memos array', () => {
  assert.equal(extractXcannesMemoEntries(null).length, 0);
  assert.equal(extractXcannesMemoEntries(undefined).length, 0);
  assert.equal(extractXcannesMemoEntries('not-an-array').length, 0);
});

test('extractXcannesMemoEntries handles memo without Memo wrapper', () => {
  const memos = [{ notMemo: { MemoData: toHex('{}') } }];
  const entries = extractXcannesMemoEntries(memos);
  assert.equal(entries.length, 0, 'Entry without Memo key should be ignored');
});

test('extractXcannesMemoEntries accepts lowercase memo key', () => {
  const memos = [
    {
      memo: {
        MemoData: toHex(JSON.stringify({
          xcannes: 'wallet_label',
          schema: 'xcannes-wallet-label-v1',
          v: 1,
          label: 'LOWER',
        })),
        MemoType: toHex('XCANNES'),
        MemoFormat: toHex('application/json'),
      },
    },
  ];

  const entries = extractXcannesMemoEntries(memos);
  assert.equal(entries.length, 1, 'Lowercase memo key should be accepted');
  assert.equal(entries[0].payload.label, 'LOWER');
});
