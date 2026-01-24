require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const url = require('url');
const { connectXRPL, xrplRequest } = require('./xrplClient');
const { parseAmount, calculatePrice } = require('../utils/xrplHelpers');
const { toCurrency } = require('../utils/currency');
const { CandlestickGenerator } = require('../utils/candlestickGenerator'); // ⚠️ LEGACY - Utilisé comme fallback uniquement
const { TechnicalIndicators } = require('../utils/technicalIndicators');
const { tradeTracker } = require('../utils/tradeTracker');
const { mongoClient } = require('../utils/mongoClient');
const { getJSON } = require('../utils/cacheClient');
const { createOriginPolicy, isOriginAllowed: isOriginAllowedByPolicy } = require('../utils/originPolicy');
const settings = require('../config/settings.json');
const {
  formatPairKey,
  resolveSymbol,
  externalFeedMap,
  externalFeeds
} = require('./marketDataHelpers');

// Connexion MongoDB (optionnelle - n'affecte pas le reste si échec)
mongoClient.connect().catch(err => console.warn('⚠️  MongoDB non disponible:', err.message));

const resolvedPort = parseInt(process.env.MARKET_API_PORT || process.env.MARKET_DATA_PORT || '3003', 10);
const PORT = Number.isFinite(resolvedPort) ? resolvedPort : 3003;
const RAW_ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*';

// Instance du générateur de candles (FALLBACK uniquement - paires sans volume)
// ✅ Système principal: MongoDB mongo_xrpl_candles_* (lecture directe, 28-35ms)
const candleGenerator = new CandlestickGenerator();

// Initialiser le trade tracker
tradeTracker.connect().catch(err => console.error('❌ Erreur TradeTracker:', err));
tradeTracker.startCleanupTask();

// Cache en mémoire
const cache = {
  tickers: new Map(),
  orderbooks: new Map(),
  trades: new Map(),
  candles: new Map(),
  external: new Map(),
  sparkline: new Map()
};

const SPARKLINE_POINTS = Math.max(4, parseInt(process.env.SPARKLINE_POINTS || '24', 10));
const SPARKLINE_CACHE_MS = Math.max(5000, parseInt(process.env.SPARKLINE_CACHE_MS || '60000', 10));

// Timeframes supportés
const TIMEFRAMES = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400
};

