#!/usr/bin/env node

/**
 * 🔥 test:smoke
 * Batterie de tests rapides:
 * - API 3001 (health + pairs + ticker RLUSD/XRP)
 * - Market Data 3003 (health + markets)
 * - WebSocket 3002 (connexion + message "connected")
 * - XRPL (server_info via xrplClient)
 * - Pyth (ticker EUR_USD via proxy /api/v1)
 * - Fawaz (FX EOD USD/EUR via /api/v1/fx/eod)
 */

const path = require('path');
const dotenv = require('dotenv');
const WebSocket = require('ws');

const projectRoot = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(projectRoot, '.env') });

// eslint-disable-next-line global-require, import/no-dynamic-require
const { connectXRPL, disconnectXRPL } = require(path.join(projectRoot, 'services', 'xrplClient.js'));

if (typeof fetch !== 'function') {
  // Node 18+ requis pour fetch global
  // eslint-disable-next-line no-console
  console.error('❌ Global fetch non disponible. Utilisez Node.js 18+ pour exécuter test:smoke.');
  process.exit(1);
}

const apiPort = process.env.API_PORT || '3001';
const marketApiPort = process.env.MARKET_API_PORT || process.env.MARKET_DATA_PORT || '3003';
const wsPort = process.env.WS_PORT || '3002';

const apiBase = `http://127.0.0.1:${apiPort}`;
const marketBase = `http://127.0.0.1:${marketApiPort}`;
const wsUrl = `ws://127.0.0.1:${wsPort}`;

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

async function checkApi() {
  try {
    const health = await httpJson(`${apiBase}/health`, 'API /health');
    if (!health || health.status !== 'ok') {
      return { ok: false, message: 'API /health ne retourne pas status=ok', fatal: true };
    }

    const pairs = await httpJson(`${apiBase}/pairs`, 'API /pairs');
    if (!pairs || !Array.isArray(pairs.pairs) || pairs.pairs.length === 0) {
      return { ok: false, message: 'API /pairs ne retourne aucune paire', fatal: true };
    }

    // Ticker de base pour une paire XRPL clé (RLUSD_XRP)
    const ticker = await httpJson(`${apiBase}/api/v1/ticker?pair=RLUSD_XRP`, 'API ticker RLUSD_XRP');
    if (!ticker || ticker.success !== true || !ticker.data || ticker.data.symbol !== 'RLUSD_XRP') {
      return { ok: false, message: 'Ticker RLUSD_XRP invalide via API 3001', fatal: true };
    }

    return {
      ok: true,
      message: `API OK – ${pairs.pairs.length} paires, ticker RLUSD_XRP disponible.`,
      fatal: true,
    };
  } catch (err) {
    return { ok: false, message: err.message, fatal: true };
  }
}

async function checkMarketData() {
  try {
    const health = await httpJson(`${marketBase}/health`, 'Market Data /health');
    if (!health || health.status !== 'ok') {
      return { ok: false, message: 'Market Data /health ne retourne pas status=ok', fatal: true };
    }

    const markets = await httpJson(`${marketBase}/api/v1/markets`, 'Market Data /api/v1/markets');
    if (!markets || markets.success !== true || !Array.isArray(markets.data)) {
      return {
        ok: false,
        message: 'Market Data /api/v1/markets ne retourne pas un tableau "data".',
        fatal: true,
      };
    }

    return {
      ok: true,
      message: `Market Data OK – ${markets.data.length} marchés XRPL.`,
      fatal: true,
    };
  } catch (err) {
    return { ok: false, message: err.message, fatal: true };
  }
}

async function checkWebSocket() {
  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl, { handshakeTimeout: 5000 });
    const timeoutId = setTimeout(() => {
      try {
        ws.terminate();
      } catch (_) {
        // ignore
      }
      resolve({
        ok: false,
        message: 'Timeout WebSocket (aucune réponse dans les 5s).',
        fatal: true,
      });
    }, 5000);

    ws.on('open', () => {
      // rien à faire ici, on attend le message "connected"
    });

    ws.on('message', (data) => {
      try {
        const payload = JSON.parse(String(data));
        if (payload && payload.type === 'connected') {
          clearTimeout(timeoutId);
          ws.close();
          resolve({
            ok: true,
            message: 'WebSocket 3002 OK – message "connected" reçu.',
            fatal: true,
          });
        }
      } catch (_) {
        // ignorer les messages non JSON
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timeoutId);
      resolve({
        ok: false,
        message: `Erreur WebSocket: ${err.message}`,
        fatal: true,
      });
    });
  });
}

