import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const axios = require("axios");

process.env.NODE_ENV = process.env.NODE_ENV || "test";

const { formatPairKey, resolveSymbol } = await import("../services/marketDataHelpers.js");
const { fetchCurrencyRates } = await import("../services/fawazForexFeed.js");

test("fetchCurrencyRates retourne les taux depuis l'URL primaire", async () => {
  const mockedGet = mock.method(axios, "get", async (url) => {
    assert.ok(
      url.includes("/currencies/usd.min.json"),
      "l'appel doit viser l'endpoint USD primaire"
    );
    return { data: { usd: { eur: 0.91, jpy: 150.12 } } };
  });

  try {
    const rates = await fetchCurrencyRates("usd");
    assert.equal(mockedGet.mock.callCount(), 1);
    assert.equal(rates.eur, 0.91);
    assert.equal(rates.jpy, 150.12);
  } finally {
    mock.restoreAll();
  }
});

test("fetchCurrencyRates bascule sur le fallback si le primaire échoue", async () => {
  const responses = [
    () => {
      const error = new Error("primary failed");
      error.code = "ENOTFOUND";
      throw error;
    },
    () => ({ data: { usd: { gbp: 0.8 } } })
  ];

  const mockedGet = mock.method(axios, "get", async () => responses.shift()());

  try {
    const rates = await fetchCurrencyRates("usd");
    assert.equal(mockedGet.mock.callCount(), 2);
    assert.equal(rates.gbp, 0.8);
  } finally {
    mock.restoreAll();
  }
});

test("fetchCurrencyRates rejette une réponse au format invalide", async () => {
  const mockedGet = mock.method(axios, "get", async () => ({ data: { wrong: {} } }));

  try {
    await assert.rejects(fetchCurrencyRates("usd"), /Format de réponse invalide/);
  } finally {
    mock.restoreAll();
  }
});

test("formatPairKey compose correctement la paire", () => {
  const pairKey = formatPairKey("XCS", "XRP");
  assert.equal(pairKey, "XCS_XRP");
});

test("resolveSymbol retourne une paire XRPL configurée", () => {
  const resolved = resolveSymbol("xcs_xrp");
  assert.ok(resolved);
  assert.equal(resolved.type, "xrpl");
  assert.equal(resolved.symbol, "XCS_XRP");
  assert.equal(resolved.pair.base, "XCS");
  assert.equal(resolved.pair.counter, "XRP");
});

test("resolveSymbol identifie une paire externe Pyth", () => {
  const resolved = resolveSymbol("eur_usd");
  assert.ok(resolved);
  assert.equal(resolved.type, "external");
  assert.equal(resolved.symbol, "EUR_USD");
  assert.ok(resolved.feed);
  assert.equal(resolved.feed.base, "EUR");
  assert.equal(resolved.feed.quote, "USD");
});
