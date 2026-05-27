# XCANNES DEX — Backend (XRPL) + services

Ce dépôt regroupe les services backend utilisés par le wallet **XCANNES** (XRPL) :

- **API Wallet** (Express) : endpoints `/wallet/*` (solde, statement, lignes de devises, activation, quote/swap RLUSD↔XRP)
- **Relay QR** : endpoints `/wallet-relay/*` (connexion + signature à distance, sans seed côté serveur)
- **PWA statique** servie par l’API : `/wallet-app/*` (source : `Xcannes-/public/wallet-app/`)
- **WebSocket** : push temps réel (notamment les événements du relay via Redis pub/sub)
- **FX data** : collecte + API de taux EOD (Fawaz) + proxy `/api/v1/*`
- **On/Off-ramp** : services dédiés `moonpay-service/` et `topper-service/`

Le **frontend Next.js** est présent dans `Xcannes-/` (répertoire **ignoré par le `.gitignore` de ce dépôt**, car c’est un repo séparé).  
L’app mobile **React Native** est dans `xcannes-wallet-native/`.

## Architecture (ports par défaut)

| Composant | Port | Entrée principale |
|---|---:|---|
| API Wallet + Relay + PWA | `3001` | `services/apiServer.js` |
| WebSocket | `3002` | `services/websocketEnhanced.js` |
| Market Data (FX) | `3003` | `services/marketDataAPI.js` |
| Feed FX (Fawaz) | n/a | `services/fawazForexFeed.js` |
| MoonPay service | `3010` | `moonpay-service/server.js` |
| Topper service | `3020` | `topper-service/server.js` |

## Concepts (ce que le produit fait “en vrai”)

- **RLUSD comme actif de base** : le wallet utilise une trustline RLUSD pour activer certaines fonctions.
- **Mémos XCANNES v2** (format compact) : les métadonnées “wallet” sont inscrites *on-chain* (label, conversions, payreq, MoonPay, SimpleSwap, réconciliation, carnet d’adresses). Voir `utils/xcannesMemoSchemas.js`.
- **Lignes de devises** : le wallet maintient des “allocations” de RLUSD par devise (EUR, USD, …) en s’appuyant sur les taux FX EOD.
- **Swap DEX RLUSD↔XRP** : quote indicative + préparation d’un `OfferCreate` (IOC) côté backend, signature côté wallet.

## Structure du dépôt

- `services/` : API, WebSocket, market data, logique XRPL (quotes/swaps), replay on-chain
- `utils/` : cache Redis, Mongo, schémas de mémos XCANNES, helpers
- `tests/` : tests Node (runner `node --test`)
- `docs/` : documentation technique (index : `docs/README.md`)
- `moonpay-service/` et `topper-service/` : microservices on/off-ramp
- `xcannes-wallet-native/` : app React Native (wallet non-custodial)
- `Xcannes-/` : frontend Next.js (repo séparé, ignoré ici)

## Démarrage local (développement)

### Prérequis

- Node.js `>= 18`
- MongoDB (local ou distant)
- Redis (local ou distant)

### Configuration

1) Copier la config : `cp .env.example .env`  
2) Remplacer les `CHANGEME_*` nécessaires (au minimum MongoDB/Redis + URLs publiques si vous testez CORS).

### Lancer les services (sans PM2)

Dans des terminaux séparés :

```bash
node services/marketDataAPI.js
node services/fawazForexFeed.js
node services/websocketEnhanced.js
node services/apiServer.js
```

Optionnel (si vous activez les ramps) :

```bash
node moonpay-service/server.js
node topper-service/server.js
```

### Lancer avec PM2 (plutôt “prod-like”)

```bash
npm i -g pm2
pm2 start ecosystem.config.js
pm2 status
pm2 logs
```

## Tests, lint, format (backend)

```bash
npm test
npm run lint
npm run format:check
```

## Documentation

Voir :

- `documentation.md` (référence “stable” backend)
- `docs/README.md` (index des docs techniques et audits)
