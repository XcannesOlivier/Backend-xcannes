#!/usr/bin/env node
/**
 * 🔍 ÉTAPE 3 : Vérifier que les données Pyth sont bien stockées dans MongoDB
 * 
 * Ce script vérifie UNIQUEMENT que pythPriceFeed.js stocke bien
 * les prix dans MongoDB (historique + candles).
 * 
 * Prérequis: Le service pythPriceFeed.js doit être en cours d'exécution.
 * 
 * Usage: node scripts/monitoring/3-verifier-stockage-mongodb.js
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const feedsConfig = require('../../config/pythFeeds.json');
const { mongoClient } = require('../../utils/mongoClient');

// Couleurs pour le terminal
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function section(title) {
  console.log('\n' + '='.repeat(70));
  log(`${colors.bold}${title}`, 'cyan');
  console.log('='.repeat(70));
}

async function verifierConnexionMongoDB() {
  section('🔌 TEST DE CONNEXION MONGODB');
  
  try {
    const db = await mongoClient.connect();
    log('✅ MongoDB est accessible', 'green');
    return db;
  } catch (error) {
    log(`❌ Impossible de se connecter à MongoDB : ${error.message}`, 'red');
    return null;
  }
}

async function verifierCollectionPrices(db) {
  section('📦 VÉRIFICATION COLLECTION pyth_prices (Historique)');
  
  try {
    const count = await db.collection('pyth_prices').countDocuments();
    log(`✅ Collection pyth_prices : ${count.toLocaleString()} documents`, 'green');
    
    // Vérifier le dernier prix de chaque paire
    const feeds = feedsConfig.feeds;
    const resultats = {
      avec_donnees: 0,
      sans_donnees: 0,
      donnees_anciennes: 0
    };
    
    console.log('');
    log('🔍 Vérification dernière mise à jour par paire :', 'blue');
    console.log('─'.repeat(70));
    
    for (const feed of feeds) {
      const dernierPrix = await db.collection('pyth_prices').findOne(
        { symbol: feed.symbol },
        { sort: { receivedAt: -1 } }
      );
      
      if (!dernierPrix) {
        log(`❌ ${feed.symbol.padEnd(15)} : Aucune donnée`, 'red');
        resultats.sans_donnees++;
        continue;
      }
      
      const age = Math.round((Date.now() - new Date(dernierPrix.receivedAt).getTime()) / 1000);
      let ageColor = 'green';
      if (age > 60) {
        ageColor = 'red';
        resultats.donnees_anciennes++;
      } else if (age > 30) {
        ageColor = 'yellow';
      }
      
      log(
        `✅ ${feed.symbol.padEnd(15)} : ${dernierPrix.midPrice.toFixed(6)} | ` +
        `Dernière mise à jour: ${age}s`,
        ageColor
      );
      resultats.avec_donnees++;
    }
    
    return resultats;
  } catch (error) {
    log(`❌ Erreur collection pyth_prices : ${error.message}`, 'red');
    return null;
  }
}

async function verifierCandles(db) {
  section('📊 VÉRIFICATION COLLECTIONS CANDLES (Bougies)');
  
  const timeframes = ['1m', '5m', '15m', '1h', '4h', '1d'];
  const resultats = {};
  
  for (const tf of timeframes) {
    const collectionName = `pyth_candles_${tf}`;
    try {
      const count = await db.collection(collectionName).countDocuments();
      log(`✅ ${collectionName.padEnd(20)} : ${count.toLocaleString()} bougies`, 'green');
      resultats[tf] = count;
    } catch (error) {
      log(`❌ ${collectionName.padEnd(20)} : Erreur ${error.message}`, 'red');
      resultats[tf] = 0;
    }
  }
  
  // Vérifier la dernière bougie pour quelques paires
  console.log('');
  log('🔍 Dernières bougies (timeframe 1m) :', 'blue');
  console.log('─'.repeat(70));
  
  const pairesTest = feedsConfig.feeds.slice(0, 5); // Test 5 premières paires
  
  for (const feed of pairesTest) {
    const derniereCandle = await db.collection('pyth_candles_1m').findOne(
      { symbol: feed.symbol },
      { sort: { time: -1 } }
    );
    
    if (derniereCandle) {
      const age = Math.floor(Date.now() / 1000) - derniereCandle.time;
      log(
        `✅ ${feed.symbol.padEnd(15)} : O:${derniereCandle.open.toFixed(4)} ` +
        `H:${derniereCandle.high.toFixed(4)} ` +
        `L:${derniereCandle.low.toFixed(4)} ` +
        `C:${derniereCandle.close.toFixed(4)} | ${age}s`,
        age < 120 ? 'green' : 'yellow'
      );
    } else {
      log(`❌ ${feed.symbol.padEnd(15)} : Pas de candles`, 'red');
    }
  }
  
  return resultats;
}

async function verifierIntegriteDonnees(db) {
  section('🔬 VÉRIFICATION INTÉGRITÉ DES DONNÉES');
  
  try {
    // Vérifier que les données ont les bons champs
    const sample = await db.collection('pyth_prices').findOne({}, { sort: { receivedAt: -1 } });
    
    if (!sample) {
      log('⚠️  Aucune donnée à analyser', 'yellow');
      return false;
    }
    
    const champsRequis = ['symbol', 'midPrice', 'category', 'publishTime', 'receivedAt'];
    const champsManquants = [];
    
    for (const champ of champsRequis) {
      if (!(champ in sample)) {
        champsManquants.push(champ);
      }
    }
    
    if (champsManquants.length > 0) {
      log(`❌ Champs manquants : ${champsManquants.join(', ')}`, 'red');
      return false;
    }
    
    log('✅ Structure des données correcte', 'green');
    log(`   Exemple : ${sample.symbol} = ${sample.midPrice} (${sample.category})`, 'cyan');
    
    // Vérifier la cohérence des timestamps
    const ancienPrix = await db.collection('pyth_prices').findOne({}, { sort: { receivedAt: 1 } });
    const age = Math.round((Date.now() - new Date(ancienPrix.receivedAt).getTime()) / 1000);
    
    log(`✅ Plus ancien prix : ${Math.floor(age / 3600)}h ago`, 'green');
    
    return true;
  } catch (error) {
    log(`❌ Erreur vérification intégrité : ${error.message}`, 'red');
    return false;
  }
}

async function afficherResume(resultatsPrices, resultatsCandles, integrite) {
  section('📋 RÉSUMÉ');
  
  const total = feedsConfig.feeds.length;
  
  console.log('');
  log('📦 Historique (pyth_prices) :', 'blue');
  log(`   ✅ Paires avec données : ${resultatsPrices.avec_donnees}/${total}`, 
      resultatsPrices.avec_donnees === total ? 'green' : 'yellow');
  log(`   ❌ Paires sans données  : ${resultatsPrices.sans_donnees}/${total}`, 
      resultatsPrices.sans_donnees === 0 ? 'green' : 'red');
  log(`   ⚠️  Données anciennes    : ${resultatsPrices.donnees_anciennes}/${total}`, 
      resultatsPrices.donnees_anciennes === 0 ? 'green' : 'yellow');
  
  console.log('');
  log('📊 Candles (bougies) :', 'blue');
  for (const [tf, count] of Object.entries(resultatsCandles)) {
    log(`   ${tf.padEnd(3)} : ${count.toLocaleString()} bougies`, count > 0 ? 'green' : 'red');
  }
  
  console.log('');
  log(`🔬 Intégrité données : ${integrite ? '✅' : '❌'}`, integrite ? 'green' : 'red');
  
  console.log('');
  
  if (resultatsPrices.avec_donnees === total && integrite) {
    log('🎉 PARFAIT ! MongoDB contient toutes les données Pyth', 'green');
    return true;
  } else if (resultatsPrices.sans_donnees > 0) {
    log('⚠️  ATTENTION : Des paires n\'ont pas de données dans MongoDB', 'yellow');
    log('   → Le service pythPriceFeed.js fonctionne-t-il depuis assez longtemps ?', 'yellow');
    return false;
  } else {
    log('❌ ÉCHEC : Problème de stockage MongoDB', 'red');
    return false;
  }
}

async function main() {
  log('\n🚀 ÉTAPE 3 : VÉRIFICATION STOCKAGE MONGODB\n', 'cyan');
  log(`📅 Date : ${new Date().toLocaleString('fr-FR')}`, 'blue');
  
  // Étape 1 : Connexion MongoDB
  const db = await verifierConnexionMongoDB();
  if (!db) {
    log('\n❌ ARRÊT : MongoDB n\'est pas accessible', 'red');
    log('   → Vérifier que MongoDB tourne avec: systemctl status mongod', 'yellow');
    process.exit(1);
  }
  
  // Étape 2 : Collection pyth_prices
  const resultatsPrices = await verifierCollectionPrices(db);
  if (!resultatsPrices) {
    log('\n❌ ARRÊT : Impossible de vérifier pyth_prices', 'red');
    process.exit(1);
  }
  
  // Étape 3 : Collections candles
  const resultatsCandles = await verifierCandles(db);
  
  // Étape 4 : Intégrité
  const integrite = await verifierIntegriteDonnees(db);
  
  // Résumé
  const toutOk = await afficherResume(resultatsPrices, resultatsCandles, integrite);
  
  // Conclusion
  section('✨ FIN DE LA VÉRIFICATION');
  if (toutOk) {
    log('✅ Étape 3 validée : Les données sont bien stockées dans MongoDB\n', 'green');
    process.exit(0);
  } else {
    log('⚠️  Étape 3 incomplète : Vérifiez le service pythPriceFeed.js\n', 'yellow');
    process.exit(1);
  }
}

// Gestion du Ctrl+C
process.on('SIGINT', () => {
  log('\n\n🛑 Vérification interrompue', 'yellow');
  process.exit(0);
});

// Lancement
main().catch(error => {
  log(`\n❌ Erreur fatale : ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
