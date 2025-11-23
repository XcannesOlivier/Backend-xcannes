const { connectXRPL } = require('../services/xrplClient');
const { matchesPair } = require('./xrplHelpers');
const settings = require('../config/settings.json');
const displayPairsConfig = require('../config/displayPairs.json');
const dexPairs = { pairs: displayPairsConfig.categories.xcannes_pairs };

/**
 * Tracker des trades en temps réel depuis XRPL
 * Écoute les transactions et stocke l'historique
 */
class TradeTracker {
  constructor() {
    this.trades = new Map(); // Map<pairKey, Trade[]>
    this.stats24h = new Map(); // Map<pairKey, Stats>
    this.client = null;
    this.maxTradesPerPair = 1000; // Garder les 1000 derniers trades
    this.txCount = 0;
    this.matchCount = 0;
    this.lastLogTime = Date.now();
  }

  async connect() {
    if (!this.client) {
      this.client = await connectXRPL();
      console.log('✅ TradeTracker connecté au XRPL');
      await this.startListening();
    }
  }

  async startListening() {
    // S'abonner aux transactions validées
    await this.client.request({
      command: 'subscribe',
      streams: ['transactions']
    });

    this.client.on('transaction', (tx) => {
      this.handleTransaction(tx);
    });

    // Logger les stats toutes les minutes
    setInterval(() => {
      const elapsed = Math.floor((Date.now() - this.lastLogTime) / 1000);
      console.log(`📊 TradeTracker: ${this.txCount} TX reçues, ${this.matchCount} matchées (${elapsed}s)`);
      this.txCount = 0;
      this.matchCount = 0;
      this.lastLogTime = Date.now();
    }, 60000);

    console.log('📡 TradeTracker en écoute des transactions XRPL');
    console.log(`📌 Monitoring ${dexPairs.pairs.length} paires DEX`);
  }

  handleTransaction(tx) {
    this.txCount++;
    
    if (tx.engine_result !== 'tesSUCCESS') return;
    
    const transaction = tx.transaction;
    if (!transaction) return;

    // Détecter les OfferCreate (trades)
    if (transaction.TransactionType === 'OfferCreate') {
      this.processOfferCreate(tx);
    }

    // Détecter les OfferCancel
    if (transaction.TransactionType === 'OfferCancel') {
      // On pourrait tracker les annulations
    }
  }

  processOfferCreate(tx) {
    const t = tx.transaction;
    const meta = tx.meta;

    // Extraire les montants
    const takerGets = t.TakerGets;
    const takerPays = t.TakerPays;

    if (!takerGets || !takerPays) return;

    // Matcher avec TOUTES les paires DEX (pas seulement settings.pairs)
    for (const pair of dexPairs.pairs) {
      if (matchesPair(takerGets, takerPays, pair)) {
        this.matchCount++;
        const trade = this.extractTradeData(t, tx, pair);
        this.addTrade(pair, trade);
        this.updateStats24h(pair, trade);
        break;
      }
    }
  }

  extractTradeData(transaction, tx, pair) {
    const parseAmount = (amount) => {
      if (typeof amount === 'string') {
        return parseFloat(amount) / 1_000_000; // XRP drops
      }
      return parseFloat(amount.value || 0);
    };

    const gets = parseAmount(transaction.TakerGets);
    const pays = parseAmount(transaction.TakerPays);

    // Déterminer le prix et le side
    let price, amount, side;

    const getsIsBase = this.isBaseCurrency(transaction.TakerGets, pair);
    
    if (getsIsBase) {
      // TakerGets = base, TakerPays = counter
      price = pays / gets;
      amount = gets;
      side = 'sell'; // Maker vend la base
    } else {
      // TakerGets = counter, TakerPays = base
      price = gets / pays;
      amount = pays;
      side = 'buy'; // Maker achète la base
    }

    return {
      id: tx.transaction.hash || `${Date.now()}_${Math.random()}`,
      timestamp: this.rippleTimeToUnix(tx.transaction.date || Date.now()),
      price: price,
      amount: amount,
      total: price * amount,
      side: side,
      txHash: tx.transaction.hash,
      account: tx.transaction.Account
    };
  }

  isBaseCurrency(amount, pair) {
    if (typeof amount === 'string') {
      return pair.base === 'XRP';
    }
    
    // Gérer les codes hexadécimaux
    let currency = amount.currency;
    if (currency && currency.length === 40) {
      currency = Buffer.from(currency, 'hex').toString('utf8').replace(/\0/g, '');
    }
    
    return currency === pair.base;
  }

  rippleTimeToUnix(rippleTime) {
    // Ripple epoch: 1er janvier 2000
    return rippleTime + 946684800;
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

    console.log(`💱 Trade ${pairKey}: ${trade.side.toUpperCase()} ${trade.amount.toFixed(4)} @ ${trade.price.toFixed(6)}`);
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
    if (this.client && this.client.isConnected()) {
      await this.client.disconnect();
      console.log('🛑 TradeTracker déconnecté');
    }
  }
}

// Instance singleton
const tradeTracker = new TradeTracker();

module.exports = { tradeTracker };