const ORDERBOOK_UPDATE_INTERVAL_MS = parseInt(process.env.ORDERBOOK_UPDATE_INTERVAL_MS || '30000', 10);
const ORDERBOOK_STALE_THRESHOLD_MS = parseInt(
  process.env.ORDERBOOK_STALE_THRESHOLD_MS || String(ORDERBOOK_UPDATE_INTERVAL_MS * 2),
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
const FX_CURRENCIES_CACHE_TTL_MS = parseInt(
  process.env.FX_CURRENCIES_CACHE_TTL_MS || String(60 * 60 * 1000),
  10
);
const fxCurrenciesCache = {
  data: null,
  timestamp: 0
};

const MARKET_ORIGIN_POLICY = createOriginPolicy({
  envValue: RAW_ALLOWED_ORIGINS,
  allowAllByDefault: true,
});

function isOriginAllowed(origin) {
  return isOriginAllowedByPolicy(origin, MARKET_ORIGIN_POLICY, { allowMissingOrigin: true });
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;

  if (isOriginAllowed(origin)) {
    if (MARKET_ORIGIN_POLICY.allowAll) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
    res.setHeader('Vary', 'Origin');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');
}

function normalizeExternalPrice(feed, payload) {
  if (!payload) return null;
  const midPrice = Number(
    payload.midPrice ?? payload.price ?? payload.value ?? payload.mid ?? payload.lastPrice ?? 0
  );
  return {
    symbol: feed.symbol,
    displayName: feed.displayName,
    category: 'pyth',
    base: feed.base,
    quote: feed.quote,
    midPrice,
    conf: payload.conf != null ? Number(payload.conf) : null,
    expo: payload.expo ?? null,
    publishTime: payload.publishTime || payload.timestamp || Date.now(),
    receivedAt: payload.receivedAt || payload.updatedAt || Date.now(),
    source: payload.source || 'pyth'
  };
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

async function getLatestExternalPriceFromMongo(symbol) {
  try {
    if (!mongoClient.isConnected) {
      const db = await mongoClient.connect();
      if (!db) return null;
    }
    if (!mongoClient.db) return null;

    const doc = await mongoClient.db
      .collection('mongo_pyth_prices')
      .find({ symbol })
      .sort({ publishTime: -1, receivedAt: -1 })
      .limit(1)
      .next();

    if (!doc) return null;

    return {
      symbol: doc.symbol || symbol,
      midPrice: doc.midPrice ?? doc.price ?? doc.value ?? doc.mid ?? doc.lastPrice,
      conf: doc.conf ?? null,
      expo: doc.expo ?? null,
      publishTime: normalizeTimestampMs(doc.publishTime) || Date.now(),
      receivedAt: normalizeTimestampMs(doc.receivedAt) || normalizeTimestampMs(doc.publishTime) || Date.now(),
      source: doc.source || 'pyth-mongo'
    };
  } catch (err) {
    console.warn(`⚠️ Pyth Mongo fallback échoué (${symbol}):`, err.message);
    return null;
  }
}

async function getExternalPrice(feed) {
  const cacheKey = `pyth:${feed.symbol}`;
  const cached = cache.external.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 1500) { // 1.5s au lieu de 4s
    return cached.data;
  }

  const shared = await getJSON(`pyth:price:${feed.symbol}`);
  if (!shared) {
    const fallback = await getLatestExternalPriceFromMongo(feed.symbol);
    if (!fallback) {
      throw { status: 503, message: `${feed.displayName} indisponible` };
    }
    const normalizedFallback = normalizeExternalPrice(feed, fallback);
    if (!normalizedFallback) {
      throw { status: 503, message: `${feed.displayName} données invalides` };
    }
    cache.external.set(cacheKey, { data: normalizedFallback, timestamp: Date.now() });
    return normalizedFallback;
  }

  const normalized = normalizeExternalPrice(feed, shared);
  if (!normalized) {
    throw { status: 503, message: `${feed.displayName} données invalides` };
  }

  cache.external.set(cacheKey, { data: normalized, timestamp: Date.now() });
  return normalized;
}

async function listExternalPrices() {
  const feedsOfCategory = externalFeeds;
  const results = [];
  for (const feed of feedsOfCategory) {
    try {
      const price = await getExternalPrice(feed);
      results.push(price);
    } catch (error) {
      results.push({
        symbol: feed.symbol,
        displayName: feed.displayName,
        category: feed.category,
    segment: null,
        error: error.message || 'UNAVAILABLE',
        source: 'pyth'
      });
    }
  }
  return results;
}

async function getSparklineMetrics(symbol, type) {
  const cacheKey = `${type}:${symbol}`;
  const cached = cache.sparkline.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < SPARKLINE_CACHE_MS) {
    return cached.data;
  }

  if (!mongoClient.isConnected) {
    return { sparkline: [], openPrice: null, volume: 0 };
  }

  const collection = type === 'external' ? 'mongo_pyth_candles_1m' : 'mongo_xrpl_candles_1h';
  const docs = await mongoClient.db
    .collection(collection)
    .find({ symbol })
    .sort({ time: -1 })
    .limit(SPARKLINE_POINTS)
    .toArray();

  if (!docs.length) {
    return { sparkline: [], openPrice: null, volume: 0 };
  }

  const ordered = docs.reverse();
  const sparkline = ordered.map((doc) => Number(doc.close));
  const openPrice = Number(ordered[0].open ?? ordered[0].close ?? 0) || null;
  const volume = ordered.reduce((sum, doc) => sum + Number(doc.volume || 0), 0);
  const payload = { sparkline, openPrice, volume };
  cache.sparkline.set(cacheKey, { data: payload, timestamp: Date.now() });
  return payload;
}

async function computeXrplStats24h(symbol, lastPrice) {
  // Si Mongo est dispo, on privilégie les bougies 1m sur 24h
  if (mongoClient.isConnected) {
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      const h24ago = nowSec - 86400;
      const candles24h = await mongoClient.getCandles(
        symbol,
        '1m',
        2000,
        h24ago,
        nowSec
      );

      if (Array.isArray(candles24h) && candles24h.length > 0) {
        const high = Math.max(...candles24h.map(c => c.high));
        const low = Math.min(...candles24h.map(c => c.low));
        const volume = candles24h.reduce((sum, c) => sum + (c.volume || 0), 0);
        const firstPrice = candles24h[0].open;
        const change = lastPrice - firstPrice;
        const changePercent = firstPrice > 0 ? (change / firstPrice) * 100 : 0;

        return {
          high,
          low,
          volume,
          change,
          changePercent,
          tradeCount: candles24h.length
        };
      }
    } catch (err) {
      console.warn(`⚠️ Stats 24h XRPL (1m) indisponibles pour ${symbol}:`, err.message);
    }
  }

  // Fallback: utiliser le tracker en mémoire
  return tradeTracker.getStats24h(symbol, lastPrice);
}

async function fetchExternalCandles(symbol, interval, limit, startTime, endTime) {
  if (!mongoClient.isConnected) {
    const db = await mongoClient.connect();
    if (!db) {
      throw { status: 503, message: 'MongoDB requis pour les marchés externes' };
    }
  }
  const collectionName = `mongo_pyth_candles_${interval}`;
  const query = { symbol };
  const normalizeTime = (value) => {
    if (!value && value !== 0) return null;
    return value > 1e12 ? Math.floor(value / 1000) : value;
  };
  const start = normalizeTime(startTime);
  const end = normalizeTime(endTime);
  if (startTime || endTime) {
    query.time = {};
    if (start) query.time.$gte = start;
    if (end) query.time.$lte = end;
  }

  const cursor = mongoClient.db
    .collection(collectionName)
    .find(query)
    .sort({ time: -1 })
    .limit(limit);

  const records = await cursor.toArray();
  return records.reverse().map((c) => ({
    time: c.time,
    open: parseFloat(c.open),
    high: parseFloat(c.high),
    low: parseFloat(c.low),
    close: parseFloat(c.close),
    volume: parseFloat(c.volume || 0)
  }));
}

/**
 * 🔁 Série EOD Fawaz pour une paire fiat générique BASE/QUOTE
 * Source: collection mongo_fawaz_prices_eod
 */
