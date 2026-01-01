#!/usr/bin/env node

/**
 * 🔍 check:env
 * Vérifie la présence et le format des variables d'environnement critiques,
 * ainsi que la structure de config/settings.json et config/pythFeeds.json.
 *
 * Objectif: fast-fail pré-déploiement, sans appels réseau.
 */

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const projectRoot = path.resolve(__dirname, '..');
const envPath = path.join(projectRoot, '.env');

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const errors = [];
const warnings = [];

function addError(message) {
  errors.push(message);
}

function addWarning(message) {
  warnings.push(message);
}

function checkEnvVar(name, options = {}) {
  const label = options.label || name;
  const rawValue = process.env[name];

  if (options.required && (rawValue === undefined || rawValue === null || String(rawValue).trim() === '')) {
    addError(`Variable requise manquante: ${label}`);
    return;
  }

  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return;
  }

  const value = String(rawValue).trim();

  if (options.number) {
    const num = Number(value);
    if (!Number.isFinite(num)) {
      addError(`Variable ${label} doit être numérique, valeur actuelle="${value}"`);
      return;
    }
    if (options.min !== undefined && num < options.min) {
      addError(`Variable ${label} doit être >= ${options.min}, valeur actuelle=${num}`);
    }
    if (options.max !== undefined && num > options.max) {
      addError(`Variable ${label} doit être <= ${options.max}, valeur actuelle=${num}`);
    }
  }

  if (options.url) {
    try {
      // eslint-disable-next-line no-new
      new URL(value);
    } catch (err) {
      addError(`Variable ${label} doit être une URL valide (${err.message})`);
    }
  }

  if (options.oneOf && Array.isArray(options.oneOf) && options.oneOf.length > 0) {
    if (!options.oneOf.includes(value)) {
      addError(`Variable ${label} doit être dans [${options.oneOf.join(', ')}], valeur actuelle="${value}"`);
    }
  }

  if (options.regex && !options.regex.test(value)) {
    addError(`Variable ${label} ne respecte pas le format attendu (regex ${options.regex})`);
  }
}

function loadJsonConfig(relativePath, label) {
  const fullPath = path.join(projectRoot, relativePath);
  if (!fs.existsSync(fullPath)) {
    addError(`Fichier de configuration manquant: ${relativePath}`);
    return null;
  }

  try {
    // require sur un chemin absolu pour éviter le cache relatif
    // eslint-disable-next-line global-require, import/no-dynamic-require
    return require(fullPath);
  } catch (err) {
    addError(`Impossible de parser ${label} (${relativePath}): ${err.message}`);
    return null;
  }
}

