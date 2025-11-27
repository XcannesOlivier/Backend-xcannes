#!/usr/bin/env node

/**
 * 🔍 SCRIPT DE VÉRIFICATION - ÉTAPE 4
 * 
 * Vérifie que l'API REST (marketDataAPI.js) fonctionne correctement
 * et sert bien les données depuis Redis et MongoDB.
 * 
 * Ce script teste :
 * - Endpoints de prix live (Redis)
 * - Endpoints de candles (MongoDB)
 * - Temps de réponse
 * - Format des données
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const axios = require('axios');
const feedsConfig = require('../../config/pythFeeds.json');

const API_BASE_URL = process.env.MARKET_API_URL || 'http://localhost:3003';
const TIMEOUT_MS = 5000;

// Récupérer toutes les paires depuis la config
const ALL_PAIRS = feedsConfig.feeds.map(f => f.symbol);

// Couleurs pour le terminal
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function separator(char = '=') {
  console.log(colors.cyan + char.repeat(70) + colors.reset);
}

async function testEndpoint(name, url, validator) {
  const startTime = Date.now();
  try {
    const response = await axios.get(url, { timeout: TIMEOUT_MS });
    const duration = Date.now() - startTime;
    
    if (validator) {
      const validationResult = validator(response.data);
      if (!validationResult.valid) {
        log(`❌ ${name} : Données invalides - ${validationResult.error}`, 'red');
        return { success: false, duration, error: validationResult.error };
      }
    }
    
    log(`✅ ${name.padEnd(40)} : ${duration}ms`, 'green');
    return { success: true, duration, data: response.data };
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMsg = error.code === 'ECONNREFUSED' 
      ? 'Serveur non accessible' 
      : error.response?.status 
        ? `HTTP ${error.response.status}` 
        : error.message;
    log(`❌ ${name.padEnd(40)} : ${errorMsg}`, 'red');
    return { success: false, duration, error: errorMsg };
  }
}

// Validateurs
const validators = {
  forex: (response) => {
    if (!response.success) return { valid: false, error: 'success=false' };
    if (!Array.isArray(response.data)) return { valid: false, error: 'data pas un tableau' };
    if (response.data.length === 0) return { valid: false, error: 'Tableau vide' };
    const sample = response.data[0];
    if (!sample.symbol || !sample.midPrice) return { valid: false, error: 'Champs manquants' };
    return { valid: true };
  },
  
  commodities: (response) => {
    if (!response.success) return { valid: false, error: 'success=false' };
    if (!Array.isArray(response.data)) return { valid: false, error: 'data pas un tableau' };
    if (response.data.length === 0) return { valid: false, error: 'Tableau vide' };
    const sample = response.data[0];
    if (!sample.symbol || !sample.midPrice) return { valid: false, error: 'Champs manquants' };
    return { valid: true };
  },
  
  ticker: (response) => {
    if (!response.success) return { valid: false, error: 'success=false' };
    const data = response.data;
    if (!data.symbol) return { valid: false, error: 'symbol manquant' };
    if (!data.lastPrice) return { valid: false, error: 'lastPrice manquant' };
    return { valid: true };
  },
  
  candles: (response) => {
    if (!response.success) return { valid: false, error: 'success=false' };
    if (!response.data.candles) return { valid: false, error: 'candles manquant' };
    if (!Array.isArray(response.data.candles)) return { valid: false, error: 'candles pas un tableau' };
    if (response.data.candles.length === 0) return { valid: false, error: 'Tableau vide' };
    const sample = response.data.candles[0];
    if (!sample.time || !sample.open || !sample.high || !sample.low || !sample.close) {
      return { valid: false, error: 'Champs OHLC manquants' };
    }
    return { valid: true };
  }
};

async function main() {
  console.log();
  log('🚀 ÉTAPE 4 : VÉRIFICATION API REST', 'cyan');
  console.log();
  log(`📅 Date : ${new Date().toLocaleString('fr-FR')}`, 'gray');
  console.log();
  
  separator();
  log('🔌 TEST DE CONNEXION API', 'blue');
  separator();
  log(`📍 URL de base : ${API_BASE_URL}`, 'gray');
  
  const healthCheck = await testEndpoint(
    'Serveur accessible',
    `${API_BASE_URL}/api/v1/markets`,
    null
  );
  
  if (!healthCheck.success) {
    console.log();
    log('❌ ERREUR : Le serveur API n\'est pas accessible !', 'red');
    log('💡 Vérifiez que le service xcannes-api tourne avec : pm2 status', 'yellow');
    process.exit(1);
  }
  
  console.log();
  
  // Statistiques
  const stats = {
    total: 0,
    success: 0,
    failed: 0,
    durations: []
  };
  
  // Test 1: Prix live depuis Redis
  separator();
  log('📊 TEST 1 : PRIX LIVE (REDIS)', 'blue');
  separator();
  
  // Récupérer la liste complète des paires depuis l'API
  const forexListResult = await testEndpoint(
    'Liste complète Forex',
    `${API_BASE_URL}/api/v1/forex`,
    validators.forex
  );
  stats.total++;
  if (forexListResult.success) {
    stats.success++;
    stats.durations.push(forexListResult.duration);
  } else {
    stats.failed++;
  }
  
  const commoditiesListResult = await testEndpoint(
    'Liste complète Commodities',
    `${API_BASE_URL}/api/v1/commodities`,
    validators.commodities
  );
  stats.total++;
  if (commoditiesListResult.success) {
    stats.success++;
    stats.durations.push(commoditiesListResult.duration);
  } else {
    stats.failed++;
  }
  
  
  console.log();
  
  // Tester TOUS les tickers (41 paires)
  log(`   📌 Test de tous les tickers (${ALL_PAIRS.length} paires):`, 'cyan');
  for (const symbol of ALL_PAIRS) {
    const result = await testEndpoint(
      `   Ticker ${symbol.padEnd(10)}`,
      `${API_BASE_URL}/api/v1/ticker/${symbol}`,
      validators.ticker
    );
    stats.total++;
    if (result.success) {
      stats.success++;
      stats.durations.push(result.duration);
    } else {
      stats.failed++;
    }
  }

  console.log();  // Test 2: Candles depuis MongoDB - TOUS les timeframes
  separator();
  log('🕯️  TEST 2 : CANDLES (MONGODB) - COUVERTURE COMPLÈTE', 'blue');
  separator();
  
  const allTimeframes = ['1m', '5m', '15m', '1h', '4h', '1d'];
  
  log(`   📌 Test COMPLET : ${ALL_PAIRS.length} paires × ${allTimeframes.length} timeframes = ${ALL_PAIRS.length * allTimeframes.length} tests`, 'cyan');
  console.log();
  
  // Grouper par catégorie pour mieux visualiser
  const categories = {
    crypto: ALL_PAIRS.filter((_, i) => i < 3),
    forex: ALL_PAIRS.filter((_, i) => i >= 3 && i < 22),
    exotic: ALL_PAIRS.filter((_, i) => i >= 22 && i < 36),
    commodity: ALL_PAIRS.filter((_, i) => i >= 36)
  };
  
  for (const [categoryName, pairs] of Object.entries(categories)) {
    log(`   🔸 ${categoryName.toUpperCase()} (${pairs.length} paires):`, 'yellow');
    
    for (const symbol of pairs) {
      for (const tf of allTimeframes) {
        const result = await testEndpoint(
          `      ${symbol.padEnd(10)} - ${tf}`,
          `${API_BASE_URL}/api/v1/klines/${symbol}?interval=${tf}&limit=10`,
          validators.candles
        );
        stats.total++;
        if (result.success) {
          stats.success++;
          stats.durations.push(result.duration);
        } else {
          stats.failed++;
        }
      }
    }
    console.log();
  }
  
  console.log();
  
  // Test 3: Vérifier quelques données
  separator();
  log('🔍 TEST 3 : VÉRIFICATION DES DONNÉES', 'blue');
  separator();
  
  // Tester un prix forex
  const forexResult = await testEndpoint(
    'Récupération liste Forex',
    `${API_BASE_URL}/api/v1/forex`,
    null
  );
  
  if (forexResult.success && forexResult.data.success && Array.isArray(forexResult.data.data)) {
    log(`   📊 Nombre de paires Forex : ${forexResult.data.data.length}`, 'cyan');
    
    // Échantillon
    const sample = forexResult.data.data.find(p => p.symbol === 'EUR_USD');
    if (sample) {
      log(`   💰 Prix EUR/USD : ${sample.midPrice} USD`, 'cyan');
      const age = Date.now() - new Date(sample.receivedAt).getTime();
      log(`   ⏰ Âge des données : ${Math.floor(age / 1000)}s`, age < 30000 ? 'green' : 'yellow');
    }
  }
  
  console.log();
  
  // Tester les candles
  const candlesResult = await testEndpoint(
    'Récupération candles EUR/USD 1m',
    `${API_BASE_URL}/api/v1/klines/EUR_USD?interval=1m&limit=5`,
    null
  );
  
  if (candlesResult.success && candlesResult.data.success && candlesResult.data.data.candles) {
    log(`   🕯️  Nombre de bougies : ${candlesResult.data.data.candles.length}`, 'cyan');
    
    if (candlesResult.data.data.candles.length > 0) {
      const latest = candlesResult.data.data.candles[candlesResult.data.data.candles.length - 1];
      log(`   📈 Dernière bougie :`, 'cyan');
      log(`      Open  : ${latest.open}`, 'gray');
      log(`      High  : ${latest.high}`, 'gray');
      log(`      Low   : ${latest.low}`, 'gray');
      log(`      Close : ${latest.close}`, 'gray');
    }
  }
  
  console.log();
  
  // Résumé final
  separator();
  log('📋 RÉSUMÉ', 'blue');
  separator();
  console.log();
  
  log(`✅ Tests réussis      : ${stats.success}/${stats.total}`, 'green');
  log(`❌ Tests échoués      : ${stats.failed}/${stats.total}`, stats.failed > 0 ? 'red' : 'gray');
  
  if (stats.durations.length > 0) {
    const avgDuration = Math.round(stats.durations.reduce((a, b) => a + b, 0) / stats.durations.length);
    const minDuration = Math.min(...stats.durations);
    const maxDuration = Math.max(...stats.durations);
    
    console.log();
    log(`📊 Temps de réponse :`, 'cyan');
    log(`   Minimum : ${minDuration}ms`, 'gray');
    log(`   Maximum : ${maxDuration}ms`, 'gray');
    log(`   Moyen   : ${avgDuration}ms`, avgDuration < 500 ? 'green' : 'yellow');
  }
  
  console.log();
  separator();
  log('✨ FIN DE LA VÉRIFICATION', 'cyan');
  separator();
  
  if (stats.success === stats.total) {
    log('✅ Étape 4 validée : L\'API REST fonctionne parfaitement', 'green');
  } else {
    log('⚠️  Étape 4 partiellement validée : Quelques endpoints ont échoué', 'yellow');
  }
  
  console.log();
  
  process.exit(stats.failed > 0 ? 1 : 0);
}

// Gestion des erreurs
process.on('unhandledRejection', (err) => {
  console.error();
  log('❌ Erreur inattendue:', 'red');
  console.error(err);
  process.exit(1);
});

main();
