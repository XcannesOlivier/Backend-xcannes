require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const WebSocket = require('ws');
const { connectXRPL, xrplRequest } = require('./xrplClient');
const { parseAmount, calculatePrice } = require('../utils/xrplHelpers');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');
const { getJSON, createSubscriber } = require('../utils/cacheClient');
const {
  buildDefaultAllowedOrigins,
  createOriginPolicy,
  isOriginAllowed: isOriginAllowedByPolicy,
  DEFAULT_LOCAL_DEV_ORIGINS,
} = require('../utils/originPolicy');
const {
  formatPairKey,
  findPair,
  externalFeedMap,
  externalFeeds
} = require('./marketDataHelpers');

const WS_PORT = process.env.WS_PORT || 3002;
const ENABLE_XRPL_BACKUP = process.env.WS_ENABLE_XRPL_BACKUP === 'true';
const FRONTEND_URL = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_RETURN_URL_WEB || 'https://xcannes.com';
const WS_DEBUG = process.env.WS_DEBUG === 'true' || process.env.DEBUG_LOGS === 'true';
const wsDebugLog = (...args) => {
  if (WS_DEBUG) console.log(...args);
};
const wsDebugWarn = (...args) => {
  if (WS_DEBUG) console.warn(...args);
};
const LOCAL_DEV_ORIGINS = DEFAULT_LOCAL_DEV_ORIGINS.concat([
  'http://localhost:2500',
  'http://127.0.0.1:2500',
]);
const DEFAULT_ALLOWED_ORIGINS = buildDefaultAllowedOrigins({
  frontendUrl: FRONTEND_URL,
  extraOrigins: [process.env.NEXT_PUBLIC_RETURN_URL_WEB],
  includeLocalDev: process.env.NODE_ENV !== 'production',
  localDevOrigins: LOCAL_DEV_ORIGINS,
});

const ORIGIN_POLICY = createOriginPolicy({
  envValue: process.env.ALLOWED_ORIGINS,
  fallbackOrigins: DEFAULT_ALLOWED_ORIGINS,
  allowAllByDefault: false,
});
const isOriginAllowed = (origin) => isOriginAllowedByPolicy(origin, ORIGIN_POLICY);

// ✅ EOD Summary interval (déclaré ici avant utilisation)
let eodSummaryInterval = null;
const ORDERBOOK_STALE_THRESHOLD_MS = parseInt(
  process.env.ORDERBOOK_STALE_THRESHOLD_MS ||
    String((parseInt(process.env.ORDERBOOK_UPDATE_INTERVAL_MS || '30000', 10) || 30000) * 2),
  10
);
const TICKER_STALE_THRESHOLD_MS = parseInt(
  process.env.TICKER_STALE_THRESHOLD_MS || String(ORDERBOOK_STALE_THRESHOLD_MS),
  10
);
const PYTH_STALE_THRESHOLD_MS = (() => {
  const explicit = parseInt(process.env.PYTH_STALE_THRESHOLD_MS || '', 10);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const ttlSeconds = parseInt(process.env.PYTH_PRICE_TTL || '10', 10);
  return Math.max(5000, ttlSeconds * 1000);
})();
const PYTH_PRICE_CHANNEL = process.env.PYTH_REDIS_CHANNEL || 'pyth:price:update';

// Serveur WebSocket
const wss = new WebSocket.Server({
  port: WS_PORT,
  verifyClient: (info) => {
    const origin = info.origin || info.req.headers.origin;
    const remoteAddress = info.req?.socket?.remoteAddress || '';
    const isLocalClient =
      remoteAddress === '127.0.0.1' ||
      remoteAddress === '::1' ||
      remoteAddress.startsWith('::ffff:127.0.0.1');

    // Autoriser les clients locaux (tests/monitoring) même sans header Origin.
    if (!origin) {
      if (isLocalClient) return true;
      console.warn('❌ Connexion WS refusée - Origin absent (client non local)');
      return false;
    }

    if (!origin || !isOriginAllowed(origin)) {
      console.warn(`❌ Connexion WS refusée - Origin invalide: ${origin || 'absent'}`);
      return false;
    }
    return true;
  }
});

// Clients connectés avec leurs abonnements
const clients = new Map(); // Map<WebSocket, { subscriptions: Set<string>, ip: string, connectedAt: number }>
const serverStartedAt = Date.now();
const redisSubscriberControllers = [];
const redisReconnectionCounters = {};
let statusServer = null;
let xrplStreamClient = null;

function broadcastToAll(payload) {
  const message = JSON.stringify(payload);
  wss.clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(message);
      } catch (err) {
        console.warn(`⚠️ Impossible d'envoyer la diffusion globale: ${err.message}`);
      }
    }
  });
}

// Cache des données de marché
const marketCache = {
  tickers: new Map(),
  orderbooks: new Map(),
  trades: new Map(),
  external: new Map(),
  lastUpdated: new Map()
};

console.log(`📋 Chargé ${externalFeeds.length} feeds Pyth (catégories unifiées)`);

