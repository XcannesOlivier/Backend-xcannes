#!/usr/bin/env node
/**
 * 🔍 Test de disponibilité de l'historique Pyth Benchmarks
 * 
 * Vérifie que l'API Pyth Benchmarks a bien l'historique pour toutes les 41 paires
 * avant de lancer le backfill complet.
 */

const https = require('https');
const http = require('http');

// API Pyth Benchmarks (format TradingView)
const PYTH_BENCHMARKS_API = 'https://benchmarks.pyth.network/v1/shims/tradingview/history';

// Mapping des symboles vers les IDs Pyth
const SYMBOL_MAPPING = {
  // Crypto
  'BTC_USD': 'Crypto.BTC/USD',
  'ETH_USD': 'Crypto.ETH/USD',
  'XRP_USD': 'Crypto.XRP/USD',
  
  // Forex majeurs
  'EUR_USD': 'FX.EUR/USD',
  'EUR_GBP': 'FX.EUR/GBP',
  'EUR_JPY': 'FX.EUR/JPY',
  'EUR_CHF': 'FX.EUR/CHF',
  'EUR_AUD': 'FX.EUR/AUD',
  'GBP_USD': 'FX.GBP/USD',
  'GBP_JPY': 'FX.GBP/JPY',
  'GBP_CHF': 'FX.GBP/CHF',
  'GBP_AUD': 'FX.GBP/AUD',
  'AUD_USD': 'FX.AUD/USD',
  'AUD_JPY': 'FX.AUD/JPY',
  'NZD_USD': 'FX.NZD/USD',
  'USD_CAD': 'FX.USD/CAD',
  'USD_CHF': 'FX.USD/CHF',
  'USD_JPY': 'FX.USD/JPY',
  'USD_HKD': 'FX.USD/HKD',
  'USD_SGD': 'FX.USD/SGD',
  'USD_MXN': 'FX.USD/MXN',
  'CHF_JPY': 'FX.CHF/JPY',
  
  // Exotic
  'USD_BRL': 'FX.USD/BRL',
  'USD_INR': 'FX.USD/INR',
  'USD_ZAR': 'FX.USD/ZAR',
  'USD_TRY': 'FX.USD/TRY',
  'USD_CLP': 'FX.USD/CLP',
  'USD_COP': 'FX.USD/COP',
  'USD_IDR': 'FX.USD/IDR',
  'USD_PHP': 'FX.USD/PHP',
  'USD_KRW': 'FX.USD/KRW',
  'USD_TWD': 'FX.USD/TWD',
  'USD_NOK': 'FX.USD/NOK',
  'USD_SEK': 'FX.USD/SEK',
  'USD_CNH': 'FX.USD/CNH',
  'USD_PEN': 'FX.USD/PEN',
  
  // Commodities
  'XAU_USD': 'Metal.XAU/USD',
  'XAG_USD': 'Metal.XAG/USD',
  'XPT_USD': 'Metal.XPT/USD',
  'XPD_USD': 'Metal.XPD/USD',
  'OIL_USD': 'Crypto.WTI/USD', // WTI Crude Oil
};

// Couleurs console
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  magenta: '\x1b[35m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

/**
 * Fetch avec timeout
 */
function fetchWithTimeout(url, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    
    const timer = setTimeout(() => {
      reject(new Error('Timeout'));
    }, timeout);
    
    protocol.get(url, (res) => {
      clearTimeout(timer);
      
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            data: JSON.parse(data)
          });
        } catch (e) {
          reject(new Error('Invalid JSON'));
        }
      });
    }).on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

/**
 * Teste la disponibilité d'une paire
 */
async function testPairAvailability(symbol, pythSymbol, resolution = '60') {
  const now = Math.floor(Date.now() / 1000);
  const from = now - (7 * 24 * 60 * 60); // 7 jours en arrière
  
  const url = `${PYTH_BENCHMARKS_API}?symbol=${encodeURIComponent(pythSymbol)}&resolution=${resolution}&from=${from}&to=${now}`;
  
  try {
    const response = await fetchWithTimeout(url, 10000);
    
    if (response.ok && response.data.s === 'ok') {
      const candlesCount = response.data.t ? response.data.t.length : 0;
      
      if (candlesCount > 0) {
        return {
          success: true,
          symbol,
          pythSymbol,
          candlesCount,
          message: `✅ ${candlesCount} bougies disponibles`
        };
      } else {
        return {
          success: false,
          symbol,
          pythSymbol,
          candlesCount: 0,
          message: `⚠️  API OK mais aucune bougie`
        };
      }
    } else {
      return {
        success: false,
        symbol,
        pythSymbol,
        candlesCount: 0,
        message: `❌ API error: ${response.data.s || 'unknown'}`
      };
    }
  } catch (error) {
    return {
      success: false,
      symbol,
      pythSymbol,
      candlesCount: 0,
      message: `❌ Erreur: ${error.message}`
    };
  }
}

