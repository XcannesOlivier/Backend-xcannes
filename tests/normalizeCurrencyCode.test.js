const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeCurrencyCode,
  decodeXrplCurrencyHex,
  XRPL_ASSET_CODES,
  ACCEPTED_CURRENCIES,
} = require('../utils/currency');

// ═══════════════════════════════════════════════════════════
// normalizeCurrencyCode
// ═══════════════════════════════════════════════════════════

test('normalizeCurrencyCode returns null for null/undefined/empty', () => {
  assert.equal(normalizeCurrencyCode(null), null);
  assert.equal(normalizeCurrencyCode(undefined), null);
  assert.equal(normalizeCurrencyCode(''), null);
  assert.equal(normalizeCurrencyCode('   '), null);
});

test('normalizeCurrencyCode returns null for non-string input', () => {
  assert.equal(normalizeCurrencyCode(123), null);
  assert.equal(normalizeCurrencyCode({}), null);
  assert.equal(normalizeCurrencyCode([]), null);
});

test('normalizeCurrencyCode uppercases plain currency codes', () => {
  assert.equal(normalizeCurrencyCode('usd'), 'USD');
  assert.equal(normalizeCurrencyCode('Rlusd'), 'RLUSD');
  assert.equal(normalizeCurrencyCode('XRP'), 'XRP');
  assert.equal(normalizeCurrencyCode('  eur  '), 'EUR');
});

test('normalizeCurrencyCode decodes hex40 currency codes', () => {
  // "USD" encoded as hex40: "USD" followed by 37 zero bytes
  const usdHex40 = Buffer.from('USD').toString('hex').toUpperCase().padEnd(40, '0');
  assert.equal(normalizeCurrencyCode(usdHex40), 'USD');
});

test('normalizeCurrencyCode handles lowercase hex40 codes', () => {
  const usdHex40 = Buffer.from('USD').toString('hex').toLowerCase().padEnd(40, '0');
  assert.equal(normalizeCurrencyCode(usdHex40), 'USD');
});

// ═══════════════════════════════════════════════════════════
// decodeXrplCurrencyHex (deeper coverage beyond existing tests)
// ═══════════════════════════════════════════════════════════

test('decodeXrplCurrencyHex returns empty string for empty input', () => {
  assert.equal(decodeXrplCurrencyHex(''), '');
  assert.equal(decodeXrplCurrencyHex(null), '');
  assert.equal(decodeXrplCurrencyHex(undefined), '');
});

test('decodeXrplCurrencyHex uppercases non-hex input', () => {
  assert.equal(decodeXrplCurrencyHex('xrp'), 'XRP');
  assert.equal(decodeXrplCurrencyHex('  Rlusd  '), 'RLUSD');
});

test('decodeXrplCurrencyHex decodes valid hex40 to ASCII uppercase', () => {
  const eurHex40 = Buffer.from('EUR').toString('hex').toUpperCase().padEnd(40, '0');
  assert.equal(decodeXrplCurrencyHex(eurHex40), 'EUR');
});

test('decodeXrplCurrencyHex returns raw hex uppercase for non-printable decoded result', () => {
  // 40 hex chars that decode to non-printable bytes
  const nonPrintable = '0100000000000000000000000000000000000000';
  const result = decodeXrplCurrencyHex(nonPrintable);
  assert.equal(result, nonPrintable.toUpperCase());
});

test('decodeXrplCurrencyHex returns raw hex uppercase for all-zero 40-char input', () => {
  const allZero = '0'.repeat(40);
  const result = decodeXrplCurrencyHex(allZero);
  assert.equal(result, allZero.toUpperCase());
});

// ═══════════════════════════════════════════════════════════
// XRPL_ASSET_CODES & ACCEPTED_CURRENCIES sets
// ═══════════════════════════════════════════════════════════

test('XRPL_ASSET_CODES contains XRP and RLUSD', () => {
  assert.ok(XRPL_ASSET_CODES.has('XRP'));
  assert.ok(XRPL_ASSET_CODES.has('RLUSD'));
});

test('ACCEPTED_CURRENCIES contains RLUSD but not XRP', () => {
  assert.ok(ACCEPTED_CURRENCIES.has('RLUSD'));
  assert.ok(!ACCEPTED_CURRENCIES.has('XRP'), 'XRP should NOT be in ACCEPTED_CURRENCIES');
});
