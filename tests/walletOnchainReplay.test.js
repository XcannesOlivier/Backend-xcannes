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

test('replayWalletTransactions applies payreq receive + conversion allocations', () => {
  const txs = [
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
  assert.ok(eur);
  assert.equal(eur.allocatedRlusd, 90);
  assert.equal(state.totalConversionFeesRlusd, 1.5);
});

test('replayWalletTransactions applies manual payreq receive when line active', () => {
  const txs = [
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
  assert.ok(eur);
  assert.equal(eur.allocatedRlusd, 90);
});

test('replayWalletTransactions ignores conversion missing gross and base/fxRate for non-XRPL pair', () => {
  const txs = [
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
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'payreq',
        targetCurrencyCode: 'XRP',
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
  // XRP/RLUSD are on-chain/system assets and are not tracked as off-chain lines.
  assert.equal(state.lines.has('XRP'), false);
  assert.equal(state.lines.has('RLUSD'), false);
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

test('replayWalletTransactions tracks last* on state changes only (option B)', () => {
  const txs = [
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
  assert.ok(eur);
  assert.equal(eur.lastLedgerIndex, 10);
  assert.equal(eur.lastTxHash, 'C10');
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

test('anchorMode payreq receive ignores allocatedRlusdAfter anchor (receiver cannot know)', () => {
  const txs = [
    {
      txHash: 'PR1',
      ledgerIndex: 1,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'manual',
        targetCurrencyCode: 'AED',
        amountRlusd: 0.2722940776,
        // Bogus/foreign anchor — must be ignored on receive.
        allocatedRlusdAfter: 0.6347089224,
        fxRate: 0.2722940776,
      }),
    },
  ];

  const state = replayWalletTransactions(txs, { anchorMode: true });
  const aed = state.lines.get('AED');
  assert.ok(aed);
  assert.equal(aed.allocatedRlusd, 0.272294);
});

test('anchorMode payreq send applies allocatedRlusdAfter anchor', () => {
  const txs = [
    {
      txHash: 'PR2',
      ledgerIndex: 1,
      direction: 'send',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        origin: 'manual',
        targetCurrencyCode: 'AED',
        amountRlusd: 0.1,
        allocatedRlusdAfter: 0.4,
        fxRate: 0.2722940776,
      }),
    },
  ];

  const state = replayWalletTransactions(txs, { anchorMode: true });
  const aed = state.lines.get('AED');
  assert.ok(aed);
  assert.equal(aed.allocatedRlusd, 0.4);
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
        sourceCurrencyCode: 'EUR',
        sourceAmount: 46.3,
        provider: 'MoonPay',
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs, { anchorMode: true });
  const sellMovement = result.movements.find((m) => m.kind === 'MOONPAY_SELL');
  assert.ok(sellMovement, 'MOONPAY_SELL movement should be emitted');
  assert.equal(sellMovement.fromCurrencyCode, 'EUR');
  assert.equal(sellMovement.toCurrencyCode, 'FIAT');
  assert.equal(sellMovement.amountRlusd, 50);
  assert.equal(sellMovement.displayAmount, 46.3);
  assert.equal(sellMovement.displayCurrencyCode, 'EUR');
});

test('replayWalletTransactions debits the source currency line on moonpay SELL memo', () => {
  const txs = [
    {
      txHash: 'PAYREQ_EUR_1',
      ledgerIndex: 100,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        targetCurrencyCode: 'EUR',
        amountRlusd: 100,
        fxRate: 1,
      }),
    },
    {
      txHash: 'MP_SELL_2',
      ledgerIndex: 101,
      memos: buildMemo({
        xcannes: 'moonpay',
        schema: 'xcannes-moonpay-v1',
        v: 1,
        side: 'sell',
        currencyCode: 'RLUSD',
        amountRlusd: 60,
        amount: 60,
        sourceCurrencyCode: 'EUR',
        sourceAmount: 55,
        provider: 'MoonPay',
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const eur = state.lines.get('EUR');
  assert.ok(eur, 'EUR line should exist');
  assert.equal(eur.allocatedRlusd, 40);
});

test('replayWalletTransactions debits the source currency line on simpleswap OUT memo', () => {
  const txs = [
    {
      txHash: 'PAYREQ_GBP_1',
      ledgerIndex: 100,
      direction: 'receive',
      memos: buildMemo({
        xcannes: 'payreq',
        schema: 'xcannes-payreq-v1',
        v: 1,
        targetCurrencyCode: 'GBP',
        amountRlusd: 120,
        fxRate: 1,
      }),
    },
    {
      txHash: 'SS_OUT_1',
      ledgerIndex: 101,
      memos: buildMemo({
        xcannes: 'simpleswap',
        v: 2,
        side: 'out',
        exchangeId: 'ss_1',
        targetCurrencyCode: 'USDC',
        amountRlusd: 70,
        sourceCurrencyCode: 'GBP',
        sourceAmount: 55.4,
      }),
    },
  ];

  const state = replayWalletTransactions(txs);
  const gbp = state.lines.get('GBP');
  assert.ok(gbp, 'GBP line should exist');
  assert.equal(gbp.allocatedRlusd, 50);
});

test('replayWalletTransactionsDetailed emits simpleswap OUT movement with source display details', () => {
  const txs = [
    {
      txHash: 'SS_OUT_2',
      ledgerIndex: 102,
      memos: buildMemo({
        xcannes: 'simpleswap',
        v: 2,
        side: 'out',
        exchangeId: 'ss_2',
        targetCurrencyCode: 'USDT',
        amountRlusd: 25,
        sourceCurrencyCode: 'EUR',
        sourceAmount: 23.5,
        provider: 'SimpleSwap',
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs, { anchorMode: true });
  const movement = result.movements.find((m) => m.kind === 'SIMPLESWAP_SWAP_OUT');
  assert.ok(movement, 'SIMPLESWAP_SWAP_OUT movement should be emitted');
  assert.equal(movement.fromCurrencyCode, 'EUR');
  assert.equal(movement.toCurrencyCode, 'USDT');
  assert.equal(movement.amountRlusd, 25);
  assert.equal(movement.displayAmount, 23.5);
  assert.equal(movement.displayCurrencyCode, 'EUR');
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
        xcannes: 'wallet_label',
        schema: 'xcannes-wallet-label-v1',
        v: 1,
        label: 'FIRST',
      }),
    },
    {
      txHash: 'DEDUP_M1',
      ledgerIndex: 10,
      memos: buildMemo({
        xcannes: 'wallet_label',
        schema: 'xcannes-wallet-label-v1',
        v: 1,
        label: 'SECOND',
      }),
    },
  ];

  const result = replayWalletTransactionsDetailed(txs, { anchorMode: true });
  // Second tx should be skipped — label remains FIRST
  assert.equal(result.state.walletLabel, 'FIRST');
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

test('replayWalletTransactionsDetailed emits MOONPAY_BUY when moonpayTag is set and no memos exist', () => {
  const movements = [];
  replayWalletTransactionsDetailed(
    [
      {
        txHash: 'MP1',
        ledgerIndex: 1,
        direction: 'receive',
        createdAt: new Date('2026-03-25T00:00:00Z'),
        amountRlusd: 123.45,
        memos: [],
        moonpayTag: true,
      },
    ],
    {
      emitMovement: (movement) => movements.push(movement),
    }
  );

  assert.equal(movements.length, 1);
  assert.equal(movements[0].kind, 'MOONPAY_BUY');
  assert.equal(movements[0].toCurrencyCode, 'RLUSD');
  assert.equal(movements[0].amountRlusd, 123.45);
});

test('replayWalletTransactionsDetailed does not emit MOONPAY_BUY when moonpayTag is missing and no memos exist', () => {
  const movements = [];
  replayWalletTransactionsDetailed(
    [
      {
        txHash: 'MP2',
        ledgerIndex: 1,
        direction: 'receive',
        createdAt: new Date('2026-03-25T00:00:00Z'),
        amountRlusd: 10,
        memos: [],
        moonpayTag: false,
      },
    ],
    {
      emitMovement: (movement) => movements.push(movement),
    }
  );

  assert.equal(movements.length, 0);
});
