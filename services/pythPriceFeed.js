require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const axios = require('axios');
const feedsConfig = require('../config/pythFeeds.json');
const { setJSON, publish } = require('../utils/cacheClient');
const { mongoClient } = require('../utils/mongoClient');

const HERMES_BASE_URL = process.env.PYTH_HERMES_URL || 'https://hermes.pyth.network';
const POLL_INTERVAL_MS = parseInt(process.env.PYTH_POLL_INTERVAL_MS || '1000', 10); // 1s pour mise à jour ultra-rapide
const PRICE_CACHE_TTL = parseInt(process.env.PYTH_PRICE_TTL || '10', 10); // 10s au lieu de 45s
const REQUEST_TIMEOUT_MS = parseInt(process.env.PYTH_REQUEST_TIMEOUT_MS || '5000', 10); // 5s au lieu de 8s
const REDIS_CHANNEL = process.env.PYTH_REDIS_CHANNEL || 'pyth:price:update';
const BATCH_SIZE = Math.max(1, parseInt(process.env.PYTH_BATCH_SIZE || '10', 10));

const feeds = feedsConfig.feeds.map((feed) => ({
  ...feed,
  pythId: process.env[feed.envVar] || feed.pythId || null,
}));

const activeFeeds = feeds.filter((feed) => {
  if (!feed.pythId) {
    console.warn(
      `⚠️  Flux ${feed.symbol} ignoré: définir ${feed.envVar} dans l'environnement (.env) pour activer ce marché`
    );
    return false;
  }
  return true;
});

if (activeFeeds.length === 0) {
  console.error('❌ Aucun flux PYTH configuré. Ajoutez les IDs dans .env (PYTH_FEED_XXX) pour démarrer.');
  process.exit(1);
}

mongoClient.connect().catch((err) => {
  console.warn('⚠️ MongoDB indisponible pour PYTH Price Feed:', err.message);
});

const feedById = new Map(activeFeeds.map((feed) => [feed.pythId.toLowerCase(), feed]));

const TIMEFRAMES = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400
};

function chunk(array, size) {
  const result = [];
  for (let i = 0; i < array.length; i += size) {
    result.push(array.slice(i, i + size));
  }
  return result;
}

function scaleValue(value, expo) {
  if (!Number.isFinite(value) || !Number.isFinite(expo)) return null;
  return value * Math.pow(10, expo);
}

function normalizePrice(rawFeed) {
  // Normaliser l'ID (avec ou sans 0x)
  const rawId = (rawFeed.id || '').toLowerCase();
  const normalizedId = rawId.startsWith('0x') ? rawId.slice(2) : rawId;
  
  const feedMeta = activeFeeds.find((item) => {
    const itemId = item.pythId.toLowerCase();
    const itemIdClean = itemId.startsWith('0x') ? itemId.slice(2) : itemId;
    return itemIdClean === normalizedId;
  });

  if (!feedMeta) {
    console.warn(`⚠️  Flux non reconnu (id=${rawFeed.id}), ignoré.`);
    return null;
  }

  const pricePayload = rawFeed.price || rawFeed.price_feed?.price || null;
  if (!pricePayload || pricePayload.price == null || pricePayload.expo == null) {
    console.warn(`⚠️  Prix invalide pour ${feedMeta.symbol}`);
    return null;
  }

  const priceInt = Number(pricePayload.price);
  const expo = Number(pricePayload.expo);
  const confidenceInt = pricePayload.conf != null ? Number(pricePayload.conf) : null;
  const publishTimeSec = pricePayload.publish_time || rawFeed.publish_time || Math.floor(Date.now() / 1000);

  const midPrice = scaleValue(priceInt, expo);
  if (!Number.isFinite(midPrice)) {
    console.warn(`⚠️  Conversion prix impossible pour ${feedMeta.symbol}`);
    return null;
  }

  const confPrice = confidenceInt != null ? scaleValue(confidenceInt, expo) : null;

  return {
    symbol: feedMeta.symbol,
    displayName: feedMeta.displayName,
    category: feedMeta.category,
    base: feedMeta.base,
    quote: feedMeta.quote,
    midPrice,
    conf: confPrice,
    expo,
    rawPrice: priceInt,
    publishTime: publishTimeSec * 1000,
    receivedAt: Date.now(),
    source: 'pyth',
    provider: 'pyth-hermes'
  };
}