function toMillis(value) {
  if (!value) return Date.now();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') {
    if (value > 1e12) return value;
    if (value > 1e9) return value * 1000;
    return value;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function normalizeTimestampMs(value) {
  if (!value && value !== 0) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return value > 1e12 ? value : value * 1000;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function buildStaleMeta(timestampMs, thresholdMs) {
  const ts = normalizeTimestampMs(timestampMs);
  if (!ts) {
    return { ageMs: null, stale: false };
  }
  const ageMs = Math.max(0, Date.now() - ts);
  return { ageMs, stale: ageMs > thresholdMs };
}

function formatExternalPayload(feed, payload) {
  if (!feed || !payload) return null;
  const mid = Number(payload.midPrice ?? payload.price ?? payload.value ?? payload.mid ?? 0);
  if (!Number.isFinite(mid)) return null;
  const publishTime = payload.publishTime || payload.timestamp || Date.now();
  const receivedAt = payload.receivedAt || payload.updatedAt || Date.now();
  const { ageMs, stale } = buildStaleMeta(receivedAt || publishTime, PYTH_STALE_THRESHOLD_MS);
  return {
    symbol: feed.symbol,
    displayName: payload.displayName || feed.displayName,
    category: 'pyth',
    base: feed.base,
    quote: feed.quote,
    midPrice: mid,
    conf: payload.conf != null ? Number(payload.conf) : null,
    expo: payload.expo ?? null,
    publishTime,
    receivedAt,
    ageMs,
    stale,
    source: payload.source || 'pyth'
  };
}

function saveExternalPrice(feed, payload, { broadcast = true } = {}) {
  const normalized = formatExternalPayload(feed, payload);
  if (!normalized) return null;
  marketCache.external.set(feed.symbol, normalized);
  marketCache.lastUpdated.set(`pyth:${feed.symbol}`, Date.now());
  if (broadcast) {
    const message = {
      type: 'pyth',
      channel: `pyth:${feed.symbol}`,
      data: normalized
    };
    // 🚀 Throttle à 1s pour les prix Pyth (pas critique pour consultation)
    // broadcastToChannelThrottled(`pyth:${feed.symbol}`, message, 1000);
    // ⚡ TEST: Sans throttle pour voir la différence
    broadcastToChannel(`pyth:${feed.symbol}`, message);
  }
  return normalized;
}

async function hydrateExternalPrice(feed) {
  try {
    const cached = await getJSON(`pyth:price:${feed.symbol}`);
    if (!cached) return null;
    return saveExternalPrice(feed, cached, { broadcast: false });
  } catch (error) {
    console.warn(`⚠️ Impossible de charger ${feed.symbol} depuis Redis:`, error.message);
    return null;
  }
}

function normalizeTradePayload(payload) {
  if (!payload) return null;
  const symbol = payload.symbol;
  if (!symbol) return null;

  const price = Number(payload.price != null ? payload.price : payload.executedPrice);
  const amount = Number(payload.amount != null ? payload.amount : payload.tradedGets || 0);
  if (!Number.isFinite(price) || !Number.isFinite(amount) || price <= 0 || amount <= 0) {
    return null;
  }

  const total = Number(payload.total != null ? payload.total : price * amount);
  const side = payload.side || (payload.tradeType === 'complete' ? 'sell' : 'buy');

  return {
    symbol,
    price,
    amount,
    total: Number.isFinite(total) ? total : price * amount,
    side,
    txHash: payload.txHash || null,
    account: payload.account || null,
    tradeType: payload.tradeType || 'live',
    timestamp: toMillis(payload.timestamp),
    source: payload.source || 'cache'
  };
}

function storeTrade(pairKey, trade) {
  if (!trade) return [];
  if (!marketCache.trades.has(pairKey)) {
    marketCache.trades.set(pairKey, []);
  }
  const list = marketCache.trades.get(pairKey);
  list.unshift(trade);
  if (list.length > 100) {
    list.length = 100;
  }
  marketCache.lastUpdated.set(`trades:${pairKey}`, Date.now());
  return list;
}

async function loadTradesFromMongo(pairKey, limit = 50) {
  try {
    const db = await mongoClient.connect();
    if (!db) return [];

    const trades = await db.collection('mongo_xrpl_trades')
      .find({ symbol: pairKey })
      .sort({ timestamp: -1 })
      .limit(limit)
      .toArray();

    const normalized = trades
      .map(record => normalizeTradePayload({
        symbol: record.symbol || pairKey,
        price: record.price,
        amount: record.amount || record.tradedGets,
        total: record.total || record.tradedPays,
        side: record.side,
        txHash: record.txHash,
        account: record.account,
        tradeType: record.tradeType || 'history',
        timestamp: record.timestamp,
        source: 'mongo'
      }))
      .filter(Boolean);

    if (normalized.length > 0) {
      marketCache.trades.set(pairKey, normalized);
      marketCache.lastUpdated.set(`trades:${pairKey}`, Date.now());
    }

    return normalized;
  } catch (err) {
    console.warn(`⚠️ Impossible de charger les trades Mongo pour ${pairKey}:`, err.message);
    return [];
  }
}

async function ensureTradesCache(pairKey, limit = 50) {
  const existing = marketCache.trades.get(pairKey);
  if (existing && existing.length > 0) {
    return existing;
  }
  return loadTradesFromMongo(pairKey, limit);
}

// État du fallback MongoDB
let fallbackMode = false;
let fallbackCount = 0;
let lastFallbackReset = Date.now();

// Monitoring
let xrplRequestCount = 0;
let xrplErrorCount = 0;
let lastMonitoringReset = Date.now();

async function hydrateCacheFromRedis() {
  const pairs = settings.pairs.map(pair => `${pair.base}_${pair.counter}`);

  for (const pairKey of pairs) {
    try {
      const ticker = await getJSON(`ticker:${pairKey}`);
      if (ticker) {
        const now = Date.now();
        const formattedTicker = {
          symbol: pairKey,
          lastPrice: Number(ticker.lastPrice || ticker.askPrice || ticker.bidPrice || 0).toFixed(8),
          bidPrice: Number(ticker.bidPrice || 0).toFixed(8),
          askPrice: Number(ticker.askPrice || 0).toFixed(8),
          timestamp: ticker.timestamp || now,
          source: ticker.source || 'cache'
        };
        marketCache.tickers.set(pairKey, formattedTicker);
        marketCache.lastUpdated.set(`ticker:${pairKey}`, now);
      }

      const orderbook = await getJSON(`orderbook:${pairKey}`);
      if (orderbook) {
        const now = Date.now();
        const formattedOrderbook = {
          symbol: pairKey,
          bids: (orderbook.bids || []).map(entry => ({
            price: parseFloat(entry.price).toFixed(8),
            amount: parseFloat(entry.amount).toFixed(8),
            total: parseFloat(entry.total || parseFloat(entry.price) * parseFloat(entry.amount || 0)).toFixed(8)
          })),
          asks: (orderbook.asks || []).map(entry => ({
            price: parseFloat(entry.price).toFixed(8),
            amount: parseFloat(entry.amount).toFixed(8),
            total: parseFloat(entry.total || parseFloat(entry.price) * parseFloat(entry.amount || 0)).toFixed(8)
          })),
          timestamp: orderbook.timestamp || now,
          source: orderbook.source || 'cache',
          origin: orderbook.origin || null,
          stale: Boolean(orderbook.stale),
          staleSince: orderbook.staleSince || null,
          staleReason: orderbook.staleReason || null,
          emittedAt: orderbook.emittedAt || null,
          receivedAt: now
        };
        marketCache.orderbooks.set(pairKey, formattedOrderbook);
        marketCache.lastUpdated.set(pairKey, now);
      }
    } catch (err) {
      console.warn(`⚠️ Impossible d'hydrater ${pairKey} depuis Redis:`, err.message);
    }
  }

  for (const feed of externalFeeds) {
    await hydrateExternalPrice(feed);
  }
}

async function hydrateTradesFromMongo() {
  const pairs = settings.pairs.map(pair => `${pair.base}_${pair.counter}`);
  for (const pairKey of pairs) {
    await ensureTradesCache(pairKey, 50);
  }
  console.log('💾 Cache WebSocket hydraté pour les trades depuis MongoDB');
}

function createResilientSubscriber(channels, handler, options = {}) {
  const label = options.label || (Array.isArray(channels) ? channels.join(',') : channels);
  let retryDelay = 2000;
  let stopped = false;
  let subscriberInstance = null;

  const connect = async () => {
    if (stopped) return;
    const subscriber = await createSubscriber(channels, handler, options);
    if (!subscriber) {
      console.warn(`[RedisSub] ${label} connexion échouée, nouvelle tentative dans ${retryDelay}ms`);
      setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 60000);
      return;
    }

    retryDelay = 2000;
    subscriberInstance = subscriber;
    redisReconnectionCounters[label] = (redisReconnectionCounters[label] || 0) + 1;
    console.log(`[RedisSub] ${label} connecté (reconnexion #${redisReconnectionCounters[label]})`);

    function cleanup() {
      if (!subscriberInstance) return;
      subscriberInstance.removeListener('end', onEnd);
      subscriberInstance.removeListener('error', onError);
      subscriberInstance = null;
    }

    function onEnd() {
      if (stopped) return;
      console.warn(`[RedisSub] ${label} déconnecté, reconnexion...`);
      cleanup();
      connect();
    }

    function onError(err) {
      console.warn(`[RedisSub] ${label} erreur: ${err.message}`);
    }

    subscriber.on('end', onEnd);
    subscriber.on('error', onError);
  };

  connect();

  return {
    async stop() {
      stopped = true;
      if (subscriberInstance) {
        try {
          // Vérifier si le client est encore connecté avant de fermer
          if (subscriberInstance.isOpen && subscriberInstance.isReady) {
            await subscriberInstance.disconnect();
          }
        } catch (err) {
          // Ignorer silencieusement les erreurs de fermeture
          // Le client est probablement déjà fermé
        } finally {
          subscriberInstance = null;
        }
      }
    }
  };
}

function subscribeToCacheUpdates() {
  const pairs = settings.pairs.map(pair => `${pair.base}_${pair.counter}`);
  const tickerChannels = pairs.map(pairKey => `ticker:update:${pairKey}`);
  const orderbookChannels = pairs.map(pairKey => `orderbook:update:${pairKey}`);
  const tradeChannels = pairs.map(pairKey => `trade:update:${pairKey}`);

  redisSubscriberControllers.push(createResilientSubscriber(tickerChannels, (payload, channel) => {
    if (!payload || !payload.symbol) return;
    const pairKey = payload.symbol;
    const now = Date.now();
    const timestamp = payload.timestamp || now;
    const { ageMs, stale } = buildStaleMeta(timestamp, TICKER_STALE_THRESHOLD_MS);
    const formattedTicker = {
      symbol: pairKey,
      lastPrice: Number(payload.lastPrice || payload.askPrice || payload.bidPrice || 0).toFixed(8),
      bidPrice: Number(payload.bidPrice || 0).toFixed(8),
      askPrice: Number(payload.askPrice || 0).toFixed(8),
      timestamp,
      ageMs,
      stale,
      source: payload.source || 'cache'
    };

    marketCache.tickers.set(pairKey, formattedTicker);
    marketCache.lastUpdated.set(`ticker:${pairKey}`, now);

    // 🚀 Throttle à 1s pour les tickers (pas critique pour le trading actif)
    // broadcastToChannelThrottled(`ticker:${pairKey}`, {
    //   type: 'ticker',
    //   channel: `ticker:${pairKey}`,
    //   data: formattedTicker
    // }, 1000);
    // ⚡ TEST: Sans throttle
    broadcastToChannel(`ticker:${pairKey}`, {
      type: 'ticker',
      channel: `ticker:${pairKey}`,
      data: formattedTicker
    });
  }, { label: 'ticker-subscriber' }));

  redisSubscriberControllers.push(createResilientSubscriber(orderbookChannels, (payload, channel) => {
    if (!payload || !payload.symbol) return;
    const pairKey = payload.symbol;
    const now = Date.now();
    const timestamp = payload.timestamp || now;
    const { ageMs, stale } = buildStaleMeta(timestamp, ORDERBOOK_STALE_THRESHOLD_MS);
    const resolvedStale = Boolean(payload.stale) || stale;
    const formattedOrderbook = {
      symbol: pairKey,
      bids: (payload.bids || []).map(entry => ({
        price: parseFloat(entry.price).toFixed(8),
        amount: parseFloat(entry.amount).toFixed(8),
        total: parseFloat(entry.total || parseFloat(entry.price) * parseFloat(entry.amount || 0)).toFixed(8)
      })),
      asks: (payload.asks || []).map(entry => ({
        price: parseFloat(entry.price).toFixed(8),
        amount: parseFloat(entry.amount).toFixed(8),
        total: parseFloat(entry.total || parseFloat(entry.price) * parseFloat(entry.amount || 0)).toFixed(8)
      })),
      timestamp,
      ageMs,
      source: payload.source || 'cache',
      origin: payload.origin || null,
      stale: resolvedStale,
      staleSince: payload.staleSince || null,
      staleReason: payload.staleReason || null,
      emittedAt: payload.emittedAt || null,
      receivedAt: now
    };

    marketCache.orderbooks.set(pairKey, formattedOrderbook);
    marketCache.lastUpdated.set(pairKey, now);

    broadcastToChannel(`orderbook:${pairKey}`, {
      type: 'orderbook',
      channel: `orderbook:${pairKey}`,
      data: formattedOrderbook
    });
  }, { label: 'orderbook-subscriber' }));

  redisSubscriberControllers.push(createResilientSubscriber(tradeChannels, (payload, channel) => {
    if (!payload || !payload.symbol) return;
    const pairKey = payload.symbol;
    const normalized = normalizeTradePayload(payload);
    if (!normalized) return;

    const list = storeTrade(pairKey, normalized);

    broadcastToChannel(`trades:${pairKey}`, {
      type: 'trade',
      channel: `trades:${pairKey}`,
      data: normalized
    });
  }, { label: 'trades-subscriber' }));
}

function subscribeToPythPrices() {
  if (!externalFeeds.length) {
    console.log('ℹ️  Aucun flux PYTH configuré, abonnement Redis ignoré');
    return;
  }

  console.log(`🔔 Abonnement Redis channel: ${PYTH_PRICE_CHANNEL} pour ${externalFeeds.length} feeds`);

  redisSubscriberControllers.push(createResilientSubscriber(PYTH_PRICE_CHANNEL, (payload) => {
    wsDebugLog('[Redis→WS] 📡 Message Pyth reçu:', payload?.symbol);
    if (!payload || !payload.symbol) {
      return;
    }
    const symbol = String(payload.symbol).toUpperCase();
    
    // 🔍 DEBUG: Log EUR_USD payload pour vérifier receivedAt
    if (symbol === 'EUR_USD') {
      wsDebugLog('[DEBUG EUR_USD] payload:', JSON.stringify({
        receivedAt: payload.receivedAt,
        publishTime: payload.publishTime,
        midPrice: payload.midPrice
      }));
    }
    
    const feed = externalFeedMap.get(symbol);
    if (!feed) {
      wsDebugWarn(`⚠️  Feed ${symbol} non trouvé dans externalFeedMap`);
      return;
    }
    saveExternalPrice(feed, payload);
  }, { label: 'pyth-price' }));
}

console.log(`🚀 WebSocket Server Enhanced lancé sur ws://0.0.0.0:${WS_PORT}`);

hydrateCacheFromRedis()
  .then(() => console.log('💾 Cache WebSocket hydraté depuis Redis'))
  .catch(err => console.warn('⚠️ Impossible d\'hydrater le cache WebSocket:', err.message));

hydrateTradesFromMongo()
  .catch(err => console.warn('⚠️ Impossible d\'hydrater les trades WebSocket:', err.message));

subscribeToCacheUpdates();
subscribeToPythPrices();

// ✅ Démarrer le broadcast EOD Summary agrégé
startEodSummaryBroadcast();

function getSubscriptionStats() {
  let subscriptions = 0;
  clients.forEach((client) => {
    subscriptions += client.subscriptions.size;
  });
  return {
    clients: wss.clients.size,
    subscriptions,
  };
}

function getOrderbookFreshnessSnapshot() {
  const now = Date.now();
  const entries = [];

  marketCache.orderbooks.forEach((value, key) => {
    const age = value ? now - (value.timestamp || 0) : null;
    const staleFlag = Boolean(value?.stale) || (age !== null && age > ORDERBOOK_STALE_THRESHOLD_MS);
    entries.push({
      pair: key,
      stale: staleFlag,
      ageMs: age,
      lastTimestamp: value?.timestamp || null,
      staleSince: value?.staleSince || null,
      staleReason: value?.staleReason || null,
      source: value?.source || null,
      origin: value?.origin || null
    });
  });

  return entries;
}

const statusServerEnabled = process.env.WS_STATUS_ENABLED !== 'false';
const statusPort = parseInt(process.env.WS_STATUS_PORT || String(Number(WS_PORT) + 100), 10);

if (statusServerEnabled) {
  statusServer = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/status') {
      const stats = getSubscriptionStats();
      const freshness = getOrderbookFreshnessSnapshot();
      const staleEntries = freshness.filter(entry => entry.stale);
      const payload = {
        status: 'ok',
        ...stats,
        uptimeMs: Date.now() - serverStartedAt,
        redisReconnects: redisReconnectionCounters,
        orderbooks: {
          total: freshness.length,
          staleThresholdMs: ORDERBOOK_STALE_THRESHOLD_MS,
          staleCount: staleEntries.length,
          stalePairs: staleEntries,
        },
        timestamp: new Date().toISOString(),
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'not_found' }));
  });

  statusServer.listen(statusPort, '0.0.0.0', () => {
    console.log(`📈 Endpoint statut WebSocket sur http://0.0.0.0:${statusPort}/status`);
  });
}