async function getFawazEodSeries(base, quote, days = 365) {
  const safeDays = Math.max(1, Math.min(parseInt(days, 10) || 1, 3650));

  if (!mongoClient.isConnected) {
    const db = await mongoClient.connect();
    if (!db) {
      throw { status: 503, message: 'MongoDB requis pour les données EOD Fawaz' };
    }
  }

  const BASE = String(base || '').toUpperCase();
  const QUOTE = String(quote || '').toUpperCase();

  if (!BASE || !QUOTE) {
    throw { status: 400, message: 'Paramètres base et quote requis' };
  }

  if (BASE === QUOTE) {
    const nowSec = Math.floor(Date.now() / 1000);
    return [{
      time: nowSec,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
      volume: 0
    }];
  }

  const coll = mongoClient.db.collection('mongo_fawaz_prices_eod');
  const now = new Date();
  const fromDate = new Date(now.getTime() - safeDays * 24 * 3600 * 1000);
  const fromDateStr = fromDate.toISOString().slice(0, 10); // YYYY-MM-DD

  async function fetchSymbol(symbol) {
    // Filtrer sur le champ logique `date` (YYYY-MM-DD), plus robuste que `timestamp`
    // pour éviter les effets de bord liés au fuseau horaire ou à des anciens docs
    // dont `timestamp` ne serait pas un Date strict.
    return coll
      .find({
        symbol,
        date: { $gte: fromDateStr }
      })
      .sort({ date: 1 })
      .toArray();
  }

  if (BASE === 'USD') {
    const docs = await fetchSymbol(`USD/${QUOTE}`);
    let prevClose = null;
    return docs.map((d) => {
      const t = d.timestamp instanceof Date ? d.timestamp : new Date(d.timestamp);
      const time = Math.floor(t.getTime() / 1000);
      const close = Number(d.price) || 0;
      const open = prevClose != null ? prevClose : close;
      const high = Math.max(open, close);
      const low = Math.min(open, close);
      prevClose = close;
      return {
        time,
        open,
        high,
        low,
        close,
        volume: 0
      };
    });
  }

  if (QUOTE === 'USD') {
    const docs = await fetchSymbol(`USD/${BASE}`);
    let prevClose = null;
    return docs.map((d) => {
      const t = d.timestamp instanceof Date ? d.timestamp : new Date(d.timestamp);
      const time = Math.floor(t.getTime() / 1000);
      const p = Number(d.price) || 0;
      const close = p > 0 ? 1 / p : 0;
      const open = prevClose != null ? prevClose : close;
      const high = Math.max(open, close);
      const low = Math.min(open, close);
      prevClose = close;
      return {
        time,
        open,
        high,
        low,
        close,
        volume: 0
      };
    });
  }

  // Cross: BASE/QUOTE = (USD/QUOTE) / (USD/BASE)
  const [baseDocs, quoteDocs] = await Promise.all([
    fetchSymbol(`USD/${BASE}`),
    fetchSymbol(`USD/${QUOTE}`)
  ]);

  const baseByDate = new Map(baseDocs.map(d => [d.date, d]));
  const quoteByDate = new Map(quoteDocs.map(d => [d.date, d]));

  const dates = Array.from(
    new Set([...baseByDate.keys()].filter(d => quoteByDate.has(d)))
  ).sort();

  let prevClose = null;
  return dates.map((dateStr) => {
    const b = baseByDate.get(dateStr);
    const q = quoteByDate.get(dateStr);
    const pb = Number(b.price) || 0;
    const pq = Number(q.price) || 0;
    const close = (pb > 0 && pq > 0) ? (pq / pb) : 0;

    const t = b.timestamp instanceof Date ? b.timestamp : new Date(b.timestamp);
    const time = Math.floor(t.getTime() / 1000);
    const open = prevClose != null ? prevClose : close;
    const high = Math.max(open, close);
    const low = Math.min(open, close);
    prevClose = close;

    return {
      time,
      open,
      high,
      low,
      close,
      volume: 0
    };
  });
}

/**
 * 📃 Liste des devises disponibles (EOD Fawaz)
 * Retourne un tableau [{ code, name, symbol }]
 */
async function listFawazCurrencies() {
  const now = Date.now();
  if (
    fxCurrenciesCache.data &&
    now - fxCurrenciesCache.timestamp < FX_CURRENCIES_CACHE_TTL_MS
  ) {
    return fxCurrenciesCache.data;
  }

  if (!mongoClient.isConnected) {
    const db = await mongoClient.connect();
    if (!db) {
      throw { status: 503, message: 'MongoDB requis pour les données EOD Fawaz' };
    }
  }

  const coll = mongoClient.db.collection('mongo_fawaz_prices_eod');
  const quotes = await coll.distinct('quote');

  const results = [];
  for (const code of quotes) {
    const doc = await coll.findOne({ quote: code }, { sort: { timestamp: -1 } });
    if (!doc) continue;
    const name =
      typeof doc.name === 'string'
        ? doc.name.split('/')[1]?.trim() || doc.name
        : code;
    results.push({
      code,
      name,
      symbol: doc.symbol
    });
  }

  // Trier alphabétiquement par code
  results.sort((a, b) => a.code.localeCompare(b.code));
  fxCurrenciesCache.data = results;
  fxCurrenciesCache.timestamp = Date.now();
  return results;
}

