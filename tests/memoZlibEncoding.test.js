// ═══════════════════════════════════════════════════════════════════════════════
// Tests: zlib memo encoding / decoding round-trip
//
// Covers:
//   1. Zlib-encoded memos (new format) are decoded correctly by replay
//   2. Legacy JSON memos (old format) are still decoded correctly
//   3. Mixed zlib + legacy memos in same replay
//   4. Server-side encoder (activationRoutes style) round-trips with replay
//   5. Compression actually saves space
// ═══════════════════════════════════════════════════════════════════════════════

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');

const {
  XCANNES_MEMO_TYPE,
  XCANNES_MEMO_FORMAT,
  XCANNES_MEMO_FORMAT_ZLIB,
  buildWalletLabelMemo,
  buildConversionMemo,
  buildPayreqMemo,
  buildMoonpayMemo,
} = require('../utils/xcannesMemoSchemas');

const {
  extractXcannesMemoEntries,
  replayWalletTransactions,
} = require('../services/walletOnchainReplay');

// ─── helpers ─────────────────────────────────────────────────────────────────

function stringToHex(str) {
  return Buffer.from(str, 'utf8').toString('hex').toUpperCase();
}

/** Encode a compact payload to zlib-compressed XRPL memo (like frontend/server now do) */
function encodeZlib(payload) {
  const json = JSON.stringify(payload);
  const compressed = zlib.deflateSync(Buffer.from(json, 'utf8'));
  return [{
    Memo: {
      MemoType: stringToHex(XCANNES_MEMO_TYPE),
      MemoFormat: stringToHex(XCANNES_MEMO_FORMAT_ZLIB),
      MemoData: compressed.toString('hex').toUpperCase(),
    },
  }];
}

/** Encode a compact payload to legacy JSON XRPL memo (old format) */
function encodeLegacyJson(payload) {
  return [{
    Memo: {
      MemoType: stringToHex(XCANNES_MEMO_TYPE),
      MemoFormat: stringToHex(XCANNES_MEMO_FORMAT),
      MemoData: stringToHex(JSON.stringify(payload)),
    },
  }];
}

// ─── tests ───────────────────────────────────────────────────────────────────

