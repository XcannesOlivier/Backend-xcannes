#!/usr/bin/env node

/**
 * 🔄 XRPL Trade Backfill Script
 * 
 * Récupère l'historique des trades XRPL et remplit MongoDB
 * 
 * Usage:
 *   node scripts/backfillXrplTrades.js [options]
 * 
 * Options:
 *   --pair XRP_RLUSD            Paire à backfill (format: BASE_COUNTER)
 *   --hours 24                  Nombre d'heures d'historique (défaut: 24)
 *   --limit 1000                Limite de transactions par requête (défaut: 200)
 *   --all                       Backfill toutes les paires actives
 * 
 * Exemples:
 *   node scripts/backfillXrplTrades.js --pair XRP_RLUSD --hours 48
 *   node scripts/backfillXrplTrades.js --all --hours 12
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { Client } = require('xrpl');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');
const { parseAmount, calculatePrice } = require('../utils/xrplHelpers');

// Configuration
const XRPL_SERVER = process.env.XRPL_WS_URL || 'wss://s1.ripple.com';
const DEFAULT_HOURS = 24;
const DEFAULT_LIMIT = 200;
const MAX_RETRIES = 3;

// Parse arguments
const args = process.argv.slice(2);
const getArg = (name) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : null;
};
const hasFlag = (name) => args.includes(`--${name}`);

const targetPair = getArg('pair');
const hoursBack = parseInt(getArg('hours') || DEFAULT_HOURS, 10);
const txLimit = parseInt(getArg('limit') || DEFAULT_LIMIT, 10);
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
 * Récupère les transactions d'une paire depuis XRPL
 */
async function fetchTransactions(client, pair, sinceTimestamp, limit = DEFAULT_LIMIT) {
  const { base, counter, baseIssuer, counterIssuer } = pair;
  
  const takerGets = base === 'XRP'
    ? { currency: 'XRP' }
    : { currency: base, issuer: baseIssuer };
  
  const takerPays = counter === 'XRP'
    ? { currency: 'XRP' }
    : { currency: counter, issuer: counterIssuer };

  console.log(`📡 Requête XRPL pour ${base}/${counter}...`);

  let allTxs = [];
  let marker = undefined;
  let attempts = 0;

  while (attempts < MAX_RETRIES) {
    try {
      const request = {
        command: 'account_tx',
        account: counterIssuer || baseIssuer, // Gateway account
        ledger_index_min: -1,
        ledger_index_max: -1,
        limit,
      };

      if (marker) {
        request.marker = marker;
      }

      const response = await client.request(request);
      
      if (!response.result || !response.result.transactions) {
        console.warn(`⚠️  Pas de transactions dans la réponse`);
        break;
      }

      const txs = response.result.transactions;
      
      // Filtrer par date et type de transaction
      const filtered = txs.filter(tx => {
        if (!tx.tx || tx.tx.TransactionType !== 'Payment') return false;
        
        const txDate = tx.tx.date ? (tx.tx.date + 946684800) * 1000 : null;
        if (!txDate || txDate < sinceTimestamp) return false;
        
        return true;
      });

      allTxs = allTxs.concat(filtered);
      
      console.log(`   └─ ${filtered.length} txs récupérées (total: ${allTxs.length})`);

      // Si on a atteint la limite temporelle ou plus de marker
      if (!response.result.marker || filtered.length === 0) {
        break;
      }

      marker = response.result.marker;
      attempts = 0; // Reset attempts on success

    } catch (error) {
      attempts++;
      console.error(`❌ Erreur requête XRPL (tentative ${attempts}/${MAX_RETRIES}):`, error.message);
      
      if (attempts >= MAX_RETRIES) {
        throw error;
      }
      
      // Attendre avant retry
      await new Promise(resolve => setTimeout(resolve, 2000 * attempts));
    }
  }

  return allTxs;
}

/**
 * Normalise une transaction XRPL en trade
 */
function normalizeTransaction(tx, pair) {
  try {
    const { base, counter } = pair;
    const txData = tx.tx;
    const meta = tx.meta;

    if (!txData || !meta) return null;

    // Extraire montants
    const amount = parseAmount(txData.Amount);
    const deliveredAmount = meta.delivered_amount 
      ? parseAmount(meta.delivered_amount) 
      : amount;

    if (!amount || !deliveredAmount) return null;

    // Calculer prix
    const price = calculatePrice(deliveredAmount, amount);
    if (!price || price <= 0) return null;

    // Déterminer side (simplifié)
    const side = amount.currency === base ? 'buy' : 'sell';

    // Timestamp
    const timestamp = txData.date 
      ? new Date((txData.date + 946684800) * 1000)
      : new Date();

    return {
      pair: `${base}/${counter}`,
      symbol: `${base}_${counter}`,
      price: parseFloat(price.toFixed(8)),
      amount: parseFloat(deliveredAmount.value),
      total: parseFloat((price * parseFloat(deliveredAmount.value)).toFixed(8)),
      side,
      txHash: txData.hash,
      account: txData.Account,
      timestamp,
      source: 'backfill',
      ledgerIndex: tx.ledger_index || null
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

  const collection = db.collection('trades');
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

  const { insertCandle } = require('../utils/mongoClient');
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
    for (const candle of candles) {
      try {
        await insertCandle(interval, candle);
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
    candles.push({
      pair: `${pair.base}/${pair.counter}`,
      symbol: `${pair.base}_${pair.counter}`,
      interval,
      timestamp: new Date(parseInt(bucketTs)),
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
async function backfillPair(client, db, pair, hoursBack) {
  const { base, counter } = pair;
  console.log(`\n🔄 Backfill ${base}/${counter} (${hoursBack}h)...`);

  const sinceTimestamp = Date.now() - (hoursBack * 60 * 60 * 1000);

  try {
    // 1. Récupérer transactions
    const transactions = await fetchTransactions(client, pair, sinceTimestamp, txLimit);
    console.log(`✅ ${transactions.length} transactions récupérées`);

    if (transactions.length === 0) {
      console.log(`   └─ Aucune transaction à traiter`);
      return;
    }

    // 2. Normaliser
    console.log(`📋 Normalisation des transactions...`);
    const trades = transactions
      .map(tx => normalizeTransaction(tx, pair))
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
    console.log('Usage: node scripts/backfillXrplTrades.js --pair XRP_RLUSD --hours 24');
    console.log('   ou: node scripts/backfillXrplTrades.js --all --hours 12\n');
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
  console.log(`   ├─ Limite/requête: ${txLimit}`);
  console.log(`   └─ Serveur XRPL: ${XRPL_SERVER}\n`);

  let client;
  let db;

  try {
    // Connexion XRPL
    console.log(`🔌 Connexion à XRPL...`);
    client = new Client(XRPL_SERVER);
    await client.connect();
    console.log(`✅ Connecté à ${XRPL_SERVER}\n`);

    // Connexion MongoDB
    console.log(`🔌 Connexion à MongoDB...`);
    db = await mongoClient.connect();
    console.log(`✅ MongoDB connecté\n`);

    // Backfill chaque paire
    for (const pair of pairsToBackfill) {
      await backfillPair(client, db, pair, hoursBack);
      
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
    if (client && client.isConnected()) {
      console.log(`🔌 Déconnexion XRPL...`);
      await client.disconnect();
    }
    if (db) {
      console.log(`🔌 Déconnexion MongoDB...`);
      await mongoClient.close();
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
