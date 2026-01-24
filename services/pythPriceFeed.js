require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const axios = require('axios');
const { setJSON, publish } = require('../utils/cacheClient');
const { mongoClient } = require('../utils/mongoClient');
const { buildPythFeeds, logInactiveFeeds } = require('./pythFeeds');

const HERMES_BASE_URL = process.env.PYTH_HERMES_URL || 'https://hermes.pyth.network';
const POLL_INTERVAL_MS = parseInt(process.env.PYTH_POLL_INTERVAL_MS || '1000', 10); // 1s pour mise à jour ultra-rapide
const PRICE_CACHE_TTL = parseInt(process.env.PYTH_PRICE_TTL || '10', 10); // 10s au lieu de 45s
const REQUEST_TIMEOUT_MS = parseInt(process.env.PYTH_REQUEST_TIMEOUT_MS || '5000', 10); // 5s au lieu de 8s
const REDIS_CHANNEL = process.env.PYTH_REDIS_CHANNEL || 'pyth:price:update';
const BATCH_SIZE = Math.max(1, parseInt(process.env.PYTH_BATCH_SIZE || '10', 10));
const UNCHANGED_REFRESH_MS = Math.max(
  1000,
  parseInt(process.env.PYTH_UNCHANGED_REFRESH_MS || '30000', 10) // 30s: refresh TTL sans spam WS/DB
);
const DEBUG_PYTH = process.env.PYTH_DEBUG === 'true';

const { feeds: allFeeds } = buildPythFeeds({ includeInactive: true });
logInactiveFeeds(allFeeds);

const { feeds: activeFeeds, feedById } = buildPythFeeds({ includeInactive: false });

if (activeFeeds.length === 0) {
  console.error('❌ Aucun flux PYTH configuré. Ajoutez les IDs dans .env (PYTH_FEED_XXX) pour démarrer.');
  process.exit(1);
}

mongoClient.connect().catch((err) => {
  console.warn('⚠️ MongoDB indisponible pour PYTH Price Feed:', err.message);
});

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

  const feedMeta = feedById.get(normalizedId);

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
  
  if (DEBUG_PYTH) {
    const debugUrl = url + '?' + ids.map((id) => `ids[]=${id}`).join('&');
    console.log(`[pyth] Fetching: ${debugUrl.substring(0, 150)}...`);
  }
  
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

async function persistPrice(payload, { publishUpdate = true, persistHistory = true } = {}) {
  const redisKey = `pyth:price:${payload.symbol}`;
  await setJSON(redisKey, payload, PRICE_CACHE_TTL);
  if (publishUpdate) {
    await publish(REDIS_CHANNEL, payload);
  }
  if (persistHistory) {
    await persistMongo(payload);
  }
}

async function persistMongo(payload) {
  const db = await mongoClient.connect().catch(() => null);
  if (!db) return;

  try {
  await db.collection('mongo_pyth_prices').insertOne({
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
    const bucketDate = new Date(bucket * 1000);
    try {
      await db.collection(`mongo_pyth_candles_${tfName}`).updateOne(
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
            lastUpdate: new Date(payload.publishTime || Date.now()),
            timeDate: bucketDate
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
  let refreshed = 0;
  const now = Date.now();

  for (const batch of batches) {
    try {
      const rawFeeds = await fetchBatch(batch);
      for (const raw of rawFeeds) {
        const normalized = normalizePrice(raw);
        if (!normalized) continue;
        try {
          const fingerprint = [
            normalized.rawPrice,
            normalized.expo,
            normalized.conf ?? '',
            normalized.publishTime
          ].join(':');

          const prev = pollFeeds.lastBySymbol.get(normalized.symbol);
          const hasChanged = !prev || prev.fingerprint !== fingerprint;
          const shouldRefreshTtl = !prev || (now - prev.lastCacheRefreshAt) >= UNCHANGED_REFRESH_MS;

          if (hasChanged) {
            await persistPrice(normalized, { publishUpdate: true, persistHistory: true });
            pollFeeds.lastBySymbol.set(normalized.symbol, { fingerprint, lastCacheRefreshAt: now });
            updated += 1;
          } else if (shouldRefreshTtl) {
            await persistPrice(normalized, { publishUpdate: false, persistHistory: false });
            pollFeeds.lastBySymbol.set(normalized.symbol, { fingerprint, lastCacheRefreshAt: now });
            refreshed += 1;
          }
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
  } else if (refreshed > 0) {
    console.log(`ℹ️  PYTH inchangé (refresh TTL: ${refreshed})`);
  } else {
    console.warn('⚠️  Aucune mise à jour PYTH reçue');
  }
}

pollFeeds.lastBySymbol = new Map();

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
