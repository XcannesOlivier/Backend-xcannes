#!/usr/bin/env node
/**
 * Script de backfill : Récupération de l'historique Pyth Benchmarks
 * 
 * Remplit les collections MongoDB mongo_pyth_candles_* avec les données historiques
 * depuis l'API Pyth Benchmarks (https://benchmarks.pyth.network)
 * 
 * Usage:
 *   node scripts/manual/data/backfillPythHistory.js
 * 
 * Options:
 *   --dry-run    : Simule sans écrire dans MongoDB
 *   --pair=XXX   : Backfill une seule paire (ex: EUR_USD)
 *   --tf=1h      : Backfill un seul timeframe
 */

require('dotenv').config();
const https = require('https');
const { MongoClient } = require('mongodb');
const path = require('path');
const fs = require('fs');

// ═══════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.MONGODB_DB || 'xcannes_dex';
const PYTH_API = 'https://benchmarks.pyth.network/v1/shims/tradingview/history';
const REQUEST_DELAY = 500; // ms entre chaque requête (rate limiting)

// Charger la configuration depuis pythFeeds.json
const pythFeedsPath = path.join(__dirname, '../../../config/pythFeeds.json');
const pythFeedsData = JSON.parse(fs.readFileSync(pythFeedsPath, 'utf8'));

// Construire le mapping depuis pythFeeds.json
const SYMBOL_MAPPING = {};
pythFeedsData.feeds.forEach(feed => {
  SYMBOL_MAPPING[feed.symbol] = feed.pythSymbol;
});

console.log(`📋 Chargé ${Object.keys(SYMBOL_MAPPING).length} paires depuis pythFeeds.json\n`);

// Ancien mapping commenté pour référence (ne plus utilisé)
// Plan de backfill optimal (basé sur tests de disponibilité)
const BACKFILL_PLAN = {
  '1m':  { resolution: '1',   days: 2,   label: '2 jours' },
  '5m':  { resolution: '5',   days: 7,   label: '7 jours' },
  '15m': { resolution: '15',  days: 14,  label: '14 jours' },
  '1h':  { resolution: '60',  days: 365, label: '1 an' },
  '4h':  { resolution: '240', days: 365, label: '1 an' },
  '1d':  { resolution: 'D',   days: 365, label: '1 an' }
};

// ═══════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════

function log(msg, color = 'white') {
  const colors = {
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    gray: '\x1b[90m',
    white: '\x1b[37m'
  };
  console.log(`${colors[color] || ''}${msg}\x1b[0m`);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchPythHistory(pythSymbol, resolution, fromTs, toTs) {
  return new Promise((resolve, reject) => {
    const url = `${PYTH_API}?symbol=${pythSymbol}&resolution=${resolution}&from=${fromTs}&to=${toTs}`;
    
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode === 200) {
          try {
            const json = JSON.parse(data);
            resolve(json);
          } catch (err) {
            reject(new Error(`Parse error: ${err.message}`));
          }
        } else {
          reject(new Error(`HTTP ${res.statusCode}`));
        }
      });
    }).on('error', reject);
  });
}

