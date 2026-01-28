const test = require('node:test');
const assert = require('node:assert/strict');

const {
  validateXcannesMemoPayload,
  buildWalletLabelMemo,
  buildCurrencyLineMemo,
  buildConversionMemo,
  buildPayreqMemo,
  buildAllocationAdjustMemo,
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
