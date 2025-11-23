require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const { connectXRPL, xrplRequest } = require('./xrplClient');
const { parseAmount, calculatePrice } = require('../utils/xrplHelpers');
const { toCurrency } = require('../utils/currency');
const { CandlestickGenerator } = require('../utils/candlestickGenerator'); // ⚠️ LEGACY - Utilisé comme fallback uniquement
const { TechnicalIndicators } = require('../utils/technicalIndicators');
const { tradeTracker } = require('../utils/tradeTracker');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');
const displayPairs = require('../config/displayPairs.json');

// Connexion MongoDB (optionnelle - n'affecte pas le reste si échec)
mongoClient.connect().catch(err => console.warn('⚠️  MongoDB non disponible:', err.message));

const PORT = process.env.MARKET_API_PORT || 3003;
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*';

// Instance du générateur de candles (FALLBACK uniquement - paires sans volume)
// ✅ Système principal: MongoDB.candles_* (lecture directe, 28-35ms)
const candleGenerator = new CandlestickGenerator();

// Initialiser le trade tracker
tradeTracker.connect().catch(err => console.error('❌ Erreur TradeTracker:', err));
tradeTracker.startCleanupTask();

// Cache en mémoire
const cache = {
  tickers: new Map(),
  orderbooks: new Map(),
  trades: new Map(),
  candles: new Map()
};

// Timeframes supportés
const TIMEFRAMES = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400
};

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS);
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');
}

function formatPairKey(base, counter) {
  return `${base}_${counter}`;
}

