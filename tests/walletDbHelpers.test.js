/**
 * walletDbHelpers.test.js — Tests for validateWalletAddressFormat.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const { validateWalletAddressFormat } = require('../services/routes/walletDbHelpers');

// ─── Mock res ─────────────────────────────────────────────────────────────────

function mockRes() {
  const res = {
    statusCode: null,
    body: null,
    status(code) { res.statusCode = code; return res; },
    json(data) { res.body = data; return res; },
  };
  return res;
}

// ═══════════════════════════════════════════════════════════════════════════════
// validateWalletAddressFormat
// ═══════════════════════════════════════════════════════════════════════════════

test('validateWalletAddressFormat returns account for valid address', async () => {
  const res = mockRes();
  const result = await validateWalletAddressFormat({
    req: {},
    res,
    address: 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh',
  });
  assert.ok(result);
  assert.equal(result.account, 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh');
  assert.equal(res.statusCode, null);
});

test('validateWalletAddressFormat returns null + 400 for invalid address', async () => {
  const res = mockRes();
  const result = await validateWalletAddressFormat({
    req: {},
    res,
    address: 'not-valid',
  });
  assert.equal(result, null);
  assert.equal(res.statusCode, 400);
  assert.ok(res.body.error.includes('Invalid XRPL address'));
});

test('validateWalletAddressFormat returns null + 400 for null/empty', async () => {
  for (const address of [null, undefined, '', 123]) {
    const res = mockRes();
    const result = await validateWalletAddressFormat({ req: {}, res, address });
    assert.equal(result, null);
    assert.equal(res.statusCode, 400);
  }
});
