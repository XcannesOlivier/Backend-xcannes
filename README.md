# XCANNES DEX — Backend (XRPL)

Backend Node.js du wallet **XCANNES** (XRPL) : API wallet, relay QR, WebSocket temps réel, service FX (Fawaz) et microservices d’on/off‑ramp.

## Liens rapides

- `INDEX.md` — point d’entrée unique (≤10 docs canoniques)
- `documentation.md` — guide “stable” backend (setup, `.env`, run, ops)

## Ce que contient ce dépôt

- **API Wallet (Express)** : `/wallet/*` (solde, statement, lignes de devises, activation, quote/swap RLUSD↔XRP)
- **Relay QR** : `/wallet-relay/*` (connexion + signature à distance, seed jamais côté serveur)
- **WebSocket** : push temps réel (incl. relay via Redis pub/sub)
- **FX** : ingestion + API de taux EOD (Fawaz) + proxy `/api/v1/*`
- **On/Off‑ramp** : `moonpay-service/` et `topper-service/`
- **PWA statique** servie par l’API : `/wallet-app/*` (assets dans `Xcannes-/public/wallet-app/`)

Notes :

- `Xcannes-/` est un **repo séparé** (frontend Next.js) ; il peut être présent dans le workspace pour l’ops, mais n’est pas requis pour développer le backend.
- L’app mobile React Native est dans `xcannes-wallet-native/`.

## Architecture (ports par défaut)

| Service | Port | Entrée |
|---|---:|---|
| API Wallet + Relay + PWA | `3001` | `services/apiServer.js` |
| WebSocket | `3002` | `services/websocketEnhanced.js` |
| Market Data (FX) | `3003` | `services/marketDataAPI.js` |
| Feed FX (Fawaz) | n/a | `services/fawazForexFeed.js` |
| MoonPay service | `3010` | `moonpay-service/server.js` |
| Topper service | `3020` | `topper-service/server.js` |

## Démarrage local

### Prérequis

- Node.js `>= 18` (voir `.nvmrc` / `package.json`)
- MongoDB (local ou distant)
- Redis (local ou distant)

### Installer

```bash
npm ci
```

Optionnel (microservices on/off‑ramp) :

```bash
cd moonpay-service && npm ci
cd ../topper-service && npm ci
cd ..
```

### Configurer

```bash
cp .env.example .env
```

Puis remplacer les `CHANGEME_*` nécessaires (au minimum Mongo/Redis + XRPL + CORS).

### Lancer (sans PM2)

Dans des terminaux séparés :

```bash
node services/marketDataAPI.js
node services/fawazForexFeed.js
node services/websocketEnhanced.js
node services/apiServer.js
```

Optionnel :

```bash
node moonpay-service/server.js
node topper-service/server.js
```

## Healthchecks

- API : `GET /health` (port `3001`)
- Market Data : `GET /health` (port `3003`)
- MoonPay : `GET /health` (port `3010`)
- Topper : `GET /health` (port `3020`)

## Scripts (backend)

```bash
npm test
npm run lint
npm run format:check
```

## Déploiement (PM2)

- Config : `ecosystem.config.js`
- Commandes :

```bash
npm run start
npm run status
npm run logs
```

## Structure (repères)

- `services/` : API/WS/FX + logique XRPL (quote/swap, replay, statements, relay)
- `utils/` : Mongo/Redis, schémas mémos XCANNES, helpers
- `tests/` : tests Node (`node --test`)
- `docs/` : docs techniques et notes (via `INDEX.md`)

## Sécurité (secrets)

- Ne jamais committer `.env` (il doit rester hors git).
- Ne jamais mettre de clés réelles dans les fichiers `*.example` ou la doc : utiliser `CHANGEME_*`.