async function main() {
  console.log('🔎 Vérification environnement (.env + config) ...');

  const settings = loadJsonConfig('config/settings.json', 'config/settings.json');
  const pythFeeds = loadJsonConfig('config/pythFeeds.json', 'config/pythFeeds.json');

  // --- XRPL ---
  checkEnvVar('XRPL_WS_URL', { required: true, url: true });
  checkEnvVar('XRPL_WS_FALLBACK_1', { url: true });
  checkEnvVar('XRPL_WS_FALLBACK_2', { url: true });
  checkEnvVar('XRPL_REQUEST_INTERVAL_MS', { number: true, min: 50 });
  checkEnvVar('XRPL_REQUEST_MAX_RETRIES', { number: true, min: 0 });
  checkEnvVar('XRPL_REQUEST_BACKOFF_MS', { number: true, min: 0 });
  checkEnvVar('XRPL_REQUEST_MAX_BACKOFF_MS', { number: true, min: 0 });

  // --- Redis ---
  checkEnvVar('REDIS_URL', { required: true, url: true });
  checkEnvVar('CACHE_DEFAULT_TTL', { number: true, min: 1 });
  checkEnvVar('CACHE_ORDERBOOK_TTL', { number: true, min: 1 });
  checkEnvVar('CACHE_TICKER_TTL', { number: true, min: 1 });

  // --- MongoDB ---
  checkEnvVar('MONGODB_URI', { required: true, url: true });
  checkEnvVar('MONGODB_DB_NAME', { required: true });
  checkEnvVar('MONGODB_WALLET_DB_NAME', { required: false });
  checkEnvVar('MONGO_INDEXER_ENABLED', { oneOf: ['true', 'false'] });
  checkEnvVar('MONGO_INDEXER_TEST_MODE', { oneOf: ['true', 'false'] });
  checkEnvVar('MONGO_INDEXER_USE_ALL_DEX_PAIRS', { oneOf: ['true', 'false'] });

  if (!process.env.MONGODB_WALLET_DB_NAME) {
    addWarning(
      'MONGODB_WALLET_DB_NAME non défini: le backend utilisera la valeur par défaut "xcannes_wallet".'
    );
  } else if (process.env.MONGODB_WALLET_DB_NAME === process.env.MONGODB_DB_NAME) {
    addWarning(
      'MONGODB_WALLET_DB_NAME est identique à MONGODB_DB_NAME: la séparation wallet/marchés ne sera pas effective.'
    );
  }

  // --- Ports API / WS / Market Data ---
  checkEnvVar('API_PORT', { required: true, number: true, min: 1, max: 65535 });
  checkEnvVar('WS_PORT', { required: true, number: true, min: 1, max: 65535 });
  // Market Data: accepter MARKET_API_PORT ou MARKET_DATA_PORT
  if (!process.env.MARKET_API_PORT && !process.env.MARKET_DATA_PORT) {
    addWarning('Aucun port Market Data défini (MARKET_API_PORT ou MARKET_DATA_PORT). PM2 fournit déjà MARKET_API_PORT=3003, vérifier la configuration.');
  } else {
    checkEnvVar('MARKET_API_PORT', { number: true, min: 1, max: 65535 });
    checkEnvVar('MARKET_DATA_PORT', { number: true, min: 1, max: 65535 });
  }

  checkEnvVar('WS_ENABLE_XRPL_BACKUP', { oneOf: ['true', 'false'] });
  checkEnvVar('FRONTEND_URL', { required: true, url: true });
  checkEnvVar('ALLOWED_ORIGINS', { required: true });

  // --- Pyth ---
  checkEnvVar('PYTH_HERMES_URL', { required: true, url: true });
  checkEnvVar('PYTH_POLL_INTERVAL_MS', { number: true, min: 500 });
  checkEnvVar('PYTH_PRICE_TTL', { number: true, min: 1 });
  checkEnvVar('PYTH_REDIS_CHANNEL', { required: true });
  checkEnvVar('PYTH_REQUEST_TIMEOUT_MS', { number: true, min: 1000 });
  checkEnvVar('PYTH_BATCH_SIZE', { number: true, min: 1 });

  if (pythFeeds && Array.isArray(pythFeeds.feeds)) {
    const feedsWithEnv = pythFeeds.feeds.filter(feed => typeof feed.envVar === 'string' && feed.envVar.length > 0);
    const configuredFeeds = feedsWithEnv.filter(feed => {
      return process.env[feed.envVar] && String(process.env[feed.envVar]).trim().length > 0;
    });
    if (feedsWithEnv.length > 0 && configuredFeeds.length === 0) {
      addWarning('Aucun flux PYTH_FEED_* configuré dans .env alors que des feeds existent dans config/pythFeeds.json. Le service Pyth n\'aura aucun flux actif.');
    }
  }

  // --- Fawaz (Forex EOD) ---
  checkEnvVar('FAWAZ_UPDATE_INTERVAL_HOURS', { number: true, min: 1 });
  checkEnvVar('FAWAZ_REQUEST_TIMEOUT_MS', { number: true, min: 1000 });

  // --- XUMM ---
  checkEnvVar('XUMM_API_KEY', { required: true });
  checkEnvVar('XUMM_API_SECRET', { required: true });
  checkEnvVar('XUMM_RETURN_URL_WEB', { required: true, url: true });

  // --- Stripe ---
  checkEnvVar('STRIPE_SECRET_KEY', { required: true });
  checkEnvVar('STRIPE_WEBHOOK_SECRET', { required: true });
  checkEnvVar('XCS_PRICE_USD', { required: true, number: true, min: 0 });

  // --- Node env ---
  checkEnvVar('NODE_ENV', {
    required: true,
    oneOf: ['production', 'development', 'test'],
  });

  // --- Config settings.json ---
  if (settings) {
    if (!Array.isArray(settings.pairs) || settings.pairs.length === 0) {
      addError('config/settings.json: le champ "pairs" doit être un tableau non vide.');
    }

    if (!Array.isArray(settings.quickAccess) || settings.quickAccess.length === 0) {
      addWarning('config/settings.json: "quickAccess" est vide ou manquant (UX quick-access des paires).');
    }
  }

  // --- Config pythFeeds.json ---
  if (pythFeeds) {
    if (!Array.isArray(pythFeeds.feeds) || pythFeeds.feeds.length === 0) {
      addWarning('config/pythFeeds.json: "feeds" est vide. Aucun marché externe Pyth ne sera exposé.');
    }
  }

  // --- Résumé ---
  if (warnings.length > 0) {
    console.warn('⚠️  Avertissements configuration:');
    for (const message of warnings) {
      console.warn(` - ${message}`);
    }
  }

  if (errors.length > 0) {
    console.error('❌ Erreurs de configuration détectées:');
    for (const message of errors) {
      console.error(` - ${message}`);
    }
    console.error(`\ncheck:env terminé avec ${errors.length} erreur(s).`);
    process.exitCode = 1;
    return;
  }

  console.log('✅ check:env OK – environnement prêt (config de base valide).');
}

main().catch((err) => {
  console.error('❌ Erreur inattendue dans check:env:', err && err.message ? err.message : err);
  process.exitCode = 1;
});
