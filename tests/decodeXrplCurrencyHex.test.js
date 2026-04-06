const test = require('node:test');
const assert = require('node:assert/strict');

const { decodeXrplCurrencyHex, encodeXrplCurrencyCode } = require('../utils/currency');

// ── Helper: encode a string as a 40-char hex (XRPL standard) ─────────────────
function toHex40(str) {
  return Buffer.from(str, 'utf8')
    .toString('hex')
    .toUpperCase()
    .padEnd(40, '0');
}

// ── Plain codes (no hex decoding needed) ──────────────────────────────────────

test('returns empty string for null/undefined/empty', () => {
  assert.equal(decodeXrplCurrencyHex(null), '');
  assert.equal(decodeXrplCurrencyHex(undefined), '');
  assert.equal(decodeXrplCurrencyHex(''), '');
  assert.equal(decodeXrplCurrencyHex('  '), '');
});

test('returns uppercase for short plain codes (XRP, USD)', () => {
  assert.equal(decodeXrplCurrencyHex('XRP'), 'XRP');
  assert.equal(decodeXrplCurrencyHex('usd'), 'USD');
  assert.equal(decodeXrplCurrencyHex('Eur'), 'EUR');
});

test('returns uppercase for RLUSD (not hex40)', () => {
  assert.equal(decodeXrplCurrencyHex('RLUSD'), 'RLUSD');
  assert.equal(decodeXrplCurrencyHex('rlusd'), 'RLUSD');
});

// ── Hex-40 decoding (uppercase) ───────────────────────────────────────────────

test('decodes uppercase hex-40 RLUSD correctly', () => {
  const hex = toHex40('RLUSD');
  assert.equal(hex.length, 40);
  assert.equal(decodeXrplCurrencyHex(hex), 'RLUSD');
});

test('encodeXrplCurrencyCode encodes RLUSD to 40-char hex', () => {
  const encoded = encodeXrplCurrencyCode('RLUSD');
  assert.equal(encoded.length, 40);
  assert.equal(decodeXrplCurrencyHex(encoded), 'RLUSD');
});

test('decodes uppercase hex-40 EUR correctly', () => {
  const hex = toHex40('EUR');
  assert.equal(decodeXrplCurrencyHex(hex), 'EUR');
});

// ── Hex-40 decoding (lowercase — from some XRPL nodes) ───────────────────────

test('decodes lowercase hex-40 RLUSD correctly', () => {
  const hex = toHex40('RLUSD').toLowerCase();
  assert.equal(decodeXrplCurrencyHex(hex), 'RLUSD');
});

test('decodes mixed-case hex-40 correctly', () => {
  const hex = toHex40('RLUSD');
  // Mix case: first half lowercase, second half uppercase
  const mixed = hex.slice(0, 20).toLowerCase() + hex.slice(20).toUpperCase();
  assert.equal(decodeXrplCurrencyHex(mixed), 'RLUSD');
});

// ── Non-printable / garbage hex ───────────────────────────────────────────────

test('returns raw hex uppercased when decoded bytes are non-printable', () => {
  // 40 hex chars that decode to control characters (0x01 repeated)
  const controlHex = '01'.repeat(20);
  assert.equal(controlHex.length, 40);
  const result = decodeXrplCurrencyHex(controlHex);
  assert.equal(result, controlHex.toUpperCase());
});

test('returns raw hex uppercased when decoded bytes are all null', () => {
  const nullHex = '00'.repeat(20);
  const result = decodeXrplCurrencyHex(nullHex);
  assert.equal(result, nullHex.toUpperCase());
});

// ── Edge cases: hex-like strings that are NOT 40 chars ────────────────────────

test('does NOT decode short hex-like strings as hex (e.g. "AABB")', () => {
  // "AABB" is 4 chars, valid hex, but not 40 chars → should NOT be decoded
  assert.equal(decodeXrplCurrencyHex('AABB'), 'AABB');
  assert.equal(decodeXrplCurrencyHex('aabb'), 'AABB');
});

test('does NOT decode 38-char or 42-char hex strings', () => {
  const short = 'A'.repeat(38);
  assert.equal(decodeXrplCurrencyHex(short), short);
  const long = 'A'.repeat(42);
  assert.equal(decodeXrplCurrencyHex(long), long);
});

// ── Real-world XRPL hex examples ─────────────────────────────────────────────

test('decodes the known XRPL hex for "USD" correctly', () => {
  // "USD" in XRPL hex40 format
  const hex = '5553440000000000000000000000000000000000';
  assert.equal(decodeXrplCurrencyHex(hex), 'USD');
});

test('decodes the known XRPL hex for "EUR" correctly', () => {
  const hex = '4555520000000000000000000000000000000000';
  assert.equal(decodeXrplCurrencyHex(hex), 'EUR');
});
