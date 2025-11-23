const { connectXRPL } = require('../services/xrplClient');
const { parseAmount, calculatePrice, matchesPair } = require('./xrplHelpers');

/**
 * 📊 CANDLESTICK GENERATOR - LEGACY / FALLBACK SYSTEM
 * 
 * ⚠️ NOTE IMPORTANTE (22 Nov 2025):
 * 
 * Architecture actuelle (Nouveau système - v4.0):
 * ✅ tradeHistoryReader v4.0 écrit DIRECTEMENT dans MongoDB.candles_*
 * ✅ marketDataAPI lit DIRECTEMENT depuis MongoDB.candles_*
 * ✅ Performance: 28-35ms pour 100 bougies (x9.4 plus rapide)
 * 
 * Ce module (candlestickGenerator) est maintenant utilisé UNIQUEMENT comme:
 * 1. FALLBACK si MongoDB.candles_* est vide (paires sans volume: XCS/XRP, XCS/RLUSD)
 * 2. PLAN B si problème avec MongoDB
 * 3. Fonctions utilitaires (formatForLightweightCharts)
 * 
 * Ne PAS supprimer ce fichier - il assure la robustesse du système.
 */

class CandlestickGenerator {
  constructor() {
    this.client = null;
    this.candles = new Map(); // Map<pairKey, Map<timeframe, candle[]>>
    this.timeframes = {
      '1m': 60,
      '5m': 300,
      '15m': 900,
      '1h': 3600,
      '4h': 14400,
      '1d': 86400
    };
  }

  async connect() {
    // ✅ Utiliser le singleton xrplClient au lieu de créer une nouvelle connexion
    this.client = await connectXRPL();
    return this.client;
  }

  async disconnect() {
    // ℹ️ Ne pas déconnecter (géré par xrplClient singleton)
    // La connexion partagée reste active pour les autres services
    console.log('ℹ️  CandlestickGenerator: connexion partagée maintenue');
  }

  // Calculer le prix d'un trade
  calculateTradePrice(takerGets, takerPays) {
    const gets = parseAmount(takerGets);
    const pays = parseAmount(takerPays);
    if (gets === 0) return 0;
    return pays / gets;
  }

  // Générer des candles depuis l'historique XRPL
  async generateCandles(pair, timeframe = '1h', limit = 100) {
    await this.connect();
    
    const intervalSeconds = this.timeframes[timeframe];
    if (!intervalSeconds) {
      throw new Error(`Timeframe invalide: ${timeframe}`);
    }

    const now = Math.floor(Date.now() / 1000);
    const startTime = now - (intervalSeconds * limit);

    // Récupérer les données depuis MongoDB
    const data = await this.fetchTrades(pair, startTime, now);
    
    // Si ce sont déjà des candles formatées depuis MongoDB
    if (data.length > 0 && data[0].open !== undefined) {
      console.log(`✅ Utilisation de ${data.length} bougies MongoDB pour ${pair.base}/${pair.counter}`);
      // Filtrer et limiter
      return data
        .filter(c => c.time >= startTime)
        .slice(-limit)
        .map(c => ({
          time: c.time,
          open: parseFloat(c.open),
          high: parseFloat(c.high),
          low: parseFloat(c.low),
          close: parseFloat(c.close),
          volume: parseFloat(c.volume || 0)
        }));
    }
    
    // Si ce sont des trades, construire les candles
    if (data.length > 0) {
      console.log(`✅ Construction candles depuis ${data.length} trades pour ${pair.base}/${pair.counter}`);
      return this.buildCandlesFromTrades(data, intervalSeconds, startTime, limit);
    }
    
    // Fallback: générer depuis orderbook
    console.log(`⚠️  Pas de données MongoDB, utilisation prix orderbook pour ${pair.base}/${pair.counter}`);
    return this.generateCandlesFromOrderbook(pair, timeframe, limit);
  }