// Diffuser aux clients abonnés à un canal spécifique
function broadcastToChannel(channel, data) {
  const payload = JSON.stringify(data);
  let count = 0;
  clients.forEach((clientInfo, ws) => {
    if (clientInfo.subscriptions.has(channel) && ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
      count++;
    }
  });
  wsDebugLog(
    `📡 Broadcast ${data.type} sur ${channel} → ${count} client(s) (total clients: ${clients.size})`
  );
}

// 🚀 Throttle pour broadcasts : max 1 update/sec par channel
const broadcastThrottles = new Map(); // Map<channel, { lastSent: timestamp, pending: data }>

function broadcastToChannelThrottled(channel, data, throttleMs = 1000) {
  const now = Date.now();
  const throttleInfo = broadcastThrottles.get(channel);
  
  // Log désactivé pour éviter spam
  // console.log(`[Throttle] ${channel}: throttleInfo=${!!throttleInfo}, now=${now}`);
  
  if (!throttleInfo) {
    // Première fois : envoyer immédiatement
    // console.log(`[Throttle] ${channel}: PREMIÈRE FOIS, envoi immédiat`);
    broadcastToChannel(channel, data);
    broadcastThrottles.set(channel, { 
      lastSent: now, 
      pending: null,
      timer: null 
    });
    return;
  }
  
  const timeSinceLastSend = now - throttleInfo.lastSent;
  
  // console.log(`[Throttle] ${channel}: timeSinceLastSend=${timeSinceLastSend}ms, throttleMs=${throttleMs}ms`);
  
  if (timeSinceLastSend >= throttleMs) {
    // Assez de temps écoulé : envoyer immédiatement
    // console.log(`[Throttle] ${channel}: ENVOI (temps écoulé suffisant)`);
    broadcastToChannel(channel, data);
    throttleInfo.lastSent = now;
    throttleInfo.pending = null;
    if (throttleInfo.timer) {
      clearTimeout(throttleInfo.timer);
      throttleInfo.timer = null;
    }
  } else {
    // Trop tôt : stocker pour envoi ultérieur
    // console.log(`[Throttle] ${channel}: THROTTLED, delay=${throttleMs - timeSinceLastSend}ms`);
    throttleInfo.pending = data;
    
    // Si pas de timer déjà en cours, en créer un
    if (!throttleInfo.timer) {
      const delay = throttleMs - timeSinceLastSend;
      throttleInfo.timer = setTimeout(() => {
        // console.log(`[Throttle] ${channel}: TIMER EXPIRÉ, envoi pending`);
        if (throttleInfo.pending) {
          broadcastToChannel(channel, throttleInfo.pending);
          throttleInfo.lastSent = Date.now();
          throttleInfo.pending = null;
        }
        throttleInfo.timer = null;
      }, delay);
    }
  }
}

