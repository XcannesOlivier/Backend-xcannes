const test = require('node:test');
const assert = require('node:assert/strict');

process.env.XRPL_ORDERBOOK_MULTI_SOURCE = 'false';

const clientPath = require.resolve('../services/xrplClient');
require.cache[clientPath] = {
  id: clientPath,
  filename: clientPath,
  loaded: true,
  exports: {
    xrplRequest: async (command) => {
      if (command.command !== 'book_offers') {
        throw new Error('Unexpected command');
      }

      if (command.taker_pays?.currency === 'XRP') {
        return {
          result: {
            offers: [
              { TakerPays: '5000000', TakerGets: { currency: 'XCS', issuer: 'issuer', value: '2' } },
              { TakerPays: '2500000', TakerGets: { currency: 'XCS', issuer: 'issuer', value: '1' } }
            ]
          }
        };
      }

      return {
        result: {
          offers: [
            { TakerGets: { currency: 'XCS', issuer: 'issuer', value: '1' }, TakerPays: '2000000' },
            { TakerGets: { currency: 'XCS', issuer: 'issuer', value: '2' }, TakerPays: '6000000' }
          ]
        }
      };
    },
    xrplRequestOnServer: async (url, command) => ({
      result: { offers: [] }
    }),
    connectXRPL: async () => ({ isConnected: () => true }),
    XRPL_SERVERS: ['wss://mock']
  }
};

const { fetchOrderbook } = require('../utils/xrplHelpers');

test('fetchOrderbook normalizes and sorts bids/asks', async () => {
  const pair = { base: 'XCS', counter: 'XRP', issuer: 'issuer', counterIssuer: null };
  try {
    const orderbook = await fetchOrderbook(pair, 2);
    assert.equal(orderbook.asks.length, 2);
    assert.equal(orderbook.bids.length, 2);
    assert.ok(orderbook.asks[0].price <= orderbook.asks[1].price);
    assert.ok(orderbook.bids[0].price >= orderbook.bids[1].price);
  } catch (error) {
    console.error('fetchOrderbook test error:', error);
    throw error;
  }
});
