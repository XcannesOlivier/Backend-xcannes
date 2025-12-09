const { MongoClient } = require('mongodb');

class MongoDBClient {
  constructor() {
    this.client = null;
    this.db = null;
    this.isConnected = false;
    this.connectionAttempts = 0;
    this.maxRetries = 5;
    
    // URI par défaut (localhost) - peut être overridé par .env
    this.uri = process.env.MONGODB_URI || 'mongodb://localhost:27017';
    this.dbName = process.env.MONGODB_DB_NAME || 'xcannes_dex';
  }

  async connect() {
    // Si déjà connecté, retourner la connexion existante
    if (this.isConnected && this.client) {
      return this.db;
    }

    try {
      console.log(`🔌 Connexion à MongoDB (${this.uri})...`);
      
      this.client = new MongoClient(this.uri, {
        maxPoolSize: 10,
        minPoolSize: 2,
        maxIdleTimeMS: 30000,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
      });

      await this.client.connect();
      this.db = this.client.db(this.dbName);
      this.isConnected = true;
      this.connectionAttempts = 0;

      console.log(`✅ Connecté à MongoDB: ${this.dbName}`);

      // Créer les indexes au premier démarrage
      await this.createIndexes();

      // Gérer les événements de déconnexion
      this.client.on('close', () => {
        console.warn('⚠️  MongoDB déconnecté');
        this.isConnected = false;
      });

      this.client.on('error', (err) => {
        console.error('❌ Erreur MongoDB:', err.message);
        this.isConnected = false;
      });

      return this.db;
      
    } catch (error) {
      this.connectionAttempts++;
      console.error(`❌ Erreur connexion MongoDB (tentative ${this.connectionAttempts}/${this.maxRetries}):`, error.message);
      
      // Si MongoDB n'est pas disponible, ne pas crasher l'application
      if (this.connectionAttempts < this.maxRetries) {
        console.log(`🔄 Nouvelle tentative dans 5 secondes...`);
        await new Promise(resolve => setTimeout(resolve, 5000));
        return this.connect();
      } else {
        console.warn('⚠️  MongoDB non disponible - Fonctionnement en mode cache mémoire uniquement');
        return null;
      }
    }
  }