// ✅ EOD Summary: Agrège toutes les paires EOD en un seul broadcast
// Réduit de 49 subscriptions/user à 1 seule !

function startEodSummaryBroadcast() {
  if (eodSummaryInterval) return;
  
  console.log('🔄 [EOD Summary] Démarrage du broadcast agrégé (1s)');
  
  eodSummaryInterval = setInterval(() => {
    try {
      const allPairs = [];
      
      wsDebugLog(
        '[EOD Summary] 🔁 Interval triggered, cache:',
        marketCache.tickers.size,
        'tickers,',
        marketCache.external.size,
        'external'
      );
      
      // ✅ PRIORITÉ 1: Collecter les prix externes (Pyth) EN PREMIER
      for (const [symbol, external] of marketCache.external.entries()) {
        allPairs.push({
          symbol: external.symbol,
          lastPrice: external.midPrice?.toFixed(8) || '0',
          bidPrice: external.midPrice?.toFixed(8) || '0',
          askPrice: external.midPrice?.toFixed(8) || '0',
          change24h: '0',
          changePercent24h: '0.00',
          high24h: external.midPrice?.toFixed(8) || '0',
          low24h: external.midPrice?.toFixed(8) || '0',
          volume24h: '0.0000',
          sparkline24h: [],
          timestamp: external.receivedAt || external.publishTime || Date.now(),
          source: external.source || 'pyth'
        });
      }
      
      // ✅ PRIORITÉ 2: Ajouter les tickers XRPL uniquement si pas déjà présents
      for (const [symbol, ticker] of marketCache.tickers.entries()) {
        // Ne pas écraser les données Pyth avec des tickers qui auraient des stats 24h obsolètes
        if (!allPairs.find(p => p.symbol === symbol)) {
          allPairs.push({
            symbol: ticker.symbol,
            lastPrice: ticker.lastPrice,
            bidPrice: ticker.bidPrice,
            askPrice: ticker.askPrice,
            change24h: ticker.change24h || '0',
            changePercent24h: ticker.changePercent24h || '0.00',
            high24h: ticker.high24h || ticker.lastPrice,
            low24h: ticker.low24h || ticker.lastPrice,
            volume24h: ticker.volume24h || '0.0000',
            sparkline24h: ticker.sparkline24h || [],
            timestamp: ticker.timestamp || Date.now(),
            source: ticker.source || 'cache'
          });
        }
      }
      
      // Broadcast même si vide pour débugger
      if (allPairs.length === 0) {
        wsDebugLog(
          '[EOD Summary] ⚠️ Aucune paire en cache (tickers:',
          marketCache.tickers.size,
          ', external:',
          marketCache.external.size,
          ')'
        );
      } else {
        wsDebugLog('[EOD Summary] 📤 Envoi broadcast avec', allPairs.length, 'paires');
      }
      
      // Broadcast agrégé throttlé (1s)
      // broadcastToChannelThrottled('eod-summary', {
      //   type: 'eod-summary',
      //   channel: 'eod-summary',
      //   data: {
      //     pairs: allPairs,
      //     timestamp: Date.now(),
      //     count: allPairs.length
      //   }
      // }, 1000);
      // ⚡ TEST: Sans throttle pour eod-summary
      broadcastToChannel('eod-summary', {
        type: 'eod-summary',
        channel: 'eod-summary',
        data: {
          pairs: allPairs,
          timestamp: Date.now(),
          count: allPairs.length
        }
      });
      
    } catch (error) {
      console.error('[EOD Summary] Erreur broadcast:', error.message);
    }
  }, 1000); // Broadcast toutes les secondes
}