function findPair(pairStr) {
  const [base, counter] = pairStr.split('_');
  
  // Chercher d'abord dans les paires de trading actives (3 paires)
  let pair = settings.pairs.find(p => p.base === base && p.counter === counter);
  if (pair) return pair;
  
  // Sinon chercher dans les paires d'affichage (displayPairs.json)
  for (const [category, pairs] of Object.entries(displayPairs.categories)) {
    for (const p of pairs) {
      if (p.base === base && p.counter === counter) {
        return {
          base: p.base,
          counter: p.counter,
          issuer: p.issuer || null,
          counterIssuer: p.counterIssuer || null,
          displayOnly: true
        };
      }
    }
  }
  
  return null;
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
          display: Object.values(displayPairs.categories).flat().length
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

  // GET /api/v1/markets/all - Toutes les paires (inclut paires display)
  '/api/v1/markets/all': async () => {
    // Paires avec market making
    const tradingPairs = settings.pairs.map(pair => ({
      symbol: formatPairKey(pair.base, pair.counter),
      base: pair.base,
      quote: pair.counter,
      baseIssuer: pair.issuer,
      quoteIssuer: pair.counterIssuer,
      active: true,
      marketMaking: true,
      type: 'trading'
    }));

    // Paires d'affichage (lecture seule)
    const displayOnly = [];
    for (const [category, pairs] of Object.entries(displayPairs.categories)) {
      for (const pair of pairs) {
        displayOnly.push({
          symbol: pair.name.replace('/', '_'),
          base: pair.base,
          quote: pair.counter,
          baseIssuer: pair.issuer || null,
          quoteIssuer: pair.counterIssuer || null,
          active: true,
          marketMaking: false,
          type: 'display',
          category: category,
          source: pair.source,
          description: pair.description,
          icon: pair.icon,
          recommended: pair.recommended || false
        });
      }
    }

    return {
      success: true,
      data: {
        trading: tradingPairs,
        display: displayOnly,
        quickAccess: displayPairs.quickAccess,
        total: tradingPairs.length + displayOnly.length
      }
    };
  },

  // GET /api/v1/ticker/:pair - Prix + stats 24h
  '/api/v1/ticker': async (params) => {
    const pairStr = params.pair || params.symbol;
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const pair = findPair(pairStr);
    if (!pair) throw { status: 404, message: 'Paire non trouvée' };

    const cacheKey = formatPairKey(pair.base, pair.counter);
    
    // Vérifier le cache (5 secondes)
    const cached = cache.tickers.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 5000) {
      return { success: true, data: cached.data };
    }

    await connectXRPL();

    const takerGets = toCurrency(pair.base, pair.issuer);
    const takerPays = toCurrency(pair.counter, pair.counterIssuer);

    // Récupérer le meilleur ask (prix de vente)
    const askBook = await xrplRequest({
      command: 'book_offers',
      taker_gets: takerGets,
      taker_pays: takerPays,
      limit: 1,
      ledger_index: 'validated'
    });

    // Récupérer le meilleur bid (prix d'achat)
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

    // Récupérer stats 24h depuis TradeTracker
    const stats24h = tradeTracker.getStats24h(cacheKey, lastPrice);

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
      timestamp: Date.now()
    };

    // Mettre en cache
    cache.tickers.set(cacheKey, { data: ticker, timestamp: Date.now() });

    return { success: true, data: ticker };
  },

  // GET /api/v1/orderbook/:pair - Orderbook complet
  '/api/v1/orderbook': async (params) => {
    const pairStr = params.pair || params.symbol;
    const limit = parseInt(params.limit || 20);
    
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const pair = findPair(pairStr);
    if (!pair) throw { status: 404, message: 'Paire non trouvée' };

    await connectXRPL();

    const takerGets = toCurrency(pair.base, pair.issuer);
    const takerPays = toCurrency(pair.counter, pair.counterIssuer);

    // Récupérer asks
    const askBook = await xrplRequest({
      command: 'book_offers',
      taker_gets: takerGets,
      taker_pays: takerPays,
      limit,
      ledger_index: 'validated'
    });

    // Récupérer bids
    const bidBook = await xrplRequest({
      command: 'book_offers',
      taker_gets: takerPays,
      taker_pays: takerGets,
      limit,
      ledger_index: 'validated'
    });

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

    return {
      success: true,
      data: {
        symbol: formatPairKey(pair.base, pair.counter),
        bids,
        asks,
        timestamp: Date.now()
      }
    };
  },

  // GET /api/v1/trades/:pair - Trades récents
  '/api/v1/trades': async (params) => {
    const pairStr = params.pair || params.symbol;
    const limit = Math.min(parseInt(params.limit || 50), 500);
    
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const pair = findPair(pairStr);
    if (!pair) throw { status: 404, message: 'Paire non trouvée' };

    const cacheKey = formatPairKey(pair.base, pair.counter);

    // Récupérer les trades depuis TradeTracker
    let trades = tradeTracker.getTrades(cacheKey, limit);

    // Si aucun trade en mémoire, récupérer l'historique depuis XRPL
    if (trades.length === 0) {
      try {
        const takerGets = toCurrency(pair.base, pair.issuer || pair.baseIssuer);
        const takerPays = toCurrency(pair.counter, pair.counterIssuer);
        
        const bookOffers = await xrplRequest({
          command: 'book_offers',
          taker_gets: takerGets,
          taker_pays: takerPays,
          limit: limit,
          ledger_index: 'validated'
        });

        // Convertir les offres en format de trades (simulation)
        if (bookOffers?.result?.offers && bookOffers.result.offers.length > 0) {
          trades = bookOffers.result.offers.slice(0, limit).map((offer, idx) => {
            const takerPays = typeof offer.TakerPays === 'string' ? 
              parseFloat(offer.TakerPays) / 1000000 : parseFloat(offer.TakerPays.value);
            const takerGets = typeof offer.TakerGets === 'string' ? 
              parseFloat(offer.TakerGets) / 1000000 : parseFloat(offer.TakerGets.value);
            
            // Price = TakerPays / TakerGets (même formule que orderbook)
            const price = takerPays / takerGets;
            
            return {
              id: `orderbook_${offer.Account}_${idx}`,
              txHash: `orderbook_${offer.Account}_${idx}`,
              timestamp: Date.now() - (idx * 60000), // Simuler des timestamps espacés
              price: price.toString(),
              amount: takerGets.toString(), // Amount = ce que le taker reçoit (base currency)
              side: 'buy' // Les offres du book sont des offres d'achat
            };
          });
        }
      } catch (error) {
        console.error('Erreur récupération orderbook:', error.message);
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
    const limit = parseInt(params.limit || 100);
    
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };
    if (!TIMEFRAMES[interval]) throw { status: 400, message: 'Interval invalide' };

    const pair = findPair(pairStr);
    if (!pair) throw { status: 404, message: 'Paire non trouvée' };

    // Vérifier le cache (1 minute)
    const cacheKey = `${formatPairKey(pair.base, pair.counter)}_${interval}_${limit}`;
    const cached = cache.candles.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 60000) {
      return { success: true, data: cached.data };
    }

    // ✨ NOUVEAU : Lire depuis MongoDB d'abord (performance x10)
    try {
      const symbol = `${pair.base}_${pair.counter}`;
      const mongoCandlesRaw = await mongoClient.db
        .collection(`candles_${interval}`)
        .find({ symbol })
        .sort({ time: -1 })
        .limit(limit)
        .toArray();

      if (mongoCandlesRaw.length > 0) {
        // Formater pour Lightweight Charts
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

        // Mettre en cache
        cache.candles.set(cacheKey, { data: result, timestamp: Date.now() });
        
        return { success: true, data: result };
      }
    } catch (err) {
      console.error(`⚠️ Erreur lecture MongoDB candles, fallback vers générateur:`, err.message);
    }

    // 🔄 FALLBACK : Générer les candles depuis XRPL (ancien système)
    console.log(`⚠️ Pas de bougies MongoDB pour ${pair.base}/${pair.counter}, utilisation générateur`);
    const candles = await candleGenerator.generateCandles(pair, interval, limit);
    const formatted = candleGenerator.formatForLightweightCharts(candles);

    const result = {
      symbol: formatPairKey(pair.base, pair.counter),
      interval,
      candles: formatted
    };

    // Mettre en cache
    cache.candles.set(cacheKey, { data: result, timestamp: Date.now() });

    return { success: true, data: result };
  },

  // GET /api/v1/depth/:pair - Market depth
  '/api/v1/depth': async (params) => {
    const pairStr = params.pair || params.symbol;
    if (!pairStr) throw { status: 400, message: 'Paramètre pair requis' };

    const pair = findPair(pairStr);
    if (!pair) throw { status: 404, message: 'Paire non trouvée' };

    // Réutiliser l'orderbook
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
        symbol: formatPairKey(pair.base, pair.counter),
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

    const pair = findPair(pairStr);
    if (!pair) throw { status: 404, message: 'Paire non trouvée' };

    // Récupérer les candles
    const candlesData = await routes['/api/v1/klines']({ pair: pairStr, interval, limit: 200 });
    const candles = candlesData.data.candles;

    const result = {
      symbol: formatPairKey(pair.base, pair.counter),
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

    const pair = findPair(pairStr);
    if (!pair) throw { status: 404, message: 'Paire non trouvée' };

    // Vérifier si MongoDB est disponible
    if (!mongoClient.isConnected) {
      throw { status: 503, message: 'MongoDB non disponible - Utilisez /api/v1/klines pour données récentes' };
    }

    // Récupérer depuis MongoDB
    const symbol = formatPairKey(pair.base, pair.counter);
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

    const pair = findPair(pairStr);
    if (!pair) throw { status: 404, message: 'Paire non trouvée' };

    // Vérifier si MongoDB est disponible
    if (!mongoClient.isConnected) {
      throw { status: 503, message: 'MongoDB non disponible - Utilisez /api/v1/trades pour données récentes' };
    }

    // Récupérer depuis MongoDB
    const symbol = formatPairKey(pair.base, pair.counter);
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
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const params = parsedUrl.query;

  setCorsHeaders(res);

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
});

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

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Arrêt de Market Data API...');
  server.close(() => {
    console.log('✅ Market Data API arrêtée');
    process.exit(0);
  });
});
