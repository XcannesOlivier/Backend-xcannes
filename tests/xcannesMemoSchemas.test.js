const test = require('node:test');
const assert = require('node:assert/strict');

const {
  validateXcannesMemoPayload,
  buildWalletLabelMemo,
  buildConversionMemo,
  buildPayreqMemo,
  buildMoonpayMemo,
  buildSimpleSwapMemo,
  buildReconcileMemo,
  MEMO_FORMAT_VERSION,
  MEMO_MAX_JSON_BYTES,
  toV2Compact,
  inferXcannesMemoType,
} = require('../utils/xcannesMemoSchemas');

test('validateXcannesMemoPayload accepts a valid wallet_label memo (create)', () => {
  const payload = {
    xcannes: 'wallet_label',
    v: 2,
    label: 'MON WALLET',
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, true);
  assert.equal(result.type, 'wallet_label');
  assert.equal(result.payload.label, 'MON WALLET');
});

test('validateXcannesMemoPayload rejects wallet_label without label', () => {
  const payload = {
    xcannes: 'wallet_label',
    v: 2,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('wallet_label.label'));
});

test('payreq memo requires origin in create mode', () => {
  const payload = {
    xcannes: 'payreq',
    v: 2,
    targetCurrencyCode: 'EUR',
    amountRlusd: 10,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('payreq.origin'));
});

test('payreq memo accepts manual/spread origins in create mode', () => {
  for (const origin of ['manual', 'spread']) {
    const payload = {
      xcannes: 'payreq',
      v: 2,
      origin,
      targetCurrencyCode: 'EUR',
      amountRlusd: 10,
    };

    const result = validateXcannesMemoPayload(payload, { mode: 'create' });
    assert.equal(result.ok, true);
    assert.equal(result.payload.origin, origin);
  }
});

test('payreq memo rejects unknown origin in create mode', () => {
  const payload = {
    xcannes: 'payreq',
    v: 2,
    origin: 'foo',
    targetCurrencyCode: 'EUR',
    amountRlusd: 10,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('payreq.origin'));
});

test('payreq without xc/xcannes marker is rejected in parse mode', () => {
  const payload = {
    targetCurrencyCode: 'EUR',
    amountRlusd: 10,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'parse' });
  assert.equal(result.ok, false);
});

test('conversion memo rejects non-positive amountRlusd', () => {
  const payload = {
    xcannes: 'conversion',
    v: 2,
    base: 'EUR',
    quote: 'USD',
    amountRlusd: 0,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('conversion.amountRlusd'));
});

test('conversion memo rejects missing gross and base/fxRate for non-XRPL pair', () => {
  const payload = {
    xcannes: 'conversion',
    v: 2,
    base: 'EUR',
    quote: 'USD',
    amountRlusd: 12,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('conversion.amountRlusdGross'));
});

test('conversion memo allows missing gross/base/fxRate for XRPL assets', () => {
  const payload = {
    xcannes: 'conversion',
    v: 2,
    base: 'XRP',
    quote: 'RLUSD',
    amountRlusd: 5,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, true);
});

test('conversion memo accepts lineStates anchors', () => {
  const payload = {
    xcannes: 'conversion',
    v: 2,
    base: 'EUR',
    quote: 'USD',
    amountRlusd: 12,
    amountRlusdGross: 12,
    lineStates: [
      { currencyCode: 'EUR', allocatedRlusdAfter: 80 },
      { currencyCode: 'USD', allocatedRlusdAfter: 120.5 },
    ],
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, true);
  assert.equal(result.payload.lineStates.length, 2);
});

test('payreq memo accepts allocatedRlusdAfter anchor', () => {
  const payload = {
    xcannes: 'payreq',
    v: 2,
    origin: 'manual',
    targetCurrencyCode: 'EUR',
    amountRlusd: 10,
    allocatedRlusdAfter: 90,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, true);
  assert.equal(result.payload.allocatedRlusdAfter, 90);
});

test('buildWalletLabelMemo includes defaultCurrency when provided', () => {
  const withCurrency = buildWalletLabelMemo({ label: 'John', defaultCurrency: 'eur' });
  assert.equal(withCurrency.xc, 'wl');
  assert.equal(withCurrency.l, 'John');
  assert.equal(withCurrency.dc, 'EUR');
  assert.equal(withCurrency.v, 2);

  const withoutCurrency = buildWalletLabelMemo({ label: 'Jane' });
  assert.equal(withoutCurrency.l, 'Jane');
  assert.equal(withoutCurrency.dc, undefined);
});