/**
 * Main
 */
async function main() {
  log('\n══════════════════════════════════════════════════════════════════════', 'cyan');
  log('🔍 TEST DISPONIBILITÉ HISTORIQUE PYTH BENCHMARKS', 'cyan');
  log('══════════════════════════════════════════════════════════════════════\n', 'cyan');
  
  log(`📊 Test de ${Object.keys(SYMBOL_MAPPING).length} paires sur 7 jours (résolution 1h)\n`, 'yellow');
  
  const feedsConfig = require('../config/pythFeeds.json');
  const allPairs = feedsConfig.feeds;
  
  const results = {
    success: [],
    failed: [],
    notMapped: []
  };
  
  // Tester chaque paire
  for (const pair of allPairs) {
    const pythSymbol = SYMBOL_MAPPING[pair.symbol];
    
    if (!pythSymbol) {
      log(`⚠️  ${pair.symbol.padEnd(12)} : Pas de mapping Pyth défini`, 'yellow');
      results.notMapped.push(pair.symbol);
      continue;
    }
    
    const result = await testPairAvailability(pair.symbol, pythSymbol);
    
    if (result.success) {
      log(`${result.message.padEnd(40)} : ${pair.displayName}`, 'green');
      results.success.push(result);
    } else {
      log(`${result.message.padEnd(40)} : ${pair.displayName}`, 'red');
      results.failed.push(result);
    }
    
    // Rate limiting (2 requêtes/seconde max)
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  // Résumé
  log('\n══════════════════════════════════════════════════════════════════════', 'magenta');
  log('📊 RÉSUMÉ', 'magenta');
  log('══════════════════════════════════════════════════════════════════════\n', 'magenta');
  
  log(`✅ Paires disponibles    : ${results.success.length}/${allPairs.length}`, results.success.length === allPairs.length ? 'green' : 'yellow');
  log(`❌ Paires indisponibles  : ${results.failed.length}/${allPairs.length}`, results.failed.length === 0 ? 'green' : 'red');
  log(`⚠️  Paires non mappées   : ${results.notMapped.length}/${allPairs.length}`, results.notMapped.length === 0 ? 'green' : 'yellow');
  
  if (results.success.length > 0) {
    const totalCandles = results.success.reduce((sum, r) => sum + r.candlesCount, 0);
    const avgCandles = Math.round(totalCandles / results.success.length);
    log(`\n📈 Moyenne de bougies    : ${avgCandles} par paire (sur 7 jours)`, 'cyan');
  }
  
  if (results.failed.length > 0) {
    log('\n❌ Paires échouées :', 'red');
    results.failed.forEach(r => {
      log(`   • ${r.symbol} (${r.pythSymbol}) : ${r.message}`, 'red');
    });
  }
  
  if (results.notMapped.length > 0) {
    log('\n⚠️  Paires sans mapping Pyth (à ajouter) :', 'yellow');
    results.notMapped.forEach(symbol => {
      log(`   • ${symbol}`, 'yellow');
    });
  }
  
  log('\n══════════════════════════════════════════════════════════════════════\n', 'cyan');
  
  if (results.success.length === allPairs.length) {
    log('🎉 TOUTES LES PAIRES SONT DISPONIBLES ! Vous pouvez lancer le backfill.', 'green');
  } else if (results.success.length > 0) {
    log(`⚠️  ${results.success.length}/${allPairs.length} paires disponibles. Vérifiez les symboles Pyth.`, 'yellow');
  } else {
    log('❌ AUCUNE PAIRE DISPONIBLE ! Vérifiez la configuration des symboles Pyth.', 'red');
  }
  
  log('');
}

main().catch(console.error);
