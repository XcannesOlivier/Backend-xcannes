#!/usr/bin/env node

/**
 * Monitoring: checkLedgerPairsRLUSDXCS
 *
 * - Vérifie que les comptes issuer RLUSD/XCS existent sur le ledger (account_info)
 * - Vérifie que les books XRPL pour XRP/RLUSD, XCS/XRP, XCS/RLUSD sont accessibles
 */

const path = require('path');
const dotenv = require('dotenv');

const projectRoot = path.resolve(__dirname, '..', '..');
dotenv.config({ path: path.join(projectRoot, '.env') });

// eslint-disable-next-line global-require, import/no-dynamic-require
const settings = require(path.join(projectRoot, 'config', 'settings.json') || {});
// eslint-disable-next-line global-require, import/no-dynamic-require
const xrplClientModule = require(path.join(projectRoot, 'services', 'xrplClient.js'));
// eslint-disable-next-line global-require, import/no-dynamic-require
const xrplHelpers = require(path.join(projectRoot, 'utils', 'xrplHelpers.js'));

const { xrplRequest } = xrplClientModule;
const { fetchOrderbook } = xrplHelpers;

async function run() {
  const pairs = Array.isArray(settings.pairs) ? settings.pairs : [];

  const targetPairs = pairs.filter((pair) => {
    if (!pair) return false;
    if (pair.base === 'XRP' && pair.counter === 'RLUSD') return true;
    if (pair.base === 'XCS' && pair.counter === 'XRP') return true;
    if (pair.base === 'XCS' && pair.counter === 'RLUSD') return true;
    return false;
  });

  if (targetPairs.length === 0) {
    // eslint-disable-next-line no-console
    console.error(
      '❌ Aucune paire RLUSD/XCS trouvée dans config/settings.json (XRP/RLUSD, XCS/XRP, XCS/RLUSD).',
    );
    process.exitCode = 1;
    return;
  }

  // Collecter les issuers uniques
  const issuers = new Set();
  targetPairs.forEach((pair) => {
    if (!pair) return;
    if (pair.issuer) issuers.add(String(pair.issuer));
    if (pair.baseIssuer) issuers.add(String(pair.baseIssuer));
    if (pair.counterIssuer) issuers.add(String(pair.counterIssuer));
  });

  let ok = true;

  // Vérifier account_info pour chaque issuer
  for (const account of issuers) {
    if (!account || account === 'null' || account === 'undefined') continue;
    try {
      // eslint-disable-next-line no-await-in-loop
      const info = await xrplRequest({
        command: 'account_info',
        account,
        ledger_index: 'validated',
      });
      const exists = info && info.result && info.result.account_data;
      if (!exists) {
        // eslint-disable-next-line no-console
        console.error(`❌ Compte issuer XRPL introuvable ou incomplet: ${account}`);
        ok = false;
      } else {
        // eslint-disable-next-line no-console
        console.log(`✅ Issuer XRPL OK: ${account}`);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`❌ account_info échoué pour issuer ${account}: ${err.message}`);
      ok = false;
    }
  }

  // Vérifier les books XRPL via fetchOrderbook
  for (const pair of targetPairs) {
    const label = `${pair.base}/${pair.counter}`;
    const symbol = `${pair.base}_${pair.counter}`;
    try {
      // eslint-disable-next-line no-await-in-loop
      const orderbook = await fetchOrderbook(pair, 5);
      if (!orderbook || !Array.isArray(orderbook.asks) || !Array.isArray(orderbook.bids)) {
        // eslint-disable-next-line no-console
        console.error(`❌ fetchOrderbook ne retourne pas un carnet valide pour ${label}.`);
        ok = false;
      } else {
        const totalLevels = orderbook.asks.length + orderbook.bids.length;
        // eslint-disable-next-line no-console
        console.log(
          `✅ Book XRPL OK pour ${label} (${symbol}) – niveaux=${totalLevels}, source=${orderbook.source}.`,
        );
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`❌ Erreur fetchOrderbook pour ${label}: ${err.message}`);
      ok = false;
    }
  }

  if (!ok) {
    // eslint-disable-next-line no-console
    console.error('❌ checkLedgerPairsRLUSDXCS: échec sur au moins un issuer ou une paire RLUSD/XCS.');
    process.exitCode = 1;
    return;
  }

  // eslint-disable-next-line no-console
  console.log('✅ checkLedgerPairsRLUSDXCS: tous les issuers et books RLUSD/XCS sont accessibles.');
}

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(
    '❌ Erreur inattendue dans checkLedgerPairsRLUSDXCS:',
    err && err.message ? err.message : err,
  );
  process.exitCode = 1;
});

