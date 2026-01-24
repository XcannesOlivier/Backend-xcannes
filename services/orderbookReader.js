require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const settings = require('../config/settings.json');
const { mongoClient } = require('../utils/mongoClient');
const { fetchOrderbook } = require('../utils/xrplHelpers');
const { setJSON, publish, getJSON } = require('../utils/cacheClient');

const tradingPairs = settings.pairs;
const UPDATE_INTERVAL = parseInt(process.env.ORDERBOOK_UPDATE_INTERVAL_MS || '30000', 10); // défaut 30s
const ORDERBOOK_PERSIST_INTERVAL = parseInt(
  process.env.ORDERBOOK_PERSIST_INTERVAL_MS || String(UPDATE_INTERVAL),
  10
);
const DEFAULT_CACHE_TTL = Math.max(10, Math.ceil(UPDATE_INTERVAL / 1000) * 2);
const ORDERBOOK_CACHE_TTL = parseInt(process.env.CACHE_ORDERBOOK_TTL || String(DEFAULT_CACHE_TTL), 10);
const TICKER_CACHE_TTL = parseInt(process.env.CACHE_TICKER_TTL || String(DEFAULT_CACHE_TTL), 10);
const STALE_THRESHOLD_MS = parseInt(
  process.env.ORDERBOOK_STALE_THRESHOLD_MS || String(UPDATE_INTERVAL * 2),
  10
);
const ORDERBOOK_STALE_TTL = Math.max(ORDERBOOK_CACHE_TTL, Math.ceil(STALE_THRESHOLD_MS / 1000));
const lastPersistedAt = new Map();

async function markOrderbookStale(pairKey, pairLabel, reason) {
  try {
    const cached = await getJSON(`orderbook:${pairKey}`);
    if (!cached) {
      console.warn(`[Orderbook] ${pairLabel} indisponible: aucun snapshot en cache (raison: ${reason || 'unknown'})`);
      return;
    }

    const lastTimestamp = cached.timestamp || 0;
    const age = Date.now() - lastTimestamp;
    const alreadyStale = Boolean(cached.stale);

    if (age < STALE_THRESHOLD_MS) {
      console.warn(`[Orderbook] ${pairLabel} mise à jour échouée (age=${age}ms < seuil ${STALE_THRESHOLD_MS}ms)`);
      return;
    }

    if (alreadyStale && cached.staleReason === reason) {
      console.warn(`[Orderbook] ${pairLabel} toujours stale (age=${age}ms, raison=${reason || 'unknown'})`);
      return;
    }

    const staleSince = cached.staleSince || lastTimestamp || Date.now();
    const stalePayload = {
      ...cached,
      stale: true,
      staleSince,
      staleReason: reason || 'fetch_failed',
      lastFreshTimestamp: lastTimestamp || null,
      emittedAt: Date.now()
    };

    await setJSON(`orderbook:${pairKey}`, stalePayload, ORDERBOOK_STALE_TTL);
    await publish(`orderbook:update:${pairKey}`, stalePayload);

    console.warn(`[Orderbook] ${pairLabel} marqué stale`, {
      ageMs: age,
      staleSince,
      reason: reason || 'fetch_failed'
    });
  } catch (error) {
    console.warn(`[Orderbook] Impossible de marquer ${pairLabel} stale:`, error.message);
  }
}

async function readAllOrderbooks() {
  const db = await mongoClient.connect();
  const totals = { success: 0, failed: 0 };

  for (const pair of tradingPairs) {
    const { base, counter } = pair;
    const pairKey = `${base}_${counter}`;

    try {
      const previousSnapshot = await getJSON(`orderbook:${pairKey}`);
      const orderbook = await fetchOrderbook(pair, 20);
      const { asks, bids, timestamp, source: origin } = orderbook;
      const bestAsk = asks[0];
      const bestBid = bids[0];
      const lastPrice = bestAsk ? parseFloat(bestAsk.price) : (bestBid ? parseFloat(bestBid.price) : 0);
      const now = Date.now();
      const lastPersisted = lastPersistedAt.get(pairKey) || 0;
      const shouldPersistHistory = now - lastPersisted >= ORDERBOOK_PERSIST_INTERVAL;

      const mongoPayload = {
        pair: `${base}/${counter}`,
        base,
        counter,
        asks,
        bids,
        timestamp: new Date(timestamp),
      };

      if (shouldPersistHistory && (asks.length > 0 || bids.length > 0)) {
        await db.collection('orderbooks').insertOne({
          ...mongoPayload,
          createdAt: new Date()
        });
        lastPersistedAt.set(pairKey, now);
      }
      
      const cacheOrderbook = {
        symbol: pairKey,
        asks,
        bids,
        timestamp,
        source: 'xrpl',
        origin: origin || 'default',
        stale: false,
        staleSince: null,
        emittedAt: Date.now()
      };

      await setJSON(`orderbook:${pairKey}`, cacheOrderbook, ORDERBOOK_CACHE_TTL);
      await publish(`orderbook:update:${pairKey}`, cacheOrderbook);

      if (previousSnapshot?.stale) {
        console.info(`[Orderbook] ${base}/${counter} fraîche de nouveau`, {
          ageMs: Date.now() - (previousSnapshot.timestamp || 0),
          staleDurationMs: previousSnapshot.staleSince ? Date.now() - previousSnapshot.staleSince : null,
        });
      }

      if (bestAsk || bestBid) {
        const tickerPayload = {
          symbol: pairKey,
          askPrice: bestAsk ? parseFloat(bestAsk.price) : null,
          bidPrice: bestBid ? parseFloat(bestBid.price) : null,
          lastPrice,
          timestamp,
          source: 'xrpl',
        };
        await setJSON(`ticker:${pairKey}`, tickerPayload, TICKER_CACHE_TTL);
        await publish(`ticker:update:${pairKey}`, tickerPayload);
      }

      totals.success += 1;
    } catch (err) {
      totals.failed += 1;
      
      // Log détaillé pour identifier la paire problématique
      if (err?.data?.error === 'srcCurMalformed' || err?.data?.error_code === 69) {
        console.error(`❌ [XRPL srcCurMalformed] Paire: ${base}/${counter}`, {
          base,
          counter,
          baseIssuer: pair.baseIssuer || 'XRP',
          counterIssuer: pair.counterIssuer || 'missing',
          errorCode: err.data?.error_code,
          errorMsg: err.data?.error_message,
          request: err.data?.request
        });
      } else {
        console.error(`❌ Erreur en lisant ${base}/${counter}:`, err?.data?.error || err.message || err);
      }
      
      await markOrderbookStale(pairKey, `${base}/${counter}`, err?.message || err?.data?.error || 'fetch_failed');
    }
  }

  console.log(`✅ OrderbookReader : ${totals.success} paires mises à jour, ${totals.failed} en échec`);
}

// Service continu : boucle configurable
async function startService() {
  console.log(
    `🚀 OrderbookReader démarré (fetch: ${UPDATE_INTERVAL / 1000}s, persistance: ${ORDERBOOK_PERSIST_INTERVAL / 1000}s)`
  );
  
  // Première lecture immédiate
  await readAllOrderbooks();
  
  // Puis répéter avec l'intervalle configuré
  setInterval(async () => {
    try {
      await readAllOrderbooks();
    } catch (err) {
      console.error('❌ Erreur dans la boucle:', err.message);
    }
  }, UPDATE_INTERVAL);
}

startService();