test('builders return v2 compact payloads', () => {
  const label = buildWalletLabelMemo({ label: 'Test' });
  assert.equal(label.xc, 'wl');
  assert.equal(label.v, 2);
  assert.equal(label.schema, undefined); // v2 has no schema field

  const conversion = buildConversionMemo({
    base: 'EUR',
    quote: 'USD',
    amountRlusd: 12,
    amountRlusdGross: 12,
  });
  assert.equal(conversion.xc, 'cv');
  assert.equal(conversion.b, 'EUR');
  assert.equal(conversion.q, 'USD');
  assert.equal(conversion.r, 12);

  const payreq = buildPayreqMemo({
    origin: 'payreq',
    targetCurrencyCode: 'EUR',
    amountRlusd: 5,
  });
  assert.equal(payreq.xc, 'pr');
  assert.equal(payreq.tc, 'EUR');
  assert.equal(payreq.o, 'p'); // short origin
});

// ═══════════════════════════════════════════════════════════════════════════════
// MOONPAY MEMO — previously 0 tests
// ═══════════════════════════════════════════════════════════════════════════════

test('buildMoonpayMemo produces a valid buy memo', () => {
  const memo = buildMoonpayMemo({
    side: 'buy',
    currencyCode: 'EUR',
    amount: 100,
    amountRlusd: 95,
  });
  assert.ok(memo);
  assert.equal(memo.xc, 'mp');
  assert.equal(memo.v, 2);
  assert.equal(memo.sd, 'b');   // short side
  assert.equal(memo.c, 'EUR');
  assert.equal(memo.a, 100);
  assert.equal(memo.r, 95);
});

test('buildMoonpayMemo produces a valid sell memo', () => {
  const memo = buildMoonpayMemo({
    side: 'sell',
    currencyCode: 'RLUSD',
    amount: 50,
    amountRlusd: 50,
    sourceCurrencyCode: 'MAD',
    sourceAmount: 500,
  });
  assert.ok(memo);
  assert.equal(memo.sd, 's');   // short side
  assert.equal(memo.c, 'RLUSD');
  assert.equal(memo.sc, 'MAD');
  assert.equal(memo.sa, 500);
});

test('buildMoonpayMemo returns null for invalid side', () => {
  assert.equal(buildMoonpayMemo({ side: 'invalid', amountRlusd: 10 }), null);
  assert.equal(buildMoonpayMemo({ side: '', amountRlusd: 10 }), null);
  assert.equal(buildMoonpayMemo({ amountRlusd: 10 }), null);
});

test('validateXcannesMemoPayload accepts moonpay memo in create mode', () => {
  const payload = {
    xcannes: 'moonpay',
    v: 2,
    side: 'buy',
    amountRlusd: 100,
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, true);
  assert.equal(result.type, 'moonpay');
  assert.equal(result.payload.side, 'buy');
  assert.equal(result.payload.provider, 'moonpay');
});

test('validateXcannesMemoPayload rejects moonpay without side', () => {
  const payload = {
    xcannes: 'moonpay',
    v: 2,
    amountRlusd: 100,
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('moonpay.side'));
});

test('validateXcannesMemoPayload rejects moonpay with bad side', () => {
  const payload = {
    xcannes: 'moonpay',
    v: 2,
    side: 'exchange',
    amountRlusd: 100,
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('moonpay.side'));
});

test('buildSimpleSwapMemo produces a valid out memo with source line details', () => {
  const memo = buildSimpleSwapMemo({
    side: 'out',
    exchangeId: 'ss_123',
    targetCurrencyCode: 'USDC',
    amountRlusd: 50,
    sourceCurrencyCode: 'EUR',
    sourceAmount: 46.3,
  });
  assert.ok(memo);
  assert.equal(memo.xc, 'ss');
  assert.equal(memo.v, 2);
  assert.equal(memo.sd, 'o');
  assert.equal(memo.id, 'ss_123');
  assert.equal(memo.tc, 'USDC');
  assert.equal(memo.r, 50);
  assert.equal(memo.sc, 'EUR');
  assert.equal(memo.sa, 46.3);
});

