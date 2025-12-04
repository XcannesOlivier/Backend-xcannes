#!/usr/bin/env node
/**
 * Script de backfill : Récupération de l'historique Pyth Benchmarks
 * 
 * Remplit les collections MongoDB pyth_candles_* avec les données historiques
 * depuis l'API Pyth Benchmarks (https://benchmarks.pyth.network)
 * 
 * Usage:
 *   node scripts/backfillPythHistory.js
 * 
 * Options:
 *   --dry-run    : Simule sans écrire dans MongoDB
 *   --pair=XXX   : Backfill une seule paire (ex: EUR_USD)
 *   --tf=1h      : Backfill un seul timeframe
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

// Mapping des symboles (identique à testPythHistoryAvailability.js)
const SYMBOL_MAPPING = {
  'AED_JPY': 'FX.AED/JPY',
  'ALL_JPY': 'FX.ALL/JPY',
  'ARS_JPY': 'FX.ARS/JPY',
  'AUD_CAD': 'FX.AUD/CAD',
  'AUD_CHF': 'FX.AUD/CHF',
  'AUD_DKK': 'FX.AUD/DKK',
  'AUD_HKD': 'FX.AUD/HKD',
  'AUD_JPY': 'FX.AUD/JPY',
  'AUD_NOK': 'FX.AUD/NOK',
  'AUD_NZD': 'FX.AUD/NZD',
  'AUD_SEK': 'FX.AUD/SEK',
  'AUD_SGD': 'FX.AUD/SGD',
  'AUD_USD': 'FX.AUD/USD',
  'BGN_JPY': 'FX.BGN/JPY',
  'BRL_JPY': 'FX.BRL/JPY',
  'BTC_USD': 'Crypto.BTC/USD',
  'BWP_JPY': 'FX.BWP/JPY',
  'CAD_CHF': 'FX.CAD/CHF',
  'CAD_JPY': 'FX.CAD/JPY',
  'CHF_JPY': 'FX.CHF/JPY',
  'CLP_JPY': 'FX.CLP/JPY',
  'CNH_JPY': 'FX.CNH/JPY',
  'CNY_JPY': 'FX.CNY/JPY',
  'COP_JPY': 'FX.COP/JPY',
  'CRC_JPY': 'FX.CRC/JPY',
  'CZK_JPY': 'FX.CZK/JPY',
  'DKK_JPY': 'FX.DKK/JPY',
  'EGP_JPY': 'FX.EGP/JPY',
  'ETH_USD': 'Crypto.ETH/USD',
  'EUR_AED': 'FX.EUR/AED',
  'EUR_ALL': 'FX.EUR/ALL',
  'EUR_ARS': 'FX.EUR/ARS',
  'EUR_AUD': 'FX.EUR/AUD',
  'EUR_BGN': 'FX.EUR/BGN',
  'EUR_BHD': 'FX.EUR/BHD',
  'EUR_BRL': 'FX.EUR/BRL',
  'EUR_CAD': 'FX.EUR/CAD',
  'EUR_CHF': 'FX.EUR/CHF',
  'EUR_CLP': 'FX.EUR/CLP',
  'EUR_CNY': 'FX.EUR/CNY',
  'EUR_COP': 'FX.EUR/COP',
  'EUR_CZK': 'FX.EUR/CZK',
  'EUR_DKK': 'FX.EUR/DKK',
  'EUR_EGP': 'FX.EUR/EGP',
  'EUR_GBP': 'FX.EUR/GBP',
  'EUR_GHS': 'FX.EUR/GHS',
  'EUR_HKD': 'FX.EUR/HKD',
  'EUR_HRK': 'FX.EUR/HRK',
  'EUR_HUF': 'FX.EUR/HUF',
  'EUR_IDR': 'FX.EUR/IDR',
  'EUR_ILS': 'FX.EUR/ILS',
  'EUR_INR': 'FX.EUR/INR',
  'EUR_ISK': 'FX.EUR/ISK',
  'EUR_JPY': 'FX.EUR/JPY',
  'EUR_KES': 'FX.EUR/KES',
  'EUR_KRW': 'FX.EUR/KRW',
  'EUR_KWD': 'FX.EUR/KWD',
  'EUR_KZT': 'FX.EUR/KZT',
  'EUR_MAD': 'FX.EUR/MAD',
  'EUR_MMK': 'FX.EUR/MMK',
  'EUR_MUR': 'FX.EUR/MUR',
  'EUR_MXN': 'FX.EUR/MXN',
  'EUR_MYR': 'FX.EUR/MYR',
  'EUR_NGN': 'FX.EUR/NGN',
  'EUR_NOK': 'FX.EUR/NOK',
  'EUR_NZD': 'FX.EUR/NZD',
  'EUR_OMR': 'FX.EUR/OMR',
  'EUR_PHP': 'FX.EUR/PHP',
  'EUR_PLN': 'FX.EUR/PLN',
  'EUR_QAR': 'FX.EUR/QAR',
  'EUR_RON': 'FX.EUR/RON',
  'EUR_RSD': 'FX.EUR/RSD',
  'EUR_RUB': 'FX.EUR/RUB',
  'EUR_RWF': 'FX.EUR/RWF',
  'EUR_SAR': 'FX.EUR/SAR',
  'EUR_SEK': 'FX.EUR/SEK',
  'EUR_SGD': 'FX.EUR/SGD',
  'EUR_THB': 'FX.EUR/THB',
  'EUR_TND': 'FX.EUR/TND',
  'EUR_TRY': 'FX.EUR/TRY',
  'EUR_TWD': 'FX.EUR/TWD',
  'EUR_TZS': 'FX.EUR/TZS',
  'EUR_UAH': 'FX.EUR/UAH',
  'EUR_UGX': 'FX.EUR/UGX',
  'EUR_USD': 'FX.EUR/USD',
  'EUR_VND': 'FX.EUR/VND',
  'EUR_ZAR': 'FX.EUR/ZAR',
  'EUR_ZMW': 'FX.EUR/ZMW',
  'FJD_JPY': 'FX.FJD/JPY',
  'GBP_AED': 'FX.GBP/AED',
  'GBP_ALL': 'FX.GBP/ALL',
  'GBP_ARS': 'FX.GBP/ARS',
  'GBP_AUD': 'FX.GBP/AUD',
  'GBP_BGN': 'FX.GBP/BGN',
  'GBP_BHD': 'FX.GBP/BHD',
  'GBP_BRL': 'FX.GBP/BRL',
  'GBP_CAD': 'FX.GBP/CAD',
  'GBP_CHF': 'FX.GBP/CHF',
  'GBP_CLP': 'FX.GBP/CLP',
  'GBP_CNY': 'FX.GBP/CNY',
  'GBP_COP': 'FX.GBP/COP',
  'GBP_CRC': 'FX.GBP/CRC',
  'GBP_CZK': 'FX.GBP/CZK',
  'GBP_DKK': 'FX.GBP/DKK',
  'GBP_EGP': 'FX.GBP/EGP',
  'GBP_GHS': 'FX.GBP/GHS',
  'GBP_HKD': 'FX.GBP/HKD',
  'GBP_HRK': 'FX.GBP/HRK',
  'GBP_HUF': 'FX.GBP/HUF',
  'GBP_IDR': 'FX.GBP/IDR',
  'GBP_ILS': 'FX.GBP/ILS',
  'GBP_INR': 'FX.GBP/INR',
  'GBP_JPY': 'FX.GBP/JPY',
  'GBP_KES': 'FX.GBP/KES',
  'GBP_KRW': 'FX.GBP/KRW',
  'GBP_KWD': 'FX.GBP/KWD',
  'GBP_KZT': 'FX.GBP/KZT',
  'GBP_MAD': 'FX.GBP/MAD',
  'GBP_MMK': 'FX.GBP/MMK',
  'GBP_MUR': 'FX.GBP/MUR',
  'GBP_MXN': 'FX.GBP/MXN',
  'GBP_MYR': 'FX.GBP/MYR',
  'GBP_NGN': 'FX.GBP/NGN',
  'GBP_NOK': 'FX.GBP/NOK',
  'GBP_NZD': 'FX.GBP/NZD',
  'GBP_OMR': 'FX.GBP/OMR',
  'GBP_PHP': 'FX.GBP/PHP',
  'GBP_PLN': 'FX.GBP/PLN',
  'GBP_QAR': 'FX.GBP/QAR',
  'GBP_RON': 'FX.GBP/RON',
  'GBP_RSD': 'FX.GBP/RSD',
  'GBP_RUB': 'FX.GBP/RUB',
  'GBP_RWF': 'FX.GBP/RWF',
  'GBP_SAR': 'FX.GBP/SAR',
  'GBP_SEK': 'FX.GBP/SEK',
  'GBP_SGD': 'FX.GBP/SGD',
  'GBP_THB': 'FX.GBP/THB',
  'GBP_TND': 'FX.GBP/TND',
  'GBP_TRY': 'FX.GBP/TRY',
  'GBP_TWD': 'FX.GBP/TWD',
  'GBP_TZS': 'FX.GBP/TZS',
  'GBP_UAH': 'FX.GBP/UAH',
  'GBP_UGX': 'FX.GBP/UGX',
  'GBP_USD': 'FX.GBP/USD',
  'GBP_VND': 'FX.GBP/VND',
  'GBP_ZAR': 'FX.GBP/ZAR',
  'GBP_ZMW': 'FX.GBP/ZMW',
  'HKD_JPY': 'FX.HKD/JPY',
  'HRK_JPY': 'FX.HRK/JPY',
  'HUF_JPY': 'FX.HUF/JPY',
  'IDR_JPY': 'FX.IDR/JPY',
  'ILS_JPY': 'FX.ILS/JPY',
  'INR_JPY': 'FX.INR/JPY',
  'KRW_JPY': 'FX.KRW/JPY',
  'KWD_JPY': 'FX.KWD/JPY',
  'MWK_JPY': 'FX.MWK/JPY',
  'MXN_JPY': 'FX.MXN/JPY',
  'MYR_JPY': 'FX.MYR/JPY',
  'NOK_JPY': 'FX.NOK/JPY',
  'NZD_CAD': 'FX.NZD/CAD',
  'NZD_CHF': 'FX.NZD/CHF',
  'NZD_DKK': 'FX.NZD/DKK',
  'NZD_HKD': 'FX.NZD/HKD',
  'NZD_JPY': 'FX.NZD/JPY',
  'NZD_NOK': 'FX.NZD/NOK',
  'NZD_SEK': 'FX.NZD/SEK',
  'NZD_SGD': 'FX.NZD/SGD',
  'NZD_USD': 'FX.NZD/USD',
  'PEN_JPY': 'FX.PEN/JPY',
  'PGK_JPY': 'FX.PGK/JPY',
  'PHP_JPY': 'FX.PHP/JPY',
  'PKR_JPY': 'FX.PKR/JPY',
  'PLN_JPY': 'FX.PLN/JPY',
  'QAR_JPY': 'FX.QAR/JPY',
  'RON_JPY': 'FX.RON/JPY',
  'RSD_JPY': 'FX.RSD/JPY',
  'RUB_JPY': 'FX.RUB/JPY',
  'SAR_JPY': 'FX.SAR/JPY',
  'SEK_JPY': 'FX.SEK/JPY',
  'SGD_JPY': 'FX.SGD/JPY',
  'THB_JPY': 'FX.THB/JPY',
  'TRY_JPY': 'FX.TRY/JPY',
  'TWD_JPY': 'FX.TWD/JPY',
  'USD_AED': 'FX.USD/AED',
  'USD_AFN': 'FX.USD/AFN',
  'USD_ALL': 'FX.USD/ALL',
  'USD_AOA': 'FX.USD/AOA',
  'USD_ARS': 'FX.USD/ARS',
  'USD_AWG': 'FX.USD/AWG',
  'USD_AZN': 'FX.USD/AZN',
  'USD_BBD': 'FX.USD/BBD',
  'USD_BDT': 'FX.USD/BDT',
  'USD_BGN': 'FX.USD/BGN',
  'USD_BHD': 'FX.USD/BHD',
  'USD_BMD': 'FX.USD/BMD',
  'USD_BRL': 'FX.USD/BRL',
  'USD_BSD': 'FX.USD/BSD',
  'USD_BWP': 'FX.USD/BWP',
  'USD_BZD': 'FX.USD/BZD',
  'USD_CAD': 'FX.USD/CAD',
  'USD_CHF': 'FX.USD/CHF',
  'USD_CLP': 'FX.USD/CLP',
  'USD_CNH': 'FX.USD/CNH',
  'USD_CNY': 'FX.USD/CNY',
  'USD_COP': 'FX.USD/COP',
  'USD_CRC': 'FX.USD/CRC',
  'USD_CUP': 'FX.USD/CUP',
  'USD_CVE': 'FX.USD/CVE',
  'USD_CZK': 'FX.USD/CZK',
  'USD_DJF': 'FX.USD/DJF',
  'USD_DKK': 'FX.USD/DKK',
  'USD_DOP': 'FX.USD/DOP',
  'USD_DZD': 'FX.USD/DZD',
  'USD_EGP': 'FX.USD/EGP',
  'USD_GEL': 'FX.USD/GEL',
  'USD_GHS': 'FX.USD/GHS',
  'USD_GNF': 'FX.USD/GNF',
  'USD_GTQ': 'FX.USD/GTQ',
  'USD_GYD': 'FX.USD/GYD',
  'USD_HKD': 'FX.USD/HKD',
  'USD_HNL': 'FX.USD/HNL',
  'USD_HRK': 'FX.USD/HRK',
  'USD_HTG': 'FX.USD/HTG',
  'USD_HUF': 'FX.USD/HUF',
  'USD_IDR': 'FX.USD/IDR',
  'USD_ILS': 'FX.USD/ILS',
  'USD_INR': 'FX.USD/INR',
  'USD_IQD': 'FX.USD/IQD',
  'USD_ISK': 'FX.USD/ISK',
  'USD_JMD': 'FX.USD/JMD',
  'USD_JOD': 'FX.USD/JOD',
  'USD_JPY': 'FX.USD/JPY',
  'USD_KES': 'FX.USD/KES',
  'USD_KRW': 'FX.USD/KRW',
  'USD_KWD': 'FX.USD/KWD',
  'USD_KZT': 'FX.USD/KZT',
  'USD_LAK': 'FX.USD/LAK',
  'USD_LKR': 'FX.USD/LKR',
  'USD_LRD': 'FX.USD/LRD',
  'USD_LYD': 'FX.USD/LYD',
  'USD_MAD': 'FX.USD/MAD',
  'USD_MDL': 'FX.USD/MDL',
  'USD_MNT': 'FX.USD/MNT',
  'USD_MUR': 'FX.USD/MUR',
  'USD_MWK': 'FX.USD/MWK',
  'USD_MXN': 'FX.USD/MXN',
  'USD_MYR': 'FX.USD/MYR',
  'USD_MZN': 'FX.USD/MZN',
  'USD_NGN': 'FX.USD/NGN',
  'USD_NIO': 'FX.USD/NIO',
  'USD_NOK': 'FX.USD/NOK',
  'USD_NPR': 'FX.USD/NPR',
  'USD_OMR': 'FX.USD/OMR',
  'USD_PAB': 'FX.USD/PAB',
  'USD_PEN': 'FX.USD/PEN',
  'USD_PGK': 'FX.USD/PGK',
  'USD_PHP': 'FX.USD/PHP',
  'USD_PKR': 'FX.USD/PKR',
  'USD_PLN': 'FX.USD/PLN',
  'USD_QAR': 'FX.USD/QAR',
  'USD_RON': 'FX.USD/RON',
  'USD_RSD': 'FX.USD/RSD',
  'USD_RUB': 'FX.USD/RUB',
  'USD_RWF': 'FX.USD/RWF',
  'USD_SAR': 'FX.USD/SAR',
  'USD_SCR': 'FX.USD/SCR',
  'USD_SDG': 'FX.USD/SDG',
  'USD_SEK': 'FX.USD/SEK',
  'USD_SGD': 'FX.USD/SGD',
  'USD_SLL': 'FX.USD/SLL',
  'USD_SOS': 'FX.USD/SOS',
  'USD_STD': 'FX.USD/STD',
  'USD_THB': 'FX.USD/THB',
  'USD_TND': 'FX.USD/TND',
  'USD_TRY': 'FX.USD/TRY',
  'USD_TTD': 'FX.USD/TTD',
  'USD_TWD': 'FX.USD/TWD',
  'USD_TZS': 'FX.USD/TZS',
  'USD_UAH': 'FX.USD/UAH',
  'USD_UGX': 'FX.USD/UGX',
  'USD_UYU': 'FX.USD/UYU',
  'USD_UZS': 'FX.USD/UZS',
  'USD_VES': 'FX.USD/VES',
  'USD_VND': 'FX.USD/VND',
  'USD_VUV': 'FX.USD/VUV',
  'USD_XOF': 'FX.USD/XOF',
  'USD_YER': 'FX.USD/YER',
  'USD_ZAR': 'FX.USD/ZAR',
  'USD_ZMW': 'FX.USD/ZMW',
  'USDXY': 'FX.USDXY',
  'VND_JPY': 'FX.VND/JPY',
  'XAG_USD': 'Metal.XAG/USD',
  'XAU_USD': 'Metal.XAU/USD',
  'XPD_USD': 'Metal.XPD/USD',
  'XPT_USD': 'Metal.XPT/USD',
  'XRP_USD': 'Crypto.XRP/USD',
  'ZAR_JPY': 'FX.ZAR/JPY'
};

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
    candles.push({
      symbol,
      time: pythData.t[i],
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
          const collection = db.collection(`pyth_candles_${tf}`);
          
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
