const test = require('node:test');
const assert = require('node:assert/strict');

const inserted = [];
const published = [];

const mongoPath = require.resolve('../utils/mongoClient');
require.cache[mongoPath] = {
  id: mongoPath,
  filename: mongoPath,
  loaded: true,
  exports: {
    mongoClient: {
      connect: async () => ({
        collection: () => ({
          insertOne: async (doc) => inserted.push(doc),
          updateOne: async () => {}
        })
      })
    }
  }
};

const cacheClientPath = require.resolve('../utils/cacheClient');
require.cache[cacheClientPath] = {
  id: cacheClientPath,
  filename: cacheClientPath,
  loaded: true,
  exports: {
    publish: async (channel, payload) => {
      published.push({ channel, payload });
    }
  }
};

const { processTransaction } = require('../services/tradeHistoryReader');

test('processTransaction inserts trade and publishes event', async () => {
  inserted.length = 0;
  published.length = 0;

  const tx = {
    engine_result: 'tesSUCCESS',
    validated: true,
    ledger_index: 100,
    hash: 'ABC12345XYZ',
    tx_json: {
      TransactionType: 'OfferCreate',
      Account: 'rTest',
      TakerGets: { currency: 'XCS', issuer: 'rBXXYQ3e4JmLtDaSUgmLvtKC5dYvmCggxX', value: '5' },
      TakerPays: '10000000',
      date: 800000000
    },
    meta: {
      AffectedNodes: [
        {
          ModifiedNode: {
            LedgerEntryType: 'Offer',
            PreviousFields: {
              TakerGets: { currency: 'XCS', issuer: 'rBXXYQ3e4JmLtDaSUgmLvtKC5dYvmCggxX', value: '5' },
              TakerPays: '10000000'
            },
            FinalFields: {
              TakerGets: { currency: 'XCS', issuer: 'rBXXYQ3e4JmLtDaSUgmLvtKC5dYvmCggxX', value: '4.5' },
              TakerPays: '9000000'
            }
          }
        }
      ]
    }
  };

  const mockDb = {
    collection: () => ({
      insertOne: async (doc) => inserted.push(doc),
      updateOne: async () => {}
    })
  };

  await processTransaction(tx, mockDb);

  assert.equal(inserted.length, 1);
  assert.equal(published.length, 1);
  assert.equal(published[0].payload.symbol, 'XCS_XRP');
});
