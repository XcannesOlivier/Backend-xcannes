#!/usr/bin/env node

/**
 * 🔄 XRPL Trade Backfill Script
 * 
 * Récupère l'historique des trades XRPL et remplit MongoDB
 * 
 * Usage:
 *   node scripts/manual/data/backfillXrplTrades.js [options]
 * 
 * Options:
 *   --pair XRP_RLUSD            Paire à backfill (format: BASE_COUNTER)
 *   --hours 24                  Nombre d'heures d'historique (défaut: 24)
 *   --all                       Backfill toutes les paires actives
 * 
 * Exemples:
 *   node scripts/manual/data/backfillXrplTrades.js --pair XRP_RLUSD --hours 48
 *   node scripts/manual/data/backfillXrplTrades.js --all --hours 12
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });
const axios = require('axios');
const { mongoClient } = require('../../../utils/mongoClient');
const settings = require('../../../config/settings.json');

// Configuration
const XRPSCAN_API = 'https://api.xrpscan.com/api/v1';
const DEFAULT_HOURS = 24;

// Parse arguments
const args = process.argv.slice(2);
const getArg = (name) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : null;
};
const hasFlag = (name) => args.includes(`--${name}`);

const targetPair = getArg('pair');
const hoursBack = parseInt(getArg('hours') || DEFAULT_HOURS, 10);
const backfillAll = hasFlag('all');

// Statistiques
const stats = {
  processed: 0,
  inserted: 0,
  duplicates: 0,
  errors: 0,
  startTime: Date.now()
};

/**
 * Récupère les transactions depuis XRPScan API avec pagination
 */
