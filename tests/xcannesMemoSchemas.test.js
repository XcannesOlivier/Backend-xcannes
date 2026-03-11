const test = require('node:test');
const assert = require('node:assert/strict');

const {
  validateXcannesMemoPayload,
  buildWalletLabelMemo,
  buildCurrencyLineMemo,
  buildConversionMemo,
  buildPayreqMemo,
  buildAllocationAdjustMemo,
  buildMoonpayMemo,
} = require('../utils/xcannesMemoSchemas');

test('validateXcannesMemoPayload accepts a valid wallet_label memo (create)', () => {
  const payload = {
    xcannes: 'wallet_label',
    schema: 'xcannes-wallet-label-v1',
    v: 1,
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
    schema: 'xcannes-wallet-label-v1',
    v: 1,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('wallet_label.label'));
});

test('payreq memo requires origin in create mode', () => {
  const payload = {
    xcannes: 'payreq',
    schema: 'xcannes-payreq-v1',
    v: 1,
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
      schema: 'xcannes-payreq-v1',
      v: 1,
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
    schema: 'xcannes-payreq-v1',
    v: 1,
    origin: 'foo',
    targetCurrencyCode: 'EUR',
    amountRlusd: 10,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('payreq.origin'));
});

test('payreq legacy payload is accepted in parse mode', () => {
  const payload = {
    targetCurrencyCode: 'EUR',
    amountRlusd: 10,
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'parse' });
  assert.equal(result.ok, true);
  assert.equal(result.type, 'payreq');
  assert.equal(result.legacy, true);
  assert.equal(result.payload.schema, 'xcannes-payreq-v1');
  assert.equal(result.payload.v, 1);
});

test('conversion memo rejects non-positive amountRlusd', () => {
  const payload = {
    xcannes: 'conversion',
    schema: 'xcannes-convert-v1',
    v: 1,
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
    schema: 'xcannes-convert-v1',
    v: 1,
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
    schema: 'xcannes-convert-v1',
    v: 1,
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
    schema: 'xcannes-convert-v1',
    v: 1,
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

test('allocation_adjust adjustments array validates each entry', () => {
  const payload = {
    xcannes: 'allocation_adjust',
    schema: 'xcannes-allocation-v1',
    v: 1,
    action: 'deallocate',
    adjustments: [{ currencyCode: 'eur', amountRlusd: 12.5 }],
  };

  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, true);
  assert.equal(result.payload.adjustments.length, 1);
  assert.equal(result.payload.adjustments[0].currencyCode, 'EUR');
});

test('payreq memo accepts allocatedRlusdAfter anchor', () => {
  const payload = {
    xcannes: 'payreq',
    schema: 'xcannes-payreq-v1',
    v: 1,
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
  assert.equal(withCurrency.xcannes, 'wallet_label');
  assert.equal(withCurrency.label, 'John');
  assert.equal(withCurrency.defaultCurrency, 'EUR');

  const withoutCurrency = buildWalletLabelMemo({ label: 'Jane' });
  assert.equal(withoutCurrency.label, 'Jane');
  assert.equal(withoutCurrency.defaultCurrency, undefined);
});

test('builders return normalized payloads', () => {
  const label = buildWalletLabelMemo({ label: 'Test' });
  assert.equal(label.schema, 'xcannes-wallet-label-v1');
  assert.equal(label.v, 1);
  assert.equal(label.xcannes, 'wallet_label');

  const line = buildCurrencyLineMemo({ action: 'activate', currencyCode: 'eur' });
  assert.equal(line.schema, 'xcannes-currency-line-v1');
  assert.equal(line.currencyCode, 'EUR');

  const conversion = buildConversionMemo({
    base: 'EUR',
    quote: 'USD',
    amountRlusd: 12,
    amountRlusdGross: 12,
  });
  assert.equal(conversion.schema, 'xcannes-convert-v1');

  const payreq = buildPayreqMemo({
    origin: 'payreq',
    targetCurrencyCode: 'EUR',
    amountRlusd: 5,
  });
  assert.equal(payreq.schema, 'xcannes-payreq-v1');

  const alloc = buildAllocationAdjustMemo({
    action: 'allocate',
    currencyCode: 'usd',
    amountRlusd: 3,
  });
  assert.equal(alloc.schema, 'xcannes-allocation-v1');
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
  assert.equal(memo.xcannes, 'moonpay');
  assert.equal(memo.schema, 'xcannes-moonpay-v1');
  assert.equal(memo.v, 1);
  assert.equal(memo.side, 'buy');
  assert.equal(memo.provider, 'moonpay');
  assert.equal(memo.currencyCode, 'EUR');
  assert.equal(memo.amount, 100);
  assert.equal(memo.amountRlusd, 95);
});

test('buildMoonpayMemo produces a valid sell memo', () => {
  const memo = buildMoonpayMemo({
    side: 'sell',
    currencyCode: 'MAD',
    amount: 500,
    amountRlusd: 50,
  });
  assert.ok(memo);
  assert.equal(memo.side, 'sell');
  assert.equal(memo.currencyCode, 'MAD');
});

test('buildMoonpayMemo returns null for invalid side', () => {
  assert.equal(buildMoonpayMemo({ side: 'invalid', amountRlusd: 10 }), null);
  assert.equal(buildMoonpayMemo({ side: '', amountRlusd: 10 }), null);
  assert.equal(buildMoonpayMemo({ amountRlusd: 10 }), null);
});

test('validateXcannesMemoPayload accepts moonpay memo in create mode', () => {
  const payload = {
    xcannes: 'moonpay',
    schema: 'xcannes-moonpay-v1',
    v: 1,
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
    schema: 'xcannes-moonpay-v1',
    v: 1,
    amountRlusd: 100,
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('moonpay.side'));
});

test('validateXcannesMemoPayload rejects moonpay with bad side', () => {
  const payload = {
    xcannes: 'moonpay',
    schema: 'xcannes-moonpay-v1',
    v: 1,
    side: 'exchange',
    amountRlusd: 100,
  };
  const result = validateXcannesMemoPayload(payload, { mode: 'create' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('moonpay.side'));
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
    schema: 'xcannes-unknown-v1',
    v: 1,
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('type'));
});

test('validateXcannesMemoPayload in parse mode infers type from fields', () => {
  // Legacy payreq without xcannes field — inferred from targetCurrencyCode
  const result = validateXcannesMemoPayload({
    targetCurrencyCode: 'USD',
    amountRlusd: 5,
  }, { mode: 'parse' });
  assert.equal(result.ok, true);
  assert.equal(result.type, 'payreq');
  assert.equal(result.legacy, true);
});

test('buildCurrencyLineMemo produces a valid activate memo', () => {
  const memo = buildCurrencyLineMemo({ action: 'activate', currencyCode: 'mad' });
  assert.ok(memo);
  assert.equal(memo.xcannes, 'currency_line');
  assert.equal(memo.schema, 'xcannes-currency-line-v1');
  assert.equal(memo.action, 'activate');
  assert.equal(memo.currencyCode, 'MAD');
});

test('buildCurrencyLineMemo normalizes currencyCode to uppercase', () => {
  const memo = buildCurrencyLineMemo({ action: 'activate', currencyCode: 'eur' });
  assert.equal(memo.currencyCode, 'EUR');
});