async function fetchBatch(batch) {
  // Retirer le préfixe 0x des IDs pour l'API Hermes
  const ids = batch.map((feed) => 
    feed.pythId.startsWith('0x') ? feed.pythId.slice(2) : feed.pythId
  );
  
  const url = `${HERMES_BASE_URL}/api/latest_price_feeds`;
  
  // Debug: log l'URL complète
  const debugUrl = url + '?' + ids.map(id => `ids[]=${id}`).join('&');
  console.log(`🔍 Fetching: ${debugUrl.substring(0, 150)}...`);
  
  const response = await axios.get(url, { 
    params: { 'ids[]': ids },
    timeout: REQUEST_TIMEOUT_MS,
    paramsSerializer: (params) => {
      // Axios encode correctement les arrays avec ids[]=val1&ids[]=val2
      return Object.entries(params)
        .flatMap(([key, values]) => 
          Array.isArray(values) 
            ? values.map(v => `${key}=${v}`)
            : [`${key}=${values}`]
        )
        .join('&');
    }
  });
  
  if (!Array.isArray(response.data)) {
    throw new Error('Réponse Hermes inattendue');
  }
  return response.data;
}

async function persistPrice(payload) {
  const redisKey = `pyth:price:${payload.symbol}`;
  await setJSON(redisKey, payload, PRICE_CACHE_TTL);
  await publish(REDIS_CHANNEL, payload);
  await persistMongo(payload);
}

async function persistMongo(payload) {
  const db = await mongoClient.connect().catch(() => null);
  if (!db) return;

  try {
    await db.collection('pyth_prices').insertOne({
      ...payload,
      publishTime: new Date(payload.publishTime),
      receivedAt: new Date(payload.receivedAt),
      createdAt: new Date()
    }).catch(() => {});
  } catch (err) {
    console.warn(`⚠️ Insert historique PYTH ${payload.symbol} échoué:`, err.message);
  }

  await updateCandles(payload, db);
}

async function updateCandles(payload, db) {
  const timestampSec = Math.floor((payload.publishTime || Date.now()) / 1000);
  for (const [tfName, seconds] of Object.entries(TIMEFRAMES)) {
    const bucket = Math.floor(timestampSec / seconds) * seconds;
    try {
      await db.collection(`pyth_candles_${tfName}`).updateOne(
        { symbol: payload.symbol, time: bucket },
        {
          $setOnInsert: {
            symbol: payload.symbol,
            time: bucket,
            open: payload.midPrice
          },
          $max: { high: payload.midPrice },
          $min: { low: payload.midPrice },
          $set: {
            close: payload.midPrice,
            lastUpdate: new Date(payload.publishTime || Date.now())
          },
          $inc: { volume: 0 }
        },
        { upsert: true }
      );
    } catch (err) {
      console.warn(`⚠️ Update candle ${tfName} ${payload.symbol} échoué:`, err.message);
    }
  }
}

async function pollFeeds() {
  const batches = chunk(activeFeeds, BATCH_SIZE);
  let updated = 0;

  for (const batch of batches) {
    try {
      const rawFeeds = await fetchBatch(batch);
      for (const raw of rawFeeds) {
        const normalized = normalizePrice(raw);
        if (!normalized) continue;
        try {
          await persistPrice(normalized);
          updated += 1;
        } catch (persistError) {
          console.error(`❌ Erreur persist ${normalized.symbol}:`, persistError.message);
        }
      }
    } catch (error) {
      console.error('❌ Erreur fetch PYTH:', error.message);
    }
  }

  if (updated > 0) {
    console.log(`✅ PYTH mis à jour (${updated} flux)`);
  } else {
    console.warn('⚠️  Aucune mise à jour PYTH reçue');
  }
}

console.log('🚀 Service PYTH Price Feed démarré');
console.log(`   Flux actifs : ${activeFeeds.map((f) => f.symbol).join(', ')}`);
console.log(`   Intervalle  : ${POLL_INTERVAL_MS} ms`);
console.log(`   Endpoint    : ${HERMES_BASE_URL}`);

(async () => {
  await pollFeeds();
  setInterval(() => {
    pollFeeds().catch((err) => console.error('❌ Erreur cycle PYTH:', err.message));
  }, POLL_INTERVAL_MS);
})();

process.on('SIGINT', () => {
  console.log('\n🛑 Arrêt du service PYTH Price Feed...');
  process.exit(0);
});