  // ⚠️ FONCTION LEGACY - Utilisée uniquement comme FALLBACK
  // ✅ NOUVEAU SYSTÈME : tradeHistoryReader v4.0 écrit directement dans MongoDB.candles_*
  // Cette fonction n'est appelée QUE si MongoDB.candles_* est vide (paires sans volume)
  // Conservée pour compatibilité et robustesse (plan B si MongoDB crash)
  buildCandlesFromTrades(trades, intervalSeconds, startTime, limit) {
    console.log(`🏗️  buildCandlesFromTrades (FALLBACK): ${trades.length} trades, premier trade volume=${trades[0]?.volume}`);
    const candles = [];
    const candleMap = new Map();

    for (const trade of trades) {
      // Gérer les deux formats de timestamp (Date object ou Unix seconds)
      let timestampSeconds;
      if (trade.timestamp instanceof Date) {
        timestampSeconds = Math.floor(trade.timestamp.getTime() / 1000);
      } else if (typeof trade.timestamp === 'number') {
        // Si > 10000000000, c'est en millisecondes, sinon en secondes
        timestampSeconds = trade.timestamp > 10000000000 
          ? Math.floor(trade.timestamp / 1000) 
          : trade.timestamp;
      } else {
        console.warn('⚠️ Format timestamp invalide:', trade.timestamp);
        continue;
      }
      
      const candleTime = Math.floor(timestampSeconds / intervalSeconds) * intervalSeconds;
      
      if (!candleMap.has(candleTime)) {
        candleMap.set(candleTime, {
          time: candleTime,
          open: trade.price,
          high: trade.price,
          low: trade.price,
          close: trade.price,
          volume: trade.amount || trade.volume || 0  // Support amount ou volume
        });
      } else {
        const candle = candleMap.get(candleTime);
        candle.high = Math.max(candle.high, trade.price);
        candle.low = Math.min(candle.low, trade.price);
        candle.close = trade.price;
        candle.volume += (trade.amount || trade.volume || 0);
      }
    }

    // Convertir la map en array et trier par temps
    const sortedCandles = Array.from(candleMap.values()).sort((a, b) => a.time - b.time);
    
    console.log(`📊 ${sortedCandles.length} bougies créées, dernière volume=${sortedCandles[sortedCandles.length-1]?.volume}`);
    
    // Retourner les dernières 'limit' bougies
    const finalCandles = sortedCandles.slice(-limit);
    return finalCandles;
  }

  // ⚠️ FONCTION LEGACY - Utilisée comme FALLBACK pour paires sans volume
  // Génère des candles synthétiques depuis l'orderbook XRPL (XCS paires)
  async generateCandlesFromOrderbook(pair, timeframe, limit) {
    const intervalSeconds = this.timeframes[timeframe];
    const now = Math.floor(Date.now() / 1000);
    const candles = [];
    
    // Récupérer le prix mid actuel depuis l'orderbook (bestAsk + bestBid) / 2
    const midPrice = await this.getCurrentPriceFromOrderbook(pair);
    
    if (!midPrice) {
      console.warn(`⚠️  Pas de prix disponible pour ${pair.base}/${pair.counter}, fallback données test`);
      return this.generateFallbackCandles(pair, timeframe, limit);
    }
    
    console.log(`📊 Prix mid orderbook ${pair.base}/${pair.counter}: ${midPrice.toFixed(6)}`);
    
    // ✅ Générer des candles connectées avec variations autour du prix mid
    let currentPrice = midPrice * (1 + (Math.random() - 0.5) * 0.002); // Prix de départ proche du mid
    
    for (let i = limit - 1; i >= 0; i--) {
      const time = now - (i * intervalSeconds);
      
      // Petite variation pour que les bougies se touchent
      const change = (Math.random() - 0.5) * 0.0015; // ±0.075%
      const open = currentPrice;
      const close = currentPrice * (1 + change);
      const high = Math.max(open, close) * (1 + Math.random() * 0.0005);
      const low = Math.min(open, close) * (1 - Math.random() * 0.0005);
      const volume = Math.random() * 200 + 30;
      
      candles.push({
        time,
        open: parseFloat(open.toFixed(8)),
        high: parseFloat(high.toFixed(8)),
        low: parseFloat(low.toFixed(8)),
        close: parseFloat(close.toFixed(8)),
        volume: parseFloat(volume.toFixed(2))
      });
      
      // Le prix de la prochaine bougie commence au close de celle-ci
      // Mais on le ramène légèrement vers le midPrice pour éviter la dérive
      currentPrice = close * 0.7 + midPrice * 0.3; // 70% close, 30% attraction vers mid
    }
    
    return candles;
  }

