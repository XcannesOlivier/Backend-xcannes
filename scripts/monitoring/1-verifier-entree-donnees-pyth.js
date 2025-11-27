#!/usr/bin/env node
/**
 * 🔍 ÉTAPE 1 : Vérifier que les données arrivent bien de Pyth Network
 * 
 * Ce script vérifie UNIQUEMENT que l'API Hermes (Pyth Network) répond
 * et envoie bien les prix pour nos paires configurées.
 * 
 * Usage: node scripts/monitoring/1-verifier-entree-donnees-pyth.js
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const axios = require('axios');
const feedsConfig = require('../../config/pythFeeds.json');

const HERMES_BASE_URL = process.env.PYTH_HERMES_URL || 'https://hermes.pyth.network';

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

async function testerConnexionHermes() {
  section('📡 TEST DE CONNEXION API HERMES');
  
  try {
    const url = `${HERMES_BASE_URL}/api/latest_price_feeds`;
    log(`🌐 URL : ${url}`, 'blue');
    
    const response = await axios.get(url, { 
      params: { 'ids[]': '0xe62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43' }, // Bitcoin test
      timeout: 5000 
    });
    
    if (response.status === 200 && response.data) {
      log('✅ API Hermes accessible', 'green');
      return true;
    } else {
      log('❌ API Hermes répond mais format invalide', 'red');
      return false;
    }
  } catch (error) {
    log(`❌ Impossible de contacter Hermes : ${error.message}`, 'red');
    return false;
  }
}

async function verifierPaireIndividuelle(feed) {
  const pythId = process.env[feed.envVar] || feed.pythId;
  
  if (!pythId) {
    log(`⚠️  ${feed.symbol.padEnd(15)} : Pas d'ID configuré (${feed.envVar})`, 'yellow');
    return { success: false, raison: 'pas_configure' };
  }
  
  try {
    const cleanId = pythId.startsWith('0x') ? pythId.slice(2) : pythId;
    const url = `${HERMES_BASE_URL}/api/latest_price_feeds`;
    
    const response = await axios.get(url, {
      params: { 'ids[]': cleanId },
      timeout: 5000
    });
    
    if (!response.data || response.data.length === 0) {
      log(`❌ ${feed.symbol.padEnd(15)} : Aucune donnée reçue`, 'red');
      return { success: false, raison: 'pas_de_donnees' };
    }
    
    const prix = response.data[0];
    
    if (!prix.price || prix.price.price == null || prix.price.expo == null) {
      log(`❌ ${feed.symbol.padEnd(15)} : Format de prix invalide`, 'red');
      return { success: false, raison: 'format_invalide' };
    }
    
    const value = prix.price.price * Math.pow(10, prix.price.expo);
    const timestamp = prix.price.publish_time || 0;
    const age = Math.floor(Date.now() / 1000) - timestamp;
    
    log(`✅ ${feed.symbol.padEnd(15)} : ${value.toFixed(6)} ${feed.quote} (publié il y a ${age}s)`, 'green');
    
    return { 
      success: true, 
      prix: value, 
      timestamp,
      age 
    };
    
  } catch (error) {
    log(`❌ ${feed.symbol.padEnd(15)} : Erreur ${error.message}`, 'red');
    return { success: false, raison: 'erreur_requete', erreur: error.message };
  }
}

async function verifierToutesPaires() {
  section('� VÉRIFICATION DE TOUTES LES PAIRES CONFIGURÉES');
  
  const feeds = feedsConfig.feeds;
  log(`📊 Nombre total de paires : ${feeds.length}\n`, 'blue');
  
  const resultats = {
    succes: 0,
    non_configure: 0,
    erreurs: 0
  };
  
  // Grouper par catégorie
  const categories = {};
  for (const feed of feeds) {
    if (!categories[feed.category]) {
      categories[feed.category] = [];
    }
    categories[feed.category].push(feed);
  }
  
  // Tester chaque catégorie
  for (const [category, categoryFeeds] of Object.entries(categories)) {
    log(`\n📌 ${category.toUpperCase()} (${categoryFeeds.length} paires)`, 'cyan');
    console.log('─'.repeat(70));
    
    for (const feed of categoryFeeds) {
      const resultat = await verifierPaireIndividuelle(feed);
      
      if (resultat.success) {
        resultats.succes++;
      } else if (resultat.raison === 'pas_configure') {
        resultats.non_configure++;
      } else {
        resultats.erreurs++;
      }
      
      // Pause de 100ms entre chaque requête pour éviter rate limiting
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  
  return resultats;
}

async function afficherResume(resultats) {
  section('📋 RÉSUMÉ');
  
  const total = resultats.succes + resultats.non_configure + resultats.erreurs;
  
  console.log('');
  log(`✅ Paires OK          : ${resultats.succes}/${total}`, resultats.succes > 0 ? 'green' : 'red');
  log(`⚠️  Non configurées   : ${resultats.non_configure}/${total}`, resultats.non_configure > 0 ? 'yellow' : 'green');
  log(`❌ Erreurs           : ${resultats.erreurs}/${total}`, resultats.erreurs > 0 ? 'red' : 'green');
  console.log('');
  
  if (resultats.succes === total) {
    log('🎉 PARFAIT ! Toutes les paires reçoivent des données de Pyth', 'green');
    return true;
  } else if (resultats.succes > 0) {
    log('⚠️  PARTIEL : Certaines paires fonctionnent, d\'autres pas', 'yellow');
    return false;
  } else {
    log('❌ ÉCHEC : Aucune paire ne reçoit de données', 'red');
    return false;
  }
}

async function main() {
  log('\n🚀 ÉTAPE 1 : VÉRIFICATION ENTRÉE DONNÉES PYTH\n', 'cyan');
  log(`📅 Date : ${new Date().toLocaleString('fr-FR')}`, 'blue');
  log(`🌐 API  : ${HERMES_BASE_URL}`, 'blue');
  
  // Test 1 : Connexion Hermes
  const connexionOk = await testerConnexionHermes();
  if (!connexionOk) {
    log('\n❌ ARRÊT : Impossible de contacter l\'API Hermes', 'red');
    process.exit(1);
  }
  
  // Test 2 : Vérifier toutes les paires
  const resultats = await verifierToutesPaires();
  
  // Résumé
  const toutOk = await afficherResume(resultats);
  
  // Code de sortie
  section('✨ FIN DE LA VÉRIFICATION');
  if (toutOk) {
    log('✅ Étape 1 validée : Les données Pyth arrivent correctement\n', 'green');
    process.exit(0);
  } else {
    log('⚠️  Étape 1 incomplète : Vérifiez la configuration\n', 'yellow');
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
