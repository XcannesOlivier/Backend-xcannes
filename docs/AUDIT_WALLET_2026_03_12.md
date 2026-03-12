# Audit Wallet Réel Xcannes — Backend + Frontend

**Date :** 12 mars 2026  
**Scope :** Backend Node.js, Frontend Next.js, App Native React Native, Relay Protocol  
**Auditeur :** GitHub Copilot (Claude Opus 4.6)  
**Statut :** Quasi production-ready (4 corrections P0/P1 requises)

---

## Table des matières

1. [Architecture globale](#1-architecture-globale)
2. [Backend — Score : 8.5/10](#2-backend--score--8510)
3. [Frontend Next.js — Score : 8/10](#3-frontend-nextjs--score--810)
4. [App Native React Native — Score : 9/10](#4-app-native-react-native--score--910)
5. [MoonPay Service — Score : 8/10](#5-moonpay-service--score--810)
6. [Déploiement PM2](#6-déploiement-pm2)
7. [Tests et couverture](#7-tests-et-couverture)
8. [Verdict final](#8-verdict-final)
9. [Plan de corrections](#9-plan-de-corrections)

---

## 1. Architecture globale

Le wallet Xcannes est **non-custodial**. La seed/clé privée ne quitte jamais le device utilisateur. Le serveur ne voit que des `tx_blob` signés et des adresses publiques.

### Deux modes de transport

| Mode | Transport | Cas d'usage |
|---|---|---|
| **Native (QR relay)** | Desktop affiche QR → mobile scanne → signe localement → relay WebSocket | Desktop sans PWA |
| **PWA embedded** | Bridge `postMessage` iframe→parent → signature locale dans le PWA | PWA avec wallet intégré |

### Fichiers clés audités

**Backend :**
- `services/walletRelay/walletRelayRouter.js` — Relay protocol complet
- `services/walletCurrencyLines.js` — Extraction balance RLUSD
- `services/walletOnchainReplay.js` — Replay des memos XRPL on-chain
- `services/walletStatement.js` — Relevés de compte
- `services/xrplPayments.js` — Parsing des paiements XRPL
- `services/xrplClient.js` — Client XRPL pool + streaming
- `services/routes/walletRoutes.js` — Routes REST (/balance, /label, /statement)
- `services/routes/walletRateLimiters.js` — Rate limiting
- `services/routes/walletHelpers.js` — Hub re-export
- `services/routes/walletReplayHelpers.js` — Builders de payload
- `services/routes/walletConstants.js` — Constantes et environnement
- `services/routes/walletDbHelpers.js` — Validation d'adresse
- `services/apiServer.js` — Serveur Express principal
- `utils/originPolicy.js` — CORS dynamique
- `utils/cacheClient.js` — Redis + fallback mémoire
- `utils/xcannesMemoSchemas.js` — Validation schemas memo
- `utils/currency.js` — Normalisation devises
- `utils/xrplHelpers.js` — Helpers XRPL centralisés

**Frontend Next.js :**
- `Xcannes-/src/pages/wallet.jsx` — Page wallet SSR
- `Xcannes-/src/context/WalletContext.js` — Contexte unifié
- `Xcannes-/src/context/PwaEmbeddedContext.js` — Bridge PWA postMessage
- `Xcannes-/src/hooks/useWalletCore.js` — Logique partagée
- `Xcannes-/src/components/wallet/` — 57+ composants
- `Xcannes-/src/middleware.js` — CSP nonce dynamique
- `Xcannes-/next.config.js` — Headers HTTP

**App Native :**
- `xcannes-wallet-native/src/services/walletService.js` — Génération/signature locale
- `xcannes-wallet-native/src/services/keychainService.js` — Keychain iOS/Android
- `xcannes-wallet-native/src/services/biometricService.js` — Face ID / Touch ID
- `xcannes-wallet-native/src/services/relayService.js` — Communication relay
- `xcannes-wallet-native/src/screens/` — Écrans (Import, Unlock, Backup, Create)
- `xcannes-wallet-native/security/ios/CertPinning.plist` — Certificate pinning iOS

---

## 2. Backend — Score : 8.5/10

### 2.1 Points forts

#### Relay cryptographique solide

Le `walletRelayRouter.js` implémente un protocole challenge-response complet :

- **Nonces sécurisés :** `crypto.randomBytes(32)` + `crypto.randomUUID()`
- **Vérification cryptographique :** `verifySignature()` + `decode()` pour valider que `Account === claimed address`
- **Correctifs CRIT-02 et CRIT-03 appliqués :**
  - Connect : signature vérifiée + nonce du challenge dans le Memo
  - Submit : `verifySignature(tx_blob)` + `decode(tx_blob)` bloquant si Account ≠ address
- **Challenge TTL :** 5 minutes, post-submit TTL 30 secondes (privacy by design)
- **tx_blob jamais stocké** après soumission
- **État anti-doublon :** `submitting` avant l'appel XRPL pour rejeter les double-submit (409)

#### Rate limiting granulaire

Chaque endpoint possède son propre rate limiter IP-based, tous configurables par variables d'environnement :

| Endpoint | Limite/min | Env vars |
|---|---|---|
| `/wallet/balance` | 30 | `RATE_LIMIT_BALANCE_*` |
| `/wallet/currency-lines` | 60 | `RATE_LIMIT_WALLET_CURRENCY_LINES_*` |
| `/wallet/prepare-activation` | 10 | `RATE_LIMIT_ACTIVATION_*` |
| `/wallet-relay/challenge` | 20 | `RATE_LIMIT_RELAY_CHALLENGE_*` |
| `/wallet-relay/submit` | 10 | `RATE_LIMIT_RELAY_SUBMIT_*` |
| `/wallet-relay/connect` | 20 | `RATE_LIMIT_RELAY_CONNECT_*` |
| `/wallet-relay/autofill` | 30 | `RATE_LIMIT_RELAY_AUTOFILL_*` |
| `/wallet-relay/status` | 60 | `RATE_LIMIT_RELAY_STATUS_*` |

Architecture : Custom IP-based `Map` (pas de dépendance `express-rate-limit`), auto-cleanup au-delà de 1000 entrées. Header `Retry-After` retourné sur 429.

#### Résilience

- **Redis primary + memory fallback** (`cacheClient.js`) — bascule automatique si Redis est indisponible
- **Circuit breaker** sur le proxy FX data (3 états : CLOSED → OPEN → HALF_OPEN)
- **Pool XRPL multi-serveurs** avec rotation automatique et backoff exponentiel (`xrplClient.js`)
- **`MAX_RETRIES=3`** avec backoff configurable

#### Sécurité HTTP

- **Helmet** activé globalement (X-Frame-Options, X-Content-Type-Options, etc.)
- **CORS dynamique** via `buildServiceOriginChecker()` — pas de wildcard `*`, whitelist par env
- **Body limit** 1MB
- **`trust proxy`** configurable via env (défaut `loopback`)

#### Validation d'entrée

- `isValidAddress()` xrpl.js sur toute adresse reçue
- `normalizeCurrencyCode()` centralisé avec decode hex
- Parsing défensif systématique : `Number.isFinite()`, `Number.parseFloat()`, `?? fallback`
- Validation memo schemas avec modes `parse` et `validate`

### 2.2 Points faibles identifiés

| ID | Problème | Sévérité | Impact | Effort fix |
|---|---|---|---|---|
| **SEC-07** | Pas de validation du header `Origin` côté serveur sur `/wallet-relay/*`. Le CORS protège les navigateurs mais pas les appels cURL/script directs. | **P1** | Un attaquant peut cibler les endpoints relay sans restriction d'origine | ~2h |
| **COV-01** | `walletReplayHelpers.js` à **15%** de couverture (c'est le builder principal du payload statement) | **P2** | Risque de régressions non détectées | ~1 jour |
| **COV-02** | `cacheClient.js` à **36.6%** de couverture (seul le fallback mémoire est testé) | **P2** | Le code path Redis n'est pas testé | ~4h |
| **LOG-01** | Logging via `console.log/warn/error` partout — pas de logging structuré | **P3** | Pas d'agrégation ni d'alerting possible en production | ~4h |
| **CI-01** | Pas de pipeline CI/CD — tests et déploiement manuels | **P2** | Risque de régression en déploiement | ~1 jour |

### 2.3 Correctifs de sécurité précédemment appliqués (vérifiés)

| # | Issue | Statut |
|---|---|---|
| SEC-01 | CSP non enforced + `unsafe-eval` | ✅ Corrigé — nonce dynamique |
| SEC-02 | `postMessage` sans vérification `origin` (PwaEmbeddedContext) | ✅ Corrigé — `event.origin !== APP_ORIGIN` |
| SEC-03 | Token admin vulnérable au timing attack | ✅ Corrigé — `crypto.timingSafeEqual()` |
| SEC-04 | Redis/MongoDB sans authentification | ✅ Corrigé — templates auth TLS dans `.env.example` |
| CRIT-02 | Connect sans preuve cryptographique | ✅ Corrigé — signature + nonce vérifiés |
| CRIT-03 | Submit sans vérification Account | ✅ Corrigé — decode bloquant |

---

## 3. Frontend Next.js — Score : 8/10

### 3.1 Points forts

#### CSP nonce dynamique

Le `middleware.js` génère un nonce unique par requête via `crypto.randomUUID()` :
- `script-src 'nonce-{nonce}' 'strict-dynamic'` — excellente protection XSS
- Production : whitelist stricte `connect-src` limitée à `api.xcannes.com`, `ws.xcannes.com`, `moonpay.xcannes.com`
- `frame-ancestors 'self'` + `X-Frame-Options: SAMEORIGIN` — double protection clickjacking
- `object-src 'none'`, `base-uri 'self'`

#### Auto-lock wallet

Déconnexion automatique dans 3 cas :
1. **Changement d'onglet** (`visibilitychange: hidden`) → déconnexion immédiate
2. **Inactivité 5 min** (click/scroll/keydown/touchstart/mousemove) → déconnexion
3. **Navigation away** (unmount composant) → déconnexion

Le mode PWA embedded est exclu (le PWA gère son propre lock).

#### Zéro secret côté serveur

- Aucun seed, clé privée, ou mnemonic manipulé dans le code Next.js
- Adresse wallet en `sessionStorage` uniquement (disparu à la fermeture d'onglet)
- Statement cache en `localStorage` (données publiques on-chain, TTL 60s)
- `NEXT_PUBLIC_*` exposées : uniquement URLs d'API, clés reCAPTCHA site (publiques par design), issuers XRPL

#### Architecture composants

```
wallet/
├── WalletConnectScreen.jsx         — Écran connexion
├── WalletConnectButton.jsx         — Bouton de connexion
├── WalletDashboard.jsx             — Dashboard principal
├── WalletRelayQRModal.jsx          — Modal QR relay
├── walletDashboardConfig.js        — Config + tests
├── components/                     — 11 sous-composants
├── desktop/                        — WalletDesktopModals.jsx
├── mobile/                         — WalletMobileModals.jsx
├── modals/                         — 11 modals (Send, Receive, Swap, MoonPay...)
├── hooks/                          — 26 hooks custom
└── statements/                     — 8 fichiers statement
```

Séparation claire desktop/mobile, hooks dédiés par fonctionnalité, contextes isolés par mode de transport (Native vs PWA). `useWalletCore` factorise la logique partagée. `WalletContext` expose une interface unifiée via `useMemo`.

### 3.2 Vulnérabilités identifiées

| ID | Problème | Fichier | Sévérité | Impact |
|---|---|---|---|---|
| **FE-01** | `forwardRelayChallengeToPwa()` utilise `postMessage(..., "*")` — un iframe malveillant peut intercepter le challenge QR | `Xcannes-/src/utils/relayChallenge.js` | **HAUTE (P0)** | Interception du challenge relay par un iframe hostile |
| **FE-02** | `WalletConnectScreen` écoute `postMessage(WALLET_CREATED)` sans vérifier `event.origin` — injection d'adresse wallet malveillante possible | `Xcannes-/src/components/wallet/WalletConnectScreen.jsx` | **HAUTE (P0)** | Un iframe malveillant peut injecter une fausse adresse |
| **FE-03** | Aucun `ErrorBoundary` dans le frontend — un crash React = page blanche sans recovery | Global | **MODÉRÉE (P2)** | Expérience utilisateur dégradée |
| **FE-04** | `Strict-Transport-Security` (HSTS) absent des headers `next.config.js` — Helmet côté API ne protège pas le frontend | `Xcannes-/next.config.js` | **MODÉRÉE (P1)** | Risque de downgrade HTTPS→HTTP |
| **FE-05** | `style-src 'unsafe-inline'` dans le CSP (nécessaire pour Tailwind/CSS-in-JS) | `Xcannes-/src/middleware.js` | **FAIBLE** | Atténué par le nonce strict sur scripts |
| **FE-06** | `dangerouslySetInnerHTML` dans `disclaimer.jsx` — contenu hardcodé (pas d'input utilisateur), mais à surveiller si CMS externe ajouté | `Xcannes-/src/pages/disclaimer.jsx` | **FAIBLE** | Pas exploitable en l'état |

### 3.3 Vérification postMessage (détail)

| Fichier | Origin vérifié ? | Verdict |
|---|---|---|
| `PwaEmbeddedContext.js` (ligne 66, 125) | ✅ `event.origin !== APP_ORIGIN` | OK |
| `postToPwa()` | ✅ Envoi ciblé vers `APP_ORIGIN` | OK |
| MoonPay modals | ✅ `isTrustedMoonPayOrigin(event.origin)` | OK |
| `relayChallenge.js` (ligne ~84) | ❌ **`postMessage(..., "*")`** | **À CORRIGER** |
| `WalletConnectScreen.jsx` (ligne ~56-73) | ❌ **Pas de check `event.origin`** | **À CORRIGER** |

---

## 4. App Native React Native — Score : 9/10

### 4.1 Points forts

#### Stockage sécurisé (Keychain)

```javascript
// keychainService.js
accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET,
accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
securityLevel: Keychain.SECURITY_LEVEL.SECURE_HARDWARE,
storage: Keychain.STORAGE_TYPE.RSA, // Hardware-backed
```

- Seed dans iOS Keychain / Android Keystore (hardware-backed)
- Protégée par biométrie (Face ID / Touch ID) au niveau OS
- Survit à la réinstallation de l'app (iOS Keychain persistence)

#### Certificate pinning iOS

```xml
<!-- CertPinning.plist -->
<key>NSPinnedLeafIdentities</key>  <!-- Leaf cert api.xcannes.com -->
<key>NSPinnedCAIdentities</key>    <!-- Let's Encrypt E8 (backup) -->
```

SPKI SHA-256 pinning via `NSPinnedDomains` (iOS 14+), sans dépendance externe.

#### Import multi-format

4 formats supportés : Seed (sXXX), BIP39 (12/24 mots), RFC1751 (12 mots Xcannes), Secret Numbers (migration Xaman).

#### Vérification post-unlock

L'adresse recalculée depuis la seed est comparée à l'adresse stockée :
```javascript
if (result.address !== walletAddress) {
  setStatus('Erreur: clé ne correspond pas à l\'adresse');
  return;
}
```

#### Timeouts réseau

`AbortSignal.timeout(15000)` sur tous les appels `fetch` vers le relay.

### 4.2 Points faibles

| ID | Problème | Sévérité | Effort fix |
|---|---|---|---|
| **NAT-01** | Certificate pinning Android non configuré (seul iOS `CertPinning.plist` existe) | **P1** | ~2h (OkHttp `CertificatePinner`) |

---

## 5. MoonPay Service — Score : 8/10

Service dédié (`moonpay-service/server.js`) correctement isolé :

- **Helmet** activé
- **CORS** configuré via `config.cors`
- **Rate limiting** via `express-rate-limit`
- **MongoDB** avec graceful shutdown (SIGTERM, SIGINT)
- **Body parser webhook** : `bodyParser.raw({ type: 'application/json' })` pour la signature webhook
- **Health check** endpoint `/health` avec statut MongoDB
- **404 handler** explicite
- **Error handler** global via `handleError`

---

## 6. Déploiement PM2

Configuration `ecosystem.config.js` :

| Service | Script | Instances | Mémoire max | Port |
|---|---|---|---|---|
| `xcannes-api` | `apiServer.js` | **2** (zero-downtime) | 300M | 3001 |
| `xcannes-websocket` | `websocketEnhanced.js` | 1 | 300M | 3002 |
| `xcannes-market-data` | `marketDataAPI.js` | 1 | 300M | 3003 |
| `xcannes-fawaz-forex` | `fawazForexFeed.js` | 1 | 200M | — |
| `moonpay-service` | `moonpay-service/server.js` | 1 | 300M | 3010 |
| `xcannes-frontend` | `npm start` (Next.js) | 1 | 300M | 2500 |

Tous en `NODE_ENV=production`, auto-restart activé, logs séparés par service.

---

## 7. Tests et couverture

### 7.1 Tests backend : 241/241 verts ✅

Exécutés via `node --test tests` (Node.js test runner natif).

| Fichier de test | Tests | Scope |
|---|---|---|
| `walletRelayRouter.test.js` | ~30 | Challenge lifecycle complet (create, fetch, connect, submit, submit-blob, autofill, status, ping) |
| `walletStatement.test.js` | ~25 | `buildCurrencyStatement` — deltas, running balance, catégories tx |
| `walletOnchainReplay.test.js` | ~40 | Memo extraction, replay complet (label, currency_line, payreq, conversion) |
| `walletCurrencyLines.test.js` | ~15 | Extraction RLUSD, compute summary |
| `xrplPayments.test.js` | ~20 | Date XRPL, parsing payments, `shouldTrackPayment` |
| `normalizeCurrencyCode.test.js` | ~20 | Normalisation devises + hex decode |
| `decodeXrplCurrencyHex.test.js` | ~15 | Decode hex 40-char XRPL |
| `xcannesMemoSchemas.test.js` | ~25 | Validation schemas memo (5 types) |
| `originPolicy.test.js` | ~15 | CORS origin checker |
| `walletRateLimiters.test.js` | ~10 | Rate limit IP + cleanup |
| `walletDbHelpers.test.js` | ~8 | Validation adresse format |
| `walletConstants.test.js` | ~5 | resolveIntEnv, constantes |
| `xrplHelpers.test.js` | ~5 | isValidXrplAddress |
| `walletReplayHelpers.test.js` | ~5 | parseBooleanParam, computeDateMonthsAgo |
| `activationRoutes.test.js` | ~8 | Activation wallet XRPL |
| `fawazExcludedCurrencies.test.js` | ~5 | Devises exclues FX |

### 7.2 Tests frontend : 53/53 verts ✅

Exécutés via Vitest.

| Suite | Tests | Scope |
|---|---|---|
| `walletDashboardConfig.test.js` | 24 | Configuration dashboard |
| `walletSpread.test.js` | 12 | `isFxConversion`, `computeSpreadQuote`, `buildRlusdPaymentTxjson` |
| `xrpl.test.js` | 9 | `encodeXrplCurrencyCode`, `decodeXrplCurrencyCode` |
| `xrplMemo.test.js` | 8 | `buildXrplJsonMemo`, `buildWalletLabelMemo`, memos conversion/payreq |

### 7.3 Couverture de code (backend `c8`)

| Module | % Stmts | % Branch | % Funcs | Évaluation |
|---|---|---|---|---|
| `walletCurrencyLines.js` | **100%** | 85.7% | **100%** | ✅ Parfait |
| `walletStatement.js` | **100%** | 83.3% | **100%** | ✅ Parfait |
| `walletDbHelpers.js` | **100%** | **100%** | **100%** | ✅ Parfait |
| `walletConstants.js` | **100%** | 90% | **100%** | ✅ Parfait |
| `xrplHelpers.js` | **100%** | **100%** | **100%** | ✅ Parfait |
| `fawazExcludedCurrencies.js` | **100%** | **100%** | **100%** | ✅ Parfait |
| `memoMetrics.js` | **100%** | 72.7% | **100%** | ✅ Excellent |
| `xrplPayments.js` | **99.2%** | 71.4% | **100%** | ✅ Excellent |
| `originPolicy.js` | **98.1%** | 76.9% | 85.7% | ✅ Excellent |
| `walletRateLimiters.js` | **97.7%** | 61.5% | **100%** | ✅ Excellent |
| `currency.js` | **96.5%** | 95.5% | **100%** | ✅ Excellent |
| `xcannesMemoSchemas.js` | **93.4%** | 73.1% | **100%** | ✅ Bon |
| `walletOnchainReplay.js` | **86.4%** | 62% | 93.3% | ✅ Bon |
| `walletRelayRouter.js` | **67.5%** | 72.1% | 85.7% | ⚠️ Acceptable |
| `cacheClient.js` | **36.6%** | 56.3% | 66.7% | ❌ Faible |
| `xrplClient.js` | **21.6%** | 50% | 0% | ⚠️ Normal (WSS réel) |
| `walletReplayHelpers.js` | **15%** | 83.3% | 23.5% | ❌ Insuffisant |
| **TOTAL** | **64%** | **72%** | **75.6%** | Correct |

### 7.4 Tests manquants recommandés

| Module | Tests à ajouter | Priorité |
|---|---|---|
| `walletReplayHelpers.js` | E2E replay payload (collect → build → statement), pagination multi-pages, anchorMode | P2 |
| `walletRelayRouter.js` | Autofill success, submit-blob complet, status polling avancé, expiration retest | P2 |
| `cacheClient.js` | Redis mock (connexion, TTL, reconnection, erreur) | P3 |
| Test E2E relay | Challenge → connect → sign → submit (parcours complet) | P2 |

---

## 8. Verdict final

| Catégorie | Score | Commentaire |
|---|---|---|
| Architecture non-custodiale | **A** | Gold standard — seed jamais sur le serveur |
| Sécurité backend | **A-** | Relay crypto vérifié, rate limiting, Helmet — manque Origin check serveur |
| Sécurité frontend | **B** | CSP nonce + auto-lock excellent, mais 2 failles postMessage |
| App Native | **A** | Keychain hardware + cert pinning iOS + biométrique |
| Tests | **B+** | 294 tests verts, modules critiques >93%, gaps sur replayHelpers |
| Déploiement | **B** | PM2 zero-downtime, circuit breaker — pas de CI/CD |
| **SCORE GLOBAL** | **8.5/10** | **Quasi production-ready** |

---

## 9. Plan de corrections

### P0 — Bloquants production (à corriger avant mise en ligne)

| # | Action | Fichier | Effort | Détail |
|---|---|---|---|---|
| **FE-01** | Remplacer `postMessage(..., "*")` par `postMessage(..., APP_ORIGIN)` | `Xcannes-/src/utils/relayChallenge.js` | 30 min | Empêche l'interception du challenge relay par un iframe hostile |
| **FE-02** | Ajouter vérification `event.origin` dans le listener `WALLET_CREATED` | `Xcannes-/src/components/wallet/WalletConnectScreen.jsx` | 30 min | Empêche l'injection d'une fausse adresse wallet |

### P1 — Haute priorité (première semaine)

| # | Action | Fichier | Effort |
|---|---|---|---|
| **SEC-07** | Ajouter validation header `Origin` sur toutes les routes `/wallet-relay/*` | `services/walletRelay/walletRelayRouter.js` | 2h |
| **FE-04** | Ajouter header `Strict-Transport-Security: max-age=31536000; includeSubDomains` | `Xcannes-/next.config.js` | 15 min |
| **NAT-01** | Configurer certificate pinning Android via OkHttp `CertificatePinner` | `xcannes-wallet-native/` | 2h |

### P2 — Moyenne priorité (premier mois)

| # | Action | Effort |
|---|---|---|
| **FE-03** | Ajouter `ErrorBoundary` autour de `WalletDashboard` | 1h |
| **COV-01** | Monter couverture `walletReplayHelpers.js` à 80%+ | 1 jour |
| **COV-02** | Tester les code paths Redis de `cacheClient.js` | 4h |
| **CI-01** | Pipeline CI/CD (tests + build + deploy automatisé) | 1 jour |

### P3 — Améliorations (backlog)

| # | Action | Effort |
|---|---|---|
| **LOG-01** | Migration vers logging structuré (pino ou winston) | 4h |
| **FE-05** | Investiguer remplacement de `style-src 'unsafe-inline'` par nonce CSS | 2h |

---

## Annexe A — Dépendances principales

| Package | Version | Usage |
|---|---|---|
| `express` | 5.1.0 | Serveur HTTP (version récente) |
| `xrpl` | 4.4.3 | SDK XRPL |
| `helmet` | 8.1.0 | Headers HTTP sécurisés |
| `cors` | 2.8.5 | CORS middleware |
| `redis` | 5.9.0 | Cache Redis |
| `mongodb` | 7.0.0 | Base de données |
| `ws` | 8.18.3 | WebSocket |
| `react-native-biometrics` | — | Face ID / Touch ID |
| `react-native-keychain` | — | Keychain iOS / Keystore Android |
| `@react-navigation/native` | — | Navigation mobile |
| `next` | — | Framework SSR frontend |

## Annexe B — Variables d'environnement critiques

| Variable | Usage | Obligatoire |
|---|---|---|
| `XRPL_WS_URL` | Serveur XRPL principal (wss://) | ✅ |
| `XRPL_WS_FALLBACK_1` | Serveur XRPL fallback 1 | Non |
| `XRPL_WS_FALLBACK_2` | Serveur XRPL fallback 2 | Non |
| `RLUSD_ISSUER` | Adresse issuer RLUSD | ✅ (fallback hardcodé) |
| `FRONTEND_URL` | URL frontend pour CORS | ✅ |
| `ALLOWED_ORIGINS` | Origins additionnels CORS | Non |
| `REDIS_URL` | URL Redis avec auth | Recommandé |
| `MONGODB_URI` | URI MongoDB avec auth | Recommandé |
| `TRUST_PROXY` | Configuration trust proxy Express | Non (défaut: loopback) |
| `RATE_LIMIT_*` | Override limites rate limiting | Non |

---

*Fin du rapport d'audit. Document généré le 12 mars 2026.*
