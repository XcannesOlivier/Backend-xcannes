/**
 * xrplHelpers.test.js — Tests for isValidXrplAddress.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const { isValidXrplAddress } = require('../utils/xrplHelpers');

// ═══════════════════════════════════════════════════════════════════════════════
// Valid addresses
// ═══════════════════════════════════════════════════════════════════════════════

test('isValidXrplAddress returns true for valid classic address (genesis)', () => {
  assert.equal(isValidXrplAddress('rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh'), true);
});

test('isValidXrplAddress returns true for another valid r-address', () => {
  // RLUSD issuer from walletConstants
  assert.equal(isValidXrplAddress('rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De'), true);
});

// ═══════════════════════════════════════════════════════════════════════════════
// Invalid addresses
// ═══════════════════════════════════════════════════════════════════════════════

test('isValidXrplAddress returns false for empty/null/undefined', () => {
  assert.equal(isValidXrplAddress(''), false);
  assert.equal(isValidXrplAddress(null), false);
  assert.equal(isValidXrplAddress(undefined), false);
});

test('isValidXrplAddress returns false for non-string', () => {
  assert.equal(isValidXrplAddress(123), false);
  assert.equal(isValidXrplAddress({}), false);
  assert.equal(isValidXrplAddress([]), false);
});

test('isValidXrplAddress returns false for random string', () => {
  assert.equal(isValidXrplAddress('not-an-address'), false);
  assert.equal(isValidXrplAddress('hello'), false);
});

test('isValidXrplAddress returns false for address with bad checksum', () => {
  // Modified last char to break checksum
  assert.equal(isValidXrplAddress('rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTX'), false);
});

test('isValidXrplAddress returns false for too-short r-prefix', () => {
  assert.equal(isValidXrplAddress('rABC'), false);
});