test('validateXcannesMemoPayload accepts simpleswap memo with source line details', () => {
  const payload = {
    xcannes: 'simpleswap',
    v: 2,
    side: 'out',
    amountRlusd: 100,
    sourceCurrencyCode: 'GBP',
    sourceAmount: 79.2,
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, true);
  assert.equal(result.type, 'simpleswap');
  assert.equal(result.payload.side, 'out');
  assert.equal(result.payload.sourceCurrencyCode, 'GBP');
  assert.equal(result.payload.sourceAmount, 79.2);
});

test('validateXcannesMemoPayload rejects simpleswap with invalid source currency details', () => {
  const payload = {
    xcannes: 'simpleswap',
    v: 2,
    side: 'out',
    amountRlusd: 100,
    sourceCurrencyCode: 'A',
    sourceAmount: -5,
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('simpleswap.sourceCurrencyCode'));
  assert.ok(result.errors.includes('simpleswap.sourceAmount'));
});

// ═══════════════════════════════════════════════════════════════════════════════
// validateXcannesMemoPayload — edge cases
// ═══════════════════════════════════════════════════════════════════════════════

test('validateXcannesMemoPayload rejects non-object payload', () => {
  assert.equal(validateXcannesMemoPayload(null).ok, false);
  assert.equal(validateXcannesMemoPayload('string').ok, false);
  assert.equal(validateXcannesMemoPayload(42).ok, false);
  assert.equal(validateXcannesMemoPayload(undefined).ok, false);
});

