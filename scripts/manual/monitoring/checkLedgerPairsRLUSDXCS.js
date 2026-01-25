#!/usr/bin/env node

/**
 * Monitoring: checkLedgerPairsRLUSDXCS
 *
 * - Vérifie que les comptes issuer RLUSD/XCS existent sur le ledger (account_info)
 */

const path = require('path');
const dotenv = require('dotenv');

const projectRoot = path.resolve(__dirname, '..', '..', '..');
dotenv.config({ path: path.join(projectRoot, '.env') });

// eslint-disable-next-line global-require, import/no-dynamic-require
const settings = require(path.join(projectRoot, 'config', 'settings.json') || {});
// eslint-disable-next-line global-require, import/no-dynamic-require
const xrplClientModule = require(path.join(projectRoot, 'services', 'xrplClient.js'));
const { xrplRequest } = xrplClientModule;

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

  if (!ok) {
    // eslint-disable-next-line no-console
    console.error('❌ checkLedgerPairsRLUSDXCS: echec sur au moins un issuer RLUSD/XCS.');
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
