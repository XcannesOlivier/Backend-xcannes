#!/usr/bin/env node

/**
 * Monitoring: checkApiHealth
 *
 * - Vérifie /health et /pairs sur l'API 3001
 * - Vérifie /health et /api/v1/markets sur Market Data 3003
 *
 * Usage: node scripts/manual/monitoring/checkApiHealth.js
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
const marketApiPort = process.env.MARKET_API_PORT || process.env.MARKET_DATA_PORT || '3003';

const apiBase = `http://127.0.0.1:${apiPort}`;
const marketBase = `http://127.0.0.1:${marketApiPort}`;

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

  try {
    const health = await httpJson(`${apiBase}/health`, 'API /health');
    if (!health || health.status !== 'ok') {
      // eslint-disable-next-line no-console
      console.error('❌ API /health ne retourne pas status=ok');
      ok = false;
    } else {
      // eslint-disable-next-line no-console
      console.log('✅ API /health OK');
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`❌ API /health KO: ${err.message}`);
    ok = false;
  }

  try {
    const pairs = await httpJson(`${apiBase}/pairs`, 'API /pairs');
    if (!pairs || !Array.isArray(pairs.pairs) || pairs.pairs.length === 0) {
      // eslint-disable-next-line no-console
      console.error('❌ API /pairs ne retourne aucune paire.');
      ok = false;
    } else {
      // eslint-disable-next-line no-console
      console.log(`✅ API /pairs OK – ${pairs.pairs.length} paires.`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`❌ API /pairs KO: ${err.message}`);
    ok = false;
  }

  try {
    const health = await httpJson(`${marketBase}/health`, 'Market Data /health');
    if (!health || health.status !== 'ok') {
      // eslint-disable-next-line no-console
      console.error('❌ Market Data /health ne retourne pas status=ok');
      ok = false;
    } else {
      // eslint-disable-next-line no-console
      console.log('✅ Market Data /health OK');
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`❌ Market Data /health KO: ${err.message}`);
    ok = false;
  }

  try {
    const markets = await httpJson(
      `${marketBase}/api/v1/markets`,
      'Market Data /api/v1/markets',
    );
    if (!markets || markets.success !== true || !Array.isArray(markets.data)) {
      // eslint-disable-next-line no-console
      console.error('❌ Market Data /api/v1/markets ne retourne pas un tableau data.');
      ok = false;
    } else {
      // eslint-disable-next-line no-console
      console.log(`✅ Market Data /api/v1/markets OK – ${markets.data.length} marchés.`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`❌ Market Data /api/v1/markets KO: ${err.message}`);
    ok = false;
  }

  if (!ok) {
    // eslint-disable-next-line no-console
    console.error('❌ checkApiHealth: échec de certains checks API/Market Data.');
    process.exitCode = 1;
    return;
  }

  // eslint-disable-next-line no-console
  console.log('✅ checkApiHealth: API 3001 et Market Data 3003 OK.');
}

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('❌ Erreur inattendue dans checkApiHealth:', err && err.message ? err.message : err);
  process.exitCode = 1;
});
