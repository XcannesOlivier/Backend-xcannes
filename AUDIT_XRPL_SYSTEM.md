# 🔍 AUDIT COMPLET — XCANNES DEX (XRPL)

> **Date :** 9 mars 2026  
> **Scope :** Backend Node.js, Frontend Next.js, App Native React Native, MoonPay Service  

---

## TABLE DES MATIÈRES

1. [Architecture Générale](#1-architecture-générale)
2. [Ce qui fonctionne bien ✅](#2-ce-qui-fonctionne-bien-)
3. [Corrections effectuées ✅](#3-corrections-effectuées-)
4. [Couverture de Tests 🧪](#4-couverture-de-tests-)
5. [Sécurité — Recommandations ouvertes 🔒](#5-sécurité--recommandations-ouvertes-)
6. [Performance & Scalabilité ⚡](#6-performance--scalabilité-)
7. [Plan d'action — Travail restant 🎯](#7-plan-daction--travail-restant-)
8. [Annexe — Matrice de dépendances backend](#8-annexe--matrice-de-dépendances-backend)

---

## 1. Architecture Générale

```
┌──────────────────────────────────────────────────────────────────────┐
│                        XCANNES DEX — Vue Macro                      │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  PM2 Process Manager (ecosystem.config.js)                          │
│  ├── xcannes-api         (port 3001) — apiServer.js                 │
│  ├── xcannes-websocket   (port 3002) — websocketEnhanced.js        │
│  ├── xcannes-market-data (port 3003) — marketDataAPI.js             │
│  ├── xcannes-fawaz-forex (worker)    — fawazForexFeed.js            │
│  ├── moonpay-service     (port 3010) — moonpay-service/server.js    │
│  └── xcannes-frontend    (port 2500) — Xcannes-/ (Next.js)         │
│                                                                      │
│  Communication inter-services :                                      │
│  ├── Redis pub/sub : wallet-relay:event (apiServer ↔ websocket)     │
│  ├── HTTP proxy  : apiServer /api/v1/* → marketDataAPI :3003        │
│  └── MongoDB     : xcannes_dex (FX), xcannes_wallet (addresses)    │
│                                                                      │
│  XRPL Ledger (Mainnet) :                                            │
│  ├── Client singleton persistant (streaming, websocketEnhanced)     │
│  └── Pool de clients (requêtes ponctuelles, apiServer/walletRoutes) │
│                                                                      │
│  Clients :                                                           │
│  ├── Next.js Frontend (DEX web)                                     │
│  ├── PWA Wallet (/wallet-app, servi par apiServer)                  │
│  └── App Native React Native (key manager + relay signer)           │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

### Inventaire fichiers backend

| Fichier | Lignes | Rôle |
|---|---|---|
| `services/xrplClient.js` | ~280 | Client XRPL (singleton + pool) |
| `services/xrplPayments.js` | 131 | Parsing transactions XRPL |
| `services/apiServer.js` | ~400 | Serveur API Express principal |
| `services/websocketEnhanced.js` | ~520 | WebSocket temps réel |
| `services/marketDataAPI.js` | 295 | API taux de change FX |
| `services/fawazForexFeed.js` | ~260 | Worker polling FX (12h) |
| `services/walletCurrencyLines.js` | 59 | Balance RLUSD + invariants |
| `services/walletOnchainReplay.js` | 778 | **Cœur** — Replay mémos on-chain |
| `services/walletStatement.js` | ~155 | Relevé de compte par devise |
| `services/routes/walletRoutes.js` | 192 | `/balance`, `/label`, `/statement` |
| `services/routes/walletHelpers.js` | ~116 | Hub/façade de réexport |
| `services/routes/walletDbHelpers.js` | ~85 | Helpers MongoDB adresses |
| `services/routes/walletConstants.js` | 65 | Constantes et env helpers |
| `services/routes/walletRateLimiters.js` | 81 | Rate limiting in-memory |
| `services/routes/walletReplayHelpers.js` | 911 | Collecte XRPL + construction payloads |
| `services/routes/convertRoutes.js` | 160 | `POST /convert` |
| `services/routes/currencyLinesRoutes.js` | 119 | `/currency-lines` GET/POST |
| `services/walletRelay/walletRelayRouter.js` | ~514 | Relay desktop↔mobile (QR) |
| **Total backend** | **~5 200** | |

---

## 2. Ce qui fonctionne bien ✅

### Architecture solide
- **Séparation en micro-services PM2** — chaque service est indépendant, restartable et limité en mémoire (200-300M)
- **Client XRPL dual-mode** intelligent : singleton persistant pour le streaming + pool de connexions pour les requêtes ponctuelles, avec retry exponentiel et fallback multi-serveurs
- **Circuit breaker** sur le proxy FX (apiServer → marketDataAPI) — pattern de résilience bien implémenté avec CLOSED/OPEN/HALF_OPEN
- **Système de mémos on-chain** (`xcannesMemoSchemas.js` — 559 lignes) — très bien structuré, avec validation rigoureuse, builders typés, et schéma versionné. C'est le cœur différenciant du produit

### Code de qualité
- **`walletOnchainReplay.js`** — le moteur de replay des mémos est remarquablement bien pensé (replay déterministe, invariants, ancrage des états)
- **`originPolicy.js`** — gestion CORS propre avec factory `buildServiceOriginChecker()`, réutilisée partout
- **`cacheClient.js`** — Redis avec fallback graceful quand Redis est indisponible
- **Graceful shutdown** implémenté sur tous les services (SIGINT/SIGTERM)
- **Tests existants bien écrits** — les tests présents (walletOnchainReplay ~25 tests, xcannesMemoSchemas ~14 tests) sont pertinents et bien structurés

### Frontend
- **i18n complet** avec 7 scripts dédiés (sync, audit, codemod, etc.)
- **PWA wallet** servie en statique depuis l'API — bonne stratégie de cache différenciée
- **Architecture relay QR** — pattern élégant pour signer des transactions depuis l'app mobile sans exposer les clés privées au navigateur

### App Native
- **Sécurité clés** — biometric + keychain + dossier `security/` dédié iOS/Android
- **Rôle clair** — key manager / relay signer uniquement, pas de duplication de la logique wallet

---

## 3. Corrections effectuées ✅

Toutes les anomalies identifiées lors de l'audit ont été corrigées le 9 mars 2026. Résumé :

| Catégorie | Items | Détail |
|---|---|---|
| **Sécurité critique** | CRIT-01 à CRIT-05 | Auth wallet documentée, signature crypto sur `/connect`, decode bloquant dans `/submit`, rawPayload MoonPay, `/health` vérifie XRPL réel |
| **Code dupliqué** | DUP-01 à DUP-08 | `normalizeCurrencyCode` centralisé (×4→×1), `resolveIntEnv`/`XRPL_NETWORK`/`sleep`/date XRPL dédoublonnés, origin policy factorisée, `isValidXrplAddress` utilisé partout |
| **Code mort** | DEAD-01 à DEAD-07 | Variables mortes, imports inutilisés, handlers redondants, dossiers vides supprimés |
| **Incohérences** | INC-01 à INC-08 | Fonctions renommées, logs uniformisés EN, `parseBooleanParam` utilisé, double parseInt corrigé, `normalizeKind()` créée, dotenv nettoyé |
| **Nettoyage** | Phase 5 complète | `Retry-After` 429, `setInterval.unref()`, `useModalTransition` déplacé dans `hooks/` |

**Fichiers créés :** `utils/async.js` (sleep partagé)  
**Fichiers impactés :** 18 fichiers modifiés au total  
**Tests :** 52/52 pass après chaque modification

---

## 4. Couverture de Tests 🧪

### État actuel

| Fichier de test | Tests | Module testé |
|---|---|---|
| `decodeXrplCurrencyHex.test.js` | 10 | `utils/currency` ✅ |
| `walletOnchainReplay.test.js` | ~25 | `services/walletOnchainReplay` ✅ |
| `xcannesMemoSchemas.test.js` | ~14 | `utils/xcannesMemoSchemas` ✅ |
| `walletStatement.test.js` | 1 | `services/walletStatement` ⚠️ |

### Modules sans aucun test ❌

| Module | Lignes | Risque |
|---|---|---|
| `walletRelayRouter.js` | ~514 | **Critique** (sécurité) |
| `moonpay-service/*` | ~900 | **Critique** (paiements) |
| `apiServer.js` | ~400 | Élevé |
| `websocketEnhanced.js` | ~520 | Élevé |
| `xrplClient.js` | ~280 | Élevé |
| `services/routes/*` | ~1 500 | Élevé |
| `marketDataAPI.js` | 295 | Moyen |
| `fawazForexFeed.js` | ~260 | Moyen |
| `xrplPayments.js` | 131 | Moyen |
| `walletCurrencyLines.js` | 59 | Moyen |

### Lacunes spécifiques

- **`walletStatement.test.js`** — 1 seul test sur ~155 lignes, essentiellement un placeholder
- **`walletOnchainReplay.test.js`** — manque les tests de deactivate, d'erreurs/payloads malformés, et de PAYMENT_OUT
- **MoonPay** — zéro tests pour un module qui gère des paiements fiat réels
- **Relay** — zéro tests pour un module de sécurité critique (challenge/connect/sign)

---

## 5. Sécurité — Recommandations ouvertes 🔒

Les 3 vulnérabilités critiques (CRIT-01/02/03) ont été corrigées. Recommandations **moyennes** restantes :

| ID | Recommandation | Sévérité | Fichier |
|---|---|---|---|
| SEC-01 | Migrer `isValidXrplAddress` vers `isValidAddress` du SDK xrpl | 🟡 Moyen | xrplHelpers.js |
| SEC-02 | Ajouter du rate limiting sur les routes relay | 🟡 Moyen | walletRelayRouter.js |
| SEC-03 | Limiter le nombre de souscriptions WS par client | 🟡 Moyen | websocketEnhanced.js |
| SEC-04 | Migrer les challenges relay de la Map mémoire vers Redis | 🟡 Moyen | walletRelayRouter.js |
| SEC-05 | Passer CSP de `Report-Only` à bloquant | 🟢 Faible | next.config.js |
| SEC-06 | Restreindre `images.hostname: '**'` | 🟢 Faible | next.config.js |
| SEC-07 | Ajouter une déduplication par idempotency key sur les webhooks MoonPay | 🟡 Moyen | webhookController.js |

### SEC-01 — `isValidXrplAddress` trop permissive

```javascript
// ❌ Actuel — accepte "rrrrrrrrrrrrrrrrrrrrrrrrr"
function isValidXrplAddress(address) {
  return typeof address === 'string' && address.startsWith('r') && address.length >= 25;
}

// ✅ Recommandé — utiliser le SDK XRPL (déjà en dépendance)
const { isValidAddress } = require('xrpl');
function isValidXrplAddress(address) {
  return isValidAddress(address);
}
```

---

## 6. Performance & Scalabilité ⚡

| Problème | Impact | Fichier |
|---|---|---|
| Pool XRPL sans taille max | Fuite mémoire potentielle | xrplClient.js |
| N+1 queries MongoDB (listFawazCurrencies) | Lenteur sous charge | marketDataAPI.js |
| `getTransactionStats` agrège en mémoire | OOM sur gros datasets | buyController.js |
| Relay challenges stockés in-memory (Map) | Ne scale pas multi-instance | walletRelayRouter.js |
| Pas de limite de pages dans le replay paginé | CPU/mémoire pour gros wallets | walletReplayHelpers.js |
| `walletSubscribedAccounts` perdu après reconnexion XRPL | Souscriptions silencieusement cassées | websocketEnhanced.js |
| Rate limiter in-memory par IP | Ne scale pas multi-instance PM2 | walletRateLimiters.js |
| `url.parse` deprecated | Avertissement Node.js | marketDataAPI.js |
| `throw { status, message }` au lieu de `Error` | Pas de stack trace | marketDataAPI.js |

### Reconnexion XRPL — risque de perte de souscriptions

Quand le client XRPL se reconnecte, les `subscribe` XRPL sont perdus mais les Maps locales (`walletSubscribedAccounts`, `walletSubscriptions`) restent inchangées. Les clients WS pensent être abonnés mais ne reçoivent plus de notifications.

**Recommandation :** Écouter l'événement `reconnected` du client XRPL et re-souscrire automatiquement tous les comptes.

---

## 7. Plan d'action — Travail restant 🎯

### Phase A — Sécurité moyenne (1-2 jours)

- Migrer `isValidXrplAddress` vers `isValidAddress` du SDK xrpl (SEC-01)
- Ajouter rate limiting sur les routes relay (SEC-02)
- Limiter les souscriptions WS par client (SEC-03)
- Ajouter dédup webhooks MoonPay par idempotency key (SEC-07)

### Phase B — Refactoring structurel (3-5 jours)

- **Découper `walletReplayHelpers.js`** (911 lignes) en 3-4 modules :
  ```
  walletReplayCollect.js    → collectRlusdMemo*, collectExternal*
  walletReplayPayload.js    → buildOnchainReplayPayload, buildCurrencyLinesPayload
  walletReplayUtils.js      → formatReplayDate, buildMonthKey, parseMarker, etc.
  ```
- **Factoriser `replayWalletTransactions` / `replayWalletTransactionsDetailed`** — 80% de code commun → une seule fonction avec `{ detailed: true }`
- **Migrer `marketDataAPI.js`** du serveur HTTP brut vers Express + remplacer `url.parse` par `new URL()`
- **Extraire les composants** des écrans monolithiques de l'app native dans `src/components/`

### Phase C — Tests (continu)

| Priorité | Module | Type de tests |
|---|---|---|
| 🔴 P0 | `walletRelayRouter.js` | Sécurité (connect, submit, bypass) |
| 🔴 P0 | `moonpay-service/*` | Intégration (webhook, buy, sell) |
| 🟡 P1 | `walletStatement.js` | Unitaires (statement complet) |
| 🟡 P1 | `xrplPayments.js` | Unitaires (parsing, date, shouldTrack) |
| 🟡 P1 | `walletCurrencyLines.js` | Unitaires (balance extraction, summary) |
| 🟢 P2 | `apiServer.js` | Intégration (routes, proxy, circuit breaker) |
| 🟢 P2 | `marketDataAPI.js` | Intégration (FX rate, currencies) |

### Phase D — Scalabilité (quand nécessaire)

- Migrer les challenges relay de Map mémoire vers Redis (SEC-04)
- Migrer le rate limiter vers Redis (scaling multi-instance PM2)
- Ajouter une taille max au pool XRPL
- Limiter les pages dans le replay paginé
- Re-souscrire automatiquement les comptes XRPL après reconnexion

---

## 8. Annexe — Matrice de dépendances backend

```
xrplClient.js
  ← apiServer.js (xrplRequestOnServer)
  ← websocketEnhanced.js (connectXRPL)
  ← walletReplayHelpers.js (xrplRequestOnServer, via walletHelpers)

xrplPayments.js
  ← walletReplayHelpers.js (xrplDateToJsDate, parsePaymentForAddress, shouldTrackPayment)

walletOnchainReplay.js
  ← walletReplayHelpers.js (extractXcannesMemoEntries, replayWalletTransactions, replayWalletTransactionsDetailed)

walletCurrencyLines.js
  ← walletReplayHelpers.js (extractRlusdBalanceFromAccountLines, computeCurrencyLineSummary)

walletStatement.js
  ← walletReplayHelpers.js (buildCurrencyStatement)

mongoClient.js
  ← apiServer.js, marketDataAPI.js, fawazForexFeed.js, walletDbHelpers.js

cacheClient.js
  ← apiServer.js (publish)
  ← websocketEnhanced.js (createSubscriber)

originPolicy.js
  ← apiServer.js, websocketEnhanced.js, marketDataAPI.js

xcannesMemoSchemas.js
  ← walletOnchainReplay.js
```

---

## Résumé exécutif

| Catégorie | Score | Commentaire |
|---|---|---|
| **Architecture** | ⭐⭐⭐⭐ | Bonne séparation, PM2, design XRPL intelligent |
| **Sécurité** | ⭐⭐⭐⭐ | Critiques corrigés — reste des recommandations moyennes |
| **Qualité code** | ⭐⭐⭐⭐ | Duplications éliminées, nommage clarifié, logs uniformisés EN |
| **Tests** | ⭐⭐ | Cœur bien testé, tout le reste sans tests |
| **Maintenabilité** | ⭐⭐⭐⭐ | Hub de re-export, source unique par utilitaire, factory pattern |
| **Performance** | ⭐⭐⭐ | Correct pour charge modérée, risques identifiés pour le scaling |
| **Documentation** | ⭐⭐⭐⭐ | Bonne doc interne (commentaires, dossier docs/) |

**Priorité #1 : écrire les tests pour le relay et MoonPay avant toute mise en production.**