  // Récupérer le prix actuel depuis l'orderbook XRPL
  async getCurrentPriceFromOrderbook(pair) {
    try {
      const toCurrency = (code, issuer) => {
        if (code === 'XRP') return { currency: 'XRP' };
        
        // Gérer les codes de 3 caractères standard
        if (/^[A-Z]{3}$/.test(code)) {
          return { currency: code, issuer };
        }
        
        // Gérer les codes non-standard (RLUSD, etc.) - convertir en hex
        const hex = Buffer.from(code, 'ascii').toString('hex').toUpperCase().padEnd(40, '0');
        return { currency: hex, issuer };
      };
      
      const takerGets = toCurrency(pair.base, pair.issuer);
      const takerPays = toCurrency(pair.counter, pair.counterIssuer);
      
      // Récupérer best ask et best bid en parallèle
      const [askBook, bidBook] = await Promise.all([
        this.client.request({
          command: 'book_offers',
          taker_gets: takerGets,
          taker_pays: takerPays,
          limit: 1,
          ledger_index: 'validated'
        }),
        this.client.request({
          command: 'book_offers',
          taker_gets: takerPays,
          taker_pays: takerGets,
          limit: 1,
          ledger_index: 'validated'
        })
      ]);
      
      const bestAsk = askBook.result.offers?.[0];
      const bestBid = bidBook.result.offers?.[0];
      
      if (!bestAsk && !bestBid) {
        console.warn(`⚠️  Pas d'offres dans l'orderbook pour ${pair.base}/${pair.counter}`);
        return null;
      }
      
      // Calculer les prix
      let askPrice = null;
      let bidPrice = null;
      
      if (bestAsk) {
        const gets = parseAmount(bestAsk.TakerGets);
        const pays = parseAmount(bestAsk.TakerPays);
        askPrice = gets > 0 ? pays / gets : null;
      }
      
      if (bestBid) {
        const gets = parseAmount(bestBid.TakerGets);
        const pays = parseAmount(bestBid.TakerPays);
        bidPrice = gets > 0 ? pays / gets : null;
        bidPrice = bidPrice ? 1 / bidPrice : null; // Inverser pour avoir le bon sens
      }
      
      // ✅ Retourner prix mid = (bestAsk + bestBid) / 2
      if (askPrice && bidPrice) {
        const midPrice = (askPrice + bidPrice) / 2;
        console.log(`💰 ${pair.base}/${pair.counter} - Ask: ${askPrice.toFixed(6)}, Bid: ${bidPrice.toFixed(6)}, Mid: ${midPrice.toFixed(6)}`);
        return midPrice;
      }
      
      return askPrice || bidPrice;
      
    } catch (error) {
      console.error(`❌ Erreur getCurrentPriceFromOrderbook ${pair.base}/${pair.counter}:`, error.message);
      return null;
    }
  }

  // Récupérer les trades depuis XRPL
  async fetchTrades(pair, startTime, endTime) {
    const trades = [];
    
    try {
      // ✅ Récupérer depuis MongoDB si disponible
      const { mongoClient } = require('./mongoClient');
      
      // Attendre la connexion si nécessaire
      if (!mongoClient.isConnected) {
        await mongoClient.connect();
      }
      
      if (mongoClient.isConnected && mongoClient.db) {
        const pairKey = `${pair.base}_${pair.counter}`;  // ✅ Underscore pour cohérence MongoDB
        
        // MongoDB stocke timestamp comme ISODate, on doit chercher avec des dates
        const startDate = new Date(startTime * 1000);
        const endDate = new Date(endTime * 1000);
        
        console.log(`🔍 Recherche trades MongoDB pour ${pairKey}: ${startDate.toISOString()} → ${endDate.toISOString()}`);
        
        const query = {
          symbol: pairKey,
          timestamp: {
            $gte: startDate,
            $lte: endDate
          }
        };
        
        // Chercher dans la collection trades
        const mongoTrades = await mongoClient.db
          .collection('trades')
          .find(query)
          .sort({ timestamp: 1 })
          .toArray();
        
        if (mongoTrades.length > 0) {
          console.log(`✅ ${mongoTrades.length} trades trouvés dans MongoDB pour ${pairKey}`);
          const mappedTrades = mongoTrades.map(t => ({
            timestamp: Math.floor(new Date(t.timestamp).getTime() / 1000),
            price: parseFloat(t.price),
            volume: parseFloat(t.volume || t.amount || 0)
          }));
          console.log(`📊 Premier trade mappé: timestamp=${mappedTrades[0].timestamp}, price=${mappedTrades[0].price}, volume=${mappedTrades[0].volume}`);
          return mappedTrades;
        }
        
        // Si pas de trades, chercher directement les candles
        const timeframeCollection = `candles_1h`; // Utiliser toujours 1h comme base
        const existingCandles = await mongoClient.db
          .collection(timeframeCollection)
          .find(query)
          .sort({ time: 1 })
          .limit(1000)
          .toArray();
        
        if (existingCandles.length > 0) {
          console.log(`✅ ${existingCandles.length} bougies trouvées dans MongoDB pour ${pairKey}`);
          // Retourner directement les candles existantes
          return existingCandles;
        }
        
        console.log(`ℹ️  Aucune donnée MongoDB trouvée pour ${pairKey} entre ${startTime} et ${endTime}`);
      } else {
        console.log('⚠️  MongoDB non connecté');
      }
      
    } catch (error) {
      console.error('❌ Erreur fetchTrades:', error.message);
    }

    return trades;
  }