async function checkXRPL() {
  let client;
  try {
    client = await connectXRPL();
    const info = await client.request({ command: 'server_info' });
    const version = info && info.result && info.result.info && info.result.info.build_version;
    return {
      ok: true,
      message: `XRPL OK – build_version=${version || 'inconnu'}.`,
      fatal: true,
    };
  } catch (err) {
    return { ok: false, message: `XRPL indisponible: ${err.message}`, fatal: true };
  } finally {
    try {
      await disconnectXRPL();
    } catch (_) {
      // ignore
    }
  }
}

async function checkPyth() {
  try {
    const ticker = await httpJson(
      `${apiBase}/api/v1/ticker?pair=EUR_USD`,
      'Ticker EUR_USD (Pyth via API 3001)',
    );
    if (!ticker || ticker.success !== true || !ticker.data || ticker.data.symbol !== 'EUR_USD') {
      return {
        ok: false,
        message: 'Ticker EUR_USD invalide ou indisponible (Pyth).',
        fatal: false,
      };
    }
    return {
      ok: true,
      message: 'Pyth OK – ticker EUR_USD disponible via /api/v1/ticker.',
      fatal: false,
    };
  } catch (err) {
    return { ok: false, message: `Pyth non joignable via API: ${err.message}`, fatal: false };
  }
}

async function checkFawaz() {
  try {
    const fx = await httpJson(
      `${apiBase}/api/v1/fx/eod?base=USD&quote=EUR&days=7`,
      'FX EOD USD/EUR',
    );
    if (!fx || fx.success !== true || !fx.data || !Array.isArray(fx.data.candles)) {
      return {
        ok: false,
        message: 'FX EOD USD/EUR invalide ou sans "candles".',
        fatal: false,
      };
    }
    return {
      ok: true,
      message: `Fawaz OK – ${fx.data.candles.length} bougies USD/EUR disponibles.`,
      fatal: false,
    };
  } catch (err) {
    return { ok: false, message: `Fawaz non joignable: ${err.message}`, fatal: false };
  }
}

async function run() {
  const checks = [];

  checks.push({ name: 'api', ...(await checkApi()) });
  checks.push({ name: 'marketData', ...(await checkMarketData()) });
  checks.push({ name: 'websocket', ...(await checkWebSocket()) });
  checks.push({ name: 'xrpl', ...(await checkXRPL()) });
  checks.push({ name: 'pyth', ...(await checkPyth()) });
  checks.push({ name: 'fawaz', ...(await checkFawaz()) });

  let fatalFailures = 0;
  let nonFatalFailures = 0;

  for (const check of checks) {
    if (check.ok) {
      // eslint-disable-next-line no-console
      console.log(`✅ [${check.name}] ${check.message}`);
    } else if (check.fatal) {
      fatalFailures += 1;
      // eslint-disable-next-line no-console
      console.error(`❌ [${check.name}] ${check.message}`);
    } else {
      nonFatalFailures += 1;
      // eslint-disable-next-line no-console
      console.warn(`⚠️ [${check.name}] ${check.message}`);
    }
  }

  if (nonFatalFailures > 0) {
    // eslint-disable-next-line no-console
    console.warn(`⚠️  test:smoke – ${nonFatalFailures} check(s) non critiques en échec.`);
  }

  if (fatalFailures > 0) {
    // eslint-disable-next-line no-console
    console.error(`❌  test:smoke – ${fatalFailures} check(s) critiques en échec.`);
    process.exitCode = 1;
    return;
  }

  // eslint-disable-next-line no-console
  console.log('✅ test:smoke – tous les checks critiques sont OK.');
}

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('❌ Erreur inattendue dans test:smoke:', err && err.message ? err.message : err);
  process.exitCode = 1;
});
