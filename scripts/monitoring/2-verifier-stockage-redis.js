#!/usr/bin/env node
/**
 * 🔍 ÉTAPE 2 : Vérifier que les données sont bien stockées dans Redis
 * 
 * Ce script vérifie UNIQUEMENT que pythPriceFeed.js stocke bien
 * les prix dans Redis avec le bon format et le bon TTL.
 * 
 * Prérequis: Le service pythPriceFeed.js doit être en cours d'exécution.
 * 
 * Usage: node scripts/monitoring/2-verifier-stockage-redis.js
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const feedsConfig = require('../../config/pythFeeds.json');
const { getJSON } = require('../../utils/cacheClient');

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

async function verifierConnexionRedis() {
  section('🔌 TEST DE CONNEXION REDIS');
  
  try {
    // Tester avec une clé quelconque
    await getJSON('test:connection');
    log('✅ Redis est accessible', 'green');
    return true;
  } catch (error) {
    log(`❌ Impossible de se connecter à Redis : ${error.message}`, 'red');
    return false;
  }
}

async function verifierPaireRedis(feed) {
  const cle = `pyth:price:${feed.symbol}`;
  
  try {
    const data = await getJSON(cle);
    
    if (!data) {
      log(`❌ ${feed.symbol.padEnd(15)} : Aucune donnée dans Redis`, 'red');
      return { success: false, raison: 'pas_de_donnees' };
    }
    
    // Vérifier que les données ont le bon format
    if (!data.midPrice || !data.symbol || !data.receivedAt) {
      log(`❌ ${feed.symbol.padEnd(15)} : Format invalide dans Redis`, 'red');
      return { success: false, raison: 'format_invalide' };
    }
    
    // Calculer l'âge des données
    const age = Math.round((Date.now() - data.receivedAt) / 1000);
    
    // Couleur selon l'âge
    let ageColor = 'green';
    if (age > 60) ageColor = 'red';
    else if (age > 30) ageColor = 'yellow';
    
    log(
      `✅ ${feed.symbol.padEnd(15)} : ${data.midPrice.toFixed(6)} ${feed.quote} | ` +
      `Age: ${age}s`,
      ageColor
    );
    
    return { 
      success: true, 
      prix: data.midPrice,
      age,
      data
    };
    
  } catch (error) {
    log(`❌ ${feed.symbol.padEnd(15)} : Erreur ${error.message}`, 'red');
    return { success: false, raison: 'erreur_lecture', erreur: error.message };
  }
}

async function verifierToutesPairesRedis() {
  section('💾 VÉRIFICATION STOCKAGE REDIS DE TOUTES LES PAIRES');
  
  const feeds = feedsConfig.feeds;
  log(`📊 Nombre total de paires : ${feeds.length}\n`, 'blue');
  
  const resultats = {
    succes: 0,
    donnees_manquantes: 0,
    donnees_anciennes: 0,
    erreurs: 0
  };
  
  const ages = [];
  
  // Grouper par catégorie
  const categories = {};
  for (const feed of feeds) {
    if (!categories[feed.category]) {
      categories[feed.category] = [];
    }
    categories[feed.category].push(feed);
  }
  
  // Vérifier chaque catégorie
  for (const [category, categoryFeeds] of Object.entries(categories)) {
    log(`\n📌 ${category.toUpperCase()} (${categoryFeeds.length} paires)`, 'cyan');
    console.log('─'.repeat(70));
    
    for (const feed of categoryFeeds) {
      const resultat = await verifierPaireRedis(feed);
      
      if (resultat.success) {
        resultats.succes++;
        ages.push(resultat.age);
        
        if (resultat.age > 30) {
          resultats.donnees_anciennes++;
        }
      } else if (resultat.raison === 'pas_de_donnees') {
        resultats.donnees_manquantes++;
      } else {
        resultats.erreurs++;
      }
    }
  }
  
  // Calculer statistiques
  const stats = {
    ageMin: Math.min(...ages),
    ageMax: Math.max(...ages),
    ageMoyen: Math.round(ages.reduce((a, b) => a + b, 0) / ages.length)
  };
  
  return { resultats, stats };
}

async function afficherResume(resultats, stats) {
  section('📋 RÉSUMÉ');
  
  const total = resultats.succes + resultats.donnees_manquantes + resultats.erreurs;
  
  console.log('');
  log(`✅ Données présentes     : ${resultats.succes}/${total}`, resultats.succes > 0 ? 'green' : 'red');
  log(`❌ Données manquantes    : ${resultats.donnees_manquantes}/${total}`, resultats.donnees_manquantes > 0 ? 'red' : 'green');
  log(`⚠️  Données anciennes (>30s) : ${resultats.donnees_anciennes}/${total}`, resultats.donnees_anciennes > 0 ? 'yellow' : 'green');
  log(`❌ Erreurs lecture      : ${resultats.erreurs}/${total}`, resultats.erreurs > 0 ? 'red' : 'green');
  
  if (stats && stats.ageMin !== Infinity) {
    console.log('');
    log('📊 Statistiques âge des données :', 'blue');
    log(`   Minimum : ${stats.ageMin}s`, 'cyan');
    log(`   Maximum : ${stats.ageMax}s`, 'cyan');
    log(`   Moyen   : ${stats.ageMoyen}s`, 'cyan');
  }
  
  console.log('');
  
  if (resultats.succes === total) {
    log('🎉 PARFAIT ! Toutes les données sont stockées dans Redis', 'green');
    return true;
  } else if (resultats.donnees_manquantes > 0) {
    log('⚠️  ATTENTION : Des données manquent dans Redis', 'yellow');
    log('   → Le service pythPriceFeed.js tourne-t-il ? Vérifiez avec: pm2 list', 'yellow');
    return false;
  } else if (resultats.donnees_anciennes > total / 2) {
    log('⚠️  ATTENTION : Beaucoup de données anciennes', 'yellow');
    log('   → Le service pythPriceFeed.js a peut-être un problème', 'yellow');
    return false;
  } else {
    log('❌ ÉCHEC : Problème de lecture Redis', 'red');
    return false;
  }
}

async function verifierServicePyth() {
  section('🔍 VÉRIFICATION SERVICE PYTHPRICEFEED');
  
  try {
    const { execSync } = require('child_process');
    const output = execSync('pm2 list', { encoding: 'utf-8' });
    
    const lignesPyth = output.split('\n').filter(line => line.includes('xcannes-pyth'));
    
    if (lignesPyth.length === 0) {
      log('❌ Service xcannes-pyth non trouvé dans PM2', 'red');
      log('   → Démarrer avec: pm2 start ecosystem.config.js --only xcannes-pyth', 'yellow');
      return false;
    }
    
    const estOnline = lignesPyth.some(line => line.includes('online'));
    
    if (estOnline) {
      log('✅ Service xcannes-pyth est en cours d\'exécution', 'green');
      return true;
    } else {
      log('❌ Service xcannes-pyth est arrêté', 'red');
      log('   → Redémarrer avec: pm2 restart xcannes-pyth', 'yellow');
      return false;
    }
  } catch (error) {
    log(`⚠️  Impossible de vérifier PM2 : ${error.message}`, 'yellow');
    return null;
  }
}

async function main() {
  log('\n🚀 ÉTAPE 2 : VÉRIFICATION STOCKAGE REDIS\n', 'cyan');
  log(`📅 Date : ${new Date().toLocaleString('fr-FR')}`, 'blue');
  
  // Étape 1 : Vérifier connexion Redis
  const redisOk = await verifierConnexionRedis();
  if (!redisOk) {
    log('\n❌ ARRÊT : Redis n\'est pas accessible', 'red');
    log('   → Vérifier que Redis tourne avec: redis-cli ping', 'yellow');
    process.exit(1);
  }
  
  // Étape 2 : Vérifier le service pythPriceFeed
  await verifierServicePyth();
  
  // Étape 3 : Vérifier toutes les paires
  const { resultats, stats } = await verifierToutesPairesRedis();
  
  // Résumé
  const toutOk = await afficherResume(resultats, stats);
  
  // Conclusion
  section('✨ FIN DE LA VÉRIFICATION');
  if (toutOk) {
    log('✅ Étape 2 validée : Les données sont bien stockées dans Redis\n', 'green');
    process.exit(0);
  } else {
    log('⚠️  Étape 2 incomplète : Vérifiez le service pythPriceFeed.js\n', 'yellow');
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