test('validateXcannesMemoPayload rejects unknown memo type', () => {
  const result = validateXcannesMemoPayload({
    xcannes: 'unknown_type',
    v: 2,
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('type'));
});

test('validateXcannesMemoPayload in parse mode requires xc or xcannes marker', () => {
  const result = validateXcannesMemoPayload({
    targetCurrencyCode: 'USD',
    amountRlusd: 5,
  }, { mode: 'parse' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('type'));
});

// ═══════════════════════════════════════════════════════════════════════════════
// V2 COMPACT FORMAT — round-trip tests
// ═══════════════════════════════════════════════════════════════════════════════

test('v2 round-trip: buildConversionMemo → parse → long keys', () => {
  const compact = buildConversionMemo({
    base: 'EUR',
    quote: 'GBP',
    amountRlusd: 117.5,
    amountRlusdGross: 118.69,
    amountBase: 100,
    fxRate: 1.175,
    fxSource: 'FAWAZ',
    spreadRlusd: 1.19,
    lineStates: [
      { currencyCode: 'EUR', allocatedRlusdAfter: 350 },
      { currencyCode: 'GBP', allocatedRlusdAfter: 317.5 },
    ],
  });

  // Verify compact format
  assert.equal(compact.xc, 'cv');
  assert.equal(compact.v, 2);
  assert.equal(compact.b, 'EUR');
  assert.equal(compact.q, 'GBP');
  assert.equal(compact.r, 117.5);
  assert.equal(compact.ab, 100);
  assert.equal(compact.fx, 1.175);
  assert.equal(compact.sp, 1.19);
  assert.equal(compact.rg, 118.69); // amountRlusdGross compacted
  assert.equal(compact.fs, undefined); // FAWAZ is default, omitted
  assert.deepEqual(compact.ls, [['EUR', 350], ['GBP', 317.5]]);
  assert.equal(compact.schema, undefined); // no schema in v2

  // Parse it back — should produce long-key normalized payload
  const parsed = validateXcannesMemoPayload(compact, { mode: 'parse' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.type, 'conversion');
  assert.equal(parsed.payload.base, 'EUR');
  assert.equal(parsed.payload.quote, 'GBP');
  assert.equal(parsed.payload.amountRlusd, 117.5);
  assert.equal(parsed.payload.amountRlusdGross, 118.69); // survives round-trip
  assert.equal(parsed.payload.amountBase, 100);
  assert.equal(parsed.payload.fxRate, 1.175);
  assert.equal(parsed.payload.spreadRlusd, 1.19);
  assert.equal(parsed.payload.lineStates.length, 2);
  assert.equal(parsed.payload.lineStates[0].currencyCode, 'EUR');
  assert.equal(parsed.payload.lineStates[0].allocatedRlusdAfter, 350);
});

test('v2 round-trip: buildPayreqMemo → parse → long keys', () => {
  const compact = buildPayreqMemo({
    origin: 'payreq',
    targetCurrencyCode: 'EUR',
    amountRlusd: 100,
    displayAmount: 92.59,
    fxRate: 1.08,
    fxSource: 'FAWAZ',
    allocatedRlusdAfter: 350,
    note: 'Loyer',
  });

  assert.equal(compact.xc, 'pr');
  assert.equal(compact.o, 'p');    // short origin
  assert.equal(compact.tc, 'EUR');
  assert.equal(compact.r, 100);
  assert.equal(compact.da, 92.59);
  assert.equal(compact.n, 'Loyer');
  assert.equal(compact.fs, undefined); // FAWAZ omitted

  const parsed = validateXcannesMemoPayload(compact, { mode: 'parse' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.type, 'payreq');
  assert.equal(parsed.payload.origin, 'payreq');   // expanded back to long
  assert.equal(parsed.payload.targetCurrencyCode, 'EUR');
  assert.equal(parsed.payload.amountRlusd, 100);
  assert.equal(parsed.payload.allocatedRlusdAfter, 350);
  assert.equal(parsed.payload.note, 'Loyer');
});

test('v2 round-trip: buildWalletLabelMemo → parse → long keys', () => {
  const compact = buildWalletLabelMemo({ label: 'Mon Wallet', defaultCurrency: 'EUR' });

  assert.equal(compact.xc, 'wl');
  assert.equal(compact.l, 'Mon Wallet');
  assert.equal(compact.dc, 'EUR');

  const parsed = validateXcannesMemoPayload(compact, { mode: 'parse' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.type, 'wallet_label');
  assert.equal(parsed.payload.label, 'Mon Wallet');
  assert.equal(parsed.payload.defaultCurrency, 'EUR');
});

test('v2 round-trip: buildMoonpayMemo → parse → long keys', () => {
  const compact = buildMoonpayMemo({
    side: 'sell',
    currencyCode: 'RLUSD',
    amount: 200,
    amountRlusd: 200,
    sourceCurrencyCode: 'EUR',
    sourceAmount: 185.19,
  });

  assert.equal(compact.xc, 'mp');
  assert.equal(compact.sd, 's');
  assert.equal(compact.c, 'RLUSD');
  assert.equal(compact.sc, 'EUR');
  assert.equal(compact.sa, 185.19);

  const parsed = validateXcannesMemoPayload(compact, { mode: 'parse' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.type, 'moonpay');
  assert.equal(parsed.payload.side, 'sell');    // expanded
  assert.equal(parsed.payload.currencyCode, 'RLUSD');
  assert.equal(parsed.payload.amountRlusd, 200);
  assert.equal(parsed.payload.sourceCurrencyCode, 'EUR');
  assert.equal(parsed.payload.sourceAmount, 185.19);
});

test('v2 compact is significantly smaller than v1', () => {
  const compact = buildConversionMemo({
    base: 'EUR',
    quote: 'GBP',
    amountRlusd: 117.5,
    amountRlusdGross: 118.69,
    amountBase: 100,
    fxRate: 1.175,
    fxSource: 'FAWAZ',
    spreadRlusd: 1.19,
    lineStates: [
      { currencyCode: 'EUR', allocatedRlusdAfter: 350 },
      { currencyCode: 'GBP', allocatedRlusdAfter: 317.5 },
    ],
  });

  const compactJson = JSON.stringify(compact);
  // v1 equivalent would be ~280+ chars; v2 should be under 130
  assert.ok(compactJson.length < 130, `v2 compact JSON too large: ${compactJson.length} chars`);
});

test('inferXcannesMemoType recognizes v2 short markers', () => {
  assert.equal(inferXcannesMemoType({ xc: 'wl', v: 2 }), 'wallet_label');
  assert.equal(inferXcannesMemoType({ xc: 'cv', v: 2 }), 'conversion');
  assert.equal(inferXcannesMemoType({ xc: 'pr', v: 2 }), 'payreq');
  assert.equal(inferXcannesMemoType({ xc: 'mp', v: 2 }), 'moonpay');
  assert.equal(inferXcannesMemoType({ xc: 'ss', v: 2 }), 'simpleswap');
});

test('v2 payreq origin short-codes expand correctly', () => {
  for (const [short, long] of [['p', 'payreq'], ['m', 'manual'], ['s', 'spread']]) {
    const compact = { xc: 'pr', v: 2, tc: 'EUR', r: 10, o: short };
    const parsed = validateXcannesMemoPayload(compact, { mode: 'parse' });
    assert.equal(parsed.ok, true);
    assert.equal(parsed.payload.origin, long);
  }
});

test('v2 moonpay side short-codes expand correctly', () => {
  const buy = validateXcannesMemoPayload({ xc: 'mp', v: 2, sd: 'b', r: 100 }, { mode: 'parse' });
  assert.equal(buy.ok, true);
  assert.equal(buy.payload.side, 'buy');

  const sell = validateXcannesMemoPayload({ xc: 'mp', v: 2, sd: 's', r: 50 }, { mode: 'parse' });
  assert.equal(sell.ok, true);
  assert.equal(sell.payload.side, 'sell');
});

test('v2 simpleswap side short-codes expand correctly', () => {
  const incoming = validateXcannesMemoPayload({ xc: 'ss', v: 2, sd: 'i', r: 10 }, { mode: 'parse' });
  assert.equal(incoming.ok, true);
  assert.equal(incoming.payload.side, 'in');

  const outgoing = validateXcannesMemoPayload(
    { xc: 'ss', v: 2, sd: 'o', r: 10, sc: 'EUR', sa: 9.2 },
    { mode: 'parse' }
  );
  assert.equal(outgoing.ok, true);
  assert.equal(outgoing.payload.side, 'out');
  assert.equal(outgoing.payload.sourceCurrencyCode, 'EUR');
  assert.equal(outgoing.payload.sourceAmount, 9.2);
});

test('long-key payload with xcannes marker parses correctly', () => {
  const payload = {
    xcannes: 'conversion',
    v: 2,
    base: 'EUR',
    quote: 'USD',
    amountRlusd: 100,
    amountRlusdGross: 101,
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'parse' });
  assert.equal(result.ok, true);
  assert.equal(result.type, 'conversion');
  assert.equal(result.payload.base, 'EUR');
});

test('v2 conversion with non-FAWAZ fxSource preserves source', () => {
  const compact = buildConversionMemo({
    base: 'XRP',
    quote: 'RLUSD',
    amountRlusd: 5,
    fxSource: 'CUSTOM',
  });
  assert.equal(compact.fs, 'CUSTOM');

  const parsed = validateXcannesMemoPayload(compact, { mode: 'parse' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.payload.fxSource, 'CUSTOM');
});

test('v2 payreq omits displayCurrencyCode when same as target', () => {
  const compact = buildPayreqMemo({
    origin: 'manual',
    targetCurrencyCode: 'EUR',
    amountRlusd: 10,
    displayCurrencyCode: 'EUR',
  });
  assert.equal(compact.dc, undefined); // omitted (equals target)
});

// ═══════════════════════════════════════════════════════════════════════════════
// MEMO SIZE GUARD
// ═══════════════════════════════════════════════════════════════════════════════

test('MEMO_MAX_JSON_BYTES is exported and equals 900', () => {
  assert.equal(MEMO_MAX_JSON_BYTES, 900);
});

test('buildPayreqMemo rejects memo with note exceeding size limit', () => {
  const hugeNote = 'A'.repeat(1000);
  const result = buildPayreqMemo({
    origin: 'manual',
    targetCurrencyCode: 'EUR',
    amountRlusd: 10,
    note: hugeNote,
  });
  assert.equal(result, null);
});

test('buildConversionMemo rejects memo with too many lineStates', () => {
  const lineStates = [];
  for (let i = 0; i < 100; i++) {
    lineStates.push({ currencyCode: `C${String(i).padStart(3, '0')}`, allocatedRlusdAfter: i * 10 });
  }
  const result = buildConversionMemo({
    base: 'EUR',
    quote: 'USD',
    amountRlusd: 50,
    amountRlusdGross: 51,
    lineStates,
  });
  assert.equal(result, null);
});

test('normal-sized memos pass the size guard', () => {
  const label = buildWalletLabelMemo({ label: 'Alice' });
  assert.ok(label);
  assert.equal(label.xc, 'wl');

  const payreq = buildPayreqMemo({
    origin: 'payreq',
    targetCurrencyCode: 'EUR',
    amountRlusd: 100,
    note: 'Loyer mars',
  });
  assert.ok(payreq);
  assert.equal(payreq.xc, 'pr');
});

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILE MEMO — external spend reconciliation
// ═══════════════════════════════════════════════════════════════════════════════

test('buildReconcileMemo produces a valid reconcile memo', () => {
  const memo = buildReconcileMemo({
    deficit: 50,
    operations: [
      { currencyCode: 'USD', deductedRlusd: 30 },
      { currencyCode: 'EUR', deductedRlusd: 20 },
    ],
    lineStates: [
      { currencyCode: 'USD', allocatedRlusdAfter: 70 },
      { currencyCode: 'EUR', allocatedRlusdAfter: 80 },
    ],
  });
  assert.ok(memo);
  assert.equal(memo.xc, 'rc');
  assert.equal(memo.v, 2);
  assert.equal(memo.d, 50);
  assert.deepEqual(memo.ops, [['USD', 30], ['EUR', 20]]);
  assert.deepEqual(memo.ls, [['USD', 70], ['EUR', 80]]);
});

test('buildReconcileMemo returns null without operations', () => {
  assert.equal(buildReconcileMemo({ deficit: 50, operations: [] }), null);
  assert.equal(buildReconcileMemo({ deficit: 50 }), null);
});

test('buildReconcileMemo returns null without deficit', () => {
  assert.equal(buildReconcileMemo({
    deficit: 0,
    operations: [{ currencyCode: 'USD', deductedRlusd: 10 }],
  }), null);
  assert.equal(buildReconcileMemo({
    operations: [{ currencyCode: 'USD', deductedRlusd: 10 }],
  }), null);
});

test('validateXcannesMemoPayload accepts reconcile memo in create mode', () => {
  const payload = {
    xcannes: 'reconcile',
    v: 2,
    deficit: 50,
    operations: [
      { currencyCode: 'USD', deductedRlusd: 30 },
      { currencyCode: 'EUR', deductedRlusd: 20 },
    ],
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, true);
  assert.equal(result.type, 'reconcile');
  assert.equal(result.payload.deficit, 50);
  assert.equal(result.payload.operations.length, 2);
});

test('validateXcannesMemoPayload rejects reconcile without deficit', () => {
  const payload = {
    xcannes: 'reconcile',
    v: 2,
    operations: [{ currencyCode: 'USD', deductedRlusd: 10 }],
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('reconcile.deficit'));
});

test('validateXcannesMemoPayload rejects reconcile without operations', () => {
  const payload = {
    xcannes: 'reconcile',
    v: 2,
    deficit: 50,
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('reconcile.operations'));
});

test('v2 round-trip: buildReconcileMemo → parse → long keys', () => {
  const compact = buildReconcileMemo({
    deficit: 75.5,
    operations: [
      { currencyCode: 'USD', deductedRlusd: 50 },
      { currencyCode: 'EUR', deductedRlusd: 25.5 },
    ],
    lineStates: [
      { currencyCode: 'USD', allocatedRlusdAfter: 150 },
      { currencyCode: 'EUR', allocatedRlusdAfter: 74.5 },
    ],
  });

  assert.equal(compact.xc, 'rc');
  assert.equal(compact.v, 2);
  assert.equal(compact.d, 75.5);
  assert.deepEqual(compact.ops, [['USD', 50], ['EUR', 25.5]]);
  assert.deepEqual(compact.ls, [['USD', 150], ['EUR', 74.5]]);

  const parsed = validateXcannesMemoPayload(compact, { mode: 'parse' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.type, 'reconcile');
  assert.equal(parsed.payload.deficit, 75.5);
  assert.equal(parsed.payload.operations.length, 2);
  assert.equal(parsed.payload.operations[0].currencyCode, 'USD');
  assert.equal(parsed.payload.operations[0].deductedRlusd, 50);
  assert.equal(parsed.payload.operations[1].currencyCode, 'EUR');
  assert.equal(parsed.payload.operations[1].deductedRlusd, 25.5);
  assert.equal(parsed.payload.lineStates.length, 2);
  assert.equal(parsed.payload.lineStates[0].currencyCode, 'USD');
  assert.equal(parsed.payload.lineStates[0].allocatedRlusdAfter, 150);
});

test('inferXcannesMemoType recognizes reconcile xc:rc', () => {
  const type = inferXcannesMemoType({ xc: 'rc', v: 2, d: 50 });
  assert.equal(type, 'reconcile');
});
