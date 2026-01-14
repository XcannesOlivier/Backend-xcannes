const { createSubscriber } = require('./cacheClient');
const settings = require('../config/settings.json');
const { mongoClient } = require('./mongoClient');

const TRADE_TRACKER_LOG_TRADES = (process.env.LOG_TRADE_TRACKER || process.env.DEBUG_LOGS) === 'true';

/**
 * Tracker des trades en temps réel depuis XRPL
 * Écoute les transactions et stocke l'historique
 */
class TradeTracker {
  constructor() {
    this.trades = new Map(); // Map<pairKey, Trade[]>
    this.stats24h = new Map(); // Map<pairKey, Stats>
    this.maxTradesPerPair = 1000; // Garder les 1000 derniers trades
    this.subscriber = null;
    this.isReady = false;
  }

  async connect() {
    if (this.isReady) return;

    await this.bootstrapFromMongo();
    await this.startListening();
    this.isReady = true;
  }

  async bootstrapFromMongo() {
    try {
      const db = await mongoClient.connect();
      if (!db) {
        console.warn('⚠️ TradeTracker: MongoDB indisponible, bootstrap sauté');
        return;
      }

      console.log('📦 TradeTracker: bootstrap des trades depuis MongoDB...');

      for (const pair of settings.pairs) {
        const pairKey = `${pair.base}_${pair.counter}`;
        try {
          const trades = await mongoClient.getTrades(pairKey, this.maxTradesPerPair);
          trades.reverse().forEach(trade => {
            const normalized = this.normalizeMongoTrade(trade, pair);
            if (normalized) {
              this.addTrade(pair, normalized);
            }
          });
          console.log(`  • ${pairKey}: ${trades.length} trades chargés`);
        } catch (err) {
          console.warn(`⚠️ TradeTracker bootstrap ${pairKey} échoué:`, err.message);
        }
      }
    } catch (err) {
      console.warn('⚠️ TradeTracker: erreur bootstrap Mongo:', err.message);
    }
  }

  async startListening() {
    const channels = settings.pairs.map(pair => `trade:update:${pair.base}_${pair.counter}`);

    this.subscriber = await createSubscriber(channels, (payload, channel) => {
      if (!payload) return;
      const pairMatch = channel.split(':').pop();
      const pair = settings.pairs.find(p => `${p.base}_${p.counter}` === pairMatch);
      if (!pair) return;
      const trade = this.normalizeIncomingTrade(payload, pair);
      if (!trade) return;

      this.addTrade(pair, trade);
      this.updateStats24h(pair, trade);
    });

    if (this.subscriber) {
      console.log('📡 TradeTracker abonné aux flux Redis trades');
    } else {
      console.warn('⚠️ TradeTracker: aucun abonnement Redis actif (mode dégradé)');
    }
  }

  normalizeMongoTrade(trade, pair) {
    if (!trade) return null;
    const timestamp = trade.timestamp instanceof Date
      ? Math.floor(trade.timestamp.getTime() / 1000)
      : Math.floor(new Date(trade.timestamp).getTime() / 1000);

    const normalized = {
      id: trade.txHash || `${pair.base}_${pair.counter}_${timestamp}`,
      timestamp,
      price: parseFloat(trade.price),
      amount: parseFloat(trade.amount || trade.tradedGets || 0),
      total: parseFloat(trade.total || trade.price * (trade.amount || 0)),
      side: trade.side || (trade.tradeType === 'sell' ? 'sell' : 'buy'),
      txHash: trade.txHash,
      account: trade.account,
      tradeType: trade.tradeType || 'history'
    };

    if (!Number.isFinite(normalized.price) || !Number.isFinite(normalized.amount)) {
      return null;
    }
    return normalized;
  }