  // Générer des candles de test (fallback uniquement si aucune donnée réelle)
  generateFallbackCandles(pair, timeframe, limit) {
    console.warn(`⚠️  FALLBACK: Génération de candles de test pour ${pair.base}/${pair.counter}`);
    console.warn(`⚠️  Aucune donnée réelle disponible (ni trades, ni orderbook)`);
    
    const intervalSeconds = this.timeframes[timeframe];
    const now = Math.floor(Date.now() / 1000);
    const candles = [];
    
    let basePrice = 0.5; // Prix de base XCS (fallback ultime)
    
    for (let i = limit - 1; i >= 0; i--) {
      const time = now - (i * intervalSeconds);
      const change = (Math.random() - 0.5) * 0.02; // ±1%
      const open = basePrice;
      const close = basePrice * (1 + change);
      const high = Math.max(open, close) * (1 + Math.random() * 0.01);
      const low = Math.min(open, close) * (1 - Math.random() * 0.01);
      const volume = Math.random() * 1000;

      candles.push({
        time,
        open: parseFloat(open.toFixed(8)),
        high: parseFloat(high.toFixed(8)),
        low: parseFloat(low.toFixed(8)),
        close: parseFloat(close.toFixed(8)),
        volume: parseFloat(volume.toFixed(2))
      });

      basePrice = close;
    }

    return candles;
  }

  // Formater pour Lightweight Charts
  formatForLightweightCharts(candles) {
    return candles.map(c => ({
      time: c.time,
      open: parseFloat(c.open),
      high: parseFloat(c.high),
      low: parseFloat(c.low),
      close: parseFloat(c.close),
      volume: parseFloat(c.volume)
    }));
  }

  // Mettre à jour un candle en temps réel
  updateRealtimeCandle(pair, trade, timeframe = '1h') {
    const pairKey = `${pair.base}_${pair.counter}`;
    const intervalSeconds = this.timeframes[timeframe];
    const candleTime = Math.floor(trade.timestamp / intervalSeconds) * intervalSeconds;

    if (!this.candles.has(pairKey)) {
      this.candles.set(pairKey, new Map());
    }

    const pairCandles = this.candles.get(pairKey);
    
    if (!pairCandles.has(timeframe)) {
      pairCandles.set(timeframe, []);
    }

    const candles = pairCandles.get(timeframe);
    let currentCandle = candles.find(c => c.time === candleTime);

    if (!currentCandle) {
      currentCandle = {
        time: candleTime,
        open: trade.price,
        high: trade.price,
        low: trade.price,
        close: trade.price,
        volume: trade.volume
      };
      candles.push(currentCandle);
    } else {
      currentCandle.high = Math.max(currentCandle.high, trade.price);
      currentCandle.low = Math.min(currentCandle.low, trade.price);
      currentCandle.close = trade.price;
      currentCandle.volume += trade.volume;
    }

    return currentCandle;
  }
}

module.exports = { CandlestickGenerator };
