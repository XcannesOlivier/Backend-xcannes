require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { connectXRPL, xrplRequest } = require('./xrplClient');
const { setJSON, publish } = require('../utils/cacheClient');
const settings = require('../config/settings.json');
const { mongoClient } = require('../utils/mongoClient');

/**
 * 🚀 LIGHTWEIGHT TICKER SERVICE
 * Alternative à orderbookReader.js pour des tickers ultra-rapides
 * 
 * Stratégie :
 * 1. Subscribe aux trades (tradeHistoryReader déjà actif)
 * 2. Récupère uniquement TOP bid/ask (limit=1) au lieu de tout l'orderbook
 * 3. Met à jour le ticker à chaque trade + refresh leger toutes les 10s pour le spread
 * 
 * Avantages :
 * - Prix en temps réel (basé sur trades)
 * - Spread actuel (bid/ask leger)
 * - Moins de requêtes XRPL (limit=1 au lieu de 20+)
 * - Update plus fréquent
 */

const SPREAD_REFRESH_INTERVAL_MS = parseInt(process.env.TICKER_SPREAD_REFRESH_MS || '10000', 10); // 10s par défaut
const TICKER_CACHE_TTL = parseInt(process.env.CACHE_TICKER_TTL || '15', 10); // 15s par défaut
const TICKER_VERBOSE = process.env.TICKER_VERBOSE === 'true';
const tradingPairs = settings.pairs;

/**
 * Récupère uniquement le meilleur bid et meilleur ask (ultra-leger)
 */
async function fetchTopSpread(pair) {
  try {
    const toCurrency = (code, issuer) => {
      if (code === 'XRP') return { currency: 'XRP' };
      const hex = Buffer.from(code, 'ascii').toString('hex').toUpperCase().padEnd(40, '0');
      return { currency: hex, issuer };
    };

    const getsCurrency = toCurrency(pair.base, pair.issuer);
    const paysCurrency = toCurrency(pair.counter, pair.counterIssuer);

    // Requête 1 : Top Ask (vente)
    const asksResponse = await xrplRequest({
      command: 'book_offers',
      taker_gets: getsCurrency,
      taker_pays: paysCurrency,
      limit: 1 // Seulement la meilleure offre !
    });

    // Requête 2 : Top Bid (achat)
    const bidsResponse = await xrplRequest({
      command: 'book_offers',
      taker_gets: paysCurrency,
      taker_pays: getsCurrency,
      limit: 1 // Seulement la meilleure offre !
    });

    const parseOffer = (offer) => {
      const getsAmount = typeof offer.TakerGets === 'string'
        ? parseFloat(offer.TakerGets) / 1_000_000
        : parseFloat(offer.TakerGets.value);
      const paysAmount = typeof offer.TakerPays === 'string'
        ? parseFloat(offer.TakerPays) / 1_000_000
        : parseFloat(offer.TakerPays.value);
      return paysAmount / getsAmount;
    };

    const topAsk = asksResponse.offers?.[0] ? parseOffer(asksResponse.offers[0]) : null;
    const topBid = bidsResponse.offers?.[0] ? parseOffer(bidsResponse.offers[0]) : null;

    return { topAsk, topBid };
  } catch (err) {
    console.error(`❌ Erreur fetchTopSpread pour ${pair.base}/${pair.counter}:`, err.message);
    return { topAsk: null, topBid: null };
  }
}

/**
 * Récupère le dernier prix de trade depuis MongoDB
 */
async function getLastTradePrice(pairKey) {
  try {
    const db = await mongoClient.connect();
    const lastTrade = await db.collection('mongo_xrpl_trades')
      .find({ symbol: pairKey })
      .sort({ timestamp: -1 })
      .limit(1)
      .toArray();

    if (lastTrade && lastTrade.length > 0) {
      return {
        price: parseFloat(lastTrade[0].price),
        timestamp: lastTrade[0].timestamp
      };
    }
    return null;
  } catch (err) {
    console.warn(`⚠️ Impossible de récupérer le dernier trade pour ${pairKey}:`, err.message);
    return null;
  }
}

/**
 * Met à jour le ticker pour une paire spécifique
 */
async function updateTickerForPair(pair) {
  const pairKey = `${pair.base}_${pair.counter}`;
  
  try {
    // 1. Récupérer le dernier prix de trade (source de vérité)
    const lastTrade = await getLastTradePrice(pairKey);
    
    // 2. Récupérer le spread actuel (leger)
    const { topAsk, topBid } = await fetchTopSpread(pair);

    // 3. Construire le ticker
    const now = Date.now();
    const ticker = {
      symbol: pairKey,
      lastPrice: lastTrade ? parseFloat(lastTrade.price).toFixed(8) : (topBid || topAsk || 0).toFixed(8),
      bidPrice: topBid ? parseFloat(topBid).toFixed(8) : '0',
      askPrice: topAsk ? parseFloat(topAsk).toFixed(8) : '0',
      timestamp: lastTrade?.timestamp || now,
      source: 'lightweight-ticker',
      tradeTimestamp: lastTrade?.timestamp || null,
      spreadTimestamp: now
    };

    // 4. Publier
    await setJSON(`ticker:${pairKey}`, ticker, TICKER_CACHE_TTL);
    await publish(`ticker:update:${pairKey}`, ticker);

    if (TICKER_VERBOSE) {
      console.log(
        `✅ Ticker ${pairKey}: last=${ticker.lastPrice}, bid=${ticker.bidPrice}, ask=${ticker.askPrice}`
      );
    }
    return ticker;
  } catch (err) {
    console.error(`❌ Erreur updateTickerForPair ${pairKey}:`, err.message);
    return null;
  }
}

/**
 * Met à jour tous les tickers
 */
async function updateAllTickers() {
  console.log(`🔄 Mise à jour légère des spreads pour ${tradingPairs.length} paires...`);
  const results = { success: 0, failed: 0 };

  for (const pair of tradingPairs) {
    const ticker = await updateTickerForPair(pair);
    if (ticker) {
      results.success++;
    } else {
      results.failed++;
    }
  }

  console.log(`✅ Tickers mis à jour: ${results.success} succès, ${results.failed} échecs`);
}

/**
 * Service principal
 */
async function startService() {
  console.log(`
╔════════════════════════════════════════════════════════════════╗
║  🚀 LIGHTWEIGHT TICKER SERVICE                                ║
║  Stratégie: Last Trade Price + Top Spread (limit=1)          ║
║  Intervalle: ${SPREAD_REFRESH_INTERVAL_MS / 1000}s (spread refresh)                              ║
║  Cache TTL: ${TICKER_CACHE_TTL}s                                              ║
╚════════════════════════════════════════════════════════════════╝
  `);

  // Connexion initiale
  await connectXRPL();
  await mongoClient.connect();

  // Première mise à jour immédiate
  await updateAllTickers();

  // Puis refresh périodique du spread (le lastPrice est mis à jour en temps réel par tradeHistoryReader)
  setInterval(async () => {
    try {
      await updateAllTickers();
    } catch (err) {
      console.error('❌ Erreur dans la boucle de refresh:', err.message);
    }
  }, SPREAD_REFRESH_INTERVAL_MS);
}

// Démarrage si exécuté directement
if (require.main === module) {
  startService().catch(err => {
    console.error('❌ Erreur fatale au démarrage:', err);
    process.exit(1);
  });
}

module.exports = {
  updateTickerForPair,
  updateAllTickers,
  fetchTopSpread,
  getLastTradePrice
};
