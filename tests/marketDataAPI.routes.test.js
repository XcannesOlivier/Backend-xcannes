const test = require('node:test');
const assert = require('node:assert/strict');

const mongoPath = require.resolve('../utils/mongoClient');
const mockDb = {
  collection: () => ({
    find: () => ({
      sort: () => ({
        limit: () => ({
          toArray: async () => []
        })
      })
    }),
    insertOne: async () => {},
    updateOne: async () => {},
    countDocuments: async () => 0
  })
};

require.cache[mongoPath] = {
  id: mongoPath,
  filename: mongoPath,
  loaded: true,
  exports: {
    mongoClient: {
      connect: async () => mockDb,
      db: mockDb,
      isConnected: true,
      getTrades: async () => [],
      getCandles: async () => [],
      getStats: async () => ({})
    }
  }
};

const tradeTrackerPath = require.resolve('../utils/tradeTracker');
require.cache[tradeTrackerPath] = {
  id: tradeTrackerPath,
  filename: tradeTrackerPath,
  loaded: true,
  exports: {
    tradeTracker: {
      connect: async () => {},
      startCleanupTask: () => {},
      getTrades: () => [],
      getStats24h: () => ({
        high: 0,
        low: 0,
        volume: 0,
        tradeCount: 0,
        change: 0,
        changePercent: 0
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
    getJSON: async () => null
  }
};

const { routes } = require('../services/marketDataAPI');

test('/api/v1/markets returns configured trading pairs', async () => {
  const result = await routes['/api/v1/markets']();
  assert.equal(result.success, true);
  assert.ok(Array.isArray(result.data));
  assert.ok(result.data.length > 0);
});

test('/api/v1/markets/all exposes trading and external data', async () => {
  const result = await routes['/api/v1/markets/all']();
  assert.equal(result.success, true);
  assert.ok(Array.isArray(result.data.trading));
  assert.ok(Array.isArray(result.data.pyth));
});
