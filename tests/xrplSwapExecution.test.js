const test = require('node:test');
const assert = require('node:assert/strict');

const {
  XRPL_SWAP_FLAG_IOC,
  XRPL_SWAP_FLAG_SELL,
  inferSwapMode,
  buildRlusdXrpSwapTx,
} = require('../services/xrplSwapExecution');

test('inferSwapMode recognizes exact input and exact output combinations', () => {
  assert.equal(inferSwapMode('XRP_TO_RLUSD', 'XRP'), 'exact_input');
  assert.equal(inferSwapMode('XRP_TO_RLUSD', 'RLUSD'), 'exact_output');
  assert.equal(inferSwapMode('RLUSD_TO_XRP', 'RLUSD'), 'exact_input');
  assert.equal(inferSwapMode('RLUSD_TO_XRP', 'XRP'), 'exact_output');
});

test('buildRlusdXrpSwapTx builds exact-input XRP→RLUSD IOC+SELL transaction', () => {
  const result = buildRlusdXrpSwapTx({
    account: 'rTESTACCOUNT1111111111111111111111',
    direction: 'XRP_TO_RLUSD',
    amountXrp: 12.5,
    slippageBps: 100,
    quote: {
      liquidityOk: true,
      requestAmountKind: 'XRP',
      amountRlusdFilled: 24.75,
      xrpAmount: 12.5,
    },
    sequence: 10,
    lastLedgerSequence: 101,
    rlusdIssuer: 'rIssuer',
  });

  assert.equal(result.mode, 'exact_input');
  assert.equal(result.txjson.TransactionType, 'OfferCreate');
  assert.equal(result.txjson.TakerGets, '12500000');
  assert.deepEqual(result.txjson.TakerPays, {
    currency: '524C555344000000000000000000000000000000',
    issuer: 'rIssuer',
    value: '24.5025',
  });
  assert.equal(result.txjson.Flags, XRPL_SWAP_FLAG_IOC | XRPL_SWAP_FLAG_SELL);
  assert.equal(result.txjson.Sequence, 10);
  assert.equal(result.txjson.LastLedgerSequence, 101);
});

test('buildRlusdXrpSwapTx builds exact-output RLUSD→XRP IOC transaction', () => {
  const result = buildRlusdXrpSwapTx({
    account: 'rTESTACCOUNT1111111111111111111111',
    direction: 'RLUSD_TO_XRP',
    amountXrp: 8,
    slippageBps: 150,
    quote: {
      liquidityOk: true,
      requestAmountKind: 'XRP',
      amountRlusdFilled: 13,
      xrpAmount: 8,
    },
    sequence: 7,
    rlusdIssuer: 'rIssuer',
  });

  assert.equal(result.mode, 'exact_output');
  assert.deepEqual(result.txjson.TakerGets, {
    currency: '524C555344000000000000000000000000000000',
    issuer: 'rIssuer',
    value: '13.195',
  });
  assert.equal(result.txjson.TakerPays, '8000000');
  assert.equal(result.txjson.Flags, XRPL_SWAP_FLAG_IOC);
  assert.equal(result.txjson.Sequence, 7);
});

test('buildRlusdXrpSwapTx rejects swaps without liquidity', () => {
  assert.throws(
    () =>
      buildRlusdXrpSwapTx({
        account: 'rTESTACCOUNT1111111111111111111111',
        direction: 'XRP_TO_RLUSD',
        amountXrp: 5,
        quote: {
          liquidityOk: false,
          requestAmountKind: 'XRP',
          amountRlusdFilled: 0,
          xrpAmount: 0,
        },
        rlusdIssuer: 'rIssuer',
      }),
    /Insufficient XRPL liquidity/
  );
});