  async createIndexes() {
    if (!this.db) return;

    try {
      console.log('📑 Création des indexes MongoDB...');

      // Collection: mongo_xrpl_trades
      const tradesCollection = this.db.collection('mongo_xrpl_trades');
      await tradesCollection.createIndex({ symbol: 1, timestamp: -1 });
      await tradesCollection.createIndex({ timestamp: -1 });
      await tradesCollection.createIndex({ txHash: 1 }, { unique: true });
      // TTL: 90 jours (données transactionnelles précieuses)
      await tradesCollection.createIndex({ timestamp: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_1m (TTL: 14 jours - day trading court terme)
      const candles1m = this.db.collection('mongo_xrpl_candles_1m');
      await candles1m.createIndex({ symbol: 1, time: -1 });
      await candles1m.createIndex({ time: -1 });
      await candles1m.createIndex({ time: 1 }, { expireAfterSeconds: 14 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_5m (TTL: 30 jours - intraday)
      const candles5m = this.db.collection('mongo_xrpl_candles_5m');
      await candles5m.createIndex({ symbol: 1, time: -1 });
      await candles5m.createIndex({ time: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_15m (TTL: 60 jours - swing trading)
      const candles15m = this.db.collection('mongo_xrpl_candles_15m');
      await candles15m.createIndex({ symbol: 1, time: -1 });
      await candles15m.createIndex({ time: 1 }, { expireAfterSeconds: 60 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_1h (TTL: 180 jours - analyse tendances)
      const candles1h = this.db.collection('mongo_xrpl_candles_1h');
      await candles1h.createIndex({ symbol: 1, time: -1 });
      await candles1h.createIndex({ time: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_4h (TTL: 365 jours - cycles annuels)
      const candles4h = this.db.collection('mongo_xrpl_candles_4h');
      await candles4h.createIndex({ symbol: 1, time: -1 });
      await candles4h.createIndex({ time: 1 }, { expireAfterSeconds: 365 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_1d (TTL: 730 jours - historique macro 2 ans)
      const candles1d = this.db.collection('mongo_xrpl_candles_1d');
      await candles1d.createIndex({ symbol: 1, time: -1 });
      await candles1d.createIndex({ time: 1 }, { expireAfterSeconds: 730 * 24 * 3600 });

      // Collection: market_stats (stats quotidiennes)
      const marketStats = this.db.collection('market_stats');
      await marketStats.createIndex({ symbol: 1, date: -1 });

      // Collection: orderbooks (TTL: 15 jours - snapshots haute fréquence)
      const orderbooks = this.db.collection('orderbooks');
      await orderbooks.createIndex({ pair: 1, timestamp: -1 });
      const orderbookTtl = parseInt(process.env.ORDERBOOK_HISTORY_TTL_SECONDS || String(15 * 24 * 3600), 10);
      if (orderbookTtl > 0) {
        await orderbooks.createIndex({ createdAt: 1 }, { expireAfterSeconds: orderbookTtl });
      }

      // Collections PYTH
      const pythPrices = this.db.collection('mongo_pyth_prices');
      await pythPrices.createIndex({ symbol: 1, publishTime: -1 });
      await pythPrices.createIndex({ publishTime: -1 });
      // TTL: 7 jours (prix bruts déjà agrégés en candles)
      await pythPrices.createIndex({ publishTime: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });

      // PYTH Candles avec TTL gradués (même stratégie que XRPL)
      const pythTimeframes = [
        { name: '1m', ttlDays: 14 },   // Day trading court terme
        { name: '5m', ttlDays: 30 },   // Intraday
        { name: '15m', ttlDays: 60 },  // Swing trading
        { name: '1h', ttlDays: 180 },  // Analyse tendances
        { name: '4h', ttlDays: 365 },  // Cycles annuels
        { name: '1d', ttlDays: 730 }   // Historique macro 2 ans
      ];
      
      for (const tf of pythTimeframes) {
        const collection = this.db.collection(`mongo_pyth_candles_${tf.name}`);
        await collection.createIndex({ symbol: 1, time: -1 });
        await collection.createIndex({ time: -1 });
        await collection.createIndex({ time: 1 }, { expireAfterSeconds: tf.ttlDays * 24 * 3600 });
      }

      // Collection: fawaz_prices_eod (TTL: 730 jours - historique EOD 2 ans)
      const forexPricesEod = this.db.collection('fawaz_prices_eod');
      await forexPricesEod.createIndex({ symbol: 1, date: 1 }, { unique: true });
      await forexPricesEod.createIndex({ date: 1 }); // Index pour requêtes par date
      // TTL basé sur 'timestamp' car 'date' est une string YYYY-MM-DD
      await forexPricesEod.createIndex({ timestamp: 1 }, { expireAfterSeconds: 730 * 24 * 3600 });

      // Collection: wallet_lines (composition des lignes de devises par wallet)
      const walletLines = this.db.collection('wallet_lines');
      await walletLines.createIndex(
        { address: 1, currencyCode: 1 },
        { unique: true }
      );
      await walletLines.createIndex({ address: 1 });

      console.log('✅ Indexes créés avec succès');
      
    } catch (error) {
      console.error('❌ Erreur création indexes:', error.message);
    }
  }

  async disconnect() {
    if (this.client) {
      await this.client.close();
      this.isConnected = false;
      console.log('🛑 MongoDB déconnecté');
    }
  }

  // Helper: Insérer un trade
  async insertTrade(trade) {
    if (!this.isConnected) return null;
    
    try {
      const collection = this.db.collection('mongo_xrpl_trades');
      await collection.insertOne({
        ...trade,
        insertedAt: new Date()
      });
      return true;
    } catch (error) {
      // Ignorer les doublons (unique constraint sur txHash)
      if (error.code === 11000) return false;
      console.error('❌ Erreur insertTrade:', error.message);
      return false;
    }
  }

  // Helper: Insérer un candle
  async insertCandle(symbol, timeframe, candle) {
    if (!this.isConnected) return null;
    
    try {
      const collection = this.db.collection(`mongo_xrpl_candles_${timeframe}`);
      
      // Upsert: update si existe, insert sinon
      await collection.updateOne(
        { symbol, time: candle.time },
        {
          $set: {
            open: candle.open,
            high: candle.high,
            low: candle.low,
            close: candle.close,
            volume: candle.volume,
            updatedAt: new Date()
          }
        },
        { upsert: true }
      );
      
      return true;
    } catch (error) {
      console.error(`❌ Erreur insertCandle ${timeframe}:`, error.message);
      return false;
    }
  }

  // Helper: Récupérer les trades
  async getTrades(symbol, limit = 100, startTime = null, endTime = null) {
    if (!this.isConnected) return [];
    
    try {
      const collection = this.db.collection('mongo_xrpl_trades');
      const query = { symbol };
      
      if (startTime || endTime) {
        query.timestamp = {};
        if (startTime) query.timestamp.$gte = startTime;
        if (endTime) query.timestamp.$lte = endTime;
      }
      
      const trades = await collection
        .find(query)
        .sort({ timestamp: -1 })
        .limit(limit)
        .toArray();
      
      return trades;
    } catch (error) {
      console.error('❌ Erreur getTrades:', error.message);
      return [];
    }
  }

  // Helper: Récupérer les candles
  async getCandles(symbol, timeframe, limit = 100, startTime = null, endTime = null) {
    if (!this.isConnected) return [];
    
    try {
      const collection = this.db.collection(`mongo_xrpl_candles_${timeframe}`);
      const query = { symbol };
      
      if (startTime || endTime) {
        query.time = {};
        if (startTime) query.time.$gte = startTime;
        if (endTime) query.time.$lte = endTime;
      }
      
      const candles = await collection
        .find(query)
        .sort({ time: 1 }) // Ordre chronologique
        .limit(limit)
        .toArray();
      
      return candles.map(c => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume
      }));
    } catch (error) {
      console.error(`❌ Erreur getCandles ${timeframe}:`, error.message);
      return [];
    }
  }

  // Helper: Stats globales
  async getStats() {
    if (!this.isConnected) return null;
    
    try {
      const collections = await this.db.listCollections().toArray();
      const stats = {
        collections: collections.length,
        details: {}
      };
      
      for (const col of collections) {
        const count = await this.db.collection(col.name).countDocuments();
        stats.details[col.name] = count;
      }
      
      return stats;
    } catch (error) {
      console.error('❌ Erreur getStats:', error.message);
      return null;
    }
  }
}

// Singleton
const mongoClient = new MongoDBClient();

module.exports = { mongoClient };
