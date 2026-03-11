/**
 * xrplPayments.test.js — Tests for XRPL payment parsing functions.
 *
 * Tests xrplDateToJsDate, parsePaymentForAddress, shouldTrackPayment.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  xrplDateToJsDate,
  parsePaymentForAddress,
  shouldTrackPayment,
} = require('../services/xrplPayments');

// ═══════════════════════════════════════════════════════════════════════════════
// xrplDateToJsDate
// ═══════════════════════════════════════════════════════════════════════════════

test('xrplDateToJsDate converts XRPL epoch integer to JS Date', () => {
  // XRPL epoch 0 = 2000-01-01T00:00:00Z = Unix 946684800
  const date = xrplDateToJsDate(0);
  assert.equal(date.toISOString(), '2000-01-01T00:00:00.000Z');
});

test('xrplDateToJsDate converts a recent XRPL timestamp', () => {
  // 2026-01-01T00:00:00Z = Unix 1767225600 → XRPL = 1767225600 - 946684800 = 820540800
  const date = xrplDateToJsDate(820540800);
  assert.equal(date.getUTCFullYear(), 2026);
  assert.equal(date.getUTCMonth(), 0); // January
  assert.equal(date.getUTCDate(), 1);
});

test('xrplDateToJsDate handles ISO string input', () => {
  const date = xrplDateToJsDate('2026-03-01T12:30:00Z');
  assert.equal(date.toISOString(), '2026-03-01T12:30:00.000Z');
});

test('xrplDateToJsDate returns null for null/undefined/empty', () => {
  assert.equal(xrplDateToJsDate(null), null);
  assert.equal(xrplDateToJsDate(undefined), null);
  assert.equal(xrplDateToJsDate(''), null);
  assert.equal(xrplDateToJsDate('  '), null);
});

test('xrplDateToJsDate returns null for non-finite numbers', () => {
  assert.equal(xrplDateToJsDate(NaN), null);
  assert.equal(xrplDateToJsDate('not-a-date'), null);
});

// ═══════════════════════════════════════════════════════════════════════════════
// parsePaymentForAddress
// ═══════════════════════════════════════════════════════════════════════════════

const ALICE = 'rAliceXXXXXXXXXXXXXXXX';
const BOB = 'rBobXXXXXXXXXXXXXXXXXX';

function buildAccountTxEntry({ from, to, amount, fee, date, hash, ledger, meta, memos } = {}) {
  return {
    tx: {
      TransactionType: 'Payment',
      Account: from || ALICE,
      Destination: to || BOB,
      Amount: amount || '1000000', // 1 XRP in drops
      Fee: fee || '12',
      hash: hash || 'AABBCC',
      ledger_index: ledger || 100,
      date: date || 820540800,
      Memos: memos || [],
    },
    meta: meta || { TransactionResult: 'tesSUCCESS' },
  };
}

test('parsePaymentForAddress detects send direction', () => {
  const entry = buildAccountTxEntry({ from: ALICE, to: BOB });
  const result = parsePaymentForAddress(entry, ALICE);
  assert.equal(result.direction, 'send');
  assert.equal(result.counterparty, BOB);
  assert.equal(result.currencyCode, 'XRP');
  assert.equal(result.value, 1); // 1M drops = 1 XRP
});

test('parsePaymentForAddress detects receive direction', () => {
  const entry = buildAccountTxEntry({ from: ALICE, to: BOB });
  const result = parsePaymentForAddress(entry, BOB);
  assert.equal(result.direction, 'receive');
  assert.equal(result.counterparty, ALICE);
});

test('parsePaymentForAddress returns null for unrelated address', () => {
  const entry = buildAccountTxEntry({ from: ALICE, to: BOB });
  assert.equal(parsePaymentForAddress(entry, 'rUnrelated'), null);
});

test('parsePaymentForAddress returns null for non-Payment transactions', () => {
  const entry = {
    tx: { TransactionType: 'TrustSet', Account: ALICE, Destination: BOB },
    meta: {},
  };
  assert.equal(parsePaymentForAddress(entry, ALICE), null);
});

test('parsePaymentForAddress returns null for failed transactions', () => {
  const entry = buildAccountTxEntry({
    meta: { TransactionResult: 'tecPATH_DRY' },
  });
  assert.equal(parsePaymentForAddress(entry, ALICE), null);
});

test('parsePaymentForAddress parses RLUSD token amount', () => {
  const entry = buildAccountTxEntry({
    from: ALICE, to: BOB,
    amount: { currency: 'RLUSD', issuer: 'rIssuer', value: '50.25' },
  });
  const result = parsePaymentForAddress(entry, BOB);
  assert.equal(result.currencyCode, 'RLUSD');
  assert.equal(result.value, 50.25);
  assert.equal(result.issuer, 'rIssuer');
  assert.equal(result.direction, 'receive');
});

test('parsePaymentForAddress uses delivered_amount from meta', () => {
  const entry = buildAccountTxEntry({
    from: ALICE, to: BOB,
    amount: '5000000', // Fallback: 5 XRP
    meta: {
      TransactionResult: 'tesSUCCESS',
      delivered_amount: '3000000', // Actually delivered: 3 XRP
    },
  });
  const result = parsePaymentForAddress(entry, BOB);
  assert.equal(result.value, 3); // Uses delivered_amount, not Amount
});

test('parsePaymentForAddress extracts txHash, ledgerIndex, createdAt', () => {
  const entry = buildAccountTxEntry({
    hash: 'TX_HASH_123',
    ledger: 5000,
    date: 820540800,
  });
  const result = parsePaymentForAddress(entry, ALICE);
  assert.equal(result.txHash, 'TX_HASH_123');
  assert.equal(result.ledgerIndex, 5000);
  assert.ok(result.createdAt instanceof Date);
});

test('parsePaymentForAddress extracts DestinationTag', () => {
  const entry = {
    tx: {
      TransactionType: 'Payment',
      Account: ALICE,
      Destination: BOB,
      DestinationTag: 590,
      Amount: '1000000',
      Fee: '12',
      hash: 'H1',
      ledger_index: 10,
    },
    meta: { TransactionResult: 'tesSUCCESS' },
  };
  const result = parsePaymentForAddress(entry, ALICE);
  assert.equal(result.destinationTag, 590);
});

test('parsePaymentForAddress returns null for null entry', () => {
  assert.equal(parsePaymentForAddress(null, ALICE), null);
  assert.equal(parsePaymentForAddress({}, ALICE), null);
});

// ═══════════════════════════════════════════════════════════════════════════════
// shouldTrackPayment
// ═══════════════════════════════════════════════════════════════════════════════

test('shouldTrackPayment returns true for XRP payments', () => {
  assert.equal(shouldTrackPayment({ currencyCode: 'XRP' }), true);
});

test('shouldTrackPayment returns true for RLUSD with matching issuer', () => {
  assert.equal(
    shouldTrackPayment(
      { currencyCode: 'RLUSD', issuer: 'rMyIssuer' },
      { rlusdIssuer: 'rMyIssuer' }
    ),
    true
  );
});

test('shouldTrackPayment returns false for RLUSD with wrong issuer', () => {
  assert.equal(
    shouldTrackPayment(
      { currencyCode: 'RLUSD', issuer: 'rWrong' },
      { rlusdIssuer: 'rMyIssuer' }
    ),
    false
  );
});

test('shouldTrackPayment returns true for RLUSD with any issuer when rlusdIssuer not set', () => {
  assert.equal(
    shouldTrackPayment({ currencyCode: 'RLUSD', issuer: 'rAnyIssuer' }),
    true
  );
});

test('shouldTrackPayment returns false for unknown currencies (EUR, USD)', () => {
  assert.equal(shouldTrackPayment({ currencyCode: 'EUR' }), false);
  assert.equal(shouldTrackPayment({ currencyCode: 'USD' }), false);
});

test('shouldTrackPayment returns false for null/empty payment', () => {
  assert.equal(shouldTrackPayment(null), false);
  assert.equal(shouldTrackPayment({}), false);
  assert.equal(shouldTrackPayment({ currencyCode: '' }), false);
});