describe('Zlib memo encoding', () => {

  it('XCANNES_MEMO_FORMAT_ZLIB is exported', () => {
    assert.strictEqual(XCANNES_MEMO_FORMAT_ZLIB, 'application/x-xcannes-zlib');
  });

  describe('Round-trip: zlib encode → replay decode', () => {
    const cases = [
      { name: 'wallet_label', payload: buildWalletLabelMemo({ label: 'Alice', defaultCurrency: 'EUR' }) },
      { name: 'conversion', payload: buildConversionMemo({ base: 'EUR', quote: 'USD', amountBase: 100, amountRlusd: 108, amountRlusdGross: 109.09, fxRate: 1.0909 }) },
      { name: 'payreq', payload: buildPayreqMemo({ origin: 'payreq', targetCurrencyCode: 'EUR', amountRlusd: 50 }) },
      { name: 'moonpay', payload: buildMoonpayMemo({ side: 'buy', currencyCode: 'EUR', amount: 100, amountRlusd: 108 }) },
    ];

    for (const { name, payload } of cases) {
      it(`${name} round-trips correctly`, () => {
        assert.ok(payload, `Builder returned null for ${name}`);
        const memos = encodeZlib(payload);
        const entries = extractXcannesMemoEntries(memos);
        assert.strictEqual(entries.length, 1, `Expected 1 entry, got ${entries.length}`);
        assert.strictEqual(entries[0].type, name === 'wallet_label' ? 'wallet_label' : name);
        assert.ok(entries[0].payload, 'Parsed payload should not be null');
      });
    }
  });

  describe('Backward compatibility: legacy JSON memos still decode', () => {
    it('wallet_label legacy JSON round-trips', () => {
      const payload = buildWalletLabelMemo({ label: 'Bob' });
      const memos = encodeLegacyJson(payload);
      const entries = extractXcannesMemoEntries(memos);
      assert.strictEqual(entries.length, 1);
      assert.strictEqual(entries[0].type, 'wallet_label');
      assert.strictEqual(entries[0].payload.label, 'Bob');
    });

    it('conversion legacy JSON round-trips', () => {
      const payload = buildConversionMemo({ base: 'EUR', quote: 'USD', amountRlusd: 100, amountRlusdGross: 101 });
      const memos = encodeLegacyJson(payload);
      const entries = extractXcannesMemoEntries(memos);
      assert.strictEqual(entries.length, 1);
      assert.strictEqual(entries[0].type, 'conversion');
    });
  });

  describe('Mixed zlib + legacy in same replay', () => {
    it('replays correctly with mixed formats', () => {
      const txs = [
        {
          txHash: 'legacy1',
          ledgerIndex: 1,
          memos: encodeLegacyJson(buildWalletLabelMemo({ label: 'Mixed', defaultCurrency: 'EUR' })),
        },
        {
          txHash: 'zlib1',
          ledgerIndex: 2,
          direction: 'receive',
          memos: encodeZlib(buildPayreqMemo({ origin: 'payreq', targetCurrencyCode: 'EUR', amountRlusd: 50, allocatedRlusdAfter: 50 })),
        },
        {
          txHash: 'zlib2',
          ledgerIndex: 3,
          memos: encodeZlib(buildConversionMemo({
            base: 'EUR', quote: 'USD', amountBase: 10, amountRlusd: 10.8,
            amountRlusdGross: 10.91, fxRate: 1.0909,
            lineStates: [{ currencyCode: 'EUR', allocatedRlusdAfter: 39.2 }, { currencyCode: 'USD', allocatedRlusdAfter: 10.8 }],
          })),
        },
      ];
      const state = replayWalletTransactions(txs, { anchorMode: true });
      assert.strictEqual(state.walletLabel, 'Mixed');
      assert.strictEqual(state.defaultCurrency, 'EUR');
      assert.ok(state.lines.has('EUR'));
      assert.ok(state.lines.has('USD'));
      assert.strictEqual(state.lines.get('EUR').allocatedRlusd, 39.2);
      assert.strictEqual(state.lines.get('USD').allocatedRlusd, 10.8);
      assert.strictEqual(state.partial, false);
    });
  });

  describe('Compression saves space', () => {
    it('zlib memo hex is shorter than legacy JSON hex', () => {
      const payload = buildConversionMemo({
        base: 'EUR', quote: 'USD', amountBase: 100, amountQuote: 108,
        amountRlusd: 108, amountRlusdGross: 109.09, fxRate: 1.0909,
        spreadRlusd: 1.09, spreadTier: 'standard',
        lineStates: [
          { currencyCode: 'EUR', allocatedRlusdAfter: 500 },
          { currencyCode: 'USD', allocatedRlusdAfter: 200 },
        ],
      });
      const zlibMemos = encodeZlib(payload);
      const legacyMemos = encodeLegacyJson(payload);

      const zlibSize = zlibMemos[0].Memo.MemoData.length;
      const legacySize = legacyMemos[0].Memo.MemoData.length;

      assert.ok(zlibSize < legacySize,
        `Zlib (${zlibSize}) should be smaller than legacy (${legacySize})`);
    });
  });

  describe('MemoFormat detection', () => {
    it('zlib memos have format x-xcannes-zlib', () => {
      const payload = buildWalletLabelMemo({ label: 'Test' });
      const memos = encodeZlib(payload);
      const formatHex = memos[0].Memo.MemoFormat;
      const format = Buffer.from(formatHex, 'hex').toString('utf8');
      assert.strictEqual(format, 'application/x-xcannes-zlib');
    });

    it('legacy memos have format application/json', () => {
      const payload = buildWalletLabelMemo({ label: 'Test' });
      const memos = encodeLegacyJson(payload);
      const formatHex = memos[0].Memo.MemoFormat;
      const format = Buffer.from(formatHex, 'hex').toString('utf8');
      assert.strictEqual(format, 'application/json');
    });
  });
});
