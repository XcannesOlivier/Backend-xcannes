#!/usr/bin/env node

/**
 * Monitoring: checkDataFeeds
 *
 * - Vérifie la disponibilité des données Pyth (EUR_USD)
 * - Vérifie la disponibilité des données Fawaz (FX EOD USD/EUR)
 */

const path = require('path');
const dotenv = require('dotenv');

const projectRoot = path.resolve(__dirname, '..', '..', '..');
dotenv.config({ path: path.join(projectRoot, '.env') });

if (typeof fetch !== 'function') {
  // eslint-disable-next-line no-console
  console.error('❌ Global fetch non disponible. Utilisez Node.js 18+ pour exécuter ce script.');
  process.exit(1);
}

const apiPort = process.env.API_PORT || '3001';
const apiBase = `http://127.0.0.1:${apiPort}`;

async function httpJson(url, label) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    return await response.json();
  } catch (err) {
    throw new Error(`Requête ${label} échouée: ${err.message}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function run() {
  let ok = true;

  // Pyth EUR_USD via proxy API 3001
  try {
    const ticker = await httpJson(
      `${apiBase}/api/v1/ticker?pair=EUR_USD`,
      'Ticker EUR_USD (Pyth)',
    );
    if (!ticker || ticker.success !== true || !ticker.data || ticker.data.symbol !== 'EUR_USD') {
      // eslint-disable-next-line no-console
      console.error('❌ Pyth ticker EUR_USD invalide.');
      ok = false;
    } else {
      // eslint-disable-next-line no-console
      console.log('✅ Pyth ticker EUR_USD OK.');
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`❌ Pyth ticker EUR_USD KO: ${err.message}`);
    ok = false;
  }

  // Fawaz FX EOD USD/EUR
  try {
    const fx = await httpJson(
      `${apiBase}/api/v1/fx/eod?base=USD&quote=EUR&days=7`,
      'FX EOD USD/EUR',
    );
    if (!fx || fx.success !== true || !fx.data || !Array.isArray(fx.data.candles)) {
      // eslint-disable-next-line no-console
      console.error('❌ Fawaz FX EOD USD/EUR invalide.');
      ok = false;
    } else {
      // eslint-disable-next-line no-console
      console.log(`✅ Fawaz FX EOD OK – ${fx.data.candles.length} bougies USD/EUR.`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`❌ Fawaz FX EOD KO: ${err.message}`);
    ok = false;
  }

  if (!ok) {
    // eslint-disable-next-line no-console
    console.error('❌ checkDataFeeds: échec sur Pyth ou Fawaz.');
    process.exitCode = 1;
    return;
  }

  // eslint-disable-next-line no-console
  console.log('✅ checkDataFeeds: flux Pyth et Fawaz OK.');
}

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(
    '❌ Erreur inattendue dans checkDataFeeds:',
    err && err.message ? err.message : err,
  );
  process.exitCode = 1;
});
