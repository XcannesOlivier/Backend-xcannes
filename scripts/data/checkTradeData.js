#!/usr/bin/env node
/**
 * Vérifie la présence de trades et de bougies pour chaque paire définie dans config/settings.json.
 * Usage :
 *   node scripts/checkTradeData.js            (fenêtre glissante 24h)
 *   node scripts/checkTradeData.js 72         (fenêtre 72h)
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const path = require('path');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');

const HOURS_BACK = parseInt(process.argv[2], 10) || 24;
const WINDOW_MS = HOURS_BACK * 60 * 60 * 1000;
const candleTimeframes = ['1m', '5m', '15m', '1h', '4h', '1d'];

function formatCount(value) {
  if (value == null) return '-';
  if (value > 1000000) return `${Math.round(value / 1000) / 1000}M`;
  if (value > 1000) return `${Math.round(value / 10) / 100}k`;
  return String(value);
}

async function run() {
  const db = await mongoClient.connect();
  if (!db) {
    console.error('❌ Impossible de se connecter à MongoDB. Vérifie MONGODB_URI.');
    process.exit(1);
  }

  const tradesCollection = db.collection('trades');
  console.log(`\n📊 Vérification des trades captés sur les ${HOURS_BACK} dernières heures\n`);

  console.log(`Paire          | Trades ${HOURS_BACK}h | Dernier trade            | Bougies (1m/5m/15m/1h/4h/1d)`);
  console.log('---------------|-----------------|---------------------------|---------------------------------------------');

  for (const pair of settings.pairs) {
    const symbol = `${pair.base}_${pair.counter}`;
    const windowStart = new Date(Date.now() - WINDOW_MS);

    const tradesCount = await tradesCollection.countDocuments({
      symbol,
      timestamp: { $gte: windowStart },
    });

    const latestTrade = await tradesCollection
      .find({ symbol })
      .sort({ timestamp: -1 })
      .limit(1)
      .toArray();

    const latestTradeStr = latestTrade.length
      ? new Date(latestTrade[0].timestamp).toISOString()
      : 'n/a';

    const candleCounts = [];
    for (const tf of candleTimeframes) {
      try {
        const count = await db
          .collection(`candles_${tf}`)
          .countDocuments({ symbol });
        candleCounts.push(count);
      } catch (err) {
        candleCounts.push(0);
      }
    }

    console.log(
      `${symbol.padEnd(14)} | ${formatCount(tradesCount).padEnd(15)} | ${latestTradeStr.padEnd(25)} | ${candleCounts
        .map((c) => formatCount(c).padStart(4))
        .join('/')}`
    );
  }

  await mongoClient.disconnect();
  console.log('\n✅ Analyse terminée\n');
}

run().catch((err) => {
  console.error('❌ Erreur checkTradeData:', err);
  process.exit(1);
});