// Routes
const routes = {
  // GET /health - Health check
  '/health': async () => {
    const client = await connectXRPL();
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        xrpl: client.isConnected() ? 'connected' : 'disconnected',
        tradeTracker: 'running',
        cache: {
          tickers: cache.tickers.size,
          orderbooks: cache.orderbooks.size,
          trades: cache.trades.size,
          candles: cache.candles.size
        },
        pairs: {
          trading: settings.pairs.length,
          pyth: externalFeeds.length
        }
      }
    };
  },

  // GET /api/v1/markets - Liste toutes les paires actives
  '/api/v1/markets': async () => {
    // Retourner les 3 paires actives de trading
    const markets = settings.pairs.map(pair => ({
      symbol: formatPairKey(pair.base, pair.counter),
      base: pair.base,
      quote: pair.counter,
      baseIssuer: pair.issuer || null,
      quoteIssuer: pair.counterIssuer || null,
      active: true,
      marketMaking: settings.pairs.some(p => p.base === pair.base && p.counter === pair.counter) // True si market maker actif
    }));
    return { success: true, data: markets };
  },

  // GET /api/v1/markets/all - Toutes les paires (inclut paires Pyth)
  '/api/v1/markets/all': async () => {
    // Paires avec market making (XRPL)
    const tradingPairs = settings.pairs.map(pair => ({
      symbol: formatPairKey(pair.base, pair.counter),
      base: pair.base,
      quote: pair.counter,
      baseIssuer: pair.issuer || pair.baseIssuer || null,
      quoteIssuer: pair.counterIssuer || null,
      active: true,
      marketMaking: true,
      type: 'trading',
      source: 'xrpl',
      description: pair.description || `${pair.base}/${pair.counter}`,
      icon: pair.icon || '💱',
      recommended: pair.recommended || false
    }));

    // Paires Pyth (externes)
    const pythPairs = externalFeeds.map((feed) => {
      const envVar = feed.envVar;
      const hasId = process.env[envVar] && process.env[envVar].length > 0;
      return {
        symbol: feed.symbol,
        base: feed.base,
        quote: feed.quote,
        displayName: feed.displayName,
        baseIssuer: null,
        quoteIssuer: null,
        active: hasId,
        marketMaking: false,
        type: 'pyth',
        category: 'pyth',
        segment: null,
        source: 'pyth',
        description: feed.displayName,
        icon: '🌐',
        recommended: hasId
      };
    });

    return {
      success: true,
      data: {
        trading: tradingPairs,
        pyth: pythPairs,
        quickAccess: settings.quickAccess || [],
        total: tradingPairs.length + pythPairs.length
      }
    };
  },

  // GET /api/v1/fx/currencies - Liste des devises Fawaz disponibles
  '/api/v1/fx/currencies': async () => {
    const currencies = await listFawazCurrencies();
    return {
      success: true,
      data: currencies
    };
  },

  // GET /api/v1/fx/eod - Bougies EOD Fawaz pour une paire fiat générique
  '/api/v1/fx/eod': async (params) => {
    const base = String(params.base || params.from || 'USD').toUpperCase();
    const quote = String(params.quote || params.to || 'EUR').toUpperCase();
    const days = Math.min(Math.max(parseInt(params.days || '365', 10), 1), 3650);

    const candles = await getFawazEodSeries(base, quote, days);

    return {
      success: true,
      data: {
        base,
        quote,
        symbol: `${base}/${quote}`,
        days,
        candles
      }
    };
  },

  // GET /api/v1/ticker/:pair - Prix + stats 24h
  '/api/v1/ticker': async (params) => {
    const pairStr = params.pair || params.symbol;
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const resolution = resolveSymbol(pairStr);
    if (!resolution) throw { status: 404, message: 'Paire non trouvée' };

    if (resolution.type === 'external') {
      const cacheKey = resolution.symbol;
      const cachedLocal = cache.tickers.get(cacheKey);
      if (cachedLocal && Date.now() - cachedLocal.timestamp < 3000) {
        return { success: true, data: cachedLocal.data };
      }

      const price = await getExternalPrice(resolution.feed);
      const mid = Number(price.midPrice || 0);
      const metrics = await getSparklineMetrics(cacheKey, 'external');
      const changeValue =
        metrics.openPrice != null ? mid - metrics.openPrice : 0;
      const changePercent =
        metrics.openPrice != null && metrics.openPrice !== 0
          ? (changeValue / metrics.openPrice) * 100
          : 0;
      const high =
        metrics.sparkline.length > 0
          ? Math.max(...metrics.sparkline, mid)
          : mid;
      const low =
        metrics.sparkline.length > 0
          ? Math.min(...metrics.sparkline, mid)
          : mid;

      const timestamp = price.publishTime || Date.now();
      const { ageMs, stale } = buildStaleMeta(price.receivedAt || timestamp, PYTH_STALE_THRESHOLD_MS);
      const ticker = {
        symbol: cacheKey,
        lastPrice: mid.toFixed(8),
        bidPrice: mid.toFixed(8),
        askPrice: mid.toFixed(8),
        spread: '0.00000000',
        spreadPercent: '0.00',
        high24h: high.toFixed(8),
        low24h: low.toFixed(8),
        volume24h: metrics.volume.toFixed(4),
        change24h: changeValue.toFixed(8),
        changePercent24h: changePercent.toFixed(2),
        tradeCount24h: 0,
        timestamp,
        ageMs,
        stale,
        source: price.source || 'pyth',
        sparkline24h: metrics.sparkline
      };

      cache.tickers.set(cacheKey, { data: ticker, timestamp: Date.now() });
      return { success: true, data: ticker };
    }

    const pair = resolution.pair;
    const cacheKey = resolution.symbol;

    const cachedShared = await getJSON(`ticker:${cacheKey}`);
    if (cachedShared) {
      const askPrice = Number(cachedShared.askPrice || 0);
      const bidPrice = Number(cachedShared.bidPrice || 0);
      const lastPrice = Number(cachedShared.lastPrice || askPrice || bidPrice || 0);
      const spread = askPrice && bidPrice ? askPrice - bidPrice : 0;

      const stats24h = await computeXrplStats24h(cacheKey, lastPrice);
      
      const timestamp = cachedShared.timestamp || Date.now();
      const { ageMs, stale } = buildStaleMeta(timestamp, TICKER_STALE_THRESHOLD_MS);
      const tickerFromCache = {
        symbol: cacheKey,
        lastPrice: lastPrice.toFixed(8),
        bidPrice: bidPrice.toFixed(8),
        askPrice: askPrice.toFixed(8),
        spread: spread.toFixed(8),
        spreadPercent: lastPrice > 0 ? ((spread / lastPrice) * 100).toFixed(2) : '0',
        high24h: stats24h.high.toFixed(8),
        low24h: stats24h.low.toFixed(8),
        volume24h: stats24h.volume.toFixed(4),
        change24h: stats24h.change.toFixed(8),
        changePercent24h: stats24h.changePercent.toFixed(2),
        tradeCount24h: stats24h.tradeCount,
        timestamp,
        ageMs,
        stale,
        source: cachedShared.source || 'cache',
        sparkline24h: cachedShared.sparkline24h || []
      };

      cache.tickers.set(cacheKey, { data: tickerFromCache, timestamp: Date.now() });
      return { success: true, data: tickerFromCache };
    }

    const cachedLocal = cache.tickers.get(cacheKey);
    if (cachedLocal && Date.now() - cachedLocal.timestamp < 5000) {
      return { success: true, data: cachedLocal.data };
    }

    const takerGets = toCurrency(pair.base, pair.issuer);
    const takerPays = toCurrency(pair.counter, pair.counterIssuer);

    const askBook = await xrplRequest({
      command: 'book_offers',
      taker_gets: takerGets,
      taker_pays: takerPays,
      limit: 1,
      ledger_index: 'validated'
    });

    const bidBook = await xrplRequest({
      command: 'book_offers',
      taker_gets: takerPays,
      taker_pays: takerGets,
      limit: 1,
      ledger_index: 'validated'
    });

    const bestAsk = askBook.result.offers?.[0];
    const bestBid = bidBook.result.offers?.[0];

    const askPrice = bestAsk ? calculatePrice(bestAsk) : 0;
    const bidPrice = bestBid ? 1 / calculatePrice(bestBid) : 0;
    const lastPrice = askPrice > 0 ? askPrice : bidPrice;
    const spread = askPrice - bidPrice;
    const stats24h = await computeXrplStats24h(cacheKey, lastPrice);
    
    const sparklineMetrics = await getSparklineMetrics(cacheKey, 'xrpl');

    const timestamp = Date.now();
    const { ageMs, stale } = buildStaleMeta(timestamp, TICKER_STALE_THRESHOLD_MS);
    const ticker = {
      symbol: cacheKey,
      lastPrice: lastPrice.toFixed(8),
      bidPrice: bidPrice.toFixed(8),
      askPrice: askPrice.toFixed(8),
      spread: spread.toFixed(8),
      spreadPercent: lastPrice > 0 ? ((spread / lastPrice) * 100).toFixed(2) : '0',
      high24h: stats24h.high.toFixed(8),
      low24h: stats24h.low.toFixed(8),
      volume24h: stats24h.volume.toFixed(4),
      change24h: stats24h.change.toFixed(8),
      changePercent24h: stats24h.changePercent.toFixed(2),
      tradeCount24h: stats24h.tradeCount,
      timestamp,
      ageMs,
      stale,
      source: 'xrpl',
      sparkline24h: sparklineMetrics.sparkline
    };

    cache.tickers.set(cacheKey, { data: ticker, timestamp: Date.now() });
    return { success: true, data: ticker };
  },

  // GET /api/v1/orderbook/:pair - Orderbook complet
  '/api/v1/orderbook': async (params) => {
    const pairStr = params.pair || params.symbol;
    const limit = parseInt(params.limit || 20);
    
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const resolution = resolveSymbol(pairStr);
    if (!resolution) throw { status: 404, message: 'Paire non trouvée' };
    if (resolution.type === 'external') {
      throw { status: 501, message: 'Orderbook non disponible pour ce marché externe' };
    }

    const pair = resolution.pair;
    const cacheKey = resolution.symbol;

    const cachedOrderbook = await getJSON(`orderbook:${cacheKey}`);
    if (cachedOrderbook) {
      const timestamp = cachedOrderbook.timestamp || Date.now();
      const { ageMs, stale } = buildStaleMeta(timestamp, ORDERBOOK_STALE_THRESHOLD_MS);
      const resolvedStale = Boolean(cachedOrderbook.stale) || stale;
      return {
        success: true,
        data: {
          symbol: cacheKey,
          bids: (cachedOrderbook.bids || []).map(entry => ({
            price: parseFloat(entry.price).toFixed(8),
            amount: parseFloat(entry.amount).toFixed(8),
            total: parseFloat(entry.total || parseFloat(entry.price) * parseFloat(entry.amount || 0)).toFixed(8)
          })),
          asks: (cachedOrderbook.asks || []).map(entry => ({
            price: parseFloat(entry.price).toFixed(8),
            amount: parseFloat(entry.amount).toFixed(8),
            total: parseFloat(entry.total || parseFloat(entry.price) * parseFloat(entry.amount || 0)).toFixed(8)
          })),
          timestamp,
          ageMs,
          stale: resolvedStale,
          staleSince: cachedOrderbook.staleSince || null,
          staleReason: cachedOrderbook.staleReason || null,
          source: cachedOrderbook.source || 'cache'
        }
      };
    }

    const takerGets = toCurrency(pair.base, pair.issuer);
    const takerPays = toCurrency(pair.counter, pair.counterIssuer);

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
      amount: parseAmount(offer.TakerGets).toFixed(8),
      total: parseAmount(offer.TakerPays).toFixed(8)
    }));

    const bids = (bidBook.result.offers || []).map(offer => {
      const price = 1 / calculatePrice(offer);
      const amount = parseAmount(offer.TakerPays);
      return {
        price: price.toFixed(8),
        amount: amount.toFixed(8),
        total: (price * amount).toFixed(8)
      };
    });

    const timestamp = Date.now();
    return {
      success: true,
      data: {
        symbol: cacheKey,
        bids,
        asks,
        timestamp,
        ageMs: 0,
        stale: false,
        source: 'xrpl'
      }
    };
  },

  // GET /api/v1/trades/:pair - Trades récents
  '/api/v1/trades': async (params) => {
    const pairStr = params.pair || params.symbol;
    const limit = Math.min(parseInt(params.limit || 50), 500);
    
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const resolution = resolveSymbol(pairStr);
    if (!resolution) throw { status: 404, message: 'Paire non trouvée' };
    if (resolution.type === 'external') {
      throw { status: 501, message: 'Trades indisponibles pour ce marché externe' };
    }

    const cacheKey = resolution.symbol;

    // Récupérer les trades depuis TradeTracker
    let trades = tradeTracker.getTrades(cacheKey, limit);

    // Si aucun trade en mémoire, récupérer l'historique depuis MongoDB
    if (trades.length === 0) {
      try {
        const mongoTrades = await mongoClient.getTrades(cacheKey, limit);
        trades = mongoTrades.map(t => ({
          id: t.txHash,
          txHash: t.txHash,
          timestamp: t.timestamp instanceof Date ? t.timestamp.getTime() : new Date(t.timestamp).getTime(),
          price: parseFloat(t.price).toFixed(8),
          amount: parseFloat(t.amount || t.tradedGets || 0).toFixed(8),
          side: t.side || (t.tradeType === 'sell' ? 'sell' : 'buy')
        }));
      } catch (error) {
        console.error('Erreur récupération trades MongoDB:', error.message);
      }
    }

    return {
      success: true,
      data: {
        symbol: cacheKey,
        trades: trades.map(trade => ({
          id: trade.txHash,
          timestamp: trade.timestamp,
          price: typeof trade.price === 'number' ? trade.price.toFixed(8) : trade.price,
          amount: typeof trade.amount === 'number' ? trade.amount.toFixed(4) : trade.amount,
          side: trade.side,
          txHash: trade.txHash
        })),
        timestamp: Date.now()
      }
    };
  },

  // GET /api/v1/klines/:pair - OHLCV candlesticks
  '/api/v1/klines': async (params) => {
    const pairStr = params.pair || params.symbol;
    const interval = params.interval || '1h';
    const rawLimit = params.limit != null ? parseInt(params.limit, 10) : 100;
    const limit = Number.isFinite(rawLimit) ? rawLimit : 100;
    
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };
    if (!TIMEFRAMES[interval]) throw { status: 400, message: 'Interval invalide' };

    const resolution = resolveSymbol(pairStr);
    if (!resolution) throw { status: 404, message: 'Paire non trouvée' };

    if (resolution.type === 'external') {
      const candles = await fetchExternalCandles(resolution.symbol, interval, limit);
      const result = {
        symbol: resolution.symbol,
        interval,
        candles
      };
      cache.candles.set(`${resolution.symbol}_${interval}_${limit}`, { data: result, timestamp: Date.now() });
      return { success: true, data: result };
    }

    const pair = resolution.pair;
    const cacheKey = `${resolution.symbol}_${interval}_${limit}`;
    const cached = cache.candles.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 60000) {
      return { success: true, data: cached.data };
    }

    // ✨ Lecture préférentielle depuis MongoDB (performance x10) si disponible
    try {
      if (!mongoClient.isConnected) {
        await mongoClient.connect();
      }

      if (mongoClient.isConnected && mongoClient.db) {
        const symbol = `${pair.base}_${pair.counter}`;
        let cursor = mongoClient.db
          .collection(`mongo_xrpl_candles_${interval}`)
          .find({ symbol })
          .sort({ time: -1 });

        // Si limit > 0, on l'applique; si limit <= 0, on renvoie toutes les bougies disponibles
        if (limit > 0) {
          cursor = cursor.limit(limit);
        }

        const mongoCandlesRaw = await cursor.toArray();

        if (mongoCandlesRaw.length > 0) {
          const mongoCandles = mongoCandlesRaw
            .reverse()
            .map(c => ({
              time: c.time,
              open: parseFloat(c.open),
              high: parseFloat(c.high),
              low: parseFloat(c.low),
              close: parseFloat(c.close),
              volume: parseFloat(c.volume || 0)
            }));

          const result = {
            symbol: formatPairKey(pair.base, pair.counter),
            interval,
            candles: mongoCandles
          };

          cache.candles.set(cacheKey, { data: result, timestamp: Date.now() });
          return { success: true, data: result };
        }
      }
    } catch (err) {
      console.error(`⚠️ Erreur lecture MongoDB candles, fallback vers générateur:`, err.message);
    }

    // 🔄 FALLBACK : Générer les candles depuis XRPL (ancien système sans données synthétiques)
    console.log(`⚠️ Pas de bougies MongoDB pour ${pair.base}/${pair.counter}, tentative récupération via historique XRPL`);
    try {
      const candles = await candleGenerator.generateCandles(pair, interval, limit);
      const formatted = candleGenerator.formatForLightweightCharts(candles);

      const result = {
        symbol: formatPairKey(pair.base, pair.counter),
        interval,
        candles: formatted,
        source: 'xrpl'
      };

      // Mettre en cache uniquement si des données existent vraiment
      cache.candles.set(cacheKey, { data: result, timestamp: Date.now() });

      return { success: true, data: result };
    } catch (error) {
      if (error.code === 'NO_MARKET_DATA') {
        const emptyResult = {
          symbol: formatPairKey(pair.base, pair.counter),
          interval,
          candles: [],
          source: 'none'
        };

        return {
          success: false,
          error: 'NO_MARKET_DATA',
          message: `Aucune donnée de marché disponible pour ${pair.base}/${pair.counter} sur ${interval}`,
          data: emptyResult
        };
      }

      throw error;
    }
  },

  // GET /api/v1/depth/:pair - Market depth
  '/api/v1/depth': async (params) => {
    const pairStr = params.pair || params.symbol;
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const resolution = resolveSymbol(pairStr);
    if (!resolution) throw { status: 404, message: 'Paire non trouvée' };
    if (resolution.type === 'external') {
      throw { status: 501, message: 'Depth non disponible pour ce marché externe' };
    }

    const orderbookData = await routes['/api/v1/orderbook'](params);
    const { bids, asks } = orderbookData.data;

    // Calculer la profondeur cumulée
    let bidDepth = [];
    let bidCumulative = 0;
    bids.forEach(bid => {
      bidCumulative += parseFloat(bid.amount);
      bidDepth.push([parseFloat(bid.price), bidCumulative]);
    });

    let askDepth = [];
    let askCumulative = 0;
    asks.forEach(ask => {
      askCumulative += parseFloat(ask.amount);
      askDepth.push([parseFloat(ask.price), askCumulative]);
    });

    return {
      success: true,
      data: {
        symbol: formatPairKey(resolution.pair.base, resolution.pair.counter),
        bids: bidDepth,
        asks: askDepth,
        timestamp: Date.now()
      }
    };
  },

  // GET /api/v1/indicators/:pair - Indicateurs techniques
  '/api/v1/indicators': async (params) => {
    const pairStr = params.pair || params.symbol;
    const interval = params.interval || '1h';
    const indicators = (params.indicators || 'sma,ema,rsi').split(',');
    
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const resolution = resolveSymbol(pairStr);
    if (!resolution) throw { status: 404, message: 'Paire non trouvée' };

    const candlesData = await routes['/api/v1/klines']({ pair: pairStr, interval, limit: 200 });
    const candles = candlesData.data.candles;

    const result = {
      symbol: candlesData.data.symbol,
      interval,
      indicators: {}
    };

    // Calculer les indicateurs demandés
    if (indicators.includes('sma20')) {
      result.indicators.sma20 = TechnicalIndicators.SMA(candles, 20);
    }
    if (indicators.includes('sma50')) {
      result.indicators.sma50 = TechnicalIndicators.SMA(candles, 50);
    }
    if (indicators.includes('sma200')) {
      result.indicators.sma200 = TechnicalIndicators.SMA(candles, 200);
    }
    if (indicators.includes('ema12')) {
      result.indicators.ema12 = TechnicalIndicators.EMA(candles, 12);
    }
    if (indicators.includes('ema26')) {
      result.indicators.ema26 = TechnicalIndicators.EMA(candles, 26);
    }
    if (indicators.includes('ema50')) {
      result.indicators.ema50 = TechnicalIndicators.EMA(candles, 50);
    }
    if (indicators.includes('rsi')) {
      result.indicators.rsi = TechnicalIndicators.RSI(candles, 14);
    }
    if (indicators.includes('bollinger')) {
      result.indicators.bollinger = TechnicalIndicators.BollingerBands(candles, 20, 2);
    }
    if (indicators.includes('macd')) {
      result.indicators.macd = TechnicalIndicators.MACD(candles, 12, 26, 9);
    }
    if (indicators.includes('volume')) {
      result.indicators.volume = TechnicalIndicators.ColoredVolume(candles);
    }
    if (indicators.includes('atr')) {
      result.indicators.atr = TechnicalIndicators.ATR(candles, 14);
    }
    if (indicators.includes('vwap')) {
      result.indicators.vwap = TechnicalIndicators.VWAP(candles);
    }

    return { success: true, data: result };
  },

  // GET /api/v1/klines/history - NOUVEAU: Historique long terme depuis MongoDB
  '/api/v1/klines/history': async (params) => {
    const pairStr = params.pair || params.symbol;
    const interval = params.interval || '1h';
    const limit = parseInt(params.limit || 1000);
    const startTime = params.startTime ? parseInt(params.startTime) : null;
    const endTime = params.endTime ? parseInt(params.endTime) : null;
    
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };
    if (!TIMEFRAMES[interval]) throw { status: 400, message: 'Interval invalide' };

    const resolution = resolveSymbol(pairStr);
    if (!resolution) throw { status: 404, message: 'Paire non trouvée' };

    if (resolution.type === 'external') {
      const candles = await fetchExternalCandles(resolution.symbol, interval, limit, startTime, endTime);
      return {
        success: true,
        data: {
          symbol: resolution.symbol,
          interval,
          candles,
          count: candles.length,
          source: 'pyth'
        }
      };
    }

    // Vérifier si MongoDB est disponible
    if (!mongoClient.isConnected) {
      throw { status: 503, message: 'MongoDB non disponible - Utilisez /api/v1/klines pour données récentes' };
    }

    const symbol = resolution.symbol;
    const candles = await mongoClient.getCandles(symbol, interval, limit, startTime, endTime);

    return {
      success: true,
      data: {
        symbol,
        interval,
        candles,
        count: candles.length,
        source: 'mongodb'
      }
    };
  },

  // GET /api/v1/trades/history - NOUVEAU: Historique trades depuis MongoDB
  '/api/v1/trades/history': async (params) => {
    const pairStr = params.pair || params.symbol;
    const limit = Math.min(parseInt(params.limit || 1000), 10000);
    const startTime = params.startTime ? parseInt(params.startTime) : null;
    const endTime = params.endTime ? parseInt(params.endTime) : null;
    
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const resolution = resolveSymbol(pairStr);
    if (!resolution) throw { status: 404, message: 'Paire non trouvée' };
    if (resolution.type === 'external') {
      throw { status: 501, message: 'Historique trades indisponible pour ce marché externe' };
    }

    // Vérifier si MongoDB est disponible
    if (!mongoClient.isConnected) {
      throw { status: 503, message: 'MongoDB non disponible - Utilisez /api/v1/trades pour données récentes' };
    }

    const symbol = resolution.symbol;
    const trades = await mongoClient.getTrades(symbol, limit, startTime, endTime);

    return {
      success: true,
      data: {
        symbol,
        trades,
        count: trades.length,
        source: 'mongodb'
      }
    };
  },

  // GET /api/v1/stats/mongodb - Stats MongoDB
  '/api/v1/stats/mongodb': async () => {
    if (!mongoClient.isConnected) {
      return {
        success: false,
        message: 'MongoDB non disponible'
      };
    }

    const stats = await mongoClient.getStats();
    return {
      success: true,
      data: stats
    };
  }
};