function stopEodSummaryBroadcast() {
  if (eodSummaryInterval) {
    clearInterval(eodSummaryInterval);
    eodSummaryInterval = null;
    console.log('🛑 [EOD Summary] Broadcast arrêté');
  }
}

async function computeExternalStats24h(symbol, lastPrice) {
  if (!mongoClient.isConnected) return null;
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const h24ago = nowSec - 86400;
    const docs = await mongoClient.db.collection('mongo_pyth_candles_1h')
      .find({ symbol, time: { $gte: h24ago } })
      .toArray();
    if (!docs.length) return null;

    const high = Math.max(...docs.map((c) => c.high));
    const low = Math.min(...docs.map((c) => c.low));
    const volume = docs.reduce((sum, c) => sum + (c.volume || 0), 0);
    const openPrice = docs[0].open;
    const change = lastPrice - openPrice;
    const changePercent = openPrice > 0 ? (change / openPrice) * 100 : 0;

    return { high, low, volume, change, changePercent };
  } catch (err) {
    console.warn(`⚠️ Stats 24h Pyth (${symbol}) indisponibles:`, err.message);
    return null;
  }
}

function toCurrency(code, issuer) {
  if (code === 'XRP') return { currency: 'XRP' };
  const hex = Buffer.from(code, 'ascii').toString('hex').toUpperCase();
  const paddedHex = hex.padEnd(40, '0');
  return { currency: paddedHex, issuer };
}

// Mettre à jour le ticker d'une paire
async function updateTicker(pairStr) {
  try {
    const symbol = pairStr.toUpperCase();
    const pair = findPair(symbol);
    const feed = externalFeedMap.get(symbol);
    const isExternal = Boolean(feed) || pair?.source === 'pyth';

    if (isExternal) {
      const cachedLocal = marketCache.tickers.get(symbol);
      const lastTs = marketCache.lastUpdated.get(`ticker:${symbol}`);
      if (cachedLocal && lastTs && Date.now() - lastTs < 2000) {
        return;
      }

      const payload =
        marketCache.external.get(symbol) ||
        (feed ? await hydrateExternalPrice(feed) : null);
      if (!payload) return;

      const mid = Number(payload.midPrice || 0);
      const stats24h = await computeExternalStats24h(symbol, mid);
      const timestamp = payload.receivedAt || payload.publishTime || Date.now();
      const { ageMs, stale } = buildStaleMeta(timestamp, PYTH_STALE_THRESHOLD_MS);
      const formattedTicker = {
        symbol,
        lastPrice: mid.toFixed(8),
        bidPrice: mid.toFixed(8),
        askPrice: mid.toFixed(8),
        timestamp, // ✅ receivedAt en priorité
        ageMs,
        stale,
        source: payload.source || 'pyth',
        change24h: stats24h ? stats24h.change.toFixed(8) : '0',
        changePercent24h: stats24h ? stats24h.changePercent.toFixed(2) : '0.00',
        high24h: stats24h ? stats24h.high.toFixed(8) : mid.toFixed(8),
        low24h: stats24h ? stats24h.low.toFixed(8) : mid.toFixed(8),
        volume24h: stats24h ? stats24h.volume.toFixed(4) : '0.0000',
        tradeCount24h: 0,
        sparkline24h: []
      };

      marketCache.tickers.set(symbol, formattedTicker);
      marketCache.lastUpdated.set(`ticker:${symbol}`, Date.now());

      broadcastToChannel(`ticker:${symbol}`, {
        type: 'ticker',
        channel: `ticker:${symbol}`,
        data: formattedTicker
      });
      return;
    }

    if (!pair) return;

    // Cache intelligent : vérifier si les données sont encore fraîches (<5s)
    const cachedLocal = marketCache.tickers.get(symbol);
    const lastUpdateLocal = marketCache.lastUpdated.get(`ticker:${symbol}`);
    if (cachedLocal && lastUpdateLocal && Date.now() - lastUpdateLocal < 5000) {
      wsDebugLog(`💾 Cache local ticker ${symbol}`);
      return;
    }

    const cachedShared = await getJSON(`ticker:${symbol}`);
    if (cachedShared) {
      const now = Date.now();
      const timestamp = cachedShared.timestamp || now;
      const { ageMs, stale } = buildStaleMeta(timestamp, TICKER_STALE_THRESHOLD_MS);
      const formattedTicker = {
        symbol,
        lastPrice: Number(cachedShared.lastPrice || cachedShared.askPrice || cachedShared.bidPrice || 0).toFixed(8),
        bidPrice: Number(cachedShared.bidPrice || 0).toFixed(8),
        askPrice: Number(cachedShared.askPrice || 0).toFixed(8),
        timestamp,
        ageMs,
        stale,
        source: cachedShared.source || 'cache'
      };

      marketCache.tickers.set(symbol, formattedTicker);
      marketCache.lastUpdated.set(`ticker:${symbol}`, now);

      broadcastToChannel(`ticker:${symbol}`, {
        type: 'ticker',
        channel: `ticker:${symbol}`,
        data: formattedTicker
      });
      return;
    }

    const takerGets = toCurrency(pair.base, pair.issuer);
    const takerPays = toCurrency(pair.counter, pair.counterIssuer);

    xrplRequestCount += 2; // 2 requêtes book_offers (ticker)

    const [askBook, bidBook] = await Promise.all([
      xrplRequest({
        command: 'book_offers',
        taker_gets: takerGets,
        taker_pays: takerPays,
        limit: 1,
        ledger_index: 'validated'
      }),
      xrplRequest({
        command: 'book_offers',
        taker_gets: takerPays,
        taker_pays: takerGets,
        limit: 1,
        ledger_index: 'validated'
      })
    ]);

    const bestAsk = askBook.result.offers?.[0];
    const bestBid = bidBook.result.offers?.[0];

    const askPrice = bestAsk ? calculatePrice(bestAsk) : 0;
    const bidPrice = bestBid ? 1 / calculatePrice(bestBid) : 0;
    const lastPrice = askPrice > 0 ? askPrice : bidPrice;

    const timestamp = Date.now();
    const { ageMs, stale } = buildStaleMeta(timestamp, TICKER_STALE_THRESHOLD_MS);
    const ticker = {
      symbol,
      lastPrice: lastPrice.toFixed(8),
      bidPrice: bidPrice.toFixed(8),
      askPrice: askPrice.toFixed(8),
      timestamp,
      ageMs,
      stale,
      source: 'xrpl'
    };

    marketCache.tickers.set(symbol, ticker);
    marketCache.lastUpdated.set(`ticker:${symbol}`, Date.now());

    broadcastToChannel(`ticker:${symbol}`, {
      type: 'ticker',
      channel: `ticker:${symbol}`,
      data: ticker
    });

  } catch (error) {
    xrplErrorCount++;
    console.error(`❌ Erreur update ticker ${pairStr}:`, error.message);
    
    // Activer fallback si erreur XRPL rate-limiting
    if (error.message.includes('too much load') || error.message.includes('slowDown')) {
      fallbackMode = true;
      fallbackCount++;
      console.warn(`⚠️ Fallback MongoDB activé (ticker ${pairStr}) - Erreur: ${error.message}`);
    }
  }
}

