/**
 * walletConstants.test.js — Tests for wallet constants and resolveIntEnv.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  resolveIntEnv,
  RLUSD_ISSUER,
  WALLET_HISTORY_MONTHS,
  WALLET_REPLAY_FULL_MAX_PAGES,
  WALLET_REPLAY_FULL_MAX_LIMIT,
  MOONPAY_TAG_RLUSD,
  XRPL_ASSET_CODES,
  ACCEPTED_CURRENCIES,
} = require('../services/routes/walletConstants');

// ═══════════════════════════════════════════════════════════════════════════════
// resolveIntEnv
// ═══════════════════════════════════════════════════════════════════════════════

test('resolveIntEnv returns fallback when env var not set', () => {
  assert.equal(resolveIntEnv('NON_EXISTENT_VAR_XYZ', 42), 42);
});

test('resolveIntEnv parses valid integer from env', () => {
  process.env.__TEST_INT = '100';
  assert.equal(resolveIntEnv('__TEST_INT', 42), 100);
  delete process.env.__TEST_INT;
});

test('resolveIntEnv returns fallback for non-numeric env', () => {
  process.env.__TEST_BAD = 'abc';
  assert.equal(resolveIntEnv('__TEST_BAD', 42), 42);
  delete process.env.__TEST_BAD;
});

test('resolveIntEnv returns fallback for zero/negative env', () => {
  process.env.__TEST_ZERO = '0';
  assert.equal(resolveIntEnv('__TEST_ZERO', 42), 42);
  process.env.__TEST_NEG = '-5';
  assert.equal(resolveIntEnv('__TEST_NEG', 42), 42);
  delete process.env.__TEST_ZERO;
  delete process.env.__TEST_NEG;
});

// ═══════════════════════════════════════════════════════════════════════════════
// Constants exist and have sane values
// ═══════════════════════════════════════════════════════════════════════════════

test('RLUSD_ISSUER is a non-empty string starting with r', () => {
  assert.ok(RLUSD_ISSUER);
  assert.equal(typeof RLUSD_ISSUER, 'string');
  assert.ok(RLUSD_ISSUER.startsWith('r'));
});

test('WALLET_HISTORY_MONTHS is 13', () => {
  assert.equal(WALLET_HISTORY_MONTHS, 13);
});

test('WALLET_REPLAY_FULL_MAX_PAGES is a positive integer', () => {
  assert.ok(WALLET_REPLAY_FULL_MAX_PAGES > 0);
  assert.equal(WALLET_REPLAY_FULL_MAX_PAGES, 300);
});

test('WALLET_REPLAY_FULL_MAX_LIMIT is a positive integer', () => {
  assert.ok(WALLET_REPLAY_FULL_MAX_LIMIT > 0);
  assert.equal(WALLET_REPLAY_FULL_MAX_LIMIT, 60000);
});

test('MOONPAY_TAG_RLUSD is a positive integer', () => {
  assert.ok(Number.isFinite(MOONPAY_TAG_RLUSD));
  assert.ok(MOONPAY_TAG_RLUSD > 0);
});

test('XRPL_ASSET_CODES contains XRP and RLUSD', () => {
  assert.ok(XRPL_ASSET_CODES.has('XRP'));
  assert.ok(XRPL_ASSET_CODES.has('RLUSD'));
});

test('ACCEPTED_CURRENCIES contains RLUSD', () => {
  assert.ok(ACCEPTED_CURRENCIES.has('RLUSD'));
});
