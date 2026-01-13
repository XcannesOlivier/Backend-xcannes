# Backend — Scripts (AS‑IS)

> **Status:** AS‑IS (source de vérité)  
> **Last Reviewed:** 2026-01-13

## NPM scripts (racine)

Définis dans `package.json` :

- `npm run start|stop|restart|logs|status` : gestion PM2 via `ecosystem.config.js`
- `npm test` : tests Node (`node --test tests`)
- `npm run validate:config` : valide `config/settings.json` (`scripts/validateConfig.js`)
- `npm run check:env` : valide `.env` (`scripts/checkEnv.js`)
- `npm run test:smoke` : smoke tests simples (`scripts/smokeTests.js`)
- `npm run check:chart` : sanity check du chart XRPL (frontend) via `Xcannes-/src/components/dex/XrplCandleChart/checkChart.cjs`

## Scripts utilitaires

Répertoire : `scripts/`

- `scripts/checkEnv.js` : check de présence/format des variables d’environnement.
- `scripts/validateConfig.js` : validation de `config/settings.json` (paires, issuers, structure).
- `scripts/smokeTests.js` : tests rapides (réponses API, services principaux).
- `scripts/run-local-stack.sh` : lance Redis/Mongo + services principaux en local (logs sous `.tmp/`), puis exécute les smoke tests.

### Data / backfills

Répertoire : `scripts/data/`

- `backfillXrplTrades.js` : backfill trades XRPL (historique) vers Mongo.
- `backfillPythHistory.js` : backfill historique Pyth vers Mongo.
- `backfillFawazHistory.js` : backfill historique FX EOD vers Mongo.
- `testBackfillXrpUsd.js` : test ciblé FX.

### Monitoring

Répertoire : `scripts/monitoring/`

- `checkApiHealth.js` : vérifie endpoints API / health.
- `checkWebsocketStatus.js` : vérifie WS (connexion / subscription).
- `checkDataFeeds.js` : vérifie flux (Pyth/FX selon config).
- `checkLedgerPairsRLUSDXCS.js` : check spécifique paires/états XRPL.