// Mettre à jour l'orderbook
async function updateOrderbook(pairStr, limit = 20) {
  try {
    const pair = findPair(pairStr);
    if (!pair) return;

    // Cache intelligent : vérifier si les données sont encore fraîches (<5s)
    const cachedLocal = marketCache.orderbooks.get(pairStr);
    const lastUpdateLocal = marketCache.lastUpdated.get(pairStr);
    if (cachedLocal && lastUpdateLocal && Date.now() - lastUpdateLocal < 5000) {
      wsDebugLog(`💾 Cache local orderbook ${pairStr}`);
      return;
    }

    const cachedShared = await getJSON(`orderbook:${pairStr}`);
    if (cachedShared) {
      const now = Date.now();
      const timestamp = cachedShared.timestamp || now;
      const { ageMs, stale } = buildStaleMeta(timestamp, ORDERBOOK_STALE_THRESHOLD_MS);
      const resolvedStale = Boolean(cachedShared.stale) || stale;
      const formattedOrderbook = {
        symbol: pairStr,
        bids: (cachedShared.bids || []).map(entry => ({
          price: parseFloat(entry.price).toFixed(8),
          amount: parseFloat(entry.amount).toFixed(8),
          total: parseFloat(entry.total || parseFloat(entry.price) * parseFloat(entry.amount || 0)).toFixed(8)
        })),
        asks: (cachedShared.asks || []).map(entry => ({
          price: parseFloat(entry.price).toFixed(8),
          amount: parseFloat(entry.amount).toFixed(8),
          total: parseFloat(entry.total || parseFloat(entry.price) * parseFloat(entry.amount || 0)).toFixed(8)
        })),
        timestamp,
        ageMs,
        source: cachedShared.source || 'cache',
        origin: cachedShared.origin || null,
        stale: resolvedStale,
        staleSince: cachedShared.staleSince || null,
        staleReason: cachedShared.staleReason || null,
        emittedAt: cachedShared.emittedAt || null,
        receivedAt: now
      };

      marketCache.orderbooks.set(pairStr, formattedOrderbook);
      marketCache.lastUpdated.set(pairStr, now);

      broadcastToChannel(`orderbook:${pairStr}`, {
        type: 'orderbook',
        channel: `orderbook:${pairStr}`,
        data: formattedOrderbook
      });
      return;
    }

    const takerGets = toCurrency(pair.base, pair.issuer);
    const takerPays = toCurrency(pair.counter, pair.counterIssuer);

    xrplRequestCount += 2; // 2 requêtes book_offers (orderbook)

    const [askBook, bidBook] = await Promise.all([
      xrplRequest({
        command: 'book_offers',
        taker_gets: takerGets,
        taker_pays: takerPays,
        limit,
        ledger_index: 'validated'
      }),
      xrplRequest({
        command: 'book_offers',
        taker_gets: takerPays,
        taker_pays: takerGets,
        limit,
        ledger_index: 'validated'
      })
    ]);

    const asks = (askBook.result.offers || []).map(offer => ({
      price: calculatePrice(offer).toFixed(8),
      amount: parseAmount(offer.TakerGets).toFixed(8)
    }));

    const bids = (bidBook.result.offers || []).map(offer => {
      const price = 1 / calculatePrice(offer);
      const amount = parseAmount(offer.TakerPays);
      return {
        price: price.toFixed(8),
        amount: amount.toFixed(8)
      };
    });

    const nowTimestamp = Date.now();
    const orderbook = {
      symbol: pairStr,
      bids,
      asks,
      timestamp: nowTimestamp,
      source: 'xrpl',
      origin: 'websocket-enhanced',
      ageMs: 0,
      stale: false,
      staleSince: null,
      emittedAt: nowTimestamp,
      receivedAt: nowTimestamp
    };
    marketCache.orderbooks.set(pairStr, orderbook);
    marketCache.lastUpdated.set(pairStr, nowTimestamp);

    broadcastToChannel(`orderbook:${pairStr}`, {
      type: 'orderbook',
      channel: `orderbook:${pairStr}`,
      data: orderbook
    });

  } catch (error) {
    xrplErrorCount++;
    console.error(`❌ Erreur update orderbook ${pairStr}:`, error.message);
    
    // Activer fallback si erreur XRPL rate-limiting
    if (error.message.includes('too much load') || error.message.includes('slowDown')) {
      fallbackMode = true;
      fallbackCount++;
      console.warn(`⚠️ Fallback MongoDB activé (orderbook ${pairStr}) - Erreur: ${error.message}`);
      
      // Tenter de lire depuis MongoDB
      try {
        const db = await mongoClient.connect();
        const orderbookFromDB = await db.collection('orderbooks')
          .findOne({ symbol: pairStr }, { sort: { timestamp: -1 } });
        
        if (orderbookFromDB) {
          console.log(`💾 Orderbook ${pairStr} récupéré depuis MongoDB (fallback)`);
          const fallbackTimestamp = Date.now();
          const fallbackOrderbook = {
            ...orderbookFromDB,
            fallback: true,
            stale: true,
            staleReason: 'xrpl_fallback',
            staleSince: orderbookFromDB.timestamp || fallbackTimestamp,
            receivedAt: fallbackTimestamp
          };
          marketCache.orderbooks.set(pairStr, fallbackOrderbook);
          marketCache.lastUpdated.set(pairStr, fallbackTimestamp);

          broadcastToChannel(`orderbook:${pairStr}`, {
            type: 'orderbook',
            channel: `orderbook:${pairStr}`,
            data: fallbackOrderbook
          });
        }
      } catch (dbError) {
        console.error(`❌ Erreur fallback MongoDB ${pairStr}:`, dbError.message);
      }
    }
    return;
  }
}