// Serveur HTTP
async function requestHandler(req, res) {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const params = parsedUrl.query;

  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    // Extraire le path de base et le paramètre
    let route = pathname;
    const parts = pathname.split('/');
    
    // Routes exactes prioritaires
    if (pathname === '/api/v1/markets/all') {
      route = '/api/v1/markets/all';
    }
    else if (pathname === '/api/v1/klines/history') {
      route = '/api/v1/klines/history';
    }
    else if (pathname === '/api/v1/trades/history') {
      route = '/api/v1/trades/history';
    }
    else if (pathname === '/api/v1/stats/mongodb') {
      route = '/api/v1/stats/mongodb';
    }
    else if (pathname === '/api/v1/fx/currencies') {
      route = '/api/v1/fx/currencies';
    }
    else if (pathname === '/api/v1/fx/eod') {
      route = '/api/v1/fx/eod';
    }
    // Pour les routes avec paramètres (/api/v1/ticker/XCS_XRP)
    else if (parts.length > 4) {
      route = parts.slice(0, 4).join('/');
      params.pair = parts[4];
    }

    const handler = routes[route];
    
    if (!handler) {
      res.writeHead(404);
      res.end(JSON.stringify({ success: false, error: 'Route non trouvée' }));
      return;
    }

    const data = await handler(params);
    res.writeHead(200);
    res.end(JSON.stringify(data, null, 2));
    
  } catch (err) {
    const status = err.status || 500;
    res.writeHead(status);
    res.end(JSON.stringify({ 
      success: false,
      error: err.message || 'Erreur serveur'
    }));
    console.error(`❌ Erreur API ${pathname}:`, err);
  }
}