function formatCandles(pythData, symbol) {
  if (!pythData.t || pythData.t.length === 0) {
    return [];
  }
  
  const candles = [];
  for (let i = 0; i < pythData.t.length; i++) {
    const timeValue = pythData.t[i];
    const timeMs = timeValue > 1e12 ? timeValue : timeValue * 1000;
    candles.push({
      symbol,
      time: pythData.t[i],
      timeDate: new Date(timeMs),
      open: parseFloat(pythData.o[i]),
      high: parseFloat(pythData.h[i]),
      low: parseFloat(pythData.l[i]),
      close: parseFloat(pythData.c[i]),
      volume: parseFloat(pythData.v?.[i] || 0)
    });
  }
  
  return candles;
}

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const singlePair = args.find(a => a.startsWith('--pair='))?.split('=')[1];
  const singleTf = args.find(a => a.startsWith('--tf='))?.split('=')[1];
  
  log('\n╔════════════════════════════════════════════════════════════╗', 'cyan');
  log('║      BACKFILL HISTORIQUE PYTH BENCHMARKS                   ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════╝', 'cyan');
  
  if (dryRun) {
    log('\n⚠️  MODE DRY-RUN : Aucune écriture MongoDB\n', 'yellow');
  }
  
  // Connexion MongoDB
  let mongoClient;
  let db;
  
  if (!dryRun) {
    log('\n📦 Connexion MongoDB...', 'blue');
    mongoClient = new MongoClient(MONGO_URI);
    await mongoClient.connect();
    db = mongoClient.db(DB_NAME);
    log('✅ Connecté à MongoDB\n', 'green');
  }
  
  // Filtrer les paires/timeframes
  const pairs = singlePair 
    ? [[singlePair, SYMBOL_MAPPING[singlePair]]]
    : Object.entries(SYMBOL_MAPPING);
  
  const timeframes = singleTf
    ? [[singleTf, BACKFILL_PLAN[singleTf]]]
    : Object.entries(BACKFILL_PLAN);
  
  // Stats
  let stats = {
    total: pairs.length * timeframes.length,
    success: 0,
    failed: 0,
    skipped: 0,
    totalCandles: 0
  };
  
  log(`📊 Plan de backfill :`);
  log(`   • ${pairs.length} paires`, 'gray');
  log(`   • ${timeframes.length} timeframes`, 'gray');
  log(`   • ${stats.total} requêtes totales\n`, 'gray');
  
  // Boucle principale
  for (const [symbol, pythSymbol] of pairs) {
    log(`\n${'═'.repeat(60)}`, 'cyan');
    log(`  ${symbol}`, 'cyan');
    log(`${'═'.repeat(60)}`, 'cyan');
    
    if (!pythSymbol) {
      log(`⚠️  Pas de mapping Pyth (skip)`, 'yellow');
      stats.skipped += timeframes.length;
      continue;
    }
    
    for (const [tf, config] of timeframes) {
      const now = Math.floor(Date.now() / 1000);
      const from = now - (config.days * 86400);
      
      process.stdout.write(`  ${tf.padEnd(4)} (${config.label}) : `);
      
      try {
        // Fetch depuis Pyth
        const data = await fetchPythHistory(pythSymbol, config.resolution, from, now);
        const candles = formatCandles(data, symbol);
        
        if (candles.length === 0) {
          log(`⚠️  0 bougies`, 'yellow');
          stats.skipped++;
          await sleep(REQUEST_DELAY);
          continue;
        }
        
        // Insérer dans MongoDB
        if (!dryRun) {
          const collection = db.collection(`mongo_pyth_candles_${tf}`);
          
          // Utiliser bulkWrite pour upsert (éviter doublons)
          const operations = candles.map(candle => ({
            updateOne: {
              filter: { symbol: candle.symbol, time: candle.time },
              update: { $set: candle },
              upsert: true
            }
          }));
          
          const result = await collection.bulkWrite(operations);
          const inserted = result.upsertedCount + result.modifiedCount;
          
          log(`✅ ${candles.length} bougies (${inserted} insérées)`, 'green');
        } else {
          log(`✅ ${candles.length} bougies (dry-run)`, 'green');
        }
        
        stats.success++;
        stats.totalCandles += candles.length;
        
      } catch (err) {
        log(`❌ ${err.message}`, 'red');
        stats.failed++;
      }
      
      // Rate limiting
      await sleep(REQUEST_DELAY);
    }
  }
  
  // Résumé final
  log('\n' + '═'.repeat(60), 'cyan');
  log('  RÉSUMÉ', 'cyan');
  log('═'.repeat(60), 'cyan');
  log(`✅ Succès       : ${stats.success}/${stats.total}`, 'green');
  log(`❌ Échecs       : ${stats.failed}/${stats.total}`, stats.failed > 0 ? 'red' : 'gray');
  log(`⏭️  Skip         : ${stats.skipped}/${stats.total}`, 'yellow');
  log(`📊 Total bougies : ${stats.totalCandles.toLocaleString()}`, 'blue');
  
  if (!dryRun) {
    log(`💾 Stockage      : ~${Math.round(stats.totalCandles * 150 / 1024 / 1024)} MB`, 'magenta');
  }
  
  // Cleanup
  if (mongoClient) {
    await mongoClient.close();
    log('\n✅ Déconnecté MongoDB', 'green');
  }
  
  log('\n🎉 Backfill terminé !\n', 'cyan');
  
  if (stats.failed > 0) {
    process.exit(1);
  }
}

// ═══════════════════════════════════════════════════════════════════
// EXECUTION
// ═══════════════════════════════════════════════════════════════════

if (require.main === module) {
  main().catch(err => {
    log(`\n❌ ERREUR FATALE : ${err.message}`, 'red');
    console.error(err);
    process.exit(1);
  });
}

module.exports = { SYMBOL_MAPPING, BACKFILL_PLAN };