// Connexions clients
wss.on('connection', (ws, req) => {
  const clientIp = req.socket.remoteAddress;
  console.log(`🟢 Client connecté depuis ${clientIp}`);

  ws.isAlive = true;
  clients.set(ws, {
    subscriptions: new Set(),
    ip: clientIp,
    connectedAt: Date.now()
  });

  ws.send(JSON.stringify({
    type: 'connected',
    message: 'WebSocket Enhanced XCANNES DEX',
    availableChannels: ['ticker', 'orderbook', 'trades', 'pyth', 'eod-summary'],
    totalPairs: settings.pairs.length,
    activePairs: settings.pairs.length,
    externalMarkets: externalFeeds.length,
    timestamp: Date.now()
  }));

  ws.on('message', async (message) => {
    try {
      const data = JSON.parse(message);
      const clientInfo = clients.get(ws);

      if (data.type === 'subscribe') {
        const channel = data.channel;
        const requestedPair = typeof data.pair === 'string' ? data.pair.toUpperCase() : '';

        // ✅ Exception pour "eod-summary" : pas de validation de paire
        if (channel === 'eod-summary') {
          // Utiliser le nom du canal directement (pas ":all") pour que broadcastToChannel fonctionne
          const channelKey = 'eod-summary';
          
          if (clientInfo.subscriptions.has(channelKey)) {
            console.log(`[WS] Client ${clientIp} déjà abonné à eod-summary`);
            return;
          }
          
          clientInfo.subscriptions.add(channelKey);
          console.log(`[WS] ✅ Client ${clientIp} abonné à eod-summary (49 paires agrégées)`);
          
          ws.send(JSON.stringify({
            type: 'subscribed',
            channel: 'eod-summary',
            pair: 'all',
            message: 'Abonné au flux EOD Exchange agrégé (49 paires)'
          }));
          return;
        }

        // Validation de paire pour les autres canaux
        if (!requestedPair) {
          ws.send(JSON.stringify({ type: 'error', message: 'Paramètre pair requis' }));
          return;
        }

        const resolvedPair = findPair(requestedPair);
        const feedMeta = externalFeedMap.get(requestedPair);
        const isExternalSymbol = Boolean(feedMeta) || resolvedPair?.source === 'pyth';
        const isXrplSymbol = Boolean(resolvedPair) && !isExternalSymbol;

        if (channel === 'ticker') {
          if (!isExternalSymbol && !isXrplSymbol) {
            ws.send(JSON.stringify({ type: 'error', message: `Paire ${requestedPair} inconnue` }));
            return;
          }
        } else if (channel === 'orderbook' || channel === 'trades') {
          if (!isXrplSymbol) {
            ws.send(JSON.stringify({ type: 'error', message: `Canal ${channel} indisponible pour ${requestedPair}` }));
            return;
          }
        } else if (channel === 'pyth' && !isExternalSymbol) {
          ws.send(JSON.stringify({ type: 'error', message: `Flux externe ${requestedPair} inconnu` }));
          return;
        }

        const channelKey = `${channel}:${requestedPair}`;

        // Rate-limit simple pour éviter le spam côté client,
        // mais laisser suffisamment de marge pour le DEX (chart + orderbook + PriceTicker).
        const MAX_NEW_SUBS_PER_WINDOW = 150; // nombre de souscriptions neuves autorisées
        const WINDOW_MS = 5000; // fenêtre de temps (5s)

        const now = Date.now();
        clientInfo.lastSubTimes = clientInfo.lastSubTimes || [];
        clientInfo.lastSubTimes = clientInfo.lastSubTimes.filter(
          (ts) => now - ts < WINDOW_MS
        );
        if (!clientInfo.subscriptions.has(channelKey)) {
          if (clientInfo.lastSubTimes.length >= MAX_NEW_SUBS_PER_WINDOW) {
            console.warn(
              `[WS] Rate-limit souscriptions: client ${clientIp} a atteint ${clientInfo.lastSubTimes.length} souscriptions neuves / ${WINDOW_MS}ms`
            );
            ws.send(
              JSON.stringify({
                type: 'error',
                message:
                  'Trop de souscriptions en cours, réessaie plus tard.',
              })
            );
            return;
          }
          clientInfo.lastSubTimes.push(now);
        }

        if (clientInfo.subscriptions.has(channelKey)) {
          ws.send(JSON.stringify({
            type: 'subscribed',
            channel,
            pair: requestedPair,
            message: `Déjà abonné à ${channel} pour ${requestedPair}`
          }));
          return;
        }

        clientInfo.subscriptions.add(channelKey);

        ws.send(JSON.stringify({
          type: 'subscribed',
          channel,
          pair: requestedPair,
          message: `Abonné à ${channel} pour ${requestedPair}`
        }));

        console.log(`📊 ${clientIp} abonné à ${channelKey}`);

        if (channel === 'ticker') {
          const cached = marketCache.tickers.get(requestedPair);
          const cacheTimestamp = marketCache.lastUpdated.get(`ticker:${requestedPair}`);
          if (cached && cacheTimestamp && Date.now() - cacheTimestamp < 5000) {
            ws.send(JSON.stringify({ type: 'ticker', channel: channelKey, data: cached }));
          } else {
            await updateTicker(requestedPair);
          }
        } else if (channel === 'orderbook') {
          const cached = marketCache.orderbooks.get(requestedPair);
          const cacheTimestamp = marketCache.lastUpdated.get(requestedPair);
          if (cached && cacheTimestamp && Date.now() - cacheTimestamp < 5000) {
            ws.send(JSON.stringify({ type: 'orderbook', channel: channelKey, data: cached }));
          } else {
            await updateOrderbook(requestedPair);
          }
        } else if (channel === 'trades') {
          let cached = marketCache.trades.get(requestedPair);
          if (!cached || cached.length === 0) {
            cached = await ensureTradesCache(requestedPair, 50);
          }
          if (cached && cached.length > 0) {
            ws.send(JSON.stringify({
              type: 'trades',
              channel: channelKey,
              data: {
                symbol: requestedPair,
                trades: cached
              }
            }));
          }
        } else if (channel === 'pyth') {
          const feed = externalFeedMap.get(requestedPair);
          if (!feed) {
            ws.send(JSON.stringify({ type: 'error', message: `Flux ${channel} inconnu` }));
            return;
          }

          let payload = marketCache.external.get(requestedPair);
          if (!payload) {
            payload = await hydrateExternalPrice(feed);
          }

          if (payload) {
            ws.send(JSON.stringify({
              type: 'pyth',
              channel: channelKey,
              data: payload
            }));
          } else {
            ws.send(JSON.stringify({
              type: 'error',
              channel,
              pair: requestedPair,
              message: `Prix ${feed.displayName} indisponible`
            }));
          }
        }
      } else if (data.type === 'unsubscribe') {
        const channel = data.channel;
        const pairValue = typeof data.pair === 'string' ? data.pair.toUpperCase() : '';
        const channelKey = `${channel}:${pairValue}`;
        clientInfo.subscriptions.delete(channelKey);
        ws.send(JSON.stringify({ type: 'unsubscribed', channel, pair: pairValue }));
      } else if (data.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      }

    } catch (err) {
      console.error('❌ Erreur message:', err.message);
      ws.send(JSON.stringify({ type: 'error', message: 'Format invalide' }));
    }
  });

  ws.on('close', () => {
    console.log(`👋 Client déconnecté: ${clientIp}`);
    clients.delete(ws);
  });

  ws.on('error', (error) => {
    console.error(`❌ Erreur client ${clientIp}:`, error.message);
    clients.delete(ws);
  });

  ws.on('pong', () => {
    ws.isAlive = true;
  });
});

