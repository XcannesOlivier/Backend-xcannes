/**
 * fawazExcludedCurrencies.test.js — Tests for excluded currency sets.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  EXCLUDED_FAWAZ_CURRENCY_SET,
  EXCLUDED_FAWAZ_CURRENCY_SET_LOWER,
} = require('../utils/fawazExcludedCurrencies');

test('EXCLUDED_FAWAZ_CURRENCY_SET contains expected retired currencies', () => {
  const expected = ['CUC', 'HRK', 'LUF', 'MGF', 'MRO', 'SLL', 'ZMK', 'SOL'];
  for (const code of expected) {
    assert.ok(EXCLUDED_FAWAZ_CURRENCY_SET.has(code), `Missing ${code} in uppercase set`);
  }
});

test('EXCLUDED_FAWAZ_CURRENCY_SET does not contain common fiat currencies', () => {
  assert.equal(EXCLUDED_FAWAZ_CURRENCY_SET.has('USD'), false);
  assert.equal(EXCLUDED_FAWAZ_CURRENCY_SET.has('EUR'), false);
  assert.equal(EXCLUDED_FAWAZ_CURRENCY_SET.has('MAD'), false);
});

test('EXCLUDED_FAWAZ_CURRENCY_SET_LOWER mirrors uppercase set in lowercase', () => {
  assert.equal(EXCLUDED_FAWAZ_CURRENCY_SET.size, EXCLUDED_FAWAZ_CURRENCY_SET_LOWER.size);
  for (const code of EXCLUDED_FAWAZ_CURRENCY_SET) {
    assert.ok(
      EXCLUDED_FAWAZ_CURRENCY_SET_LOWER.has(code.toLowerCase()),
      `Missing ${code.toLowerCase()} in lowercase set`
    );
  }
});

test('upper set contains only uppercase, lower set contains only lowercase', () => {
  for (const code of EXCLUDED_FAWAZ_CURRENCY_SET) {
    assert.equal(code, code.toUpperCase());
  }
  for (const code of EXCLUDED_FAWAZ_CURRENCY_SET_LOWER) {
    assert.equal(code, code.toLowerCase());
  }
});
