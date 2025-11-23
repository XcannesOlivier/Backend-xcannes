/**
 * Génère des TRADES pour XRP/RLUSD - Bougies 4H
 * BASÉ SUR LES VRAIS PRIX HORAIRES de CoinGecko
 * Groupés par périodes de 4h avec OHLC réels
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { mongoClient } = require('../utils/mongoClient');
const crypto = require('crypto');
const axios = require('axios');

const SYMBOL = "XRP_RLUSD";
const DAYS_TO_GENERATE = 83;
const TRADES_PER_4H = 4; // open, high, low, close

// Récupérer les prix HORAIRES depuis CoinGecko
async function fetchHourlyPrices(days) {
  try {
    console.log(`📡 Récupération des données horaires CoinGecko (${days} jours)...`);
    
    const response = await axios.get('https://api.coingecko.com/api/v3/coins/ripple/market_chart', {
      params: {
        vs_currency: 'usd',
        days: days
      }
    });
    
    const prices = response.data.prices; // [[timestamp_ms, price], ...]
    console.log(`   ✅ ${prices.length} points horaires récupérés`);
    
    // Grouper par périodes de 4h
    const periods4h = [];
    for (let i = 0; i < prices.length - 4; i += 4) {
      const periodPrices = prices.slice(i, i + 4);
      
      const open = periodPrices[0][1];
      const close = periodPrices[3][1];
      const high = Math.max(...periodPrices.map(p => p[1]));
      const low = Math.min(...periodPrices.map(p => p[1]));
      
      periods4h.push({
        timestamp: Math.floor(periodPrices[0][0] / 1000),
        open,
        high,
        low,
        close
      });
    }
    
    console.log(`   ✅ ${periods4h.length} périodes de 4h créées`);
    console.log(`   Prix min: $${Math.min(...periods4h.map(p => p.low)).toFixed(4)}`);
    console.log(`   Prix max: $${Math.max(...periods4h.map(p => p.high)).toFixed(4)}\n`);
    
    return periods4h;
    
  } catch (error) {
    console.error('❌ Erreur CoinGecko:', error.message);
    throw error;
  }
}

// Générer 4 trades pour une période de 4h à partir de OHLC réels
function generate4HTrades(periodData) {
  const trades = [];
  const FOUR_HOURS = 4 * 3600;
  const { timestamp, open, high, low, close } = periodData;
  
  // Trade 1 : OPEN (début - 0-1h)
  trades.push(createTrade(timestamp + Math.random() * 3600, open));
  
  // Trade 2 : HIGH (milieu - 1-2h)
  trades.push(createTrade(timestamp + 3600 + Math.random() * 3600, high));
  
  // Trade 3 : LOW (milieu-fin - 2-3h)
  trades.push(createTrade(timestamp + 7200 + Math.random() * 3600, low));
  
  // Trade 4 : CLOSE (fin - 3-4h)
  trades.push(createTrade(timestamp + 10800 + Math.random() * 3600, close));
  
  return trades;
}

function createTrade(timestamp, price) {
  const rand = Math.random();
  let amount;
  if (rand < 0.6) {
    amount = 1000 + Math.random() * 9000; // 60% : petits trades (1k-10k XRP)
  } else if (rand < 0.9) {
    amount = 10000 + Math.random() * 90000; // 30% : moyens (10k-100k XRP)
  } else {
    amount = 100000 + Math.random() * 400000; // 10% : gros whales (100k-500k XRP)
  }

  const txHash = crypto.createHash('sha256')
    .update(`${SYMBOL}_${timestamp}_${price}_${amount}_${Math.random()}`)
    .digest('hex')
    .toUpperCase();

  return {
    symbol: SYMBOL,
    base: "XRP",
    counter: "RLUSD",
    txHash: txHash,
    timestamp: new Date(timestamp * 1000),
    price: price,
    amount: amount,
    validated: true,
    synthetic: true,
    ledger_index: 90000000 + Math.floor(Math.random() * 10000000),
    txType: "OfferCreate",
    tradeType: "complete"
  };
}

async function generateSyntheticHistory() {
  try {
    await mongoClient.connect();
    console.log('✅ MongoDB connecté\n');
    
    const periods4h = await fetchHourlyPrices(DAYS_TO_GENERATE);
    
    const collection = mongoClient.db.collection("trades");
    const allTrades = [];
    
    console.log("\n🔄 Génération des trades par périodes de 4h...\n");
    
    for (let i = 0; i < periods4h.length; i++) {
      const period = periods4h[i];
      const periodTrades = generate4HTrades(period);
      allTrades.push(...periodTrades);
      
      if ((i + 1) % 60 === 0 || i === periods4h.length - 1) {
        const date = new Date(period.timestamp * 1000).toISOString().split('T')[0];
        const progress = ((i + 1) / periods4h.length * 100).toFixed(1);
        console.log(`   📅 ${date} : ${i + 1}/${periods4h.length} périodes (${progress}%)`);
      }
    }
    
    console.log(`\n💾 Insertion de ${allTrades.length} trades dans MongoDB...`);
    
    let inserted = 0;
    for (const trade of allTrades) {
      try {
        await collection.insertOne(trade);
        inserted++;
        if (inserted % 500 === 0) {
          console.log(`   💾 Insertion: ${inserted}/${allTrades.length} (${(inserted/allTrades.length*100).toFixed(1)}%)`);
        }
      } catch (err) {
        if (err.code !== 11000) {
          console.error('Erreur insertion:', err.message);
        }
      }
    }
    
    const stats = await collection.aggregate([
      { $match: { symbol: SYMBOL } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          minPrice: { $min: "$price" },
          maxPrice: { $max: "$price" },
          avgPrice: { $avg: "$price" },
          totalVolume: { $sum: "$amount" }
        }
      }
    ]).toArray();
    
    console.log("\n====================================================");
    console.log("✅ GÉNÉRATION TERMINÉE");
    console.log("====================================================");
    console.log(`Trades insérés: ${inserted}`);
    console.log(`Collection: trades`);
    console.log(`Période: ${periods4h.length} bougies 4h (${DAYS_TO_GENERATE} jours)`);
    console.log("====================================================\n");
    
    if (stats.length > 0) {
      const s = stats[0];
      console.log("📊 STATISTIQUES:");
      console.log(`   Total trades: ${s.count}`);
      console.log(`   Prix:`);
      console.log(`   ├─ Min: $${s.minPrice.toFixed(4)}`);
      console.log(`   ├─ Max: $${s.maxPrice.toFixed(4)}`);
      console.log(`   └─ Moyen: $${s.avgPrice.toFixed(4)}`);
      console.log(`   `);
      console.log(`   Volume total: ${(s.totalVolume / 1000000).toFixed(2)}M XRP\n`);
    }
    
  } catch (error) {
    console.error('❌ Erreur:', error);
  } finally {
    await mongoClient.disconnect();
    console.log('🛑 MongoDB déconnecté');
  }
}

generateSyntheticHistory();
