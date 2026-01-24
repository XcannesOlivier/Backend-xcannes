const { MongoClient } = require('mongodb');

class MongoDBClient {
  constructor() {
    this.client = null;
    this.dbs = new Map();
    // Aliases rétro-compatibles (certains services attendent mongoClient.db)
    this.db = null;
    this.walletDb = null;
    this.isConnected = false;
    this.connectionAttempts = 0;
    this.maxRetries = 5;
    
    // URI par défaut (localhost) - peut être overridé par .env
    this.uri = process.env.MONGODB_URI || 'mongodb://localhost:27017';
    this.marketDbName = process.env.MONGODB_DB_NAME || 'xcannes_dex';
    this.walletDbName = process.env.MONGODB_WALLET_DB_NAME || 'xcannes_wallet';
  }

  async ensureConnected() {
    if (this.isConnected && this.client) return;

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
      this.isConnected = true;
      this.connectionAttempts = 0;

      console.log(`✅ Connecté à MongoDB (market=${this.marketDbName}, wallet=${this.walletDbName})`);

      // Préparer les alias db/walletDb (utilisés par certains services).
      this.db = this.getDb(this.marketDbName);
      this.walletDb = this.getDb(this.walletDbName);

      // Créer les indexes au premier démarrage (sur les 2 DB)
      await this.createIndexes();

      // Gérer les événements de déconnexion
      this.client.on('close', () => {
        console.warn('⚠️  MongoDB déconnecté');
        this.isConnected = false;
        this.dbs.clear();
        this.db = null;
        this.walletDb = null;
      });

      this.client.on('error', (err) => {
        console.error('❌ Erreur MongoDB:', err.message);
        this.isConnected = false;
        this.dbs.clear();
        this.db = null;
        this.walletDb = null;
      });
      
    } catch (error) {
      this.connectionAttempts++;
      console.error(`❌ Erreur connexion MongoDB (tentative ${this.connectionAttempts}/${this.maxRetries}):`, error.message);
      
      // Si MongoDB n'est pas disponible, ne pas crasher l'application
      if (this.connectionAttempts < this.maxRetries) {
        console.log(`🔄 Nouvelle tentative dans 5 secondes...`);
        await new Promise(resolve => setTimeout(resolve, 5000));
        return this.ensureConnected();
      } else {
        console.warn('⚠️  MongoDB non disponible - Fonctionnement en mode cache mémoire uniquement');
        return;
      }
    }
  }

  getDb(dbName) {
    if (!this.client || !this.isConnected) return null;
    if (!dbName) return null;
    if (!this.dbs.has(dbName)) {
      this.dbs.set(dbName, this.client.db(dbName));
    }
    return this.dbs.get(dbName);
  }

  async connect() {
    await this.ensureConnected();
    this.db = this.getDb(this.marketDbName);
    return this.db;
  }

  async connectWallet() {
    await this.ensureConnected();
    this.walletDb = this.getDb(this.walletDbName);
    return this.walletDb;
  }

  async createIndexes() {
    const marketDb = this.getDb(this.marketDbName);
    const walletDb = this.getDb(this.walletDbName);
    if (!marketDb && !walletDb) return;

    try {
      console.log('📑 Création des indexes MongoDB...');

      // Collection: mongo_xrpl_trades
      const tradesCollection = marketDb.collection('mongo_xrpl_trades');
      await tradesCollection.createIndex({ symbol: 1, timestamp: -1 });
      await tradesCollection.createIndex({ timestamp: -1 });
      await tradesCollection.createIndex({ txHash: 1 }, { unique: true });
      // TTL: 90 jours (données transactionnelles précieuses)
      await tradesCollection.createIndex({ timestamp: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_1m (TTL: 14 jours - day trading court terme)
      const candles1m = marketDb.collection('mongo_xrpl_candles_1m');
      await candles1m.createIndex({ symbol: 1, time: -1 });
      await candles1m.createIndex({ time: -1 });
      await candles1m.createIndex({ time: 1 }, { expireAfterSeconds: 14 * 24 * 3600 });
      await candles1m.createIndex({ timeDate: 1 }, { expireAfterSeconds: 14 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_5m (TTL: 30 jours - intraday)
      const candles5m = marketDb.collection('mongo_xrpl_candles_5m');
      await candles5m.createIndex({ symbol: 1, time: -1 });
      await candles5m.createIndex({ time: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
      await candles5m.createIndex({ timeDate: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_15m (TTL: 60 jours - swing trading)
      const candles15m = marketDb.collection('mongo_xrpl_candles_15m');
      await candles15m.createIndex({ symbol: 1, time: -1 });
      await candles15m.createIndex({ time: 1 }, { expireAfterSeconds: 60 * 24 * 3600 });
      await candles15m.createIndex({ timeDate: 1 }, { expireAfterSeconds: 60 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_1h (TTL: 180 jours - analyse tendances)
      const candles1h = marketDb.collection('mongo_xrpl_candles_1h');
      await candles1h.createIndex({ symbol: 1, time: -1 });
      await candles1h.createIndex({ time: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });
      await candles1h.createIndex({ timeDate: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_4h (TTL: 365 jours - cycles annuels)
      const candles4h = marketDb.collection('mongo_xrpl_candles_4h');
      await candles4h.createIndex({ symbol: 1, time: -1 });
      await candles4h.createIndex({ time: 1 }, { expireAfterSeconds: 365 * 24 * 3600 });
      await candles4h.createIndex({ timeDate: 1 }, { expireAfterSeconds: 365 * 24 * 3600 });

      // Collection: mongo_xrpl_candles_1d (TTL: 730 jours - historique macro 2 ans)
      const candles1d = marketDb.collection('mongo_xrpl_candles_1d');
      await candles1d.createIndex({ symbol: 1, time: -1 });
      await candles1d.createIndex({ time: 1 }, { expireAfterSeconds: 730 * 24 * 3600 });
      await candles1d.createIndex({ timeDate: 1 }, { expireAfterSeconds: 730 * 24 * 3600 });

      // Collection: orderbooks (TTL: 15 jours - snapshots haute fréquence)
      const orderbooks = marketDb.collection('orderbooks');
      await orderbooks.createIndex({ pair: 1, timestamp: -1 });
      const orderbookTtl = parseInt(process.env.ORDERBOOK_HISTORY_TTL_SECONDS || String(15 * 24 * 3600), 10);
      if (orderbookTtl > 0) {
        await orderbooks.createIndex({ createdAt: 1 }, { expireAfterSeconds: orderbookTtl });
      }

      // Collections PYTH
      const pythPrices = marketDb.collection('mongo_pyth_prices');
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
        const collection = marketDb.collection(`mongo_pyth_candles_${tf.name}`);
        await collection.createIndex({ symbol: 1, time: -1 });
        await collection.createIndex({ time: -1 });
        await collection.createIndex({ time: 1 }, { expireAfterSeconds: tf.ttlDays * 24 * 3600 });
        await collection.createIndex({ timeDate: 1 }, { expireAfterSeconds: tf.ttlDays * 24 * 3600 });
      }

      // Collection: mongo_fawaz_prices_eod (TTL: 730 jours - historique EOD 2 ans)
      const forexPricesEod = marketDb.collection('mongo_fawaz_prices_eod');
      await forexPricesEod.createIndex({ symbol: 1, date: 1 }, { unique: true });
      await forexPricesEod.createIndex({ date: 1 }); // Index pour requêtes par date
      // TTL basé sur 'timestamp' car 'date' est une string YYYY-MM-DD
      await forexPricesEod.createIndex({ timestamp: 1 }, { expireAfterSeconds: 730 * 24 * 3600 });

      // Collections wallet (DB dédiée)
      if (walletDb) {
        const walletAddresses = walletDb.collection('wallet_addresses');
        await walletAddresses.createIndex({ address: 1 }, { unique: true });
        await walletAddresses.createIndex({ lastSeenAt: -1 });
        await walletAddresses.createIndex({ isActive: 1, lastConnectedAt: -1 });

        const walletLines = walletDb.collection('wallet_lines');
        await walletLines.createIndex(
          { address: 1, currencyCode: 1 },
          { unique: true }
        );
        await walletLines.createIndex({ address: 1 });

        const walletCurrencyLines = walletDb.collection('wallet_currency_lines');
        await walletCurrencyLines.createIndex(
          { address: 1, currencyCode: 1 },
          { unique: true }
        );
        await walletCurrencyLines.createIndex({ address: 1 });
        await walletCurrencyLines.createIndex({ updatedAt: -1 });

        const walletMovements = walletDb.collection('wallet_movements');
        await walletMovements.createIndex({ movementId: 1 }, { unique: true });
        await walletMovements.createIndex({ address: 1, createdAt: -1 });
        await walletMovements.createIndex({ address: 1, currencyCodes: 1, createdAt: -1 });
        await walletMovements.createIndex({ address: 1, _id: -1 });

        const walletXrplPayments = walletDb.collection('wallet_xrpl_payments');
        await walletXrplPayments.createIndex({ address: 1, txHash: 1 }, { unique: true });
        await walletXrplPayments.createIndex({ address: 1, createdAt: -1 });
        await walletXrplPayments.createIndex({ address: 1, currencyCode: 1, createdAt: -1 });

        const walletXrplSyncState = walletDb.collection('wallet_xrpl_sync_state');
        await walletXrplSyncState.createIndex({ address: 1 }, { unique: true });
        await walletXrplSyncState.createIndex({ updatedAt: -1 });

        const walletPendingAllocations = walletDb.collection('wallet_pending_allocations');
        await walletPendingAllocations.createIndex({ pendingId: 1 }, { unique: true });
        await walletPendingAllocations.createIndex({ address: 1, currencyCode: 1, createdAt: -1 });
        await walletPendingAllocations.createIndex({ address: 1, createdAt: -1 });

        const walletLabelEvents = walletDb.collection('wallet_label_events');
        await walletLabelEvents.createIndex({ eventId: 1 }, { unique: true });
        await walletLabelEvents.createIndex({ address: 1, createdAt: -1 });

        const walletCurrencyLineEvents = walletDb.collection('wallet_currency_line_events');
        await walletCurrencyLineEvents.createIndex({ eventId: 1 }, { unique: true });
        await walletCurrencyLineEvents.createIndex({ address: 1, currencyCode: 1, createdAt: -1 });

        const walletConversionEvents = walletDb.collection('wallet_conversion_events');
        await walletConversionEvents.createIndex({ eventId: 1 }, { unique: true });
        await walletConversionEvents.createIndex({ address: 1, createdAt: -1 });

        const walletFeeTotals = walletDb.collection('wallet_fee_totals');
        await walletFeeTotals.createIndex({ address: 1 }, { unique: true });
        await walletFeeTotals.createIndex({ updatedAt: -1 });

        const walletDexOrders = walletDb.collection('wallet_dex_orders');
        await walletDexOrders.createIndex({ orderId: 1 }, { unique: true });
        await walletDexOrders.createIndex({ address: 1, createdAt: -1 });
        await walletDexOrders.createIndex({ address: 1, status: 1, createdAt: -1 });
        await walletDexOrders.createIndex({ address: 1, pair: 1, createdAt: -1 });
      }

      console.log('✅ Indexes créés avec succès');
      
    } catch (error) {
      console.error('❌ Erreur création indexes:', error.message);
    }
  }

  async disconnect() {
    if (this.client) {
      await this.client.close();
      this.isConnected = false;
      this.dbs.clear();
      this.db = null;
      this.walletDb = null;
      console.log('🛑 MongoDB déconnecté');
    }
  }

  // Helper: Insérer un trade
  async insertTrade(trade) {
    if (!this.isConnected) return null;
    
    try {
      const db = this.getDb(this.marketDbName);
      if (!db) return null;
      const collection = db.collection('mongo_xrpl_trades');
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
      const db = this.getDb(this.marketDbName);
      if (!db) return null;
      const collection = db.collection(`mongo_xrpl_candles_${timeframe}`);
      const rawTime = Number(candle.time);
      const timeMs = Number.isFinite(rawTime)
        ? rawTime > 1e12
          ? rawTime
          : rawTime * 1000
        : null;
      const timeDate = timeMs != null ? new Date(timeMs) : null;
      const update = {
        $set: {
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume,
          updatedAt: new Date()
        }
      };
      if (Number.isFinite(rawTime)) {
        update.$set.time = rawTime;
      }
      if (timeDate && Number.isFinite(timeDate.getTime())) {
        update.$set.timeDate = timeDate;
      }
      
      // Upsert: update si existe, insert sinon
      await collection.updateOne(
        { symbol, time: candle.time },
        update,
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
      const db = this.getDb(this.marketDbName);
      if (!db) return [];
      const collection = db.collection('mongo_xrpl_trades');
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
      const db = this.getDb(this.marketDbName);
      if (!db) return [];
      const collection = db.collection(`mongo_xrpl_candles_${timeframe}`);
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
  async getStats(dbName = null) {
    if (!this.isConnected) return null;
    
    try {
      const effectiveDbName = dbName || this.marketDbName;
      const db = this.getDb(effectiveDbName);
      if (!db) return null;

      const collections = await db.listCollections().toArray();
      const stats = {
        dbName: effectiveDbName,
        collections: collections.length,
        details: {}
      };
      
      for (const col of collections) {
        const count = await db.collection(col.name).countDocuments();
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
