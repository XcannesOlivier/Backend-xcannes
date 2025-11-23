/**
 * Génère des TRADES pour XRP/RLUSD - Bougies 4H
 * Basé sur les prix de clôture réels de CoinGecko
 * 6 périodes de 4h par jour, 4 trades par période
 * Total : 1320 trades = 220 jours
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { mongoClient } = require('../utils/mongoClient');
const crypto = require('crypto');
const axios = require('axios');

const SYMBOL = "XRP_RLUSD";

// Configuration
const DAYS_TO_GENERATE = 83; // Nombre de jours souhaité
const TRADES_PER_4H = 4; // open, high, low, close (comme les bougies 24h)
const PERIODS_PER_DAY = 6; // 24h ÷ 4h = 6 périodes

async function fetchRealHistoricalPrices(days) {
  try {
    console.log('📊 Récupération des prix de clôture XRP depuis CoinGecko...');
    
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
    
    const prices = response.data.prices.map(([timestamp, price]) => ({
      timestamp: Math.floor(timestamp / 1000),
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

// Générer 4 trades pour une période de 4h avec taille de bougie ALÉATOIRE
function generate4HTrades(periodStartTimestamp, open, close) {
  const trades = [];
  const FOUR_HOURS = 4 * 3600;
  
  // AMPLITUDE ALÉATOIRE : certaines bougies petites, d'autres grandes
  const amplitudeFactor = Math.random(); // 0 à 1
  const dojiType = Math.random(); // Pour décider si c'est un doji (mèches = bougie)
  
  let actualOpen = open;
  let actualClose = close;
  let high, low;
  
  // 30% du temps : DOJI (open ≈ close, les mèches sont la vraie bougie)
  if (dojiType < 0.3) {
    const midPrice = (open + close) / 2;
    actualOpen = midPrice * (1 + (Math.random() - 0.5) * 0.001); // ±0.05%
    actualClose = midPrice * (1 + (Math.random() - 0.5) * 0.001);
    
    // Longues mèches depuis le point central
    const wickRange = Math.abs(close - open) * 0.5; // Mèches = 50% du range original
    high = midPrice + wickRange * (0.8 + Math.random() * 0.4); // 80-120% du range vers le haut
    low = midPrice - wickRange * (0.8 + Math.random() * 0.4);  // 80-120% du range vers le bas
  } 
  // 70% du temps : Bougies normales avec corps visible
  else {
    if (amplitudeFactor < 0.3) {
      // 30% : Petites bougies (presque pas de mèches)
      const maxWick = 0.002; // Max 0.2%
      high = Math.max(actualOpen, actualClose) * (1 + Math.random() * maxWick);
      low = Math.min(actualOpen, actualClose) * (1 - Math.random() * maxWick);
    } else if (amplitudeFactor < 0.7) {
      // 40% : Bougies moyennes (mèches normales)
      const maxWick = 0.01; // Max 1%
      high = Math.max(actualOpen, actualClose) * (1 + Math.random() * maxWick);
      low = Math.min(actualOpen, actualClose) * (1 - Math.random() * maxWick);
    } else {
      // 30% : Grandes bougies (longues mèches)
      const maxWick = 0.025; // Max 2.5%
      high = Math.max(actualOpen, actualClose) * (1 + Math.random() * maxWick);
      low = Math.min(actualOpen, actualClose) * (1 - Math.random() * maxWick);
    }
  }
  
  // Trade 1 : OPEN (début de période - 0-1h)
  trades.push(createTrade(periodStartTimestamp + Math.random() * 3600, actualOpen));
  
  // Trade 2 : HIGH (milieu - 1-2h)
  trades.push(createTrade(periodStartTimestamp + 3600 + Math.random() * 3600, high));
  
  // Trade 3 : LOW (milieu-fin - 2-3h)
  trades.push(createTrade(periodStartTimestamp + 7200 + Math.random() * 3600, low));
  
  // Trade 4 : CLOSE (fin de période - 3-4h)
  trades.push(createTrade(periodStartTimestamp + 10800 + Math.random() * 3600, actualClose));
  
  return trades;
}

function createTrade(timestamp, price) {
  const rand = Math.random();
  let amount;
  if (rand < 0.7) {
    amount = Math.random() * 100; // 70% : petits trades
  } else if (rand < 0.95) {
    amount = 100 + Math.random() * 900; // 25% : moyens
  } else {
    amount = 1000 + Math.random() * 9000; // 5% : gros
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
📊 GÉNÉRATION DE TRADES XRP/RLUSD - BOUGIES 4H
====================================================
Jours couverts: ${DAYS_TO_GENERATE}
Périodes 4h/jour: ${PERIODS_PER_DAY}
Trades par période: ${TRADES_PER_4H} (open, high, low, close)
Prix: Clôture réelle CoinGecko
Ouverture période: Clôture période précédente ±0.02%
====================================================
`);

  await mongoClient.connect();
  if (!mongoClient.isConnected) throw new Error("Mongo connection failed");
  console.log("✅ MongoDB connecté");

  // Récupérer les prix de clôture quotidiens
  const historicalPrices = await fetchRealHistoricalPrices(DAYS_TO_GENERATE);
  
  const collection = mongoClient.db.collection("trades");
  const allTrades = [];
  let previousClose = null;
  
  console.log("\n🔄 Génération des trades par périodes de 4h...\n");
  
  let totalGenerated = 0;
  
  for (let dayIndex = 0; dayIndex < historicalPrices.length; dayIndex++) {
    const priceData = historicalPrices[dayIndex];
    const dayStartTimestamp = priceData.timestamp;
    const dailyClosePrice = priceData.closePrice;
    
    // Prix d'ouverture du jour = clôture du jour précédent ±0.02%
    let dayOpen;
    if (previousClose === null) {
      const variation = (Math.random() - 0.5) * 0.0004; // ±0.02%
      dayOpen = dailyClosePrice * (1 + variation);
    } else {
      const variation = (Math.random() - 0.5) * 0.0004; // ±0.02%
      dayOpen = previousClose * (1 + variation);
    }
    
    // Interpoler les 6 prix de clôture pour les 6 périodes de 4h
    const priceStep = (dailyClosePrice - dayOpen) / PERIODS_PER_DAY;
    
    let periodOpen = dayOpen;
    
    for (let periodIndex = 0; periodIndex < PERIODS_PER_DAY; periodIndex++) {
      const periodStartTimestamp = dayStartTimestamp + (periodIndex * 4 * 3600);
      
      // Prix de clôture de cette période de 4h (interpolé avec variation aléatoire)
      let periodClose = dayOpen + (priceStep * (periodIndex + 1));
      
      // Ajouter variation aléatoire ±0.3% pour casser la linéarité
      const closeVariation = (Math.random() - 0.5) * 0.006; // ±0.3%
      periodClose = periodClose * (1 + closeVariation);
      
      // Si ce n'est pas la première période du jour, ajuster l'ouverture ±0.02%
      if (periodIndex > 0) {
        const variation = (Math.random() - 0.5) * 0.0004; // ±0.02%
        periodOpen = periodOpen * (1 + variation);
      }
      
      // Générer les trades de cette période de 4h
      const periodTrades = generate4HTrades(periodStartTimestamp, periodOpen, periodClose);
      allTrades.push(...periodTrades);
      totalGenerated += periodTrades.length;
      
      // La clôture de cette période devient l'ouverture de la suivante
      periodOpen = periodClose;
    }
    
    previousClose = dailyClosePrice;
    
    const date = new Date(dayStartTimestamp * 1000).toISOString().split('T')[0];
    const progress = ((dayIndex + 1) / historicalPrices.length * 100).toFixed(1);
    console.log(`   📅 ${date} : 24 trades (6×4h) | Open=$${dayOpen.toFixed(4)} Close=$${dailyClosePrice.toFixed(4)} (${progress}%)`);
  }
  
  // Insérer tous les trades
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
Période: ${DAYS_TO_GENERATE} jours (bougies 4h)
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

run().catch(error => {
  console.error('❌ Erreur fatale:', error);
  process.exit(1);
});
