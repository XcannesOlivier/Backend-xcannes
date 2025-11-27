/**
 * Génère des TRADES pour XRP/RLUSD
 * Basé sur les prix de clôture réels de CoinGecko
 * Prix d'ouverture = clôture du jour précédent ±0.02%
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { mongoClient } = require('../utils/mongoClient');
const crypto = require('crypto');
const axios = require('axios');

const SYMBOL = "XRP_RLUSD";

// Configuration
const DAYS_TO_GENERATE = parseInt(process.env.DAYS_TO_GENERATE || '330');
const TRADES_PER_DAY = 4; // 4 trades par jour : open, high, low, close

async function fetchRealHistoricalPrices(days) {
  try {
    console.log('📊 Récupération des prix de clôture XRP depuis CoinGecko...');
    
    // CoinGecko API - prix quotidiens XRP en USD
    const response = await axios.get(
      `https://api.coingecko.com/api/v3/coins/ripple/market_chart`,
      {
        params: {
          vs_currency: 'usd',
          days: days,
          interval: 'daily'
        }
      }
    );
    
    if (!response.data || !response.data.prices) {
      throw new Error('Pas de données de prix');
    }
    
    // Format: [[timestamp_ms, price], ...]
    const prices = response.data.prices.map(([timestamp, price]) => ({
      timestamp: Math.floor(timestamp / 1000), // Convertir en secondes
      closePrice: price
    }));
    
    console.log(`✅ ${prices.length} prix de clôture récupérés`);
    console.log(`   Prix min: $${Math.min(...prices.map(p => p.closePrice)).toFixed(4)}`);
    console.log(`   Prix max: $${Math.max(...prices.map(p => p.closePrice)).toFixed(4)}`);
    
    return prices;
    
  } catch (error) {
    console.error('❌ Erreur CoinGecko:', error.message);
    throw error;
  }
}

// Générer 4 trades par jour : open, high, low, close
function generateDailyTrades(dayTimestamp, open, close) {
  const trades = [];
  
  const dojiType = Math.random(); // Pour décider si c'est un doji
  
  let actualOpen = open;
  let actualClose = close;
  let high, low;
  
  // 30% du temps : DOJI (open ≈ close, les mèches sont la vraie bougie)
  if (dojiType < 0.3) {
    const midPrice = (open + close) / 2;
    actualOpen = midPrice * (1 + (Math.random() - 0.5) * 0.001); // ±0.05%
    actualClose = midPrice * (1 + (Math.random() - 0.5) * 0.001);
    
    // Longues mèches depuis le point central
    const wickRange = Math.abs(close - open) * 0.5;
    high = midPrice + wickRange * (0.8 + Math.random() * 0.4);
    low = midPrice - wickRange * (0.8 + Math.random() * 0.4);
  } 
  // 70% du temps : Bougies normales avec corps visible
  else {
    const highBase = Math.max(actualOpen, actualClose);
    high = highBase * (1 + Math.random() * 0.01); // +0-1%
    
    const lowBase = Math.min(actualOpen, actualClose);
    low = lowBase * (1 - Math.random() * 0.01); // -0-1%
  }
  
  // Trade 1 : OPEN (début de journée - 00:00-06:00)
  trades.push(createTrade(dayTimestamp + Math.random() * 21600, actualOpen));
  
  // Trade 2 : HIGH (milieu de journée - 06:00-12:00)
  trades.push(createTrade(dayTimestamp + 21600 + Math.random() * 21600, high));
  
  // Trade 3 : LOW (après-midi - 12:00-18:00)
  trades.push(createTrade(dayTimestamp + 43200 + Math.random() * 21600, low));
  
  // Trade 4 : CLOSE (fin de journée - 18:00-23:59)
  trades.push(createTrade(dayTimestamp + 64800 + Math.random() * 21600, actualClose));
  
  return trades;
}

function createTrade(timestamp, price) {
  // Volume aléatoire RÉALISTE pour un marché crypto
  const rand = Math.random();
  let amount;
  if (rand < 0.6) {
    amount = 1000 + Math.random() * 9000; // 60% : petits trades (1k-10k XRP)
  } else if (rand < 0.9) {
    amount = 10000 + Math.random() * 90000; // 30% : moyens (10k-100k XRP)
  } else {
    amount = 100000 + Math.random() * 400000; // 10% : gros whales (100k-500k XRP)
  }
  
  const txHash = crypto.randomBytes(32).toString('hex').toUpperCase();
  
  return {
    symbol: SYMBOL,
    base: 'XRP',
    counter: 'RLUSD',
    txHash: txHash,
    timestamp: new Date(timestamp * 1000),
    price: parseFloat(price.toFixed(6)),
    amount: parseFloat(amount.toFixed(6)),
    validated: true,
    synthetic: true,
    ledger_index: 100000000 + Math.floor(Math.random() * 1000000),
    txType: 'OfferCreate',
    tradeType: 'complete'
  };
}

async function run() {
  console.log(`
====================================================
📊 GÉNÉRATION DE TRADES XRP/RLUSD
====================================================
Période: ${DAYS_TO_GENERATE} jours
Trades/jour: ${TRADES_PER_DAY}
Total: ${DAYS_TO_GENERATE * TRADES_PER_DAY} trades
Prix: Clôture réelle CoinGecko
Ouverture: Clôture J-1 ±0.02%
====================================================
`);

  // Connect MongoDB
  await mongoClient.connect();
  if (!mongoClient.isConnected) throw new Error("Mongo connection failed");
  console.log("✅ MongoDB connecté");

  // Récupérer les prix de clôture historiques
  const historicalPrices = await fetchRealHistoricalPrices(DAYS_TO_GENERATE);
  
  const collection = mongoClient.db.collection("trades");
  
  const allTrades = [];
  let previousClose = null;
  
  console.log("\n🔄 Génération des trades...\n");
  
  for (let dayIndex = 0; dayIndex < historicalPrices.length; dayIndex++) {
    const priceData = historicalPrices[dayIndex];
    const dayTimestamp = priceData.timestamp;
    const close = priceData.closePrice;
    
    // Prix d'ouverture = clôture du jour précédent ±0.02%
    let open;
    if (previousClose === null) {
      // Premier jour : ouverture légèrement différente de la clôture
      const variation = (Math.random() - 0.5) * 0.0004; // ±0.02%
      open = close * (1 + variation);
    } else {
      const variation = (Math.random() - 0.5) * 0.0004; // ±0.02%
      open = previousClose * (1 + variation);
    }
    
    // Générer les 4 trades du jour (open, high, low, close)
    const dayTrades = generateDailyTrades(dayTimestamp, open, close);
    allTrades.push(...dayTrades);
    
    previousClose = close;
    
    const date = new Date(dayTimestamp * 1000).toISOString().split('T')[0];
    const progress = ((dayIndex + 1) / historicalPrices.length * 100).toFixed(1);
    console.log(`   📅 ${date} : ${TRADES_PER_DAY} trades | Open=$${open.toFixed(4)} Close=$${close.toFixed(4)} (${progress}%)`);
  }
  
  // Insérer tous les trades par batch
  console.log(`\n💾 Insertion de ${allTrades.length} trades dans MongoDB...`);
  
  const batchSize = 1000;
  let inserted = 0;
  
  for (let i = 0; i < allTrades.length; i += batchSize) {
    const batch = allTrades.slice(i, i + batchSize);
    await collection.insertMany(batch, { ordered: false });
    inserted += batch.length;
    const progress = (inserted / allTrades.length * 100).toFixed(1);
    process.stdout.write(`\r   💾 Insertion: ${inserted}/${allTrades.length} (${progress}%)`);
  }
  
  console.log(`\n
====================================================
✅ GÉNÉRATION TERMINÉE
====================================================
Trades insérés: ${allTrades.length}
Collection: trades
Période: ${DAYS_TO_GENERATE} jours
====================================================
`);

  // Stats finales
  const stats = await collection.aggregate([
    { $match: { symbol: SYMBOL } },
    { $group: {
      _id: null,
      total: { $sum: 1 },
      minPrice: { $min: "$price" },
      maxPrice: { $max: "$price" },
      avgPrice: { $avg: "$price" },
      totalVolume: { $sum: "$amount" }
    }}
  ]).toArray();
  
  if (stats.length > 0) {
    const s = stats[0];
    console.log(`
📊 STATISTIQUES:
   Total trades: ${s.total}
   Prix:
   ├─ Min: $${s.minPrice.toFixed(4)}
   ├─ Max: $${s.maxPrice.toFixed(4)}
   └─ Moyen: $${s.avgPrice.toFixed(4)}
   
   Volume total: ${(s.totalVolume / 1000000).toFixed(2)}M XRP
`);
  }

  await mongoClient.disconnect();
  console.log("🛑 MongoDB déconnecté");
}

run().catch(console.error);
