# Documentation — XCANNES DEX (Backend)

Ce document est la **référence “stable”** pour installer, configurer, exécuter et opérer le backend **XCANNES DEX** (XRPL) et ses services associés.

Pour la cartographie plus large (audit wallet, circuits FX, procédures de restart, etc.), voir l’index `docs/README.md`.

## Sommaire

- [Vue d’ensemble](#vue-densemble)
- [Architecture (services & ports)](#architecture-services--ports)
- [Prérequis](#prérequis)
- [Configuration (.env)](#configuration-env)
- [Démarrage local](#démarrage-local)
- [Healthchecks](#healthchecks)
- [Tests, lint, format](#tests-lint-format)
- [Déploiement (PM2)](#déploiement-pm2)
- [Logs & dépannage](#logs--dépannage)
- [Sécurité (secrets)](#sécurité-secrets)
- [Docs complémentaires](#docs-complémentaires)

## Vue d’ensemble

Le dépôt `xcannes-dex` contient :

- **API Wallet (Express)** : endpoints `/wallet/*` + `/wallet-relay/*` + endpoints utilitaires (healthcheck, proxy FX).
- **WebSocket** : push temps réel (notamment relay), avec Redis pub/sub.
- **Market Data (FX)** : API de taux (EOD) + proxy.
- **Feed FX (Fawaz)** : ingestion/collecte des taux FX et stockage en MongoDB.
- **On/Off-ramp** : microservices dédiés `moonpay-service/` et `topper-service/`.

Le repo inclut aussi :

- `Xcannes-/` : frontend Next.js (repo séparé ; présent ici pour déploiement/ops mais géré dans son propre dépôt).
- `xcannes-wallet-native/` : app mobile React Native.

## Architecture (services & ports)

Les ports sont configurables via `.env`, mais les valeurs par défaut (et celles utilisées dans `ecosystem.config.js`) sont :

| Service | Port | Entrée principale |
|---|---:|---|
| API Wallet + Relay + PWA statique | `3001` | `services/apiServer.js` |
| WebSocket | `3002` | `services/websocketEnhanced.js` |
| Market Data (FX) | `3003` | `services/marketDataAPI.js` |
| Feed FX (Fawaz) | n/a | `services/fawazForexFeed.js` |
| MoonPay service | `3010` | `moonpay-service/server.js` |
| Topper service | `3020` | `topper-service/server.js` |

Notes :

- L’API sert aussi une PWA statique sous `/wallet-app/*` (assets dans `Xcannes-/public/wallet-app/`).
- Le WebSocket utilise Redis pour relayer certains événements (pub/sub) quand plusieurs instances API tournent.

## Prérequis

- Node.js `>= 18` (voir `package.json` / `.nvmrc`)
- MongoDB accessible (local ou distant)
- Redis accessible (local ou distant)
- (Optionnel “prod-like”) PM2 : `npm i -g pm2`

## Configuration (.env)

- Le backend lit ses variables depuis `.env` (chargé via `dotenv`).
- Le template de référence est `./.env.example`.

### Variables minimales (dev)

À minima, pour lancer l’API et les services de base :

- MongoDB : `MONGODB_URI`, `MONGODB_DB_NAME` (et éventuellement `MONGODB_WALLET_DB_NAME`)
- Redis : `REDIS_URL`
- XRPL : `XRPL_WS_URL` (et/ou fallbacks), `RLUSD_ISSUER`
- Réseau / CORS : `ALLOWED_ORIGINS`, `FRONTEND_URL`
- Ports : `API_PORT`, `WS_PORT`, `MARKET_API_PORT` (optionnels si defaults)

### Variables on/off-ramp (optionnelles)

Ces variables ne sont nécessaires que si tu démarres `moonpay-service/` et/ou `topper-service/` :

- MoonPay : `MOONPAY_API_KEY`, `MOONPAY_SECRET_KEY`, `MOONPAY_WEBHOOK_SECRET`, `MOONPAY_ADMIN_TOKEN`, etc.
- Topper : variables `TOPPER_*` (widgets, keys, JWK privées, etc.)

## Démarrage local

### 1) Installer

```bash
npm ci
```

Si tu utilises les microservices on/off-ramp, installer aussi leurs dépendances :

```bash
cd moonpay-service && npm ci
cd ../topper-service && npm ci
cd ..
```

### 2) Préparer l’environnement

```bash
cp .env.example .env
```

Puis remplacer les valeurs `CHANGEME_*` nécessaires dans `.env`.

### 3) Lancer (sans PM2)

Dans des terminaux séparés :

```bash
node services/marketDataAPI.js
node services/fawazForexFeed.js
node services/websocketEnhanced.js
node services/apiServer.js
```

Optionnel (on/off-ramp) :

```bash
node moonpay-service/server.js
node topper-service/server.js
```

## Healthchecks

Endpoints disponibles (par service) :

- API Wallet : `GET /health` (dans `services/apiServer.js`)
- Market Data : `GET /health` (dans `services/marketDataAPI.js`)
- MoonPay : `GET /health` (dans `moonpay-service/server.js`)
- Topper : `GET /health` (dans `topper-service/server.js`)

## Tests, lint, format

Scripts (voir `package.json`) :

```bash
npm test
npm run lint
npm run format:check
```

## Déploiement (PM2)

Le fichier PM2 principal est `ecosystem.config.js`.

### Démarrer / stopper / logs

```bash
npm run start
npm run status
npm run logs
```

Pour des procédures “ops” plus détaillées (redémarrages, cas de panne, etc.), voir `docs/RESTART_GUIDE.md`.

## Logs & dépannage

- Les logs PM2 sont configurés dans `ecosystem.config.js` et écrits dans `./logs/`.
- En cas de souci XRPL (stream, timeouts), commencer par :
  - vérifier `GET /health` sur l’API,
  - vérifier la connectivité XRPL (`XRPL_WS_URL`),
  - vérifier Redis/Mongo (latence/credentials),
  - lire les logs : `pm2 logs` (ou `tail -f logs/*.log`).

## Sécurité (secrets)

- Ne jamais committer `.env` (le fichier est censé être ignoré par `.gitignore`).
- Ne jamais mettre de clés/tokens réels dans les fichiers `*.example` / docs (utiliser `CHANGEME_*`).
- En cas d’exposition d’une clé sur un dépôt public :
  1) **révoquer/rotater** immédiatement la clé,
  2) supprimer la valeur de la branche actuelle,
  3) si nécessaire, **réécrire l’historique git**.

## Docs complémentaires

Index : `docs/README.md`

Recommandés :

- `docs/DEPLOYMENT_SYNC.md` : architecture prod + synchronisation frontend/backend
- `docs/RESTART_GUIDE.md` : redémarrages & dépannage PM2
- `docs/FAWAZ_SYSTEM.md` : circuit complet des taux FX
- `docs/WALLET_FEATURES.md` : résumé fonctionnalités (taxonomie)
- `docs/Dossier_wallet/WALLET_STATUS.md` : état réel + points critiques
