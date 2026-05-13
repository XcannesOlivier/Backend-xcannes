# Audit — Caches, Arrivée des données & Pollings

> Date : 13 mai 2026 — mis à jour le 13 mai 2026  
> Périmètre : `Xcannes-/` (frontend Next.js) + `services/` (backend Node.js)

---

## 1. Couche Caches

### 1.1 Frontend

| Cache | Fichier | Mécanisme | TTL |
|---|---|---|---|
| **LRU in-memory (API REST)** | `src/lib/xcannesApi.js` | `LruCache` (Map, 200 entrées max) | 5 s par défaut, overridé par endpoint |
| **FX Rate** | `src/lib/xcannesApi.js` | LRU | **12 h** (`cacheTTL: 43 200 000`) |
| **FX Currencies** | `src/lib/xcannesApi.js` | LRU | **1 h** |
| **RLUSD/XRP Quote** | `src/lib/xcannesApi.js` | LRU | **2 s** (positif) / **3 s** (négatif) |
| **Negative cache** | `src/lib/xcannesApi.js` | LRU avec `__negativeCache` | Configurable par endpoint |
| **Statement** | `src/lib/walletStatementCache.js` | `localStorage`, clé versionnée | **60 s** par défaut, 25 entrées max (éviction LRU) |
| **Currency Lines** | `src/components/wallet/hooks/useWalletCurrencyLines.js` | `localStorage` + SWR-like (hydrate → revalidate silencieux) | **2 min** (`CL_CACHE_TTL_MS = 120 000`) |
| **Wallet Label** | `src/components/wallet/hooks/useWalletRecentActivityBanner.js` | `useRef(Map)` en mémoire (durée de vie du composant) | Aucun TTL |

#### Détail du LRU (`src/utils/lruCache.js`)

- Implémentation maison : `Map` avec réinsertion en tête à chaque `get` (LRU exact).
- `enforceLimit()` expulse les entrées les plus anciennes quand `maxEntries` est atteint.
- Les entrées avec `ttlMs ≤ 0` ou non fini sont **supprimées immédiatement** à l'écriture.

#### Détail du cache Statement (`src/lib/walletStatementCache.js`)

- Clé de stockage : `xcannes_wallet_statement_cache_v1` (versionnée, à incrémenter si le format change).
- Éviction LRU par timestamp : si > 25 entrées, les plus vieilles sont supprimées.
- Le TTL est vérifié à la lecture (`getCachedStatement`) ; si expiré, l'entrée est supprimée.

---

### 1.2 Backend

| Cache | Fichier | Mécanisme | TTL |
|---|---|---|---|
| **Redis** (principal) | `utils/cacheClient.js` | Redis KV + pub/sub (`setWithTTL`, `get`, `del`) | Par clé |
| **Mémoire fallback** | `utils/cacheClient.js` | Retour silencieux `null` si Redis absent (warning loggé) | — |
| **Challenges relay** | `services/walletRelay/walletRelayRouter.js` | Redis primaire + `Map` mémoire (10 000 entrées max) | **5 min** challenge, **30 s** post-submit |
| **Cleanup timer challenges** | `services/walletRelay/walletRelayRouter.js` | `setInterval(60 s)` sur la Map mémoire seulement | Nettoyage des entrées expirées |
| **Wallet currency lines** | `services/routes/walletReplayHelpers.js` | Redis KV (`wallet:lines:<address>`) | **30 s** (`WALLET_LINES_CACHE_TTL`) |
| **XRPL reserves** | `services/routes/walletRoutes.js` | Variable module `_reservesCache` | **5 min** (`RESERVES_CACHE_TTL_MS`) |
| **FX Currencies (in-process)** | `services/marketDataAPI.js` | Objet `fxCurrenciesCache` | **1 h** (`FX_CURRENCIES_CACHE_TTL_MS`) |
| **Circuit Breaker FX** | `services/apiServer.js` | `createCircuitBreaker` (CLOSED / HALF_OPEN / OPEN) | Cooldown **30 s** après **5 échecs** |

#### Détail du Circuit Breaker (`services/apiServer.js`)

