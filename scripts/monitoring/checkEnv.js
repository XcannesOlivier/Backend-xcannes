#!/usr/bin/env node
/**
 * Vérifie la présence des variables d'environnement critiques
 * avant de lancer PM2 ou un service long-running.
 */

const path = require('path');
const REQUIRED_SETS = {
  core: [
    'NODE_ENV',
    'MONGODB_URI',
    'MONGODB_DB_NAME',
    'REDIS_URL'
  ],
  xrpl: [
    'XRPL_WS_URL'
  ],
  api: [
    'XUMM_API_KEY',
    'XUMM_API_SECRET',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET'
  ],
  pyth: [
    'PYTH_HERMES_URL',
    'PYTH_REDIS_CHANNEL'
  ]
};

function loadEnv() {
  try {
    require('dotenv').config({
      path: path.resolve(__dirname, '../../.env')
    });
  } catch (error) {
    // .env est optionnel, les variables peuvent venir de l'environnement.
  }
}

function listMissingVars() {
  const missing = [];
  for (const [group, keys] of Object.entries(REQUIRED_SETS)) {
    for (const key of keys) {
      if (!process.env[key]) {
        missing.push({ group, key });
      }
    }
  }
  return missing;
}

function main() {
  loadEnv();
  const missing = listMissingVars();

  if (!missing.length) {
    console.log('✅ Toutes les variables critiques sont définies.');
    process.exit(0);
  }

  console.error('❌ Variables d’environnement manquantes:');
  for (const { group, key } of missing) {
    console.error(`   - [${group}] ${key}`);
  }
  process.exit(1);
}

main();
