# Comprendre le Backend — xcannes-dex

Ce document explique simplement ce que fait chaque fichier du backend, sans jargon technique.

Les systèmes détaillés ont leur propre document :

- `FAWAZ_SYSTEM.md` — Taux de change fiat (collecte, stockage, service)

---

## Vue d'ensemble — Les 6 processus PM2

Le backend tourne via PM2 qui lance 6 processus indépendants :

| Processus PM2 | Fichier | Port | Rôle |
|---|---|---|---|
| `xcannes-api` | `services/apiServer.js` | 3001 | Porte d'entrée unique (API REST + proxy) |
| `xcannes-websocket` | `services/websocketEnhanced.js` | 3002 | WebSocket temps réel (transactions + relay) |
| `xcannes-market-data` | `services/marketDataAPI.js` | 3003 | Taux de change forex (API interne) |
| `xcannes-fawaz-forex` | `services/fawazForexFeed.js` | — | Collecte les taux Fawaz toutes les 12h |
| `moonpay-service` | `moonpay-service/server.js` | 3010 | Achat crypto via MoonPay |
| `xcannes-frontend` | Next.js (`npm start`) | 3000 | Frontend PWA |

```
┌─────────────────────────────────────────────────────────────────┐
│                        PM2 (ecosystem.config.js)                │
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────┐  │
│  │ fawazForex   │  │ marketData   │  │ moonpay-service       │  │
│  │ Feed         │  │ API :3003    │  │ :3010                 │  │
│  │ (cron 12h)   │  │ (FX interne) │  │ (achat crypto)        │  │
│  └──────┬───────┘  └──────▲───────┘  └───────────────────────┘  │
│         │                 │                                     │
│         │ upsert          │ proxy /api/v1/*                     │
│         ▼                 │                                     │
│  ┌──────────────┐  ┌──────┴───────────────────────────────────┐ │
│  │  MongoDB     │  │ apiServer :3001                          │ │
│  │              │◄─┤  /wallet/*        → walletRoutes         │ │
│  │              │  │  /wallet/convert  → convertRoutes        │ │
│  │              │  │  /wallet-relay/*  → walletRelayRouter    │ │
│  │              │  │  /api/v1/*        → proxy → :3003        │ │
│  └──────────────┘  │  /health          → état du système      │ │
│                    └──────────────────────────────────────────┘ │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ websocketEnhanced :3002                                    ││
│  │  canal wallet:address  → streaming XRPL temps réel         ││
│  │  canal wallet-relay    → relais signature via Redis        ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Frontend Next.js :3000                                     ││
│  └─────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
```

---

## 1. apiServer.js — La porte d'entrée (port 3001)

C'est le seul serveur que le frontend contacte. Tout passe par lui.

**Ce qu'il fait :**
- **Proxy `/api/v1/*`** → redirige vers marketDataAPI (port 3003) avec un circuit breaker (si 5 échecs → coupe 30s)
- **Routes wallet** → `/wallet/balance`, `/wallet/label`, `/wallet/statement`, `/wallet/convert`, `/wallet/currency-lines`
- **Wallet relay** → `/wallet-relay/*` (challenge, connect, submit pour la signature QR)
- **Fichiers statiques** → `/wallet-app/*` (PWA wallet)
- **Santé** → `/health` (état des services)
- **Sécurité** → CORS filtré par origine, rate limiting, timeout 8s, 1 retry

**Fichiers impliqués :** `services/apiServer.js`

---

## 2. websocketEnhanced.js — Temps réel (port 3002)

Serveur WebSocket qui envoie des données en temps réel au navigateur.

**Deux canaux :**

1. **`wallet:address`** — Quand une transaction XRPL touche une adresse surveillée, le frontend est prévenu instantanément. Utilise `connectXRPL()` (connexion XRPL persistante). Comptage par référence : si 3 clients surveillent la même adresse, 1 seul abonnement XRPL, nettoyé quand le dernier client part.

2. **`wallet-relay`** — Relaie les événements de signature entre le navigateur et l'app mobile via Redis pub/sub. Le routeur wallet-relay (dans apiServer) publie sur Redis, et websocketEnhanced transmet au client WebSocket connecté.

**Fichiers impliqués :** `services/websocketEnhanced.js`

---

## 3. marketDataAPI.js — Taux de change (port 3003)

API interne (pas accessible directement par le frontend). Sert les taux de change forex lus depuis MongoDB.

**2 routes :**
- `GET /api/v1/fx/rate?from=EUR&to=USD` → calcul croisé via USD (ex. EUR→USD puis USD→GBP)
- `GET /api/v1/fx/currencies` → liste des devises disponibles (cache mémoire 1h)

**Fichiers impliqués :** `services/marketDataAPI.js`

---

## 4. fawazForexFeed.js — Collecte forex (pas de port)

Service cron qui tourne en boucle : récupère tous les taux USD/XXX depuis l'API gratuite Fawaz Ahmed, les stocke dans MongoDB, puis dort 12h.

→ Voir `FAWAZ_SYSTEM.md` pour le détail complet.

**Fichiers impliqués :** `services/fawazForexFeed.js`, `utils/fawazExcludedCurrencies.js`

---

## 5. moonpay-service — Achat crypto (port 3010)

Micro-service isolé pour l'achat de crypto via MoonPay. A ses propres routes, modèles MongoDB, et config.

**Fichiers impliqués :** tout le dossier `moonpay-service/`

---

## 6. Le système XRPL — Connexion au ledger

Le backend communique avec le réseau XRPL (blockchain XRP Ledger) via un seul point d'entrée : `xrplClient.js`.

### Deux modes de connexion