| État | Comportement |
|---|---|
| `CLOSED` | Requêtes passent normalement |
| `OPEN` | Retour immédiat `503` + header `Retry-After` |
| `HALF_OPEN` | Une seule requête test autorisée (`halfOpenMaxInFlight = 1`) |

Variables d'environnement configurables :
- `MARKET_DATA_CIRCUIT_FAILURES` (défaut : 5)
- `MARKET_DATA_CIRCUIT_COOLDOWN_MS` (défaut : 30 000)
- `MARKET_DATA_CIRCUIT_HALF_OPEN_CONCURRENCY` (défaut : 1)

---

## 2. Arrivée des données Backend → Frontend

### 2.1 Architecture générale

```
XRPL Ledger
    │  (stream account_tx)
    ▼
websocketEnhanced.js (port 3002)
    │  broadcastToChannel('wallet:<address>')
    │  broadcastToChannel('wallet-relay:<challengeId>')  ← via Redis pub/sub
    ▼
XcannesWebSocket (singleton client)
    │  on('wallet', handler)
    │  on('wallet-relay', handler)
    ▼
useWalletCore / NativeWalletContext
    │  throttle 5 s
    ├─ refreshBalance()  →  GET /wallet/balance
    ├─ refreshCachedStatementsForAddress()  →  GET /wallet/statement
    └─ CustomEvent 'xcannes:wallet:refresh'
              │
    ┌─────────┼──────────────────────────┬───────────────────────────┐
    ▼         ▼                          ▼                           ▼
useAugmented  WalletDashboard        useWalletIncomingToast   useWalletRecentActivityBanner
CurrencyLines StatementModals        fetch immédiat → toast   fetch immédiat → bannière
(bustCache)   (reload relevés)
```

### 2.2 WebSocket serveur (`services/websocketEnhanced.js`)

- Port : `WS_PORT` (défaut `3002`), status HTTP sur `WS_PORT + 100`.
- Vérification Origin à la connexion (`verifyClient`), refus si Origin absent ou non autorisé.
- **Sources de données** :
  - XRPL `transaction` stream (filtre `tesSUCCESS` + `validated`)
  - Redis pub/sub `wallet-relay:event` → broadcast challenge relay
- **XRPL healthcheck** : `setInterval(30 s)` → `ping` XRPL ; reconnexion automatique avec backoff exponentiel (2 s → 30 s max) si stream perdu.

### 2.3 WebSocket client (`src/lib/xcannesWebSocket.js`)

Singleton partagé entre tous les composants.

| Protection | Valeur |
|---|---|
| Reconnexion auto | 10 tentatives, **5 s** entre chaque |
| Heartbeat ping/pong | Toutes les **30 s**, timeout pong **5 s** |
| Throttle re-subscribe | **2 s** minimum entre 2 subscribe identiques |
| Queue subscribe | **50 ms** entre chaque (évite burst) |
| Unsubscribe différé | **500 ms** avant envoi (évite churn subscribe/unsubscribe) |
| Subscription counting | Référence comptée, unsubscribe réel quand count → 0 |
| Listeners | `Map<eventType, callback[]>` — `on/off` manuel |

### 2.4 API REST (`src/lib/xcannesApi.js`)

- Singleton `XcannesAPI`, base URL depuis `NEXT_PUBLIC_API_BASE_URL`.
- Retry automatique : 3 tentatives avec backoff linéaire (`1 s × attempt`).
- Pas de retry sur les erreurs 4xx (déterministes).
- Timeout configurable : **10 s** par défaut.
- Cache LRU in-memory avec negative cache.

---

## 3. Pollings

### 3.1 Frontend

