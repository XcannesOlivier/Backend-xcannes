#!/usr/bin/env node
/**
 * Test(s) de fumée pour vérifier que les endpoints REST et WebSocket répondent.
 * Doit être exécuté avec les services déjà démarrés.
 */

const path = require('path');
const WebSocket = require('ws');

function loadEnv() {
  try {
    require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
  } catch (_) {
    // .env optionnel
  }
}

async function fetchJson(url, timeoutMs = 5000) {
  if (typeof fetch !== 'function') {
    throw new Error('fetch indisponible dans cette version de Node (>=18 requis).');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, { signal: controller.signal });
    const body = await res.json();
    return { status: res.status, body };
  } finally {
    clearTimeout(timeout);
  }
}

async function checkHttpEndpoint(name, url) {
  process.stdout.write(`🔎 ${name} (${url}) ... `);
  const { status } = await fetchJson(url);
  if (status >= 200 && status < 300) {
    console.log('OK');
  } else {
    throw new Error(`${name} a renvoyé le statut ${status}`);
  }
}

async function checkWebSocket(url, timeoutMs = 5000) {
  process.stdout.write(`🔎 WebSocket (${url}) ... `);
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { handshakeTimeout: timeoutMs });
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error('Timeout de connexion WebSocket'));
    }, timeoutMs);

    ws.once('open', () => {
      clearTimeout(timer);
      ws.terminate();
      resolve();
    });

    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
  console.log('OK');
}

async function main() {
  loadEnv();

  const apiBase = process.env.API_BASE_URL || `http://127.0.0.1:${process.env.API_PORT || 3001}`;
  const marketBase =
    process.env.MARKET_DATA_BASE_URL || `http://127.0.0.1:${process.env.MARKET_API_PORT || 3003}`;
  const wsBase = process.env.WS_BASE_URL || `ws://127.0.0.1:${process.env.WS_PORT || 3002}`;

  try {
    await checkHttpEndpoint('API /health', `${apiBase.replace(/\/$/, '')}/health`);
    await checkHttpEndpoint('Market Data /health', `${marketBase.replace(/\/$/, '')}/health`);
    await checkWebSocket(wsBase);
    console.log('🎉 Tests de fumée terminés avec succès.');
  } catch (error) {
    console.error(`❌ Smoke test échoué: ${error.message}`);
    process.exit(1);
  }
}

main();