function createMarketDataServer() {
  return http.createServer(requestHandler);
}

const server = createMarketDataServer();

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Market Data API lancée sur http://0.0.0.0:${PORT}`);
    console.log(`📡 Endpoints disponibles :`);
    console.log(`   GET /api/v1/markets`);
    console.log(`   GET /api/v1/markets/all`);
    console.log(`   GET /api/v1/ticker?pair=XCS_XRP`);
    console.log(`   GET /api/v1/orderbook?pair=XCS_XRP&limit=20`);
    console.log(`   GET /api/v1/trades?pair=XCS_XRP&limit=50`);
    console.log(`   GET /api/v1/klines?pair=XCS_XRP&interval=1h&limit=100`);
    console.log(`   GET /api/v1/depth?pair=XCS_XRP`);
    console.log(`   GET /api/v1/indicators?pair=XCS_XRP&indicators=sma20,ema12,rsi`);
    console.log(`📦 Endpoints MongoDB (nouveaux) :`);
    console.log(`   GET /api/v1/klines/history?pair=XCS_XRP&interval=1h&limit=1000`);
    console.log(`   GET /api/v1/trades/history?pair=XCS_XRP&limit=1000`);
    console.log(`   GET /api/v1/stats/mongodb`);
  });

  process.on('SIGINT', () => {
    console.log('\n🛑 Arrêt de Market Data API...');
    server.close(() => {
      console.log('✅ Market Data API arrêtée');
      process.exit(0);
    });
  });
}

module.exports = {
  routes,
  requestHandler,
  createMarketDataServer
};