| Hook / Composant | Fichier | Intervalle | Endpoint | Remarques |
|---|---|---|---|
| **Incoming toast** | `hooks/useWalletIncomingToast.js` | **12 s** + immédiat sur WS | `/wallet/statement?limit=5` | Rate-limit aware (`Retry-After`), déduplique par `movementId` (sessionStorage) |
| **Recent activity banner** | `hooks/useWalletRecentActivityBanner.js` | **12 s** + immédiat sur WS | `/wallet/statement?limit=10` | Mêmes protections ; ignore les tx antérieures au montage |
| **MoonPay Buy Settlement (hook)** | `hooks/useMoonpayBuySettlement.js` | **8 s** | `/wallet/statement?limit=10` | S'arrête automatiquement quand XRP détecté + swap préparé |
| **MoonPay Buy Modal** | `modals/MoonPayBuyModal.jsx` | **8 s** | `/wallet/statement` | Mutuellement exclusif avec le hook (guards `isOpen` + `step`) |
| **Tx validation** | `hooks/useTransactionProgress.js` | **1 s × 12 polls max** | `/wallet/tx-status?hash=` | Non bloquant (arrière-plan), s'arrête à `validated: true` |
| **Support Widget** | `components/layout/SupportAssistantWidget.jsx` | **20 s** | UI seulement | Flash d'invite 2 s, aucune requête réseau |

### 3.2 Backend

| Service | Fichier | Intervalle | Action |
|---|---|---|---|
| **Fawaz Forex Feed** | `services/fawazForexFeed.js` | **12 h** (`UPDATE_INTERVAL_HOURS`) | Fetch CDN fawazahmed0 → upsert MongoDB |
| **XRPL Healthcheck** | `services/websocketEnhanced.js` | **30 s** | `ping` XRPL ; reset au disconnect, relancé au reconnect |
| **Cleanup challenges mémoire** | `services/walletRelay/walletRelayRouter.js` | **60 s** | Purge les challenges expirés de la Map fallback |

### 3.3 Budget requêtes par minute sur `/wallet/statement` (par adresse connectée)

| Source | Intervalle | Req/min |
|---|---|---|
| `useWalletIncomingToast` | 12 s | 5 |
| `useWalletRecentActivityBanner` | 12 s | 5 |
| `useMoonpayBuySettlement` | 8 s (si actif) | 7 |
| `MoonPayBuyModal` | 8 s (si actif) | 7 |
| **Total worst case** | | **24 req/min** |
| Rate limiter `walletStatement` | | **180 req/min** |

Le rate limiter n'est pas en danger, mais ~24 req/min pour un seul utilisateur reste du gaspillage.

---

## 4. Rate Limiters Backend (`services/routes/walletRateLimiters.js`)

| Endpoint | Fenêtre | Max (défaut) | Variable env |
|---|---|---|---|
| `/wallet/balance` | 60 s | **30** | `RATE_LIMIT_BALANCE_MAX` |
| `/wallet/currency-lines` | 60 s | **60** | `RATE_LIMIT_WALLET_CURRENCY_LINES_MAX` |
| `/wallet/statement` | 60 s | **180** | `RATE_LIMIT_WALLET_STATEMENT_MAX` |
| `/wallet/label` | 60 s | **60** | (shared `walletCurrencyLines`) |
| `/wallet-relay/*` | 60 s | **10** | `RATE_LIMIT_ACTIVATION_MAX` |
| `/wallet/tx-status` | 60 s | **20** | `RATE_LIMIT_TX_STATUS_MAX` |
| `/wallet/xrpl-quote` | 60 s | **120** | `RATE_LIMIT_XRPL_QUOTE_MAX` |

Implémentation : Map en mémoire par IP, nettoyage automatique à chaque fenêtre ou si > 1 000 IPs.

---

## 5. Points d'Attention

### ⚠️ Problèmes identifiés

#### P1 — Double polling MoonPay ~~(PRIORITÉ HAUTE)~~ → ✅ RÉSOLU
~~`useMoonpayBuySettlement` ET `MoonPayBuyModal` font chacun un `setInterval(8 s)` sur `/wallet/statement`.~~

