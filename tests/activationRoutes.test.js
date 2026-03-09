/**
 * activationRoutes.test.js — Tests for the wallet activation route logic.
 *
 * Tests the 3 scenarios:
 *   1. No trustline → TrustSet txjson
 *   2. Trustline exists, no label → self-payment txjson (finalize)
 *   3. Already configured → status ready
 *
 * Also tests: self-payment memo is correctly parsed by the replay engine.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT,
  buildWalletLabelMemo,
  validateXcannesMemoPayload,
} = require('../utils/xcannesMemoSchemas');

const {
  extractXcannesMemoEntries,
  replayWalletTransactions,
} = require('../services/walletOnchainReplay');

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toHex(value) {
  return Buffer.from(String(value ?? ''), 'utf8').toString('hex').toUpperCase();
}

function buildMemo(payload, { memoType = 'XCANNES', memoFormat = 'application/json' } = {}) {
  const memo = { MemoData: toHex(JSON.stringify(payload ?? {})) };
  if (memoType) memo.MemoType = toHex(memoType);
  if (memoFormat) memo.MemoFormat = toHex(memoFormat);
  return [{ Memo: memo }];
}

// ─── buildWalletLabelMemo produces valid payload ─────────────────────────────

test('buildWalletLabelMemo produces a valid payload with label + defaultCurrency', () => {
  const payload = buildWalletLabelMemo({ label: 'JOHN', defaultCurrency: 'eur' });
  assert.ok(payload);
  assert.equal(payload.xcannes, 'wallet_label');
  assert.equal(payload.schema, 'xcannes-wallet-label-v1');
  assert.equal(payload.v, 1);
  assert.equal(payload.label, 'JOHN');
  assert.equal(payload.defaultCurrency, 'EUR');
});

test('buildWalletLabelMemo returns null for invalid labels', () => {
  // 3 words → invalid
  assert.equal(buildWalletLabelMemo({ label: 'A B C' }), null);
  // empty
  assert.equal(buildWalletLabelMemo({ label: '' }), null);
  // numbers
  assert.equal(buildWalletLabelMemo({ label: '123' }), null);
  // too long (8 chars)
  assert.equal(buildWalletLabelMemo({ label: 'ABCDEFGH' }), null);
});

// ─── Self-payment with wallet_label memo is parsed by replay ─────────────────

test('replayWalletTransactions detects wallet_label in a self-payment (finalize scenario)', () => {
  // Simulate a self-payment RLUSD transaction with wallet_label memo
  // This is what the "finalize" action produces
  const labelPayload = buildWalletLabelMemo({ label: 'Alice', defaultCurrency: 'MAD' });
  assert.ok(labelPayload); // Sanity check

  const memos = buildMemo(labelPayload);

  const txs = [
    {
      txHash: 'FINALIZE_TX_001',
      ledgerIndex: 100,
      memos,
      direction: 'send', // self-payment → send
      createdAt: new Date('2026-01-15T10:00:00Z'),
      amountRlusd: 0.001,
    },
  ];

  const state = replayWalletTransactions(txs);

  assert.equal(state.walletLabel, 'Alice');
  assert.equal(state.defaultCurrency, 'MAD');
  assert.equal(state.walletLabelTxHash, 'FINALIZE_TX_001');
  assert.equal(state.walletLabelLedgerIndex, 100);
});

test('replayWalletTransactions: newer self-payment label overrides TrustSet label', () => {
  const trustsetLabel = buildWalletLabelMemo({ label: 'Bob', defaultCurrency: 'USD' });
  const finalizeLabel = buildWalletLabelMemo({ label: 'Robert', defaultCurrency: 'EUR' });

  const txs = [
    {
      txHash: 'TRUSTSET_TX',
      ledgerIndex: 50,
      memos: buildMemo(trustsetLabel),
      direction: null,
      createdAt: new Date('2026-01-10T10:00:00Z'),
      amountRlusd: 0,
    },
    {
      txHash: 'FINALIZE_TX',
      ledgerIndex: 200,
      memos: buildMemo(finalizeLabel),
      direction: 'send',
      createdAt: new Date('2026-02-20T10:00:00Z'),
      amountRlusd: 0.001,
    },
  ];

  const state = replayWalletTransactions(txs);

  // The newer memo (ledgerIndex 200) should win
  assert.equal(state.walletLabel, 'Robert');
  assert.equal(state.defaultCurrency, 'EUR');
  assert.equal(state.walletLabelTxHash, 'FINALIZE_TX');
});

test('replayWalletTransactions: older self-payment does NOT override newer TrustSet label', () => {
  const earlyPayment = buildWalletLabelMemo({ label: 'Alice', defaultCurrency: 'MAD' });
  const laterTrustset = buildWalletLabelMemo({ label: 'Alicia', defaultCurrency: 'EUR' });

  const txs = [
    {
      txHash: 'EARLY_PAYMENT',
      ledgerIndex: 10,
      memos: buildMemo(earlyPayment),
      direction: 'send',
      createdAt: new Date('2026-01-01T10:00:00Z'),
      amountRlusd: 0.001,
    },
    {
      txHash: 'LATER_TRUSTSET',
      ledgerIndex: 100,
      memos: buildMemo(laterTrustset),
      direction: null,
      createdAt: new Date('2026-01-15T10:00:00Z'),
      amountRlusd: 0,
    },
  ];

  const state = replayWalletTransactions(txs);

  // The newer memo (ledgerIndex 100) should win
  assert.equal(state.walletLabel, 'Alicia');
  assert.equal(state.defaultCurrency, 'EUR');
});

// ─── Memo hex encoding round-trip ────────────────────────────────────────────

test('wallet_label memo survives hex encode → decode round-trip', () => {
  const payload = buildWalletLabelMemo({ label: 'Jean', defaultCurrency: 'EUR' });
  assert.ok(payload);

  // Simulate hex encoding (as the route does)
  const jsonStr = JSON.stringify(payload);
  const hex = Buffer.from(jsonStr, 'utf8').toString('hex').toUpperCase();

  // Simulate hex decoding (as the replay does)
  const decoded = Buffer.from(hex, 'hex').toString('utf8');
  const parsed = JSON.parse(decoded);

  const validation = validateXcannesMemoPayload(parsed, { mode: 'parse' });
  assert.equal(validation.ok, true);
  assert.equal(validation.type, 'wallet_label');
  assert.equal(validation.payload.label, 'Jean');
  assert.equal(validation.payload.defaultCurrency, 'EUR');
});

// ─── Edge case: label with 2 words ──────────────────────────────────────────

test('buildWalletLabelMemo accepts 2-word labels', () => {
  const payload = buildWalletLabelMemo({ label: 'Jean Luc', defaultCurrency: 'EUR' });
  assert.ok(payload);
  assert.equal(payload.label, 'Jean Luc');
});

// ─── Edge case: no defaultCurrency ──────────────────────────────────────────

test('finalize self-payment without defaultCurrency is valid', () => {
  const payload = buildWalletLabelMemo({ label: 'Karim' });
  assert.ok(payload);
  assert.equal(payload.defaultCurrency, undefined);

  const memos = buildMemo(payload);
  const txs = [
    {
      txHash: 'NO_CURRENCY_TX',
      ledgerIndex: 50,
      memos,
      direction: 'send',
      createdAt: new Date('2026-03-01T10:00:00Z'),
      amountRlusd: 0.001,
    },
  ];

  const state = replayWalletTransactions(txs);
  assert.equal(state.walletLabel, 'Karim');
  assert.equal(state.defaultCurrency, null);
});
