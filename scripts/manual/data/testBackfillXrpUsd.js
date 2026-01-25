#!/usr/bin/env node
/**
 * Backfill XRP/USD depuis Pyth Network vers collections XRPL
 * 
 * Récupère l'historique XRP/USD depuis le 24 décembre 2024 depuis Pyth Network
 * et l'insère dans les collections mongo_xrpl_candles_* avec le symbol XRP_RLUSD
 * 
 * Usage:
 *   node scripts/manual/data/testBackfillXrpUsd.js
 * 
 * Options:
 *   --dry-run    : Simule sans écrire dans MongoDB
 *   --tf=1h      : Backfill un seul timeframe (défaut: tous)
 */

require('dotenv').config();
const https = require('https');
const { MongoClient } = require('mongodb');

// ═══════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.MONGODB_DB || 'xcannes_dex';
const PYTH_API = 'https://benchmarks.pyth.network/v1/shims/tradingview/history';
const REQUEST_DELAY = 500; // ms entre chaque requête (rate limiting)

// XRP/USD sur Pyth Network -> XRP_RLUSD dans collections XRPL
const PYTH_SYMBOL = 'Crypto.XRP/USD';
const TARGET_SYMBOL = 'XRP_RLUSD';  // Nom dans les collections XRPL

// Date de début : 24 décembre 2024 00:00:00 UTC
const START_DATE = new Date('2024-12-24T00:00:00Z');
const START_TIMESTAMP = Math.floor(START_DATE.getTime() / 1000);

// Plan de backfill pour XRP/USD -> XRP_RLUSD (collections XRPL)
const BACKFILL_PLAN = {
  '1m':  { resolution: '1',   label: '1 minute' },
  '5m':  { resolution: '5',   label: '5 minutes' },
  '15m': { resolution: '15',  label: '15 minutes' },
  '1h':  { resolution: '60',  label: '1 heure' },
  '4h':  { resolution: '240', label: '4 heures' },
  '1d':  { resolution: 'D',   label: '1 jour' }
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
    
    log(`   📡 GET ${url}`, 'gray');
    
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
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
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
  const now = new Date();
  
  for (let i = 0; i < pythData.t.length; i++) {
    const timeValue = pythData.t[i];
    const timeMs = timeValue > 1e12 ? timeValue : timeValue * 1000;
    // Format XRPL : utilise lastUpdate au lieu de timestamp
    candles.push({
      symbol,
      time: pythData.t[i],
      timeDate: new Date(timeMs),
      open: parseFloat(pythData.o[i]),
      high: parseFloat(pythData.h[i]),
      low: parseFloat(pythData.l[i]),
      close: parseFloat(pythData.c[i]),
      volume: parseFloat(pythData.v?.[i] || 0),
      lastUpdate: now  // Format XRPL
    });
  }
  
  return candles;
}

function formatDate(timestamp) {
  return new Date(timestamp * 1000).toISOString().replace('T', ' ').substring(0, 19);
}

