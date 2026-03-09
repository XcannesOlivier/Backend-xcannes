# 🔍 AUDIT COMPLET — XCANNES DEX SYSTEM
**Date : 9 mars 2026**  
**Scope : Backend (services/, utils/, moonpay-service/) + Frontend (Xcannes-/) + Wallet Natif (xcannes-wallet-native/)**

---

## TABLE DES MATIÈRES

1. [Vue d'ensemble de l'architecture](#1-vue-densemble-de-larchitecture)
2. [Ce qui fonctionne bien](#2-ce-qui-fonctionne-bien)
3. [Ce qui ne fonctionne pas / est incomplet](#3-ce-qui-ne-fonctionne-pas--est-incomplet)
4. [Code mort identifié](#4-code-mort-identifié)
5. [Code dupliqué](#5-code-dupliqué)
6. [Problèmes de sécurité](#6-problèmes-de-sécurité)
7. [Problèmes de performance](#7-problèmes-de-performance)
8. [Incohérences de configuration](#8-incohérences-de-configuration)
9. [Couverture de tests](#9-couverture-de-tests)
10. [Conseils concrets — Plan d'action](#10-conseils-concrets--plan-daction)
11. [Matrice de fichiers et lignes de code](#11-matrice-de-fichiers-et-lignes-de-code)

---

## 1. VUE D'ENSEMBLE DE L'ARCHITECTURE

### Architecture macro

```
┌─────────────────────────────────────────────────────────────┐
│                     CLIENTS                                  │
│  Xcannes-/ (Next.js :2500)  │  xcannes-wallet-native (RN)  │
└──────────┬──────────────────────────────────┬───────────────┘
           │ HTTP REST                        │ WebSocket
           ▼                                  ▼
┌──────────────────────┐           ┌─────────────────────────┐
│  apiServer.js        │           │ websocketEnhanced.js    │
│  (Express :3001)     │◄─Redis──►│ (ws :3002)              │
│  ├ /wallet/*         │  pub/sub  │ ├ wallet (XRPL stream)  │
│  ├ /wallet-relay/*   │           │ └ wallet-relay           │
│  ├ /wallet-app/*     │           └──────────┬──────────────┘
│  └ /api/v1/* proxy───┼──────┐              │
└──────┬───────────────┘      │    ┌─────────▼───────────────┐
       │                       │    │ xrplClient.js           │
       │                       │    │ (pool + persistent)     │
       │                       │    └─────────┬──────────────┘
       │                       │              │ XRPL WebSocket
       │                       │              ▼
       │                       │    ┌─────────────────────────┐
       │                       │    │  XRP Ledger (Mainnet)   │
       │                       │    └─────────────────────────┘
       │                       │
       │              ┌────────▼──────────────┐
       │              │ marketDataAPI.js       │
       │              │ (http :3003)           │
       │              └────────┬──────────────┘
       │                       │
       │              ┌────────▼──────────────┐    ┌──────────────────────┐
       │              │ MongoDB                │    │ moonpay-service      │
       │              │ ├ market DB (fx rates) │    │ (Express :3005)      │
       │              │ └ wallet DB (addresses)│◄───│ (webhook, buy, sell) │
       │              └────────▲──────────────┘    └──────────────────────┘
       │                       │
       │              fawazForexFeed.js (polling CDN → MongoDB)
       │
  ┌────▼──────────────────────────────────────────────┐
  │ Logique métier (librairies pures)                  │
  │ ├ walletOnchainReplay.js (replay mémos — CŒUR)    │
  │ ├ xrplPayments.js        (parser paiements)       │
  │ ├ walletStatement.js      (relevés de compte)     │
  │ ├ walletCurrencyLines.js  (soldes/invariants)     │
  │ └ xcannesMemoSchemas.js   (validation mémos)      │
  └───────────────────────────────────────────────────┘
```

### 6 services PM2

| Service | Port | Fichier | Rôle |
|---|---|---|---|
| `xcannes-api` | 3001 | `services/apiServer.js` | API REST principale |
| `xcannes-ws` | 3002 | `services/websocketEnhanced.js` | WebSocket temps réel |
| `xcannes-market-data` | 3003 | `services/marketDataAPI.js` | API taux de change |
| `xcannes-fawaz-forex` | — | `services/fawazForexFeed.js` | Polling FX CDN → MongoDB |
| `xcannes-moonpay` | 3005 | `moonpay-service/server.js` | Buy/sell fiat via MoonPay |
| `xcannes-frontend` | 2500 | `Xcannes-/` (Next.js) | Frontend web |

---

## 2. CE QUI FONCTIONNE BIEN

### ✅ Architecture non-custodiale
- Les clés privées ne quittent **jamais** l'app native
- Signature locale via Keychain iOS / Keystore Android (hardware-backed, biometric)
- Le protocole relay (QR desktop → sign mobile → submit) est bien conçu

### ✅ Système de mémos on-chain
- Architecture élégante : l'état wallet est entièrement reconstruit par replay des transactions XRPL
- 6 types de mémos validés par schéma (`xcannesMemoSchemas.js`, 557 lignes)
- Replay déterministe avec tri `ledgerIndex + txHash` et dédoublonnage
- Mode "anchor" pour recaler les soldes et protéger contre les dérives cumulative

### ✅ Connexion XRPL robuste
- Dual-mode : client persistent (streaming) + pool request/response
- Retry exponentiel avec backoff configurable
- Failover multi-serveurs (`XRPL_WS_URL`, `XRPL_WS_FALLBACK_1/2`)
- Détection intelligente des erreurs retryable (`slowdown`, `too_much_load`, `timeout`)

### ✅ Circuit breaker sur le proxy FX
- `apiServer.js` implémente un circuit breaker complet (CLOSED → OPEN → HALF_OPEN) vers `marketDataAPI.js`
- Protection du frontend contre les cascades d'erreurs du service de taux

### ✅ Cross-rate FX automatique
- Calcul `USD/QUOTE ÷ USD/BASE` pour 150+ devises fiat
- Source fiable (fawazahmed0/exchange-api) avec CDN primary + fallback

### ✅ Sécurité relay
- `/submit` vérifie cryptographiquement que le `tx_blob` signé correspond à l'adresse du challenge (CRIT-03)
- `/connect` exige une preuve de propriété par signature (CRIT-02)
- Auth wallet MoonPay : session token SHA-256 avec timing-safe compare et TTL

### ✅ Frontend bien structuré
- 26 hooks spécialisés (SRP — séparation des responsabilités)
- i18n complet avec 47 locales et scripts de synchronisation
- Séparation desktop/mobile pour les modales
- WebSocket avec auto-reconnexion, heartbeat, throttle

### ✅ Documentation solide
- 10 documents Markdown (2 000+ lignes) couvrant l'architecture, le déploiement, la sécurité, les fonctionnalités
- `.env.example` bien documenté (83 lignes)

---

## 3. CE QUI NE FONCTIONNE PAS / EST INCOMPLET

### ✅ ~~CRIT-01~~ — `/submit-blob` — CORRIGÉ
**Fichier :** `services/walletRelay/walletRelayRouter.js` L443  
**Fix appliqué :** Ajout de `return res.status(400).json({ error: 'Unable to decode tx_blob' })` dans le catch du decode. Le blob malformé est maintenant bloqué avant soumission au XRPL.

### 🔴 CRIT-02 — `requireWalletOwner` = validation format seulement
**Fichier :** `services/routes/walletDbHelpers.js`  
**Impact :** Le nom de la fonction implique une preuve de propriété, mais elle ne vérifie que le format de l'adresse XRPL (`r...` + length ≥ 25). Risque de faux sentiment de sécurité pour les développeurs futurs.  
**Fix :** Renommer en `validateWalletAddressFormat()` et terminer la migration des appelants.

### 🟡 INCOMPLET — POST `/wallet/currency-lines` ne fait rien
**Fichier :** `services/routes/currencyLinesRoutes.js`  
**Impact :** La route valide les paramètres (`currencyCode`, `allocatedRlusd`, `fxRate`) puis retourne le payload existant **sans les appliquer**. L'`allocatedRlusd` et `fxRate` du body sont ignorés dans la réponse.  
**Status :** Endpoint incomplet ou placeholder non finalisé.

### ℹ️ MoonPay — En cours de développement
**Status :** Le module `moonpay-service` n'est pas finalisé. Les points ci-dessous (notification WebSocket, déduplication webhook, code mort dans les modèles) sont des travaux en cours et seront traités lors de la finalisation du module.

### ℹ️ Wallet natif — En cours de développement
**Status :** Le wallet React Native est volontairement limité au rôle de signataire pour le moment (scanner QR → signer localement → soumettre). Le dashboard (balance, historique, tokens) et l'i18n sont prévus dans une phase ultérieure de développement.



---

## 4. CODE MORT IDENTIFIÉ

### Backend — services/

| Code mort | Fichier | Détail |
|---|---|---|
| ~~`resolveTtlEnv` exporté mais 0 imports~~ | `routes/walletConstants.js` | ✅ Export supprimé — fonction conservée en interne |
| `validateWalletAddress` — 0 imports directs | `routes/walletDbHelpers.js` | Son alias déprécié `requireWalletOwner` est utilisé à sa place |
| `touchWalletAddressOnAccess` — 0 imports | `routes/walletDbHelpers.js` | Son alias `touchWalletAddressIfAuthenticated` est utilisé |
| ~~`DEFAULT_LOCAL_DEV_ORIGINS` — 0 imports~~ | `utils/originPolicy.js` | ✅ Export supprimé — constante conservée en interne |
| ~~`buildDefaultAllowedOrigins` — 0 imports~~ | `utils/originPolicy.js` | ✅ Export supprimé — fonction conservée en interne |
| `_req` paramètre inutilisé | `walletDbHelpers.js` `touchWalletAddressOnAccess` | Paramètre accepté mais jamais lu |
| `getMemoMetricsSnapshot()` privé + inutile | `utils/memoMetrics.js` | Fonction non exportée, compteurs non consultables |

### MoonPay — moonpay-service/ (en développement)

> ℹ️ Module non finalisé — le code mort et les stubs ci-dessous sont attendus et seront complétés ou nettoyés lors de la finalisation.

| Code à finaliser | Fichier | Détail |
|---|---|---|
| `markCompleted()` / `markFailed()` | `models/moonpayTransaction.js` | Méthodes prêtes mais pas encore branchées |
| `findByWallet()` / `findPendingTransactions()` | `models/moonpayTransaction.js` | Statiques prévues pour usage futur |
| `handleCustomerCreated()` / `handleCustomerUpdated()` | `controllers/webhookController.js` | Stubs à implémenter |
| `headers` / `ipAddress` dans schema | `models/webhookLog.js` | Champs prévus, pas encore peuplés |
| `generateApiSignature()` | `services/moonpayClient.js` | À valider si nécessaire ou supprimer |

### Frontend — Xcannes-/

| Code mort | Fichier | Détail |
|---|---|---|
| ~~`src/utils/useModalTransition.js`~~ | ~~Shim de re-export~~ | ✅ Shim supprimé — 24 imports migrés vers `@/hooks/useModalTransition` |

---

## 5. CODE DUPLIQUÉ

### 🔴 Duplication critique — NativeWalletContext ↔ PwaEmbeddedContext

| Fichier | Lignes |
|---|---|
| `Xcannes-/src/context/NativeWalletContext.js` | 549 |
| `Xcannes-/src/context/PwaEmbeddedContext.js` | 477 |

**~200 lignes identiques** : `fetchBalance`, `warmFullReplay`, `refreshCachedStatementsForAddress`, `updateWallet`.  
**Recommandation :** Extraire un hook `useWalletCore()` partagé contenant la logique commune (fetch, replay, cache).

### ℹ️ Séparation volontaire — wallet ↔ demo-wallet

| | Wallet réel | Demo-wallet |
|---|---|---|
| Fichiers | 64 | 39 |
| Lignes | **17 744** | **12 090** |
| Hooks | 26 | 11 |
| Modales | 12 | 9 |
| Utils | 7 | 7 |

**Décision architecturale intentionnelle :** le wallet demo et le wallet réel sont volontairement séparés, chacun avec son propre code et sa propre logique. Ce choix permet d'isoler complètement le code de démonstration (page d'accueil) du code de production (wallet réel), évitant tout risque d'interférence.

### 🟡 Duplication — Pagination XRPL copiée-collée

**Fichier :** `services/routes/walletReplayHelpers.js`
- `collectRlusdMemoTransactions()` — boucle `account_tx` + marker (~100 lignes)
- `collectExternalCurrencyMovements()` — même boucle copiée (~100 lignes)

**Recommandation :** Extraire un helper générique :
```js
async function paginateAccountTx(address, { limit, maxPages, marker, filterFn }) { ... }
```

### 🟡 Duplication — Imports en double chemin

| Symbole | Import direct | Import via walletHelpers |
|---|---|---|
| `normalizeCurrencyCode` | `walletReplayHelpers.js`, `walletRoutes.js` | `walletHelpers.js` (ré-export) |
| `decodeXrplCurrencyHex` | `walletRoutes.js` | **Non ré-exporté** par `walletHelpers.js` |
| `isValidXrplAddress` | `xrplHelpers.js` (regex custom) | — |
| `isValidAddress` | `xrpl` package (lib officielle) | relay router |

Deux mécanismes de validation d'adresse coexistent dans le même backend :
- `utils/xrplHelpers.js` : regex basique (`/^r/ && length >= 25`)
- Package `xrpl` : `isValidClassicAddress()` (base58check complet)

### 🟡 Duplication — Invariants calculés 2 fois

`computeCurrencyLineSummary()` dans `walletCurrencyLines.js` et `computeReplayInvariants()` dans `walletOnchainReplay.js` calculent tous deux `totalAllocatedRlusd`, `excessAllocatedRlusd`, et `invariantOk`.

### 🟡 Duplication — Validation fxRate/fxSource inline

`convertRoutes.js` et `currencyLinesRoutes.js` ont chacun des fonctions inline `parseOptionalPositiveNumber` et `normalizeOptionalFxSource` identiques.

### 🟡 Duplication — Graceful shutdown MoonPay

`moonpay-service/server.js` duplique verbatim le code SIGTERM / SIGINT (copy-paste).

---

## 6. PROBLÈMES DE SÉCURITÉ

| ID | Sévérité | Problème | Fichier |
|---|---|---|---|
| ~~SEC-01~~ | ✅ Corrigé | `/submit-blob` bloque désormais sur échec de decode | `walletRelayRouter.js` |
| SEC-02 | � Moyen | Admin token webhook comparé sans timing-safe (module en dev) | `moonpay-service/routes/webhook.routes.js` L26 |
| SEC-03 | 🟡 Moyen | `postMessage` avec `targetOrigin: "*"` dans PwaEmbeddedContext | `Xcannes-/src/context/PwaEmbeddedContext.js` |
| SEC-04 | 🟡 Moyen | `dangerouslySetInnerHTML` dans la home (traductions) | `Xcannes-/src/pages/index.jsx` |
| SEC-05 | 🟡 Moyen | `x-forwarded-proto/host` non validés dans `getRelayOrigin()` | `walletRelayRouter.js` |
| SEC-06 | 🟡 Moyen | Pas de rate limiting sur le relay router (`/challenge`, `/submit`) | `walletRelayRouter.js` |
| ~~SEC-07~~ | ✅ Corrigé | `isValidXrplAddress()` utilise désormais `isValidClassicAddress()` (base58check complet) | `utils/xrplHelpers.js` |
| SEC-08 | 🟢 Faible | `rawPayload` stocké en DB sans TTL ni chiffrement — données potentiellement sensibles | `moonpay-service/models/webhookLog.js` |
| SEC-09 | 🟢 Faible | Pas de rate limiting global sur l'API Express (sous-routes wallet uniquement) | `services/apiServer.js` |
| SEC-10 | 🟢 Faible | Store relay in-memory (`Map`) — pas de support multi-instance | `walletRelayRouter.js` |

---

## 7. PROBLÈMES DE PERFORMANCE

| ID | Sévérité | Problème | Fichier |
|---|---|---|---|
| PERF-01 | � | `getTransactionStats` charge toutes les tx en mémoire (module MoonPay en dev) | `moonpay-service/controllers/buyController.js` |
| PERF-02 | 🟡 | `listFawazCurrencies()` fait un `findOne` par devise (N queries) au lieu d'une seule agrégation | `services/marketDataAPI.js` |
| PERF-03 | 🟡 | Client pool XRPL sans limite de taille — la Map croît sans borne | `services/xrplClient.js` |
| PERF-04 | 🟡 | Rate limiter in-memory — risque de fuite mémoire (cleanup déclenché uniquement si `size > 1000`) | `routes/walletRateLimiters.js` |
| ~~PERF-05~~ | ✅ | `ACCEPTED_CURRENCIES` déplacé en constante module-level | `routes/walletRoutes.js` |
| PERF-06 | 🟢 | Pas de cache HTTP sur les taux FX côté `marketDataAPI.js` (seulement cache mémoire TTL 1h pour la liste des devises) | `services/marketDataAPI.js` |
| PERF-07 | 🟢 | `ensureConnected()` MongoDB bloque jusqu'à 25s en cas de failure (5 retries × 5s sleep) | `utils/mongoClient.js` |
| PERF-08 | 🟢 | `FOREX_PAIRS` est un tableau mutable exporté et réassigné dans `startPolling()` — les consommateurs précoces obtiennent un tableau vide | `services/fawazForexFeed.js` |

---

## 8. INCOHÉRENCES DE CONFIGURATION

| ID | Problème | Fichiers concernés |
|---|---|---|
| CONF-01 | **IP hardcodée** `149.28.238.173` dans 4 fichiers de config (9 occurrences) | `.env.example`, `ecosystem.config.js`, `ecosystem.dev.config.js`, `moonpay.config.js` |
| CONF-02 | **Port dev incohérent** : `originPolicy.js` default port 3000, frontend config port 2500 | `utils/originPolicy.js`, `ecosystem.config.js` |
| CONF-03 | **HTTP/HTTPS inversé** : prod utilise IP HTTP brute, dev utilise domaine HTTPS | `ecosystem.config.js` vs `ecosystem.dev.config.js` |
| ~~CONF-04~~ | ✅ **Corrigé** : doublon `WALLET_SESSION_TTL_MS` supprimé dans `.env.example` | `.env.example` |
| ~~CONF-05~~ | ✅ **Corrigé** : `WALLET_DB_NAME` remplacé par `MONGODB_WALLET_DB_NAME` dans moonpay, doublon supprimé dans `.env.example` | `moonpay-service/routes/buy.routes.js`, `.env.example` |
| CONF-06 | **Mongoose 8 options obsolètes** : `useNewUrlParser`, `useUnifiedTopology` (ignorées mais bruyantes) | `moonpay-service/config/moonpay.config.js`, `moonpay-service/server.js` |
| CONF-07 | **`"main"` dans package.json** pointe vers `ecosystem.config.js` (config PM2) au lieu d'un point d'entrée applicatif | `package.json` |
| CONF-08 | **Pas de `engines`** field dans les `package.json` — version Node.js requise non documentée | `package.json`, `moonpay-service/package.json` |
| CONF-09 | **`normalizeCurrencyCode` shadowing** : même nom exporté par `utils/currency.js` et redéfini localement dans `xcannesMemoSchemas.js` (avec contrainte longueur 2-12) | `utils/currency.js`, `utils/xcannesMemoSchemas.js` |
| CONF-10 | **`cacheClient.js` mal nommé** : ne fait que du pub/sub, pas de cache. Le « memory fallback » commenté n'existe pas | `utils/cacheClient.js` |

---

## 9. COUVERTURE DE TESTS

### Situation actuelle

| Fichier de test | Tests | Module testé | Couverture |
|---|---|---|---|
| `tests/decodeXrplCurrencyHex.test.js` | 10 | `utils/currency.js` | ⭐⭐⭐⭐ Bonne |
| `tests/xcannesMemoSchemas.test.js` | 14 | `utils/xcannesMemoSchemas.js` | ⭐⭐⭐ Correcte |
| `tests/walletOnchainReplay.test.js` | 25 | `services/walletOnchainReplay.js` | ⭐⭐⭐ Correcte |
| `tests/walletStatement.test.js` | 1 | `services/walletStatement.js` | ⭐ Placeholder |

### Modules critiques SANS tests

| Module | Lignes | Risque |
|---|---|---|
| `services/walletReplayHelpers.js` | 919 | 🔴 God module orchestrant 4 services — aucun test (pagination factorisée via C6) |
| `services/apiServer.js` | 290 | 🔴 Point d'entrée principal REST |
| `services/websocketEnhanced.js` | 519 | 🟡 WebSocket temps réel |
| `services/xrplClient.js` | 242 | 🟡 Logique de reconnexion et pool |
| `services/walletRelay/walletRelayRouter.js` | 513 | 🔴 Protocole de sécurité critique (signature, submission) |
| `moonpay-service/*` (tout) | ~1 800 | ℹ️ Module en développement — tests prévus à la finalisation |
| Tous les contexts React | ~1 600 | 🟡 Logique d'état wallet + relay |

### Ce qui manque dans les tests existants

- **`walletOnchainReplay`** : pas de test pour currency_line deactivate, PAYMENT_OUT, payloads malformés, transactions dupliquées, ordre non-trié, edge cases numériques (0, NaN, négatifs)
- **`walletStatement`** : 1 seul test sur 155 lignes de code — essentiellement un placeholder
- **`xcannesMemoSchemas`** : pas de test pour le mode `parse` (conversion, allocation_adjust), overflow/limites, injections string

---

## 10. CONSEILS CONCRETS — PLAN D'ACTION

### Phase A — Sécurité immédiate (1-2 jours)

| # | Action | Fichier | Effort |
|---|---|---|---|
| ~~A1~~ | ✅ **FAIT** — `/submit-blob` corrigé | `walletRelayRouter.js` | ✅ |
| A2 | **Fixer admin token webhook** : remplacer `!==` par `crypto.timingSafeEqual()` (à faire lors finalisation MoonPay) | `moonpay-service/routes/webhook.routes.js` | 10 min |
| A3 | **Fixer `postMessage` targetOrigin** : remplacer `"*"` par l'origin attendu | `PwaEmbeddedContext.js` | 10 min |
| A4 | **Ajouter rate limiting** sur le relay router (`/challenge`, `/submit`, `/submit-blob`) | `walletRelayRouter.js` | 30 min |
| A5 | **Renommer `requireWalletOwner`** → `validateWalletAddressFormat` et migrer les 2 appelants | `walletDbHelpers.js`, `convertRoutes.js`, `currencyLinesRoutes.js` | 15 min |
| ~~A6~~ | ✅ **FAIT** — `isValidXrplAddress()` utilise désormais `isValidClassicAddress()` de la lib `xrpl` (base58check) | `utils/xrplHelpers.js` | ✅ |

### Phase B — Nettoyage du code mort et incohérences (2-3 jours)

| # | Action | Fichier(s) | Effort |
|---|---|---|---|
| ~~B1~~ | ✅ **FAIT** — Exports morts supprimés (`resolveTtlEnv`, `DEFAULT_LOCAL_DEV_ORIGINS`, `buildDefaultAllowedOrigins`) | `walletConstants.js`, `originPolicy.js` | ✅ |
| B2 | **Supprimer code mort MoonPay** : `markCompleted`, `markFailed`, `findByWallet`, `findPendingTransactions`, `generateApiSignature`, stubs customer, champs `headers`/`ipAddress` | 4 fichiers moonpay | 30 min |
| ~~B3~~ | ✅ **FAIT** — 24 imports migrés de `@/utils/useModalTransition` → `@/hooks/useModalTransition`, shim `src/utils/useModalTransition.js` supprimé | 24 fichiers frontend | ✅ |
| ~~B4~~ | ✅ **FAIT** — `WALLET_DB_NAME` unifié en `MONGODB_WALLET_DB_NAME` partout, doublon supprimé dans `.env.example` | `buy.routes.js`, `.env.example` | ✅ |
| ~~B5~~ | ✅ **FAIT** — Doublon `WALLET_SESSION_TTL_MS` supprimé | `.env.example` | ✅ |
| B6 | **Supprimer options Mongoose obsolètes** `useNewUrlParser`/`useUnifiedTopology` | `moonpay.config.js`, `server.js` | 5 min |
| B7 | **Renommer `cacheClient.js`** → `pubsubClient.js` (ou ajouter un vrai cache) | `utils/cacheClient.js` + tous les imports | 20 min |
| B8 | **Centraliser l'IP du VPS** dans une seule variable d'env `VPS_IP` ou utiliser des noms de domaine partout | 4 fichiers config | 30 min |
| B9 | **Fixer `DEFAULT_LOCAL_DEV_ORIGINS`** : ajouter port 2500 par défaut | `utils/originPolicy.js` | 5 min |

### Phase C — Refactoring structurel (1-2 semaines)

| # | Action | Impact |
|---|---|---|
| C1 | **Découper `walletReplayHelpers.js`** (910 lignes) en 3 modules : `xrplPaginator.js` (helper générique), `replayPayloadBuilder.js`, `statementBuilder.js` | Réduit la complexité du god module |
| C2 | **Extraire `useWalletCore()` hook** partagé entre `NativeWalletContext` et `PwaEmbeddedContext` | Élimine ~200 lignes dupliquées |
| C3 | ~~Demo-wallet~~ — Séparation intentionnelle, pas de refactoring prévu | N/A |
| C4 | **Extraire les modales** de `index.jsx` (1337 lignes) en composants séparés | Réduit le fichier de 320 lignes |
| C5 | **Unifier la validation d'adresse XRPL** : supprimer `xrplHelpers.js` et utiliser partout `isValidClassicAddress` de la lib `xrpl` | Élimine une validation faible |
| ~~C6~~ | ✅ **FAIT** — `paginateAccountTx()` générique extraite, `collectRlusdMemoTransactions` et `collectExternalCurrencyMovements` refactorés pour l'utiliser | Élimine ~72 lignes de boilerplate dupliqué |
| C7 | **Factoriser les fonctions inline** `parseOptionalPositiveNumber` / `normalizeOptionalFxSource` en helpers partagés | Élimine duplication entre `convertRoutes` et `currencyLinesRoutes` |
| C8 | **Découper `xcannesMemoSchemas.js`** (557 lignes) en modules par type de mémo | Améliore la testabilité |

### Phase D — Tests (2-3 semaines)

| # | Priorité | Module à tester | Effort |
|---|---|---|---|
| D1 | 🔴 | `walletRelayRouter.js` — scenarios relay complets (challenge, connect, submit, submit-blob, erreurs) | 2 jours |
| D2 | � | `moonpay-service` — tests à écrire lors de la finalisation du module | 2 jours |
| D3 | 🔴 | `walletReplayHelpers.js` — pagination, payload building, enforcement invariant | 2 jours |
| D4 | 🟡 | `walletStatement.js` — relevés complets avec running balance, multi-devises | 1 jour |
| D5 | 🟡 | `xrplClient.js` — retry, failover, pool lifecycle | 1 jour |
| D6 | 🟡 | Compléter `walletOnchainReplay` — deactivate, PAYMENT_OUT, malformed, idempotence, tri | 1 jour |
| D7 | 🟢 | Ajouter `ErrorBoundary` React dans l'arbre frontend | 0.5 jour |
| D8 | 🟢 | Tests d'intégration API (supertest) pour les routes wallet | 2 jours |

### Phase E — Scalabilité (optionnel, long terme)

| # | Action | Impact |
|---|---|---|
| E1 | Migrer le store relay en Redis (au lieu de `Map` in-memory) | Support multi-instance, persistance |
| E2 | Migrer les rate limiters sur un store Redis partagé | Cohérence multi-process |
| E3 | Remplacer `http.createServer` de `marketDataAPI.js` par Express (cohérence) | Routing extensible |
| E4 | Ajouter une rotation de logs (PM2 `merge_logs`, winston rotate) | Prévention remplissage disque |
| E5 | Documenter l'API REST via OpenAPI/Swagger | Facilite l'intégration |
| E6 | Ajouter ESLint + Prettier dans les devDependencies | Qualité de code automatisée |
| E7 | Ajouter `engines` field dans les `package.json` | Compatibilité Node.js explicite |
| E8 | Implémenter un mécanisme de reconnexion MongoDB après épuisement des retries | Résilience accrue |
| E9 | Ajouter un TTL index sur `WebhookLog.createdAt` pour auto-purge | Croissance DB maîtrisée |

---

## 11. MATRICE DE FICHIERS ET LIGNES DE CODE

### Backend — services/ (~3 800 lignes)

| Fichier | Lignes | Rôle | Santé |
|---|---|---|---|
| `apiServer.js` | 290 | API REST Express principale | ⭐⭐⭐ |
| `websocketEnhanced.js` | 519 | WebSocket temps réel | ⭐⭐⭐ |
| `xrplClient.js` | 242 | Pool + client persistent XRPL | ⭐⭐⭐⭐ |
| `xrplPayments.js` | 113 | Parser paiements | ⭐⭐⭐⭐ |
| `walletOnchainReplay.js` | 779 | Replay mémos (CŒUR) | ⭐⭐⭐⭐ |
| `walletStatement.js` | 147 | Relevés de compte | ⭐⭐⭐ |
| `walletCurrencyLines.js` | 58 | Soldes / invariants | ⭐⭐⭐⭐ |
| `fawazForexFeed.js` | 195 | Polling FX | ⭐⭐⭐ |
| `marketDataAPI.js` | 256 | API FX rates | ⭐⭐⭐ |

### Backend — routes/ (~2 230 lignes)

| Fichier | Lignes | Rôle | Santé |
|---|---|---|---|
| `walletRoutes.js` | 191 | Routes balance/label/statement | ⭐⭐⭐ |
| `convertRoutes.js` | 159 | Route POST convert | ⭐⭐⭐ |
| `currencyLinesRoutes.js` | 117 | Routes currency-lines | ⭐⭐ (POST incomplet) |
| `walletHelpers.js` | 100 | Hub ré-exports | ⭐⭐⭐ |
| `walletConstants.js` | 65 | Constantes | ⭐⭐⭐⭐ |
| `walletDbHelpers.js` | 97 | Helpers MongoDB | ⭐⭐ (nommage trompeur) |
| `walletRateLimiters.js` | 80 | Rate limiting | ⭐⭐⭐ |
| `walletReplayHelpers.js` | **919** | **God module** (pagination factorisée) | ⭐⭐⭐ (pagination unifiée, reste à découper) |
| `walletRelayRouter.js` | 513 | Relay QR protocol | ⭐⭐⭐ (trous sécu) |

### Backend — utils/ (~1 140 lignes)

| Fichier | Lignes | Rôle | Santé |
|---|---|---|---|
| `xcannesMemoSchemas.js` | 557 | Validation mémos | ⭐⭐⭐ (monolithique) |
| `mongoClient.js` | 180 | Client MongoDB | ⭐⭐⭐ |
| `cacheClient.js` | 151 | Pub/sub Redis | ⭐⭐ (mal nommé) |
| `originPolicy.js` | 106 | Gestion CORS | ⭐⭐⭐ |
| `memoMetrics.js` | 52 | Métriques mémos | ⭐⭐ |
| `currency.js` | 48 | Normalisation devises | ⭐⭐⭐⭐ |
| `fawazExcludedCurrencies.js` | 20 | Liste exclusions FX | ⭐⭐⭐ |
| `xrplHelpers.js` | 20 | Validation adresse | ⭐⭐⭐⭐ (base58check via lib `xrpl`) |
| `async.js` | 9 | Utilitaire sleep | ⭐⭐⭐ |

### MoonPay — moonpay-service/ (~1 800 lignes)

| Fichier | Lignes | Rôle | Santé |
|---|---|---|---|
| `server.js` | 148 | Point d'entrée Express | ⭐⭐⭐ |
| `controllers/buyController.js` | 220 | Controller buy/sell/stats | ⭐⭐⭐ |
| `controllers/webhookController.js` | 397 | Controller webhooks | ⭐⭐ (stubs + timing) |
| `services/moonpayClient.js` | 288 | Client MoonPay HMAC | ⭐⭐⭐ (code mort dedans) |
| `models/moonpayTransaction.js` | 137 | Modèle Mongoose | ⭐⭐ (méthodes mortes) |
| `models/webhookLog.js` | 82 | Modèle audit | ⭐⭐ (champs morts) |
| `routes/buy.routes.js` | 178 | Routes + auth wallet | ⭐⭐⭐⭐ |
| `routes/webhook.routes.js` | 51 | Routes webhook + admin | ⭐⭐ (timing attack) |
| `utils/*` | ~209 | Logger, errors, normalisation | ⭐⭐⭐ |

### Frontend — Xcannes-/ (~42 000 lignes)

| Section | Lignes approx. | Santé |
|---|---|---|
| Wallet réel (components/wallet/) | ~17 700 | ⭐⭐⭐⭐ |
| Demo wallet (components/demo-wallet/) | ~12 000 | ⭐⭐⭐ (séparation voulue) |
| Pages (pages/) | ~2 400 | ⭐⭐⭐ (index.jsx trop gros) |
| Contexts (context/) | ~1 600 | ⭐⭐⭐ (duplication) |
| Lib + hooks + utils | ~3 000 | ⭐⭐⭐⭐ |
| i18n (47 locales) | ~5 000 | ⭐⭐⭐⭐ |

### Wallet Natif — xcannes-wallet-native/ (~2 060 lignes)

| Section | Lignes | Santé |
|---|---|---|
| Écrans (7) | ~1 100 | ⭐⭐⭐ |
| Services (5) | ~760 | ⭐⭐⭐⭐ (sécurité solide) |
| Navigation | ~200 | ⭐⭐⭐ |

### Tests (~1 165 lignes)

| Fichier | Tests | Module |
|---|---|---|
| `decodeXrplCurrencyHex.test.js` | 10 | `currency.js` |
| `xcannesMemoSchemas.test.js` | 14 | `xcannesMemoSchemas.js` |
| `walletOnchainReplay.test.js` | 25 | `walletOnchainReplay.js` |
| `walletStatement.test.js` | 1 | `walletStatement.js` |
| **Total** | **50** | **4 modules / ~20 modules backend** |

---

## RÉSUMÉ EXÉCUTIF

| Critère | Note | Commentaire |
|---|---|---|
| **Architecture** | ⭐⭐⭐⭐ | Non-custodiale, bien séparée, mémos on-chain élégants |
| **Sécurité** | ⭐⭐⭐ | Solide au cœur (relay, Keychain) mais trous en périphérie (submit-blob, timing attack admin, validation adresse) |
| **Qualité du code** | ⭐⭐⭐ | Bien écrit mais god modules, code mort à nettoyer |
| **Tests** | ⭐⭐ | 50 tests / 4 modules. Les modules critiques (relay, moonpay, replay helpers) sont à 0 |
| **Performance** | ⭐⭐⭐ | Circuit breaker, retry, pool — mais queries N+1 et agrégation in-memory |
| **Configuration** | ⭐⭐ | IP hardcodées, noms d'env incohérents, ports en dur |
| **Documentation** | ⭐⭐⭐⭐ | 10 docs détaillés, `.env.example` complet |
| **Maintenabilité** | ⭐⭐⭐ | God module 910 lignes à découper, 0% linting |

**Priorité absolue :** Phase A (sécurité, 1-2 jours) → Phase B (nettoyage, 2-3 jours) → Phase C (refactoring) → Phase D (tests).

---

*Document généré par audit exhaustif du codebase xcannes-dex — Mars 2026*
