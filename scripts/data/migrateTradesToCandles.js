#!/usr/bin/env node
/**
 * 🔄 MIGRATION SCRIPT - Trades vers Candles
 * 
 * Remplit les collections candles_* depuis les trades existants
 * À exécuter UNE SEULE FOIS avant de déployer le nouveau système
 * 
 * Usage: node scripts/migrateTradesToCandles.js
 */

const { mongoClient } = require('../utils/mongoClient');

const TIMEFRAMES = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400
};

async function getCandleTime(timestamp, intervalSeconds) {
  const ts = timestamp instanceof Date ? Math.floor(timestamp.getTime() / 1000) : timestamp;
  return Math.floor(ts / intervalSeconds) * intervalSeconds;
}

async function migrateTrades() {
  console.log('🚀 Démarrage migration trades → candles');
  
  const db = await mongoClient.connect();
  
  // 1. Compter les trades
  const totalTrades = await db.collection('trades').countDocuments();
  console.log(`📊 ${totalTrades} trades à migrer`);
  
  if (totalTrades === 0) {
    console.log('⚠️  Aucun trade à migrer');
    process.exit(0);
  }

  // 2. Récupérer tous les trades (triés par timestamp)
  console.log('📥 Chargement des trades...');
  const trades = await db.collection('trades')
    .find({})
    .sort({ timestamp: 1 })
    .toArray();
  
  console.log(`✅ ${trades.length} trades chargés`);

  // 3. Pour chaque timeframe, construire les bougies
  for (const [tfName, tfSeconds] of Object.entries(TIMEFRAMES)) {
    console.log(`\n🕐 Traitement timeframe: ${tfName}`);
    
    const candlesMap = new Map(); // key: symbol_time, value: candle
    
    for (const trade of trades) {
      const candleTime = await getCandleTime(trade.timestamp, tfSeconds);
      const key = `${trade.symbol}_${candleTime}`;
      
      if (!candlesMap.has(key)) {
        // Première bougie
        candlesMap.set(key, {
          symbol: trade.symbol,
          time: candleTime,
          open: trade.price,
          high: trade.price,
          low: trade.price,
          close: trade.price,
          volume: trade.amount || 0
        });
      } else {
        // Mettre à jour bougie existante
        const candle = candlesMap.get(key);
        candle.high = Math.max(candle.high, trade.price);
        candle.low = Math.min(candle.low, trade.price);
        candle.close = trade.price;
        candle.volume += (trade.amount || 0);
      }
    }
    
    // 4. Insérer les bougies dans MongoDB
    const candles = Array.from(candlesMap.values());
    console.log(`   📦 ${candles.length} bougies à insérer`);
    
    if (candles.length > 0) {
      const collectionName = `candles_${tfName}`;
      
      // Vider la collection d'abord (au cas où)
      await db.collection(collectionName).deleteMany({});
      
      // Insertion en batch (1000 par 1000)
      const batchSize = 1000;
      for (let i = 0; i < candles.length; i += batchSize) {
        const batch = candles.slice(i, i + batchSize);
        await db.collection(collectionName).insertMany(batch, { ordered: false });
        console.log(`   ✅ Inserted ${Math.min(i + batchSize, candles.length)}/${candles.length}`);
      }
      
      console.log(`   ✅ ${candles.length} bougies insérées dans ${collectionName}`);
    }
  }

  // 5. Créer les indexes
  console.log('\n📑 Création des indexes...');
  for (const tfName of Object.keys(TIMEFRAMES)) {
    await db.collection(`candles_${tfName}`).createIndex({ symbol: 1, time: -1 });
    console.log(`   ✅ Index créé pour candles_${tfName}`);
  }

  // 6. Statistiques finales
  console.log('\n📊 Statistiques finales:');
  for (const tfName of Object.keys(TIMEFRAMES)) {
    const count = await db.collection(`candles_${tfName}`).countDocuments();
    console.log(`   candles_${tfName}: ${count} documents`);
  }

  console.log('\n✅ Migration terminée avec succès !');
  console.log('💡 Vous pouvez maintenant redémarrer les services:');
  console.log('   pm2 restart xcannes-trades xcannes-market-data');
  
  process.exit(0);
}

// Gestion des erreurs
process.on('unhandledRejection', (error) => {
  console.error('❌ Erreur non gérée:', error);
  process.exit(1);
});

// Exécution
migrateTrades().catch(err => {
  console.error('❌ Erreur migration:', err);
  process.exit(1);
});