async function fetchTransactionsFromXRPScan(pair, targetCount = 5000) {
  const { counterIssuer } = pair;
  
  if (!counterIssuer) {
    console.log('   ⚠️  Pas d\'issuer, impossible de récupérer les transactions');
    return [];
  }

  console.log(`📡 Requête XRPScan API pour ${pair.base}/${pair.counter}...`);
  console.log(`   └─ Issuer: ${counterIssuer}`);
  console.log(`   └─ Objectif: ${targetCount} transactions`);

  let allFiltered = [];
  let marker = null;
  let page = 0;
  const maxPages = 200; // Max 200 pages = 5000 txs

  try {
    while (page < maxPages && allFiltered.length < targetCount) {
      const params = {
        type: 'OfferCreate',
        limit: 25
      };
      
      if (marker) {
        params.marker = marker;
      }

      const response = await axios.get(`${XRPSCAN_API}/account/${counterIssuer}/transactions`, {
        params,
        timeout: 30000
      });

      if (!response.data || !response.data.transactions || response.data.transactions.length === 0) {
        break;
      }

      const txs = response.data.transactions;
      
      // Filtrer pour ne garder que celles impliquant notre paire
      const filtered = txs.filter(tx => {
        const takerGets = tx.TakerGets;
        const takerPays = tx.TakerPays;
        
        if (!takerGets || !takerPays) return false;
        
        // Vérifier XRP <-> RLUSD uniquement
        const isXRPGets = takerGets.currency === 'XRP' || typeof takerGets === 'number';
        const isXRPPays = takerPays.currency === 'XRP' || typeof takerPays === 'number';
        const isRLUSDGets = takerGets.issuer === counterIssuer;
        const isRLUSDPays = takerPays.issuer === counterIssuer;
        
        return (isXRPGets && isRLUSDPays) || (isRLUSDGets && isXRPPays);
      });
      
      allFiltered = allFiltered.concat(filtered);
      
      page++;
      if (page % 10 === 0) {
        console.log(`   └─ Page ${page}: ${allFiltered.length} XRP/RLUSD trouvés...`);
      }

      // Vérifier s'il y a un marker pour la page suivante
      marker = response.data.marker;
      if (!marker) {
        break;
      }

      // Petit délai pour ne pas surcharger l'API
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    console.log(`   └─ Total: ${allFiltered.length} transactions XRP/RLUSD (${page} pages scannées)`);
    return allFiltered;

  } catch (error) {
    console.error(`❌ Erreur XRPScan API:`, error.message);
    return allFiltered; // Retourner ce qu'on a déjà récupéré
  }
}

/**
 * Normalise une transaction XRPScan en trade
 */
function normalizeXRPScanTransaction(tx, pair) {
  try {
    const { base, counter, counterIssuer } = pair;
    
    const takerGets = tx.TakerGets;
    const takerPays = tx.TakerPays;
    
    if (!takerGets || !takerPays) return null;
    
    // Vérifier si c'est bien XRP/RLUSD
    const isXRPGets = takerGets.currency === 'XRP' || typeof takerGets === 'number';
    const isXRPPays = takerPays.currency === 'XRP' || typeof takerPays === 'number';
    const isRLUSDGets = takerGets.issuer === counterIssuer;
    const isRLUSDPays = takerPays.issuer === counterIssuer;
    
    if (!((isXRPGets && isRLUSDPays) || (isRLUSDGets && isXRPPays))) {
      return null; // Pas notre paire
    }
    
    // Parser les montants
    let xrpAmount, rlusdAmount, side;
    
    if (isXRPGets && isRLUSDPays) {
      // TakerGets = XRP (en drops), TakerPays = RLUSD
      xrpAmount = typeof takerGets === 'number' 
        ? takerGets / 1000000 
        : parseFloat(takerGets.value) / 1000000;
      rlusdAmount = parseFloat(takerPays.value);
      side = 'buy'; // Maker veut acheter XRP
    } else {
      // TakerGets = RLUSD, TakerPays = XRP (en drops)
      xrpAmount = typeof takerPays === 'number' 
        ? takerPays / 1000000 
        : parseFloat(takerPays.value) / 1000000;
      rlusdAmount = parseFloat(takerGets.value);
      side = 'sell'; // Maker veut vendre XRP
    }
    
    if (xrpAmount <= 0 || rlusdAmount <= 0) return null;
    
    const price = rlusdAmount / xrpAmount;
    
    return {
      pair: `${base}/${counter}`,
      symbol: `${base}_${counter}`,
      price: parseFloat(price.toFixed(8)),
      amount: parseFloat(xrpAmount.toFixed(6)),
      total: parseFloat(rlusdAmount.toFixed(6)),
      side,
      txHash: tx.hash,
      account: tx.Account,
      timestamp: new Date(tx.date),
      source: 'backfill',
      ledgerIndex: tx.ledger_index || tx.inLedger
    };
  } catch (error) {
    console.warn(`⚠️  Erreur normalisation tx:`, error.message);
    return null;
  }
}

/**
 * Insère les trades dans MongoDB (évite doublons)
 */
async function insertTrades(db, trades) {
  if (!trades || trades.length === 0) return;

  const collection = db.collection('mongo_xrpl_trades');
  let inserted = 0;
  let duplicates = 0;

  for (const trade of trades) {
    try {
      // Vérifier si existe déjà
      const existing = await collection.findOne({ txHash: trade.txHash });
      
      if (existing) {
        duplicates++;
        continue;
      }

      // Insérer
      await collection.insertOne({
        ...trade,
        createdAt: new Date()
      });

      inserted++;
      stats.inserted++;

    } catch (error) {
      if (error.code === 11000) {
        // Duplicate key
        duplicates++;
        stats.duplicates++;
      } else {
        console.error(`❌ Erreur insertion trade:`, error.message);
        stats.errors++;
      }
    }
  }

  stats.duplicates += duplicates;
  return { inserted, duplicates };
}

/**
 * Génère les bougies à partir des trades
 */
async function generateCandles(db, trades, pair) {
  if (!trades || trades.length === 0) return;

  const intervals = ['1m', '5m', '15m', '1h'];

  console.log(`📊 Génération des bougies pour ${trades.length} trades...`);

  // Grouper par intervalle
  const candlesByInterval = {};
  
  for (const interval of intervals) {
    const candles = await aggregateTradesToCandles(trades, interval, pair);
    candlesByInterval[interval] = candles;
  }

  // Insérer les bougies
  for (const [interval, candles] of Object.entries(candlesByInterval)) {
    const collectionName = `mongo_xrpl_candles_${interval}`;
    const collection = db.collection(collectionName);
    
    for (const candle of candles) {
      try {
        const symbol = `${pair.base}_${pair.counter}`;
        await collection.updateOne(
          { symbol, time: candle.time },
          {
            $set: {
              time: candle.time,
              timeDate: candle.timeDate,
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
      } catch (error) {
        // Ignorer erreurs de doublons
        if (error.code !== 11000) {
          console.warn(`⚠️  Erreur insertion candle ${interval}:`, error.message);
        }
      }
    }
    console.log(`   ├─ ${interval}: ${candles.length} bougies générées`);
  }
}

/**
 * Agrège les trades en bougies
 */
async function aggregateTradesToCandles(trades, interval, pair) {
  const intervalMs = {
    '1m': 60 * 1000,
    '5m': 5 * 60 * 1000,
    '15m': 15 * 60 * 1000,
    '1h': 60 * 60 * 1000,
  }[interval];

  if (!intervalMs) return [];

  // Grouper par timestamp arrondi
  const groups = {};

  for (const trade of trades) {
    const ts = new Date(trade.timestamp).getTime();
    const bucketTs = Math.floor(ts / intervalMs) * intervalMs;

    if (!groups[bucketTs]) {
      groups[bucketTs] = {
        trades: [],
        open: trade.price,
        high: trade.price,
        low: trade.price,
        close: trade.price,
        volume: 0,
      };
    }

    const bucket = groups[bucketTs];
    bucket.trades.push(trade);
    bucket.high = Math.max(bucket.high, trade.price);
    bucket.low = Math.min(bucket.low, trade.price);
    bucket.close = trade.price;
    bucket.volume += trade.amount;
  }

  // Convertir en format candle
  const candles = [];
  for (const [bucketTs, data] of Object.entries(groups)) {
    const bucketMs = parseInt(bucketTs, 10);
    const time = Math.floor(bucketMs / 1000);
    candles.push({
      pair: `${pair.base}/${pair.counter}`,
      symbol: `${pair.base}_${pair.counter}`,
      interval,
      time,
      timeDate: new Date(bucketMs),
      timestamp: new Date(bucketMs),
      open: data.open,
      high: data.high,
      low: data.low,
      close: data.close,
      volume: data.volume,
      trades: data.trades.length,
      source: 'backfill'
    });
  }

  return candles.sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Backfill une paire
 */
async function backfillPair(db, pair, hoursBack) {
  const { base, counter } = pair;
  console.log(`\n🔄 Backfill ${base}/${counter} (${hoursBack}h)...`);

  try {
    // 1. Récupérer transactions depuis XRPScan
    const transactions = await fetchTransactionsFromXRPScan(pair, 1000);
    
    if (!transactions || transactions.length === 0) {
      console.log(`   └─ Aucune transaction trouvée`);
      return;
    }

    // 2. Normaliser
    console.log(`📋 Normalisation des transactions...`);
    const trades = transactions
      .map(tx => normalizeXRPScanTransaction(tx, pair))
      .filter(Boolean)
      .sort((a, b) => a.timestamp - b.timestamp);

    console.log(`   └─ ${trades.length} trades valides`);
    stats.processed += trades.length;

    if (trades.length === 0) {
      console.log(`   └─ Aucun trade valide à insérer`);
      return;
    }

    // 3. Insérer dans MongoDB
    console.log(`💾 Insertion dans MongoDB...`);
    const { inserted, duplicates } = await insertTrades(db, trades);
    console.log(`   └─ ${inserted} insérés, ${duplicates} doublons ignorés`);

    // 4. Générer bougies
    if (inserted > 0) {
      await generateCandles(db, trades, pair);
    }

    console.log(`✅ Backfill ${base}/${counter} terminé`);

  } catch (error) {
    console.error(`❌ Erreur backfill ${base}/${counter}:`, error.message);
    stats.errors++;
    throw error;
  }
}

/**
 * Main
 */
async function main() {
  console.log('\n╔═══════════════════════════════════════════╗');
  console.log('║   🔄 XRPL Trade Backfill Script          ║');
  console.log('╚═══════════════════════════════════════════╝\n');

  // Validation arguments
  if (!backfillAll && !targetPair) {
    console.error('❌ Erreur: Spécifier --pair XRP_RLUSD ou --all\n');
    console.log('Usage: node scripts/manual/data/backfillXrplTrades.js --pair XRP_RLUSD --hours 24');
    console.log('   ou: node scripts/manual/data/backfillXrplTrades.js --all --hours 12\n');
    process.exit(1);
  }

  // Trouver paires à backfill
  const pairsToBackfill = backfillAll
    ? settings.pairs.filter(p => p.active)
    : settings.pairs.filter(p => `${p.base}_${p.counter}` === targetPair);

  if (pairsToBackfill.length === 0) {
    console.error(`❌ Aucune paire trouvée`);
    process.exit(1);
  }

  console.log(`📊 Configuration:`);
  console.log(`   ├─ Paires: ${pairsToBackfill.map(p => `${p.base}/${p.counter}`).join(', ')}`);
  console.log(`   ├─ Historique: ${hoursBack}h`);
  console.log(`   └─ API: ${XRPSCAN_API}\n`);

  let db;

  try {
    // Connexion MongoDB
    console.log(`🔌 Connexion à MongoDB...`);
    db = await mongoClient.connect();
    console.log(`✅ MongoDB connecté\n`);

    // Backfill chaque paire
    for (const pair of pairsToBackfill) {
      await backfillPair(db, pair, hoursBack);
      
      // Pause entre paires pour ne pas surcharger
      if (pairsToBackfill.length > 1) {
        console.log(`⏳ Pause 2s...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    // Statistiques finales
    const duration = ((Date.now() - stats.startTime) / 1000).toFixed(1);
    console.log(`\n╔═══════════════════════════════════════════╗`);
    console.log(`║   📊 STATISTIQUES FINALES                ║`);
    console.log(`╠═══════════════════════════════════════════╣`);
    console.log(`║   Trades traités:    ${String(stats.processed).padStart(18)} ║`);
    console.log(`║   Trades insérés:    ${String(stats.inserted).padStart(18)} ║`);
    console.log(`║   Doublons ignorés:  ${String(stats.duplicates).padStart(18)} ║`);
    console.log(`║   Erreurs:           ${String(stats.errors).padStart(18)} ║`);
    console.log(`║   Durée:             ${String(duration + 's').padStart(18)} ║`);
    console.log(`╚═══════════════════════════════════════════╝\n`);

  } catch (error) {
    console.error(`\n❌ Erreur fatale:`, error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    // Cleanup
    if (db) {
      console.log(`🔌 Déconnexion MongoDB...`);
      await mongoClient.disconnect();
    }
  }

  console.log(`✅ Script terminé avec succès\n`);
  process.exit(0);
}

// Gestion signaux
process.on('SIGINT', async () => {
  console.log(`\n⚠️  Interruption détectée, nettoyage...`);
  process.exit(0);
});

process.on('unhandledRejection', (error) => {
  console.error(`\n❌ Promesse rejetée non gérée:`, error);
  process.exit(1);
});

// Lancer
main();
