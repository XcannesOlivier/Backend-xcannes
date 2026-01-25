#!/usr/bin/env node

/**
 * Backfill timeDate for candle collections so TTL can work.
 *
 * Usage:
 *   node scripts/manual/data/backfillCandleTimeDate.js [--dry-run]
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });
const { mongoClient } = require('../../../utils/mongoClient');

const COLLECTIONS = [
  'mongo_xrpl_candles_1m',
  'mongo_xrpl_candles_5m',
  'mongo_xrpl_candles_15m',
  'mongo_xrpl_candles_1h',
  'mongo_xrpl_candles_4h',
  'mongo_xrpl_candles_1d',
  'mongo_pyth_candles_1m',
  'mongo_pyth_candles_5m',
  'mongo_pyth_candles_15m',
  'mongo_pyth_candles_1h',
  'mongo_pyth_candles_4h',
  'mongo_pyth_candles_1d',
];

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');

function buildTimeDatePipeline() {
  return [
    {
      $set: {
        timeDate: {
          $toDate: {
            $cond: [
              { $gte: ['$time', 1000000000000] },
              '$time',
              { $multiply: ['$time', 1000] },
            ],
          },
        },
      },
    },
  ];
}

async function updateCollection(db, name) {
  const collection = db.collection(name);
  const filter = {
    timeDate: { $exists: false },
    time: { $exists: true, $type: 'number' },
  };

  if (dryRun) {
    const count = await collection.countDocuments(filter);
    console.log(`${name}: ${count} documents missing timeDate`);
    return;
  }

  const result = await collection.updateMany(filter, buildTimeDatePipeline());
  console.log(
    `${name}: matched ${result.matchedCount || 0}, modified ${result.modifiedCount || 0}`
  );
}

async function main() {
  const db = await mongoClient.connect();
  if (!db) {
    console.error('MongoDB unavailable');
    process.exit(1);
  }

  for (const name of COLLECTIONS) {
    try {
      await updateCollection(db, name);
    } catch (error) {
      console.warn(`Failed to update ${name}:`, error.message);
    }
  }

  await mongoClient.disconnect();
}

main().catch((error) => {
  console.error('Backfill failed:', error.message);
  process.exit(1);
});
