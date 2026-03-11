/**
 * walletReplayHelpers.test.js — Tests for pure utility functions exported
 * from walletReplayHelpers.
 *
 * Only tests functions that don't require XRPL network calls:
 * computeDateMonthsAgo, parseBooleanParam, buildStatementMonths.
 */

// walletReplayHelpers → xrplClient requires XRPL_WS_URL at module level
if (!process.env.XRPL_WS_URL) process.env.XRPL_WS_URL = 'wss://s1.ripple.com';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  computeDateMonthsAgo,
  parseBooleanParam,
  buildStatementMonths,
} = require('../services/routes/walletReplayHelpers');

// ═══════════════════════════════════════════════════════════════════════════════
// computeDateMonthsAgo
// ═══════════════════════════════════════════════════════════════════════════════

test('computeDateMonthsAgo returns a Date in the past', () => {
  const now = new Date();
  const result = computeDateMonthsAgo(3);
  assert.ok(result instanceof Date);
  // Should be ~3 months before now
  const diffMs = now.getTime() - result.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  assert.ok(diffDays >= 80 && diffDays <= 100); // ~90 days
});

test('computeDateMonthsAgo with 0 months returns now', () => {
  const before = Date.now();
  const result = computeDateMonthsAgo(0);
  const after = Date.now();
  assert.ok(result.getTime() >= before && result.getTime() <= after);
});

test('computeDateMonthsAgo with null/NaN returns now', () => {
  const before = Date.now();
  const result = computeDateMonthsAgo(null);
  const after = Date.now();
  assert.ok(result.getTime() >= before && result.getTime() <= after);
});

test('computeDateMonthsAgo with 13 returns ~13 months ago', () => {
  const result = computeDateMonthsAgo(13);
  const diffMs = Date.now() - result.getTime();
  const diffMonths = diffMs / (1000 * 60 * 60 * 24 * 30);
  assert.ok(diffMonths >= 12 && diffMonths <= 15);
});

// ═══════════════════════════════════════════════════════════════════════════════
// parseBooleanParam
// ═══════════════════════════════════════════════════════════════════════════════

test('parseBooleanParam truthy values', () => {
  assert.equal(parseBooleanParam('true'), true);
  assert.equal(parseBooleanParam('1'), true);
  assert.equal(parseBooleanParam('yes'), true);
  assert.equal(parseBooleanParam('y'), true);
  assert.equal(parseBooleanParam('on'), true);
  assert.equal(parseBooleanParam('TRUE'), true);
  assert.equal(parseBooleanParam('Yes'), true);
});

test('parseBooleanParam falsy values', () => {
  assert.equal(parseBooleanParam('false'), false);
  assert.equal(parseBooleanParam('0'), false);
  assert.equal(parseBooleanParam('no'), false);
  assert.equal(parseBooleanParam('n'), false);
  assert.equal(parseBooleanParam('off'), false);
  assert.equal(parseBooleanParam('FALSE'), false);
});

test('parseBooleanParam uses default for null/empty/unknown', () => {
  assert.equal(parseBooleanParam(null, true), true);
  assert.equal(parseBooleanParam(undefined, true), true);
  assert.equal(parseBooleanParam('', true), true);
  assert.equal(parseBooleanParam('maybe', false), false);
  assert.equal(parseBooleanParam('maybe', true), true);
});

test('parseBooleanParam defaults to true when no default specified', () => {
  assert.equal(parseBooleanParam(null), true);
  assert.equal(parseBooleanParam(''), true);
});

// ═══════════════════════════════════════════════════════════════════════════════
// buildStatementMonths
// ═══════════════════════════════════════════════════════════════════════════════

test('buildStatementMonths returns months between two dates (descending)', () => {
  const result = buildStatementMonths({
    sinceDate: new Date('2026-01-15T00:00:00Z'),
    untilDate: new Date('2026-03-10T00:00:00Z'),
  });
  // Should include 2026-03, 2026-02, 2026-01
  assert.deepEqual(result, ['2026-03', '2026-02', '2026-01']);
});

test('buildStatementMonths returns single month when same month', () => {
  const result = buildStatementMonths({
    sinceDate: new Date('2026-03-01T00:00:00Z'),
    untilDate: new Date('2026-03-31T00:00:00Z'),
  });
  assert.deepEqual(result, ['2026-03']);
});

test('buildStatementMonths returns empty for invalid dates', () => {
  assert.deepEqual(buildStatementMonths({ sinceDate: null, untilDate: new Date() }), []);
  assert.deepEqual(buildStatementMonths({ sinceDate: new Date(), untilDate: null }), []);
  assert.deepEqual(buildStatementMonths({}), []);
});

test('buildStatementMonths handles cross-year boundary', () => {
  const result = buildStatementMonths({
    sinceDate: new Date('2025-11-01T00:00:00Z'),
    untilDate: new Date('2026-02-01T00:00:00Z'),
  });
  assert.deepEqual(result, ['2026-02', '2026-01', '2025-12', '2025-11']);
});

test('buildStatementMonths returns empty when sinceDate > untilDate', () => {
  const result = buildStatementMonths({
    sinceDate: new Date('2026-06-01T00:00:00Z'),
    untilDate: new Date('2026-01-01T00:00:00Z'),
  });
  assert.deepEqual(result, []);
});