  normalizeIncomingTrade(payload, pair) {
    const timestamp = payload.timestamp instanceof Date
      ? Math.floor(payload.timestamp.getTime() / 1000)
      : Math.floor(new Date(payload.timestamp).getTime() / 1000);

    const price = parseFloat(payload.price);
    const amount = parseFloat(payload.amount || payload.tradedGets || 0);
    if (!Number.isFinite(price) || !Number.isFinite(amount) || amount <= 0 || price <= 0) {
      return null;
    }

    return {
      id: payload.txHash || `${pair.base}_${pair.counter}_${timestamp}_${Math.random().toString(36).substring(2, 8)}`,
      timestamp,
      price,
      amount,
      total: parseFloat(payload.total || price * amount),
      side: payload.side || (payload.tradeType === 'complete' ? 'sell' : 'buy'),
      txHash: payload.txHash,
      account: payload.account,
      tradeType: payload.tradeType || 'live'
    };
  }

  addTrade(pair, trade) {
    const pairKey = `${pair.base}_${pair.counter}`;
    
    if (!this.trades.has(pairKey)) {
      this.trades.set(pairKey, []);
    }

    const trades = this.trades.get(pairKey);
    trades.unshift(trade); // Ajouter au début (plus récent)

    // Limiter le nombre de trades stockés
    if (trades.length > this.maxTradesPerPair) {
      trades.pop();
    }

    if (TRADE_TRACKER_LOG_TRADES) {
      console.log(`💱 Trade ${pairKey}: ${trade.side.toUpperCase()} ${trade.amount.toFixed(4)} @ ${trade.price.toFixed(6)}`);
    }
  }

  updateStats24h(pair, trade) {
    const pairKey = `${pair.base}_${pair.counter}`;
    
    if (!this.stats24h.has(pairKey)) {
      this.stats24h.set(pairKey, {
        high: trade.price,
        low: trade.price,
        volume: 0,
        tradeCount: 0,
        openPrice: trade.price,
        firstTradeTime: trade.timestamp
      });
    }

    const stats = this.stats24h.get(pairKey);
    const now = Math.floor(Date.now() / 1000);
    const twentyFourHoursAgo = now - 86400;

    // Réinitialiser si plus de 24h
    if (stats.firstTradeTime < twentyFourHoursAgo) {
      stats.openPrice = trade.price;
      stats.firstTradeTime = trade.timestamp;
      stats.high = trade.price;
      stats.low = trade.price;
      stats.volume = 0;
      stats.tradeCount = 0;
    }

    // Mettre à jour stats
    stats.high = Math.max(stats.high, trade.price);
    stats.low = Math.min(stats.low, trade.price);
    stats.volume += trade.total;
    stats.tradeCount++;
  }

  getTrades(pairKey, limit = 50) {
    const trades = this.trades.get(pairKey) || [];
    return trades.slice(0, limit);
  }

  getStats24h(pairKey, currentPrice) {
    const stats = this.stats24h.get(pairKey);
    
    if (!stats) {
      return {
        high: currentPrice,
        low: currentPrice,
        volume: 0,
        tradeCount: 0,
        change: 0,
        changePercent: 0
      };
    }

    const change = currentPrice - stats.openPrice;
    const changePercent = stats.openPrice > 0 
      ? (change / stats.openPrice) * 100 
      : 0;

    return {
      high: stats.high,
      low: stats.low,
      volume: stats.volume,
      tradeCount: stats.tradeCount,
      change: change,
      changePercent: changePercent
    };
  }

  // Nettoyer les anciennes données (toutes les heures)
  startCleanupTask() {
    setInterval(() => {
      const now = Math.floor(Date.now() / 1000);
      const twentyFourHoursAgo = now - 86400;

      this.stats24h.forEach((stats, pairKey) => {
        if (stats.firstTradeTime < twentyFourHoursAgo) {
          console.log(`🧹 Reset stats 24h pour ${pairKey}`);
          this.stats24h.delete(pairKey);
        }
      });
    }, 3600000); // Toutes les heures
  }

  async disconnect() {
    if (this.subscriber) {
      try {
        await this.subscriber.disconnect();
      } catch (err) {
        console.warn('⚠️ TradeTracker: erreur lors de la déconnexion du subscriber:', err.message);
      }
      this.subscriber = null;
    }
    this.isReady = false;
  }
}

// Instance singleton
const tradeTracker = new TradeTracker();

module.exports = { tradeTracker };
