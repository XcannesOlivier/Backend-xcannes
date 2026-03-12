const { MongoClient } = require('mongodb');

function redactMongoUri(uri) {
  if (!uri) return uri;
  return uri.replace(/\/\/[^@]*@/, '//***@');
}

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

    // Avertir si MongoDB est sans auth en production
    if (process.env.NODE_ENV === 'production' && this.uri.includes('localhost')) {
      console.warn('⚠️  MongoDB pointe vers localhost en production — configurer MONGODB_URI avec auth + TLS');
    }
  }

  async ensureConnected() {
    if (this.isConnected && this.client) return;

    try {
      console.log(`🔌 Connecting to MongoDB (${redactMongoUri(this.uri)})...`);
      
      this.client = new MongoClient(this.uri, {
        maxPoolSize: 10,
        minPoolSize: 2,
        maxIdleTimeMS: 30000,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 15000,
      });

      await this.client.connect();
      this.isConnected = true;
      this.connectionAttempts = 0;

      console.log(`✅ Connected to MongoDB (market=${this.marketDbName}, wallet=${this.walletDbName})`);

      // Préparer les alias db/walletDb (utilisés par certains services).
      this.db = this.getDb(this.marketDbName);
      this.walletDb = this.getDb(this.walletDbName);

      // Créer les indexes au premier démarrage (sur les 2 DB)
      await this.createIndexes();

      // Gérer les événements de déconnexion
      this.client.on('close', () => {
        console.warn('⚠️  MongoDB disconnected');
        this.isConnected = false;
        this.connectionAttempts = 0; // Reset so next ensureConnected() gets a fresh retry budget
        this.dbs.clear();
        this.db = null;
        this.walletDb = null;
      });

      this.client.on('error', (err) => {
        console.error('❌ MongoDB error:', err.message);
        this.isConnected = false;
        this.connectionAttempts = 0; // Reset so next ensureConnected() gets a fresh retry budget
        this.dbs.clear();
        this.db = null;
        this.walletDb = null;
      });
      
    } catch (error) {
      this.connectionAttempts++;
      console.error(`❌ MongoDB connection error (attempt ${this.connectionAttempts}/${this.maxRetries}):`, error.message);
      
      // Si MongoDB n'est pas disponible, ne pas crasher l'application
      if (this.connectionAttempts < this.maxRetries) {
        console.log(`🔄 Retrying in 5 seconds...`);
        await new Promise(resolve => setTimeout(resolve, 5000));
        return this.ensureConnected();
      } else {
        console.warn('⚠️  MongoDB unavailable - Running in memory-cache-only mode');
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
      console.log('📑 Creating MongoDB indexes...');
      if (marketDb) {
        // Collection: mongo_fawaz_prices_eod (TTL: 7 jours — seul le dernier taux est utilisé)
        const forexPricesEod = marketDb.collection('mongo_fawaz_prices_eod');
        await forexPricesEod.createIndex({ symbol: 1, date: 1 }, { unique: true });
        await forexPricesEod.createIndex({ date: 1 }); // Index pour requêtes par date
        // TTL basé sur 'timestamp' car 'date' est une string YYYY-MM-DD
        await forexPricesEod.createIndex({ timestamp: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });
      }



      console.log('✅ Indexes created successfully');
      
    } catch (error) {
      console.error('❌ Index creation error:', error.message);
    }
  }

  async disconnect() {
    if (this.client) {
      await this.client.close();
      this.isConnected = false;
      this.dbs.clear();
      this.db = null;
      this.walletDb = null;
      console.log('🛑 MongoDB disconnected');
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
      console.error('❌ getStats error:', error.message);
      return null;
    }
  }
}

// Singleton
const mongoClient = new MongoDBClient();

module.exports = { mongoClient };
