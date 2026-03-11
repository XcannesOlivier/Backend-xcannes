# AUDIT XRPL NETWORK — Connexions, Config & Production Readiness

> **Date** : 11 mars 2026  
> **Périmètre** : Système de connexion XRPL (client, pool, streaming, config réseau, variables d'env)  
> **Objectif** : Cartographier ce qu'on garde, ce qu'on simplifie, le code mort et les incohérences pour un système ready prod  
> **Référence** : Point #29 de `AUDIT_WALLET_PRODUCTION_READY.md`

---

## Architecture globale

```
                    ┌─────────────────────────────────────────┐
                    │             xrplClient.js                │
                    │                                         │
                    │  ┌─────────────────┐  ┌──────────────┐  │
                    │  │ connectXRPL()   │  │ xrplRequest  │  │
                    │  │ (streaming)     │  │ OnServer()   │  │
                    │  │                 │  │ (pool R/R)   │  │
                    │  └────────┬────────┘  └──────┬───────┘  │
                    │           │                   │          │
                    │  Source: XRPL_SERVERS[]       │          │
                    │  (XRPL_WS_URL + fallbacks)   │          │
                    └───────────┼───────────────────┼──────────┘
                                │                   │
               ┌────────────────┘                   └──────────────────┐
               │                                                       │
               ▼                                                       ▼
  ┌────────────────────────┐                        ┌──────────────────────────────┐
  │ websocketEnhanced.js   │                        │  Source URL: XRPL_NETWORK    │
  │                        │                        │  (walletConstants.js)        │
  │ - wallet:address       │                        │                              │
  │ - subscribe/unsubscribe│                        │  Consommateurs (11 appels) : │
  │ - transaction events   │                        │  ├─ apiServer.js      (×3)   │
  └────────────────────────┘                        │  ├─ walletRoutes.js   (×2)   │
                                                    │  ├─ activationRoutes  (×2)   │
                                                    │  └─ replayHelpers     (×4)   │
                                                    └──────────────────────────────┘
```

**Le problème central** : `connectXRPL()` lit `XRPL_WS_URL` depuis `.env`, mais `xrplRequestOnServer()` reçoit son URL depuis `XRPL_NETWORK` (walletConstants.js) qui lit une **variable d'env différente** avec un **fallback différent**.

---

## A. CE QU'ON GARDE — Solide, bien conçu

### A1. Architecture à deux modes de connexion

| Mode | Fonction | Fichier | Usage |
|---|---|---|---|
| Streaming persistant | `connectXRPL()` | `xrplClient.js` L55 | `websocketEnhanced.js` — écoute transactions temps réel |
| Pool request/response | `xrplRequestOnServer(url, cmd)` | `xrplClient.js` L240 | Routes wallet (balance, activation, replay, relay) |

**Pourquoi c'est correct** : Le streaming nécessite des event listeners permanents (`client.on('transaction', ...)`), incompatible avec un pool de clients jetables. Les deux modes doivent coexister.

**Verdict** : ✅ Garder tel quel.

---

### A2. Failover multi-serveurs (streaming)

```js
// xrplClient.js L37-44
const XRPL_SERVERS = [
  process.env.XRPL_WS_URL,
  process.env.XRPL_WS_FALLBACK_1,
  process.env.XRPL_WS_FALLBACK_2
].filter(Boolean);

if (XRPL_SERVERS.length === 0) {
  throw new Error('❌ No XRPL server configured in .env!');
}
```

- Essai séquentiel de chaque serveur
- Crash au démarrage si aucun serveur → fail-fast, c'est le bon comportement
- Rotation automatique sur déconnexion (`currentServerIndex`)

**Verdict** : ✅ Garder tel quel.

---

### A3. Retry avec backoff exponentiel (pool)

```js
// xrplClient.js L148-164
if (shouldRetryRequest(error) && attempt < MAX_RETRIES) {
  const backoff = Math.min(MAX_BACKOFF_MS, BACKOFF_BASE_MS * Math.pow(2, attempt));
  await sleep(backoff);
  await removePoolClient(url);
  return xrplRequestOnServer(url, clean, attempt + 1);
}
```

- `shouldRetryRequest()` détecte : slowdown, too_much_load, rate, timeout, busy
- Backoff : 500ms → 1s → 2s → 4s → 5s (cap)
- Client retiré du pool après erreur (force reconnexion)
- Configurable via `.env` : `XRPL_REQUEST_MAX_RETRIES`, `XRPL_REQUEST_BACKOFF_MS`, `XRPL_REQUEST_MAX_BACKOFF_MS`

**Verdict** : ✅ Garder tel quel.

---

### A4. Pool de connexions avec déduplication

```js
// xrplClient.js L190-238
async function getClientForUrl(url) {
  const existing = clientPool.get(url);
  if (existing && existing.isConnected()) return existing;

  if (connectionPromises.has(url)) return connectionPromises.get(url);

  // ... crée un nouveau client, le met en cache
}
```

- Réutilise les clients existants connectés
- `connectionPromises` empêche les double-connect simultanés sur la même URL
- Nettoyage automatique sur déconnexion et erreur

**Verdict** : ✅ Garder tel quel.

---

### A5. `sanitizeCommand()` — Nettoyage des requêtes

```js
// xrplClient.js L172-179
function sanitizeCommand(command) {
  const cleaned = {};
  for (const [key, value] of Object.entries(command)) {
    if (value !== undefined && value !== null) cleaned[key] = value;
  }
  return cleaned;
}
```

Retire les `undefined`/`null` avant d'envoyer à XRPL. Évite les erreurs côté serveur XRPL.

**Verdict** : ✅ Garder tel quel.

---

### A6. `/health` endpoint avec état XRPL

```js
// apiServer.js L371-385
app.get('/health', async (_req, res) => {
  const { getPoolStatus } = require('./xrplClient');
  const pool = getPoolStatus();
  xrplStatus = pool.readyCount > 0 ? 'connected' : 'degraded';
});
```

**Verdict** : ✅ Garder tel quel.

---

### A7. Modules de parsing XRPL — Tous sains

| Fichier | Rôle | Verdict |
|---|---|---|
| `xrplPayments.js` | Parsing des montants (drops→XRP), dates XRPL (epoch+946684800) | ✅ Garder |
| `walletOnchainReplay.js` | Extraction et validation des memos Xcannes (743 lignes) | ✅ Garder |
| `walletCurrencyLines.js` | Extraction RLUSD depuis account_lines | ✅ Garder |
| `walletReplayHelpers.js` | Paginateur centralisé `account_tx` (882 lignes) | ✅ Garder |
| `walletStatement.js` | Construction des relevés de compte | ✅ Garder |

---

## B. INCOHÉRENCE MAJEURE — Deux sources de serveur XRPL

### B1. Le problème

Deux systèmes de configuration XRPL indépendants coexistent :

| Système | Fichier | Variable d'env | Fallback |
|---|---|---|---|
| `XRPL_NETWORK` | `walletConstants.js` L24 | `XRPL_NETWORK` | `wss://xrplcluster.com` |
| `XRPL_SERVERS[]` | `xrplClient.js` L37-40 | `XRPL_WS_URL` + fallbacks | **crash** (aucun) |

### B2. Le scénario qui casse

```
# .env
XRPL_WS_URL=wss://s1.ripple.com
# XRPL_NETWORK n'est PAS défini

# Résultat :
# → Streaming WebSocket (connectXRPL)     → wss://s1.ripple.com  ✅
# → Requêtes wallet (xrplRequestOnServer) → wss://xrplcluster.com (fallback) ❌
```

Les deux nœuds XRPL peuvent avoir un état ledger décalé de quelques secondes. Un utilisateur voit une transaction confirmée sur le WebSocket mais la balance ne bouge pas encore côté requêtes wallet (ou l'inverse).

### B3. Cartographie exacte des 11 appels impactés

| Fichier | Ligne | Commande XRPL | Impact si split |
|---|---|---|---|
| `apiServer.js` | L205 | `submit` (relay tx) | Transaction soumise au mauvais nœud |
| `apiServer.js` | L215 | `account_info` (autofill) | Sequence/Fee depuis un nœud différent |
| `apiServer.js` | L226 | `server_info` (autofill) | LastLedgerSequence décalé |
| `walletRoutes.js` | L42 | `account_info` (balance) | Balance en retard |
| `walletRoutes.js` | L49 | `account_lines` (tokens) | Trustlines en retard |
| `activationRoutes.js` | L167 | `account_info` (activation) | État compte décalé |
| `activationRoutes.js` | L184 | `account_lines` (trustline check) | RLUSD trustline invisible |
| `walletReplayHelpers.js` | L169 | `account_tx` (pagination) | Historique incomplet |
| `walletReplayHelpers.js` | L579 | `account_lines` (currency lines) | Données décalées |
| `walletReplayHelpers.js` | L592 | `account_info` (currency lines) | État en retard |
| `walletReplayHelpers.js` | L807 | `account_lines` (statement) | Données décalées |

### B4. Correctif (1 ligne)

```js
// walletConstants.js — AVANT
const XRPL_NETWORK = process.env.XRPL_NETWORK || 'wss://xrplcluster.com';

// walletConstants.js — APRÈS
const XRPL_NETWORK = process.env.XRPL_WS_URL || process.env.XRPL_NETWORK || 'wss://xrplcluster.com';
```

Lit `XRPL_WS_URL` en priorité (même source que `xrplClient.js`), garde `XRPL_NETWORK` en fallback rétrocompatible.

---

## C. CODE MORT

### C1. `resolveTtlEnv()` — Fonction fantôme

```js
// walletConstants.js L15-20
function resolveTtlEnv(name, fallback) {
  const value = process.env[name];
  if (value == null || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}
```

- **Définie** dans `walletConstants.js`
- **Non exportée** dans `module.exports`
- **Importée nulle part**
- Quasi-identique à `resolveIntEnv()` (seule différence : accepte `0`)

**Action** : Supprimer.

---

### C2. Variables `.env.example` non lues par aucun code

| Variable | Ligne `.env.example` | Recherche `process.env.XXX` dans le code JS | Verdict |
|---|---|---|---|
| `XRPL_REQUEST_INTERVAL_MS` | L11 | **0 résultat** | 🗑️ Code mort |
| `XRPL_REQUEST_QUEUE_MAX` | L15 | **0 résultat** | 🗑️ Code mort |
| `WS_ENABLE_XRPL_BACKUP` | L38 | **0 résultat** | 🗑️ Code mort |

Ces variables sont des vestiges d'une ancienne implémentation (probablement une file d'attente avec intervalle + max, et un mode backup WebSocket). Le code a été refactorisé mais les variables `.env` sont restées.

**Action** : Retirer du `.env.example`.

---

### C3. Variables non documentées dans `.env.example`

| Variable | Fichier qui la lit | Présente dans `.env.example` ? |
|---|---|---|
| `LOG_XRPL_LATENCY` | `xrplClient.js` L23 | ❌ Non |
| `LOG_LATENCY` | `xrplClient.js` L23 + `cacheClient.js` L4 | ❌ Non |
| `XRPL_NETWORK` | `walletConstants.js` L24 | ❌ Non |

**Action** : Ajouter au `.env.example` dans une section debug/optionnel.

---

## D. CE QU'ON PEUT SIMPLIFIER

### D1. La chaîne de re-export `XRPL_NETWORK`

Aujourd'hui, `XRPL_NETWORK` traverse jusqu'à 3 fichiers :

```
walletConstants.js  ──export──►  walletHelpers.js  ──export──►  walletRoutes.js
                                                                activationRoutes.js
                    ──import direct──►  walletReplayHelpers.js
                    ──import direct──►  apiServer.js
```

`walletHelpers.js` est un hub de re-export pur (76 lignes, zéro logique). Utile pour la rétrocompat, mais toute recherche "d'où vient `XRPL_NETWORK` ?" fait parcourir 3 fichiers.

**Simplification possible** : Chaque route importe directement de `walletConstants.js`. Pas urgent.

---

### D2. `xrplRequestOnServer(url, command)` — URL toujours identique

Les 11 appels dans les routes passent **toujours** `XRPL_NETWORK` comme premier argument :

```js
await xrplRequestOnServer(XRPL_NETWORK, { command: 'account_info', ... });
await xrplRequestOnServer(XRPL_NETWORK, { command: 'account_lines', ... });
await xrplRequestOnServer(XRPL_NETWORK, { command: 'submit', ... });
// etc. — 11 fois identique
```

**Simplification possible** : Créer un wrapper dans `xrplClient.js` :

```js
function xrplRequest(command) {
  return xrplRequestOnServer(XRPL_SERVERS[0], command);
}
```

Cela supprimerait la nécessité de propager `XRPL_NETWORK` partout. Les routes n'auraient plus besoin de connaître l'URL du serveur. Pas bloquant pour la prod.

---

### D3. `resolveIntEnv()` vs `resolveTtlEnv()`

| Fonction | Condition | Accepte `0` ? |
|---|---|---|
| `resolveIntEnv(name, fallback)` | `parsed > 0` | ❌ Non |
| `resolveTtlEnv(name, fallback)` | `parsed >= 0` | ✅ Oui |

`resolveTtlEnv` est morte (voir C1). Mais si un jour on a besoin d'accepter `0` (ex: TTL=0 pour désactiver un cache), `resolveIntEnv` ne le permettra pas. À noter pour le futur.

---

## E. CONFIGS PM2 — État XRPL

### E1. `ecosystem.config.js` (production)

```js
// Aucune variable XRPL_* dans les blocs env PM2
"env": {
  "NODE_ENV": "production",
  "API_PORT": "3001"
}
```

Toutes les variables XRPL viennent du `.env` global via `dotenv.config()` au démarrage de chaque service. C'est correct **tant que `.env` existe au moment du `pm2 start`**.

Si `.env` est absent :
- `xrplClient.js` crashera (check L42-44) → fail-fast, c'est OK
- `walletConstants.js` utilisera le fallback `wss://xrplcluster.com` → silencieux, c'est problématique

### E2. `ecosystem.dev.config.js` (dev)

Aucune variable XRPL dans la config dev non plus. Même comportement (`.env` requis).

**Pas d'incohérence PM2 spécifique au XRPL.** Les incohérences PM2 critiques (#25 `HTTP+IP brute`, #26 `MoonPay sandbox`) sont sur d'autres variables.

---

## F. RÉSUMÉ ACTIONNABLE

| # | Action | Type | Fichier(s) | Effort | Priorité |
|---|---|---|---|---|---|
| **F1** | Unifier `XRPL_NETWORK` : lire `XRPL_WS_URL` en priorité | Incohérence | `walletConstants.js` | 1 ligne | 🔴 **HAUTE** |
| **F2** | Supprimer `resolveTtlEnv()` | Code mort | `walletConstants.js` | 5 lignes | 🟡 Basse |
| **F3** | Retirer `XRPL_REQUEST_INTERVAL_MS`, `XRPL_REQUEST_QUEUE_MAX`, `WS_ENABLE_XRPL_BACKUP` | Config fantôme | `.env.example` | 3 lignes | 🟡 Basse |
| **F4** | Ajouter `LOG_XRPL_LATENCY`, `LOG_LATENCY`, `XRPL_NETWORK` au `.env.example` | Doc manquante | `.env.example` | 3 lignes | 🟡 Basse |
| **F5** | Créer wrapper `xrplRequest(command)` sans URL | Simplification | `xrplClient.js` + routes | ~30 lignes | 💡 Peut attendre |
| **F6** | Imports directs depuis `walletConstants.js` (supprimer hub) | Simplification | Routes wallet | ~20 lignes | 💡 Peut attendre |

---

## G. FLUX DE DONNÉES XRPL COMPLET

```
.env
├── XRPL_WS_URL ─────────────────────► xrplClient.js
│   ├── XRPL_WS_FALLBACK_1               ├── XRPL_SERVERS[] (connectXRPL)
│   └── XRPL_WS_FALLBACK_2               │   └── websocketEnhanced.js
│                                         │       ├── subscribe(accounts)
│                                         │       ├── on('transaction')
│                                         │       └── broadcast → clients WS
│                                         │
│                                         └── xrplRequestOnServer(url, cmd)
│                                             └── getClientForUrl(url)
│                                                 └── pool Map<url, Client>
│
├── XRPL_NETWORK ─────────────────────► walletConstants.js           ⚠️ RISQUE
│   (ou fallback xrplcluster.com)         ├── walletHelpers.js (re-export)
│                                         │   ├── walletRoutes.js
│                                         │   ├── activationRoutes.js
│                                         │   └── convertRoutes.js (indirect)
│                                         ├── walletReplayHelpers.js (direct)
│                                         └── apiServer.js (direct)
│
├── XRPL_REQUEST_MAX_RETRIES ─────────► xrplClient.js (retry config)
├── XRPL_REQUEST_BACKOFF_MS ──────────► xrplClient.js (retry config)
├── XRPL_REQUEST_MAX_BACKOFF_MS ──────► xrplClient.js (retry config)
│
├── XRPL_REQUEST_INTERVAL_MS ─────────► ❌ RIEN (code mort .env.example)
├── XRPL_REQUEST_QUEUE_MAX ───────────► ❌ RIEN (code mort .env.example)
├── WS_ENABLE_XRPL_BACKUP ───────────► ❌ RIEN (code mort .env.example)
│
└── LOG_XRPL_LATENCY ────────────────► xrplClient.js (debug, non documenté)
```

---

## Conclusion

Le système XRPL est **architecturalement solide**. Le client avec pool, failover, retry et backoff est bien implémenté. La séparation streaming / request-response est justifiée.

**Le seul problème critique** est l'incohérence entre les deux sources de serveur XRPL (`XRPL_WS_URL` vs `XRPL_NETWORK`). C'est un risque de split-brain en production : deux parties du système parlent à deux nœuds XRPL différents sans le savoir. Le correctif est une seule ligne dans `walletConstants.js`.

Le reste (code mort, config fantôme, simplifications) est du nettoyage sain mais non bloquant pour la mise en production.
