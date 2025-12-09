#!/usr/bin/env node

/**
 * Monitoring: checkWebsocketStatus
 *
 * - Interroge l'endpoint HTTP de statut WebSocket (WS_STATUS_PORT)
 * - Vérifie en particulier l'état des carnets pour XCS_XRP, XCS_RLUSD, XRP_RLUSD
 */

const path = require('path');
const dotenv = require('dotenv');

const projectRoot = path.resolve(__dirname, '..', '..');
dotenv.config({ path: path.join(projectRoot, '.env') });

if (typeof fetch !== 'function') {
  // eslint-disable-next-line no-console
  console.error('❌ Global fetch non disponible. Utilisez Node.js 18+ pour exécuter ce script.');
  process.exit(1);
}

const wsPort = Number(process.env.WS_PORT || '3002');
const statusPort = Number(process.env.WS_STATUS_PORT || String(wsPort + 100));
const statusUrl = `http://127.0.0.1:${statusPort}/status`;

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
  try {
    const status = await httpJson(statusUrl, 'WebSocket /status');

    if (!status || status.status !== 'ok') {
      // eslint-disable-next-line no-console
      console.error('❌ WebSocket /status ne retourne pas status=ok');
      process.exitCode = 1;
      return;
    }

    const snapshots = Array.isArray(status.orderbooks && status.orderbooks.stalePairs)
      ? status.orderbooks.stalePairs
      : [];

    const criticalPairs = new Set(['XCS_XRP', 'XCS_RLUSD', 'XRP_RLUSD']);

    const staleCritical = snapshots.filter((entry) => {
      return (
        entry &&
        criticalPairs.has(entry.pair) &&
        (entry.stale === true || entry.staleReason != null)
      );
    });

    if (staleCritical.length > 0) {
      // eslint-disable-next-line no-console
      console.error(
        `❌ WebSocket: ${staleCritical.length} paire(s) critique(s) RLUSD/XCS marquée(s) "stale".`,
      );
      staleCritical.forEach((entry) => {
        // eslint-disable-next-line no-console
        console.error(
          `   - ${entry.pair}: staleReason=${entry.staleReason || 'unknown'}, ageMs=${
            entry.ageMs != null ? entry.ageMs : 'n/a'
          }`,
        );
      });
      process.exitCode = 1;
      return;
    }

    // eslint-disable-next-line no-console
    console.log(
      `✅ WebSocket status OK – clients=${status.clients}, subscriptions=${status.subscriptions}, aucune paire RLUSD/XCS stale.`,
    );
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`❌ WebSocket /status KO (${statusUrl}): ${err.message}`);
    process.exitCode = 1;
  }
}

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(
    '❌ Erreur inattendue dans checkWebsocketStatus:',
    err && err.message ? err.message : err,
  );
  process.exitCode = 1;
});