| Mode | Fonction | Usage | Utilisé par |
|---|---|---|---|
| Persistant | `connectXRPL()` | Connexion WebSocket ouverte en permanence, reçoit des événements | `websocketEnhanced.js` uniquement |
| Pool | `xrplRequestOnServer()` | Emprunte un client du pool, fait une requête, le rend | `walletHelpers.js`, `walletReplayHelpers.js`, `walletRoutes.js`, `apiServer.js` |

### Schéma des flux XRPL

```
                    XRPL Network (wss://xrplcluster.com)
                         │                    │
            WebSocket    │                    │  WebSocket
            persistant   │                    │  éphémère (pool)
                         │                    │
                         ▼                    ▼
               ┌─────────────────────────────────────┐
               │        xrplClient.js                 │
               │  connectXRPL()  │  xrplRequestOnServer()  │
               └────────┬───────┴────────────┬───────┘
                        │                    │
            on('transaction')    account_info / account_tx
                        │             submit / account_lines
                        ▼                    │
          ┌──────────────────────┐           │
          │ websocketEnhanced.js │           │
          │  wallet:address      │           │
          │  wallet-relay        │           ▼
          └──────────────────────┘  ┌────────────────────┐
                                    │ Routes wallet      │
                                    │  walletRoutes      │
                                    │  walletHelpers     │
                                    │  walletReplayHelpers│
                                    │  convertRoutes     │
                                    │  currencyLinesRoutes│
                                    └────────────────────┘
```

### Modules purs (pas de connexion réseau)

Ces fichiers transforment/parsent des données XRPL mais n'ouvrent aucune connexion :

- **`xrplPayments.js`** — Parse les transactions Payment brutes du ledger : extrait montant, direction (envoi/réception), devise, issuer, hash, date.
- **`walletOnchainReplay.js`** — Décode les mémos Xcannes attachés aux transactions (`MemoType: XCANNES`, `MemoFormat: application/json`). Reconstruit l'historique des opérations wallet à partir de la blockchain.
- **`walletCurrencyLines.js`** — Calcule les soldes RLUSD par trust line. Vérifie l'invariant : total alloué ≤ solde on-chain.
- **`walletStatement.js`** — Reconstruit un relevé bancaire avec soldes glissants (avant/après chaque mouvement), catégorise les transactions (exchange, receive, send…).

**Fichier :** `services/xrplClient.js`

---

## 7. Le wallet-relay — Signature QR

Permet à un utilisateur de signer une transaction sur son téléphone en scannant un QR code affiché sur le navigateur.

**Flux :**
1. Le navigateur demande un challenge (`POST /wallet-relay/challenge`) avec le JSON de la transaction
2. Un QR code est affiché avec l'ID du challenge
3. L'app mobile scanne, récupère le challenge (`GET /wallet-relay/challenge/:id`)
4. L'app signe la transaction et soumet le blob signé (`POST /wallet-relay/submit`)
5. Le backend vérifie la signature (via `xrpl.verify()`), soumet à XRPL, et notifie le navigateur via Redis → WebSocket

**Fichier :** `services/walletRelay/walletRelayRouter.js`

---

## 8. Les routes wallet (dossier `services/routes/`)

| Fichier | Rôle |
|---|---|
| `walletRoutes.js` | Routes principales : `GET /balance`, `GET /label`, `GET /statement` |
| `convertRoutes.js` | `POST /convert` — conversion entre devises dans le wallet |
| `currencyLinesRoutes.js` | `GET /currency-lines` + `POST /currency-lines` — gestion des lignes de devises |
| `walletHelpers.js` | Fonctions partagées : auth owner, fetch balance XRPL, build replay |
| `walletReplayHelpers.js` | Replay on-chain : lit l'historique XRPL, reconstruit l'état du wallet |
| `walletDbHelpers.js` | Accès MongoDB wallet : auth signature, cleanup adresses inactives |
| `walletConstants.js` | Constantes partagées (issuer RLUSD, limites…) |
| `walletRateLimiters.js` | Rate limiters par route (balance, currency-lines…) |

---

## 9. Les utilitaires (dossier `utils/`)

| Fichier | Rôle |
|---|---|
| `mongoClient.js` | Singleton de connexion MongoDB. 2 bases : `xcannes_dex` (marché) et `xcannes_wallet` (wallet) |
| `cacheClient.js` | Client Redis pour pub/sub (wallet-relay). Fallback mémoire si Redis absent |
| `currency.js` | `normalizeCurrencyCode()` et `decodeXrplCurrencyHex()` — normalisation des codes devise |
| `xrplHelpers.js` | `isValidXrplAddress()` — validation d'adresse XRPL (regex r + base58) |
| `originPolicy.js` | Politique CORS : vérifie si une origine est autorisée |
| `xcannesMemoSchemas.js` | Schémas de validation des mémos Xcannes (wallet_label, currency_line, conversion, payreq, moonpay…) |
| `memoMetrics.js` | Compteurs de mémos traités (log toutes les 5 min) |
| `fawazExcludedCurrencies.js` | Liste des 8 devises à ignorer dans la collecte forex |

---

## Dépendances externes

| Service | Usage |
|---|---|
| **MongoDB** | Stockage persistant (taux forex, état wallet, transactions MoonPay) |
| **Redis** | Pub/sub pour wallet-relay (relais entre apiServer et websocketEnhanced) |
| **XRPL** | Blockchain XRP Ledger (lecture et soumission de transactions) |
| **Fawaz Ahmed API** | Source gratuite des taux de change fiat |
| **MoonPay API** | Rampe d'achat crypto par carte bancaire |