// Souscription XRPL en temps réel
async function subscribeToXRPLStream() {
  try {
    const client = await connectXRPL();
    xrplStreamClient = client;

    const books = [];
    settings.pairs.forEach(pair => {
      books.push({
        taker_gets: toCurrency(pair.base, pair.issuer),
        taker_pays: toCurrency(pair.counter, pair.counterIssuer),
        snapshot: true,
        both: true
      });
    });

    await client.request({
      command: 'subscribe',
      books: books
    });

    console.log(`📡 Souscription XRPL temps réel activée pour ${settings.pairs.length} paires`);
    broadcastToAll({
      type: 'stream_status',
      status: 'xrpl_connected',
      timestamp: Date.now(),
    });

    let updateQueue = new Set();
    let isUpdating = false;
    let lastUpdate = 0;
    let txCount = 0;
    let lastTxWindow = Date.now();

    // Throttling adaptatif
    function getThrottleDelay() {
      const now = Date.now();
      // Reset txCount toutes les minutes
      if (now - lastTxWindow > 60000) {
        txCount = 0;
        lastTxWindow = now;
      }
      if (txCount > 50) return 30000; // 30s
      if (txCount > 20) return 15000; // 15s
      return 5000; // 5s
    }

    async function processUpdates() {
      if (isUpdating || updateQueue.size === 0) return;

      const now = Date.now();
      const throttleDelay = getThrottleDelay();
      const timeSinceLastUpdate = now - lastUpdate;
      if (timeSinceLastUpdate < throttleDelay) {
        setTimeout(processUpdates, throttleDelay - timeSinceLastUpdate);
        return;
      }

      isUpdating = true;
      lastUpdate = Date.now();

      const pairsToUpdate = Array.from(updateQueue);
      updateQueue.clear();

      for (const pairStr of pairsToUpdate) {
        try {
          // Si fallback actif, augmenter le délai
          if (fallbackMode) {
            await new Promise(resolve => setTimeout(resolve, 10000)); // 10s entre chaque update
          }
          
          await updateTicker(pairStr);
          await updateOrderbook(pairStr);
          await new Promise(resolve => setTimeout(resolve, 500));
        } catch (error) {
          if (!error.message.includes('too much load')) {
            console.error(`❌ Update ${pairStr}:`, error.message);
          }
        }
      }

      isUpdating = false;
      if (updateQueue.size > 0) {
        setTimeout(processUpdates, 500);
      }
    }

    client.on('transaction', async (tx) => {
      if (tx.engine_result !== 'tesSUCCESS') return;
      if (Object.prototype.hasOwnProperty.call(tx, 'validated') && !tx.validated) return;
      txCount++;
      settings.pairs.forEach(p => {
        updateQueue.add(formatPairKey(p.base, p.counter));
      });
      processUpdates();
    });

    client.on('disconnected', (code) => {
      console.warn(`⚠️ Stream XRPL déconnecté (${code})`);
      xrplStreamClient = null;
      broadcastToAll({
        type: 'stream_status',
        status: 'xrpl_disconnected',
        timestamp: Date.now(),
      });
    });

    client.on('error', (err) => {
      console.error('❌ Erreur client XRPL stream:', err?.message || err);
      broadcastToAll({
        type: 'stream_status',
        status: 'xrpl_error',
        message: err?.message || String(err),
        timestamp: Date.now(),
      });
    });

    client.on('connected', () => {
      console.log('✅ Stream XRPL reconnecté');
      xrplStreamClient = client;
      broadcastToAll({
        type: 'stream_status',
        status: 'xrpl_reconnected',
        timestamp: Date.now(),
      });
    });

  } catch (error) {
    console.error('❌ Erreur souscription XRPL:', error.message);
    xrplStreamClient = null;
    broadcastToAll({
      type: 'stream_status',
      status: 'xrpl_error',
      message: error.message,
      timestamp: Date.now(),
    });
  }
}

if (ENABLE_XRPL_BACKUP) {
  subscribeToXRPLStream();
}

// Heartbeat (30s)
setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.readyState !== WebSocket.OPEN) {
      return;
    }

    if (ws.isAlive === false) {
      console.warn('⚠️ WebSocket client non réactif, fermeture forcée');
      return ws.terminate();
    }

    ws.isAlive = false;
    ws.send(JSON.stringify({
      type: 'heartbeat',
      clients: wss.clients.size,
      timestamp: Date.now()
    }));
    try {
      ws.ping();
    } catch (err) {
      console.warn(`⚠️ Échec ping client: ${err.message}`);
    }
  });
}, 30000);

// Stats (1 min)
setInterval(() => {
  const { clients: clientCount, subscriptions } = getSubscriptionStats();
  console.log(JSON.stringify({
    type: 'WS_STATS',
    timestamp: new Date().toISOString(),
    clients: clientCount,
    subscriptions,
    fallbackMode,
    xrplRequestCount,
    xrplErrorCount,
    redisReconnects: redisReconnectionCounters,
  }));
  
  // Monitoring XRPL
  const now = Date.now();
  const elapsedMinutes = (now - lastMonitoringReset) / 60000;
  if (elapsedMinutes >= 1) {
    const reqPerMin = Math.round(xrplRequestCount / elapsedMinutes);
    console.log(`📊 Monitoring XRPL: ${reqPerMin} req/min, ${xrplErrorCount} erreurs, ${fallbackCount} fallbacks`);
    
    // Alerte si fallback trop fréquent
    if (fallbackCount > 10) {
      console.warn(`🚨 ALERTE: Fallback MongoDB activé ${fallbackCount} fois en 1 minute - Problème XRPL critique`);
    }
    
    xrplRequestCount = 0;
    xrplErrorCount = 0;
    lastMonitoringReset = now;
  }
  
  // Reset fallback mode toutes les minutes si aucune nouvelle erreur
  if (fallbackMode && now - lastFallbackReset > 60000) {
    if (fallbackCount === 0) {
      fallbackMode = false;
      console.log(`✅ Fallback MongoDB désactivé (retour normal XRPL)`);
    }
    fallbackCount = 0;
    lastFallbackReset = now;
  }
}, 60000);

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Arrêt WebSocket Enhanced...');
  
  // Arrêter les subscribers Redis proprement
  const stopPromises = redisSubscriberControllers.map(controller => {
    return controller.stop().catch(err => {
      if (!err?.message?.toLowerCase().includes('closed')) {
        console.warn(`⚠️ Erreur arrêt subscriber Redis: ${err?.message || err}`);
      }
    });
  });
  
  await Promise.all(stopPromises);
  console.log('✅ Redis subscribers arrêtés');
  
  if (statusServer) {
    try {
      statusServer.close();
    } catch (err) {
      console.warn(`⚠️ Erreur arrêt serveur statut: ${err.message}`);
    }
  }
  if (xrplStreamClient && xrplStreamClient.isConnected()) {
    await xrplStreamClient.disconnect().catch((err) => {
      console.warn(`⚠️ Erreur déconnexion XRPL stream: ${err.message}`);
    });
  }
  wss.clients.forEach((ws) => ws.close(1000, 'Shutdown'));
  wss.close(() => {
    console.log('✅ WebSocket Enhanced arrêté');
    process.exit(0);
  });
});