// ═══════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const singleTf = args.find(a => a.startsWith('--tf='))?.split('=')[1];
  
  const now = Math.floor(Date.now() / 1000);
  const daysSince = Math.floor((now - START_TIMESTAMP) / 86400);
  
  log('\n╔════════════════════════════════════════════════════════════╗', 'cyan');
  log('║   BACKFILL XRP/USD (Pyth) → XRP_RLUSD (Collections XRPL) ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════╝', 'cyan');
  log(`\n📅 Période de backfill :`, 'blue');
  log(`   • Début : ${formatDate(START_TIMESTAMP)} UTC`, 'gray');
  log(`   • Fin   : ${formatDate(now)} UTC`, 'gray');
  log(`   • Durée : ${daysSince} jours\n`, 'gray');
  
  if (dryRun) {
    log('⚠️  MODE DRY-RUN : Aucune écriture MongoDB\n', 'yellow');
  }
  
  // Connexion MongoDB
  let mongoClient;
  let db;
  
  if (!dryRun) {
    log('📦 Connexion MongoDB...', 'blue');
    mongoClient = new MongoClient(MONGO_URI);
    await mongoClient.connect();
    db = mongoClient.db(DB_NAME);
    log('✅ Connecté à MongoDB\n', 'green');
  }
  
  // Filtrer les timeframes
  const timeframes = singleTf
    ? [[singleTf, BACKFILL_PLAN[singleTf]]]
    : Object.entries(BACKFILL_PLAN);
  
  // Stats
  let stats = {
    total: timeframes.length,
    success: 0,
    failed: 0,
    totalCandles: 0,
    byTimeframe: {}
  };
  
  log(`${'═'.repeat(60)}`, 'cyan');
  log(`  ${PYTH_SYMBOL} → ${TARGET_SYMBOL}`, 'cyan');
  log(`${'═'.repeat(60)}`, 'cyan');
  
  // Boucle sur les timeframes
  for (const [tf, config] of timeframes) {
    process.stdout.write(`\n  ${tf.padEnd(4)} (${config.label}) :`);
    
    try {
      // Fetch depuis Pyth
      const data = await fetchPythHistory(PYTH_SYMBOL, config.resolution, START_TIMESTAMP, now);
      const candles = formatCandles(data, TARGET_SYMBOL);  // Utilise TARGET_SYMBOL (XRP_RLUSD)
      
      if (candles.length === 0) {
        log(` ⚠️  0 bougies`, 'yellow');
        stats.failed++;
        stats.byTimeframe[tf] = { candles: 0, inserted: 0 };
        await sleep(REQUEST_DELAY);
        continue;
      }
      
      // Afficher quelques infos sur les données
      const firstCandle = candles[0];
      const lastCandle = candles[candles.length - 1];
      
      log(` ✅ ${candles.length} bougies récupérées`, 'green');
      log(`      ├─ Première : ${formatDate(firstCandle.time)} - Close: $${firstCandle.close.toFixed(4)}`, 'gray');
      log(`      ├─ Dernière : ${formatDate(lastCandle.time)} - Close: $${lastCandle.close.toFixed(4)}`, 'gray');
      log(`      └─ Prix min/max : $${Math.min(...candles.map(c => c.low)).toFixed(4)} / $${Math.max(...candles.map(c => c.high)).toFixed(4)}`, 'gray');
      
      // Insérer dans MongoDB (collections XRPL)
      if (!dryRun) {
        const collection = db.collection(`mongo_xrpl_candles_${tf}`);
        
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
        
        log(`      💾 ${inserted} bougies insérées/mises à jour dans mongo_xrpl_candles_${tf}`, 'blue');
        
        stats.byTimeframe[tf] = { candles: candles.length, inserted };
      } else {
        stats.byTimeframe[tf] = { candles: candles.length, inserted: 0 };
      }
      
      stats.success++;
      stats.totalCandles += candles.length;
      
    } catch (err) {
      log(` ❌ ${err.message}`, 'red');
      stats.failed++;
      stats.byTimeframe[tf] = { candles: 0, inserted: 0, error: err.message };
    }
    
    // Rate limiting
    await sleep(REQUEST_DELAY);
  }
  
  // Résumé final
  log('\n' + '═'.repeat(60), 'cyan');
  log('  RÉSUMÉ', 'cyan');
  log('═'.repeat(60), 'cyan');
  log(`✅ Succès       : ${stats.success}/${stats.total}`, 'green');
  log(`❌ Échecs       : ${stats.failed}/${stats.total}`, stats.failed > 0 ? 'red' : 'gray');
  log(`📊 Total bougies : ${stats.totalCandles.toLocaleString()}`, 'blue');
  
  if (!dryRun && stats.totalCandles > 0) {
    log(`💾 Stockage      : ~${Math.round(stats.totalCandles * 150 / 1024)} KB`, 'magenta');
  }
  
  log('\n📈 Détails par timeframe :', 'blue');
  for (const [tf, data] of Object.entries(stats.byTimeframe)) {
    if (data.error) {
      log(`   ${tf.padEnd(4)} : ❌ ${data.error}`, 'red');
    } else {
      const insertInfo = dryRun ? '' : ` (${data.inserted} insérées)`;
      log(`   ${tf.padEnd(4)} : ${data.candles} bougies${insertInfo}`, 'gray');
    }
  }
  
  // Cleanup
  if (mongoClient) {
    await mongoClient.close();
    log('\n✅ Déconnecté MongoDB', 'green');
  }
  
  log('\n🎉 Backfill XRP/USD → XRP_RLUSD terminé !\n', 'cyan');
  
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
