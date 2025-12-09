import test from "node:test";
import assert from "node:assert/strict";

/**
 * Test d'intégration minimal pour les paires XRPL RLUSD/XCS.
 *
 * Vérifie, via l'API 3001 (proxy vers Market Data 3003), que:
 * - le ticker est disponible pour chaque paire
 * - l'orderbook répond avec une structure valide (même si vide)
 *
 * Paires ciblées:
 * - XRP_RLUSD
 * - XCS_XRP
 * - XCS_RLUSD
 *
 * Si l'API 3001 n'est pas joignable, les tests sont marqués "skipped".
 */

const apiPort = process.env.API_PORT || "3001";
const apiBase = process.env.TEST_API_BASE || `http://127.0.0.1:${apiPort}`;

async function fetchJson(pathname) {
  const url = `${apiBase}${pathname}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(url, { signal: controller.signal });
    assert.ok(response.ok, `HTTP non OK pour ${url}: ${response.status} ${response.statusText}`);
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

test("XRPL RLUSD/XCS pairs – ticker et orderbook via API 3001", async (t) => {
  const pairs = ["XRP_RLUSD", "XCS_XRP", "XCS_RLUSD"];

  // Vérifier d'abord que l'API est joignable, sinon skip proprement
  try {
    await fetchJson("/health");
  } catch (err) {
    t.skip(`API 3001 non joignable (${apiBase}/health): ${err.message}`);
    return;
  }

  for (const pair of pairs) {
    // Ticker
    const ticker = await fetchJson(`/api/v1/ticker?pair=${pair}`);
    assert.equal(
      ticker.success,
      true,
      `ticker.success doit être true pour ${pair}`,
    );
    assert.ok(
      ticker.data,
      `ticker.data manquant pour ${pair}`,
    );
    assert.equal(
      ticker.data.symbol,
      pair,
      `ticker.data.symbol doit être "${pair}"`,
    );

    // Orderbook
    const orderbook = await fetchJson(`/api/v1/orderbook?pair=${pair}&limit=5`);
    assert.equal(
      orderbook.success,
      true,
      `orderbook.success doit être true pour ${pair}`,
    );
    assert.ok(
      orderbook.data,
      `orderbook.data manquant pour ${pair}`,
    );
    assert.equal(
      orderbook.data.symbol,
      pair,
      `orderbook.data.symbol doit être "${pair}"`,
    );
    assert.ok(
      Array.isArray(orderbook.data.bids),
      `orderbook.data.bids doit être un tableau pour ${pair}`,
    );
    assert.ok(
      Array.isArray(orderbook.data.asks),
      `orderbook.data.asks doit être un tableau pour ${pair}`,
    );
  }
});