**Analyse post-correction** : les deux pollers sont mutuellement exclusifs par design — le hook a un guard `if (activeAction === 'cash') return;` (s'arrête quand la modale est ouverte) et la modale a `if (!isOpen || step !== 'awaiting_xrp') return;` (ne tourne que pendant l'étape d'attente). Il n'y avait donc pas de double polling simultané, mais la logique de détection était identique et dupliquée.

**Correction appliquée** : extraction de `findIncomingXrpMovement(movements, { awaitingXrpSince, seenMovementId })` dans `movementUtils.js`. Les deux fichiers appellent désormais cette fonction partagée.

---

#### P2 — Cumul de pollings statement ~~(PRIORITÉ MOYENNE)~~ → ✅ RÉSOLU
~~Jusqu'à 3 consommateurs simultanés du même endpoint `/wallet/statement`.~~

`useWalletIncomingToast` et `useWalletRecentActivityBanner` pollent toujours à 12s comme filet de sécurité, mais réagissent maintenant **immédiatement** à `xcannes:wallet:refresh`. Le polling de fond reste un garde-fou en cas de perte de connexion WebSocket.

Le vrai gain : latence perçue **< 1 s** après une transaction on-chain au lieu de jusqu'à 12 s.

---

#### P3 — Taux FX non rafraîchis en session → ✅ COMPORTEMENT CORRECT (by design)
`useRlusdPerUnitRates` charge les taux une seule fois au montage. C'est intentionnel : les taux proviennent du feed Fawaz **end-of-day** (mise à jour toutes les 12h côté backend). Le TTL 12h du LRU dans `xcannesApi` est aligné sur ce cycle. Un rafraîchissement intraday ne servirait à rien.

---

#### P4 — Pas de fallback pub/sub Redis ✅ RÉSOLU

`createSubscriber` retourne `null` si Redis est absent. Les events `wallet-relay` ne transitent plus vers les clients WebSocket — l'utilisateur voit le QR sans retour.

**Pourquoi un EventEmitter in-process n'est pas viable** : `apiServer.js` tourne en 2 instances PM2 + `websocketEnhanced.js` est un 3ème process séparé. Un EventEmitter in-process ne peut pas traverser les frontières de process.

**Correction implémentée** : polling HTTP fallback côté frontend.

- **Backend** (`walletRelayRouter.js`) : l'endpoint `GET /wallet-relay/status/:id` existait déjà. Ajout de `engineResult` et `engineMessage` dans `safeResult` pour les challenges rejetés (nécessaires au fallback).
- **Frontend** (`NativeWalletContext.js`, `subscribeToChallengeStatus`) : ajout d'un `setInterval` (3s) qui poll `GET /wallet-relay/status/:challengeId`. Dès qu'un statut actionnable est détecté (`signed`, `submitted`, `rejected`, `expired`), le même `handleRelayEvent` est appelé — identique au chemin WebSocket. L'interval est stoppé par `cleanupRelaySubscription()` dès que WS ou poll délivre le résultat en premier (race idiomatique, cleanup idempotent).

**Sécurité** : `engineResult`/`engineMessage` sont des codes standard XRPL (ex. `temBAD_AMOUNT`) — non sensibles. Le rate limiter `relay_status` (60 req/min) est largement suffisant pour un poll à 3s (~20 req/min).

---

#### P5 — Labels d'adresses sans TTL (PRIORITÉ BASSE)
Le `Map` de labels dans `useWalletRecentActivityBanner` (`labelCacheRef`) n'expire jamais. Acceptable car les labels sont stables, mais si un label est modifié on-chain, l'ancien restera jusqu'au démontage du composant.

---

### ✅ Ce qui fonctionne bien

- **WebSocket client** : throttle, queue, heartbeat, reconnexion avec retry comptée — robuste.
- **LRU + negative cache** sur `xcannesApi` : évite de marteler le backend sur des endpoints instables.
- **Statement localStorage** : SWR-like (cache immédiat + revalidation silencieuse) avec éviction LRU.
- **Circuit Breaker FX** : protège le service Fawaz upstream contre les cascades d'erreurs.
- **Rate limiters backend** : configurables par env, `Retry-After` correctement renvoyé et respecté côté client.
- **Pollings respectent 429** : `useWalletIncomingToast` et `useWalletRecentActivityBanner` lisent `Retry-After` et bloquent les requêtes suivantes pendant la durée indiquée.
- **Cleanup automatique** : challenges relay, LRU, Map rate-limiter — pas de fuite mémoire notable.

---

## 7. Refactoring code mort / dupliqué

> Effectué le 13 mai 2026 — 68/68 tests passent après chaque étape.

### Module canonique : `src/components/wallet/utils/movementUtils.js`

Ce fichier est désormais la source unique pour toute la logique de traitement des mouvements.

| Export | Rôle |
|---|---|
| `isAcceptedOnChainToken(currency)` | Vérifie si le token est accepté on-chain |
| `normalizeMovementKind(value)` | Normalise `kind` → `STRING MAJUSCULE` |
| `resolveIncomingXrpAmount(movement)` | Résout le montant XRP entrant depuis plusieurs champs possibles |
| `isVisibleMovement(movement)` | Filtre les mouvements internes (ALLOCATE, TRUSTLINE, WALLET_LABEL…) |
| `sortMovementsDesc(list)` | Tri décroissant par date puis ledgerIndex puis txHash |
| `findIncomingXrpMovement(movements, opts)` | Trouve le premier paiement XRP entrant non encore vu |

### Étapes réalisées

#### A — Doublons locaux dans `MoonPayBuyModal.jsx`
- **Supprimé** : `normalizeMovementKind` locale (lignes 45-47) — identique à l'export de `movementUtils`
- **Supprimé** : `resolveIncomingXrpAmount` locale (lignes 48-57) — identique à l'export de `movementUtils`
- **Ajouté** : `import { normalizeMovementKind, resolveIncomingXrpAmount } from '../utils/movementUtils'`

#### B — `truncateMiddle` redéfinie localement dans les composants statement
- **`GlobalStatement.jsx`** : `useCallback` local supprimé → import depuis `walletModalShared.js`
- **`CurrencyStatement.jsx`** : `useCallback` local supprimé → import depuis `walletModalShared.js`

#### C — `normalizeKind` / `sortMovementsDesc` / `isVisibleMovement` réimplémentées dans chaque fichier
- **`movementUtils.js`** : ajout des exports `isVisibleMovement` et `sortMovementsDesc`
- **`useWalletRecentActivityBanner.js`** : ~40 lignes de définitions locales supprimées → import avec alias `normalizeKind`
- **`GlobalStatement.jsx`** : 3 `useCallback` locaux supprimés (~44 lignes) → même import

#### D — Logique de détection XRP dupliquée entre hook et modale
- **`movementUtils.js`** : ajout de `findIncomingXrpMovement(movements, { awaitingXrpSince, seenMovementId })`
- **`useMoonpayBuySettlement.js`** : bloc `Array.find` (~15 lignes) remplacé par l'appel
- **`MoonPayBuyModal.jsx`** : bloc `Array.find` (~15 lignes) remplacé par l'appel

#### E — Réactivité WebSocket pour toast et bannière d'activité
**Problème** : `useWalletIncomingToast` et `useWalletRecentActivityBanner` ne réagissaient pas à `xcannes:wallet:refresh`. Le toast et la bannière pouvaient mettre jusqu'à 12s à apparaître après une transaction on-chain.

**Correction appliquée** : ajout d'un listener `xcannes:wallet:refresh` dans chaque hook. Le fetch est déclenché immédiatement à l'arrivée de l'événement. Le `setInterval(12s)` reste comme garde-fou (perte de connexion WS).

```
Transaction on-chain → WebSocket → useWalletCore (throttle 5s)
  → dispatchEvent('xcannes:wallet:refresh')
      ├─ useWalletIncomingToast        → fetch immédiat → toast < 1s
      └─ useWalletRecentActivityBanner → fetch immédiat → bannière < 1s
```

---

## 6. Résumé des TTL

```
Frontend
├── LRU xcannesApi
│   ├── FX Rate          : 12h
│   ├── FX Currencies    : 1h
│   ├── RLUSD/XRP Quote  : 2s (positif) / 3s (négatif)
│   └── Défaut           : 5s
├── walletStatementCache : 60s (localStorage, 25 entrées)
└── useWalletCurrencyLines: 2min (localStorage)

Backend
├── Redis wallet:lines   : 30s
├── XRPL reserves        : 5min
├── FX Currencies API    : 1h
├── Challenge relay      : 5min (30s post-submit)
└── Circuit Breaker FX   : cooldown 30s (après 5 échecs)
```
