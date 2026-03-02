# Audit Complet — Projet XCannes DEX

> **Date** : 2 mars 2026  
> **Périmètre** : Backend services, MoonPay service, Frontend Next.js, App mobile React Native, Tests  
> **Score global** : 6.5/10 (technique) · 5/10 (parcours client)

---

## Table des matières

- [Partie 1 — Audit Technique](#partie-1--audit-technique)
  - [1. Vue d'ensemble](#1-vue-densemble)
  - [2. Sécurité](#2-sécurité)
  - [3. Qualité de code — Backend](#3-qualité-de-code--backend)
  - [4. MoonPay Service](#4-moonpay-service)
  - [5. Frontend Next.js](#5-frontend-nextjs)
  - [6. App Mobile React Native](#6-app-mobile-react-native)
  - [7. Tests](#7-tests)
  - [8. Dépendances](#8-dépendances)
  - [9. Plan d'action technique](#9-plan-daction-technique)
- [Partie 2 — Audit Parcours Client](#partie-2--audit-parcours-client)
  - [10. Parcours Découverte](#10-parcours-découverte-visiteur-non-connecté)
  - [11. Parcours Connexion Wallet](#11-parcours-connexion-wallet-web)
  - [12. Parcours Conversion / Swap](#12-parcours-conversion--swap)
  - [13. Parcours Achat MoonPay](#13-parcours-achat-fiat--crypto-moonpay)
  - [14. Parcours App Mobile](#14-parcours-app-mobile-wallet)
  - [15. Parcours Historique](#15-parcours-historique--relevé)
  - [16. Score UX et priorités](#16-score-ux-et-priorités)

---

# Partie 1 — Audit Technique

## 1. Vue d'ensemble

| Module | Technologie | Lignes de code | Fichiers |
|--------|------------|----------------|----------|
| **Backend services** | Node.js, Express 5, XRPL, Redis, MongoDB | ~9 300 | 25 |
| **MoonPay service** | Express 4, Mongoose, Winston, Helmet | ~1 400 | 12 |
| **Frontend** | Next.js 14 (Pages Router), React 18, Tailwind, i18n (47 langues) | ~44 000 | 147 |
| **App mobile** | React Native 0.76, XRPL, Biometrics, Keychain | ~2 000 | 12 |
| **Tests** | `node:test` natif | ~1 000 | 3 |
| **Total** | | **~57 700** | **~200** |

Le projet est un **DEX (Decentralized Exchange) sur XRPL** avec :
- 6 microservices PM2 (ticker, API, WebSocket, MarketData, Forex, MoonPay)
- Un frontend SSG Next.js multi-langue
- Une app mobile native pour le wallet sécurisé
- Une architecture "zero-knowledge" (aucun seed ne transite côté serveur)

---

## 2. Sécurité

### 2.1 Points forts

| Aspect | Implémentation |
|--------|---------------|
| **Secrets via env vars** | Tous les secrets chargés depuis `.env`, aucun hardcodé |
| **`.gitignore` complet** | `.env`, clés privées, seeds, wallets — tout est exclu |
| **Git history propre** | Aucun fichier `.env` jamais commité (seul `.env.example` présent) |
| **Session tokens hachés** | SHA-256 + `crypto.timingSafeEqual` |
| **Session TTL** | Expiration configurable via `WALLET_SESSION_TTL_MS` (défaut 1h) |
| **Rate limiting** | Tous les endpoints wallet ont des rate limiters |
| **Validation d'entrée** | Adresses XRPL validées, currencies normalisées, limites bornées |
| **CORS strict** | Whitelist par domaine, pas de `*` en production |
| **Webhook signature** | HMAC-SHA256 + timing-safe (MoonPay) |
| **Helmet** | En-têtes de sécurité HTTP activés sur moonpay-service |
| **Certificate pinning** | Natif Android (`network_security_config.xml`) et iOS (`NSPinnedDomains`) |
| **Zero-knowledge** | Aucun seed/clé privée ne transite côté serveur |
| **Signature XRPL vérifiée** | `verifySignature(tx_blob)` + vérification Account/address |
| **Webhook sanitisé** | `sanitizeWebhookPayload()` filtre les données sensibles |

### 2.2 Vulnérabilités identifiées

| Sévérité | Problème | Fichier |
|----------|----------|--------|
| **CRITIQUE** | `requireWalletOwner` ne vérifie pas la propriété cryptographique du wallet — seule la validation de format est faite | `services/routes/walletHelpers.js` L186 |
| **CRITIQUE** | Adresse IP du serveur de prod (149.28.238.173) exposée en dur dans le code commité | `ecosystem.config.js` L119, `moonpay-service/config/moonpay.config.js` L56 |
| **CRITIQUE** | Seed affiché en clair sur BackupScreen sans protection capture d'écran | `xcannes-wallet-native/src/screens/BackupScreen.js` L32 |
| **HAUTE** | Pas de `helmet` sur le serveur API principal | `services/apiServer.js` |
| **HAUTE** | Pas de rate limiting sur le wallet-relay (`/challenge`, `/connect`, `/submit`) | `services/walletRelay/walletRelayRouter.js` |
| **HAUTE** | CSP avec `unsafe-inline` + `unsafe-eval` en `script-src` | `Xcannes-/next.config.js` |
| **MOYENNE** | Token admin MoonPay comparé avec `===` (timing attack) | `moonpay-service/routes/webhook.routes.js` L27 |
| **MOYENNE** | `postMessage(msg, "*")` sans targetOrigin dans le PwaEmbeddedContext | Frontend context |
| **MOYENNE** | Pas de jailbreak/root detection dans l'app mobile | App mobile |
| **MOYENNE** | CSP en mode `report-only` — injections XSS non bloquées | Frontend |
| **MOYENNE** | Challenges du wallet-relay stockés en mémoire uniquement — pertes au restart | `services/walletRelay/walletRelayRouter.js` L27 |
| **BASSE** | Les challenges exportent le store pour les tests | `services/walletRelay/walletRelayRouter.js` L474 |
| **BASSE** | Duplication de secrets MoonPay entre backend et frontend `.env.local` | `Xcannes-/.env.local` |

---

## 3. Qualité de code — Backend

### 3.1 Résumé

| Catégorie | Critique | Majeur | Mineur |
|---|---|---|---|
| Gestion d'erreurs | 2 | 4 | 3 |
| Fuites mémoire | 3 | 3 | 2 |
| Duplication de code | 0 | 6 | 2 |
| Validation d'entrées | 2 | 3 | 1 |
| Async / Promesses | 1 | 4 | 2 |
| Connexions DB | 1 | 3 | 1 |
| Logging | 0 | 2 | 4 |
| Architecture | 0 | 3 | 2 |
| **Total** | **9** | **28** | **17** |

### 3.2 Gestion d'erreurs

**CRITIQUE :**

- **E1 — `requireWalletOwner` ne vérifie pas la propriété du wallet** (`services/routes/walletHelpers.js` L186-192) : la fonction ne fait qu'une validation de format d'adresse, mais son nom et usage impliquent une vérification d'authentification. Tout utilisateur connaissant une adresse XRPL peut appeler les endpoints protégés.

- **E2 — `walletRelayRouter.js` : soumission XRPL même si le décodage échoue** (`services/walletRelay/walletRelayRouter.js` L260-268) : le bloc `decode(tx_blob)` est dans un try-catch "non-blocking". Si le décodage échoue, la transaction est tout de même soumise au réseau XRPL, contournant la vérification `Account !== address`.

**MAJEUR :**

- **E3** — `marketDataAPI.js` : objets lancés au lieu d'instances `Error` (pas de stack trace)
- **E4** — `tickerReader.js` : `startService()` appelé au chargement sans `.catch()` global
- **E5** — `fawazForexFeed.js` : `process.exit(1)` brutal sans fermeture propre de MongoDB
- **E6** — `mongoClient.js` : échec silencieux après max retries — `ensureConnected()` retourne sans erreur

### 3.3 Fuites mémoire

**CRITIQUE :**

- **M1** — `websocketEnhanced.js` : `eodSummaryInterval` (setInterval 1s) jamais clearé au shutdown
- **M2** — `tickerReader.js` : `setInterval` sans référence ni shutdown handler — le service ne peut pas être arrêté proprement
- **M3** — `walletRelayRouter.js` : `setInterval` de cleanup sans `clearInterval`

**MAJEUR :**

- **M4** — `marketDataHelpers.js` : Set `_unknownPairsLogged` sans limite — DoS mémoire possible
- **M5** — `walletHelpers.js` : Maps de rate-limiting avec nettoyage lazy uniquement
- **M6** — `xrplClient.js` : `clientPool` peut garder des clients déconnectés

### 3.4 Duplication de code (6 doublons majeurs)

| Doublon | Fichiers |
|---------|---------|
| `sleep()` | `apiServer.js` + `xrplClient.js` |
| `xrplDateToJsDate()` / `xrplDateToIso()` | `xrplPayments.js` + `websocketEnhanced.js` |
| `decodeCurrencyCode()` / `normalizeXrplCurrency()` | `walletRoutes.js` + `xrplPayments.js` |
| `resolveIntEnv()` | `apiServer.js` + `walletHelpers.js` |
| `toMillis()` / `normalizeTimestampMs()` | `websocketEnhanced.js` + `marketHelpers.js` |
| CORS origin policy | `apiServer.js` + `websocketEnhanced.js` |

### 3.5 Validation d'entrées manquante

**CRITIQUE :**

- **V1** — `/wallet/onchain/replay` : paramètre `address` jamais validé (ni présence, ni format XRPL)
- **V2** — WebSocket : `rawPair` inséré dans le Set de subscriptions sans limite de longueur

**MAJEUR :**

- **V3** — Validation d'adresse incohérente entre `/balance` (`length < 25`) et les autres endpoints (`isValidXrplAddress()`)
- **V4** — `walletRelayRouter.js /challenge` : `txjson` non validé au-delà de `!txjson`
- **V5** — `marketDataAPI.js` : serveur HTTP brut sans routage par méthode

### 3.6 Problèmes Async / Promesses

**CRITIQUE :**

- **A1** — `cleanupClientSubscriptions` async appelée depuis `ws.on('close')` et `ws.on('error')` sans `.catch()`

**MAJEUR :**

- **A2** — `subscribeToXRPLStream()` jamais relancé en cas d'échec initial
- **A3** — `fawazForexFeed.js` : `async` dans `setInterval` — exécutions peuvent se chevaucher
- **A4** — `xrplClient.js` : race condition dans `connectXRPL` sans backoff

### 3.7 Gestion des connexions DB

**CRITIQUE :**

- **C1** — `mongoClient.js` : pas de reconnexion automatique — handlers `close`/`error` mettent `isConnected = false` mais ne relancent rien

**MAJEUR :**

- **C2** — `fawazForexFeed.js` : check conditionnel `if (mongoClient.db)` non atomique
- **C3** — `cacheClient.js` : reconnexion passive Redis, subscriber non géré
- **C4** — `cacheClient.js` : `getClient()` peut retourner un client fermé

### 3.8 Logging

- Mélange français/anglais dans les logs
- Pas de format structuré uniforme (pas de Winston/Pino côté backend principal)
- Pas de request ID / correlation ID
- `console.warn` vs `console.error` utilisés de manière incohérente
- Certains logs exposent l'objet error entier (données potentiellement sensibles)

### 3.9 Architecture

- **`walletHelpers.js` : 1 190 lignes** — cumule rate-limit, sessions, DB, XRPL, parsing, payloads
- **`websocketEnhanced.js` : 1 034 lignes** — mélange serveur WS, Redis, XRPL, cache, broadcast, monitoring
- **Effets de bord à l'import** : `tickerReader.js` lance `startService()` automatiquement, `websocketEnhanced.js` démarre le serveur WS à l'import — impossible de tester unitairement

---

## 4. MoonPay Service

### 4.1 Sécurité

| Sévérité | Constat |
|----------|---------|
| **CRITIQUE** | Comparaison du token admin `===` au lieu de `crypto.timingSafeEqual` (timing attack) |
| **HAUTE** | Stack trace exposée si `NODE_ENV !== 'production'` (condition inversée) |
| **HAUTE** | Options MongoDB dépréciées (`useNewUrlParser`, `useUnifiedTopology`) |
| **MOYENNE** | IP en dur dans la liste CORS |
| **MOYENNE** | Logging IP + User-Agent de chaque requête — conformité RGPD ? |
| **BASSE** | Signature webhook loguée en cas d'échec de vérification |

### 4.2 Webhook — Points forts

- Vérification HMAC-SHA256 correcte avec `timingSafeEqualHex`
- Raw body parsing via `bodyParser.raw()` pour l'intégrité de signature
- Crash au démarrage si `MOONPAY_WEBHOOK_SECRET` manque (fail-fast)

### 4.3 Validation des entrées

| Sévérité | Constat |
|----------|---------|
| **HAUTE** | `limit` dans `getTransactions` sans borne maximale — DoS MongoDB possible |
| **HAUTE** | Même problème sur `getWebhookLogs` |
| **MOYENNE** | Pas de validation de format pour `walletAddress` (adresse XRPL) |
| **MOYENNE** | `currencyCode`, `baseCurrencyCode` sans whitelist ni regex |

### 4.4 Modèles Mongoose

- Indexes composites appropriés — bon design
- **Manque** : pas de TTL index sur `WebhookLog` (accumulation infinie)
- **Manque** : pas de validation `match` regex sur `walletAddress`
- `rawData` type `Mixed` stocke le payload MoonPay complet (PII potentiel)

### 4.5 Robustesse

- **Graceful shutdown incomplet** : pas de timeout sur `server.close()`
- **Pas d'idempotence webhook** : un renvoi du même webhook crée un doublon (erreur 500 au lieu de 200 idempotent)
- **Pas de gestion de déconnexion MongoDB** en cours de vie

---

## 5. Frontend Next.js

### 5.1 Configuration

| Aspect | État |
|--------|------|
| Framework | Next.js 14.2 (Pages Router), 100% SSG |
| Locales | 47 langues, 1 290 clés i18n, support RTL complet |
| CSP | `report-only` avec `unsafe-inline` + `unsafe-eval` |
| Images | 100% `next/image`, avif/webp, compression activée |

### 5.2 Problèmes identifiés

| Sévérité | Problème |
|----------|---------|
| **CRITIQUE** | `index.jsx` fait **1 289 lignes** avec **22 `useState`** et **15 `useEffect`** — "God Component" |
| **HAUTE** | Quasi aucun lazy loading — `embla-carousel`, `html5-qrcode`, `qrcode.react` importés statiquement |
| **HAUTE** | `tickersVersion` counter dans WebSocket Context force un re-render de tous les consumers à chaque tick |
| **HAUTE** | 4 modals du hero avec code strictement identique dupliqué (~320 lignes) |
| **HAUTE** | Accessibilité ARIA très faible — pas de `skip-to-content`, pas de focus traps, labels quasi absents |
| **MOYENNE** | `NativeWalletContext` et `PwaEmbeddedContext` ont ~60% de code dupliqué |
| **MOYENNE** | Un seul namespace i18n `common` (1 290 clés) — monolithique |
| **MOYENNE** | `postMessage(msg, "*")` sans `targetOrigin` dans PwaEmbeddedContext |
| **MOYENNE** | `"use client"` dans Pages Router — aucun effet, code mort trompeur |
| **MOYENNE** | `remotePatterns` images autorise tous les hostnames HTTPS (`hostname: '**'`) |
| **BASSE** | `experimental: { externalDir: true }` dépréciée dans Next.js 14+ |
| **BASSE** | Viewport meta dans `_document.js` `<Head>` au lieu du framework |

---

## 6. App Mobile React Native

### 6.1 Points forts

- Biométrie `BIOMETRY_CURRENT_SET` + `WHEN_PASSCODE_SET_THIS_DEVICE_ONLY` + `SECURE_HARDWARE`
- Seed jamais envoyé au serveur — signing local uniquement
- Support de 4 formats d'import (seed, BIP39, RFC1751, Secret Numbers)
- Certificate pinning natif Android/iOS
- Auto-lock en background immédiat

### 6.2 Problèmes identifiés

| Sévérité | Problème |
|----------|---------|
| **HAUTE** | Seed affiché en clair avec `selectable` — pas de protection capture d'écran |
| **HAUTE** | Mnémoniques non masqués à l'import (sauf seed classique) |
| **MOYENNE** | `clearWalletFromMemory()` ne zero-fill pas les strings (limitation JS, à documenter) |
| **MOYENNE** | `console.error` supprimé en production — crashs silencieux |
| **BASSE** | Pas de jailbreak/root detection |
| **BASSE** | `react-native-permissions` dans les dépendances mais jamais utilisé |

---

## 7. Tests

| Fichier | Tests | Couverture |
|---------|-------|-----------|
| `walletOnchainReplay.test.js` | ~22 | Bonne (state machine, edge cases) |
| `xcannesMemoSchemas.test.js` | 14 | Correcte (5 types, 2 modes) |
| `walletStatement.test.js` | 1 | **Quasi inexistante** |

### Manques critiques

- **Aucun test d'erreur** (JSON invalide, montants négatifs, doublons)
- **Aucun test d'intégration** (API endpoints, WebSocket, base de données)
- **Aucun test frontend** (composants React, hooks, contextes)
- **Aucun test mobile** (Jest configuré mais 0 fichier test)
- **Aucun pipeline CI/CD** détecté

---

## 8. Dépendances

| Module | Dépendances | Notes |
|--------|-------------|-------|
| Backend root | 8 deps, Express **5.1** | OK |
| MoonPay | 9 deps, Express **4.18** | **Incohérence** de version vs root |
| Frontend | 14 deps, Next 14.2, React 18.3 | OK |
| Mobile | 13 deps, RN 0.76.6 | OK |

**Points d'attention :**
- `body-parser` en `overrides` côté root (compat Express 5)
- Options MongoDB dépréciées dans MoonPay config
- `react-native-permissions` importé mais jamais utilisé dans l'app mobile

---

## 9. Plan d'action technique

### P0 — Critique (à corriger immédiatement)

1. **Implémenter une vraie vérification de propriété wallet** dans `requireWalletOwner` (signature challenge)
2. **Ajouter rate limiting sur le wallet-relay** (`/challenge`, `/connect`, `/submit`)
3. **Remplacer les IP hardcodées** par des variables d'environnement
4. **Protéger BackupScreen** contre les captures d'écran (`FLAG_SECURE` Android / iOS)
5. **Ajouter `helmet`** au serveur API principal

### P1 — Haute priorité (sprint suivant)

6. Refactorer `index.jsx` en sous-composants (< 300 lignes/fichier)
7. Ajouter du lazy loading (`next/dynamic`) pour modals, carrousels, librairies lourdes
8. Nettoyer les `setInterval` au shutdown (tickerReader, websocketEnhanced, walletRelay)
9. Ajouter une reconnexion automatique MongoDB avec backoff
10. Écrire les tests manquants pour `walletStatement`
11. Corriger le token admin MoonPay avec `timingSafeEqual`
12. Ajouter idempotence webhook (doublon `moonpayTransactionId` → 200 au lieu de 500)

### P2 — Moyenne priorité (trimestre)

13. Extraire les fonctions dupliquées dans `utils/` (`sleep`, `resolveIntEnv`, `xrplDate`, etc.)
14. Refactorer `walletHelpers.js` (1 190 lignes) en 4-5 modules
15. Optimiser les re-renders WebSocket (sélecteurs granulaires, `useSyncExternalStore`)
16. Découper le namespace i18n `common` par page
17. Sécuriser `postMessage` avec `targetOrigin` explicite
18. Adopter un logger structuré (Pino) pour uniformiser les logs
19. Préparer la CSP en mode enforce (retirer `unsafe-eval`)
20. Ajouter un pipeline CI/CD (lint + tests + build)

### P3 — Amélioration continue

21. Améliorer l'accessibilité ARIA (labels, focus traps, skip nav)
22. Ajouter des tests Jest pour l'app mobile (`walletService`, `keychainService`)
23. Créer un design system mobile (Button, Chip, ScreenContainer réutilisables)
24. Ajouter jailbreak/root detection dans l'app mobile
25. Intégrer Sentry/Crashlytics pour le crash reporting mobile
26. Documenter le plan de rotation des certificats (pin iOS expire sans fallback)

---

# Partie 2 — Audit Parcours Client

## Vue d'ensemble des parcours

```
                        xcannes.com
                            │
              ┌─────────────┼─────────────┐
              │             │             │
         Landing (/)    Contact    Disclaimer
              │
         [Se connecter]
              │
     ┌────────┴────────┐
     │ QR Relay (web)  │  ou  │ PWA embedded │
     └────────┬────────┘      └──────┬───────┘
              │                      │
         Wallet Dashboard (/wallet)
              │
    ┌─────┬───┴───┬──────┐
    │     │       │      │
  Send  Receive Convert  Cash (MoonPay)
    │     │       │      │
  QR sign QR gen  QR sign  iframe widget
    │     │       │      │
  ✓ toast QR copy ✓ text ✓ auto-close
```

---

## 10. Parcours « Découverte » (visiteur non connecté)

### Le flux

| Étape | Ce que voit l'utilisateur | Durée |
|-------|--------------------------|-------|
| 1 | Animation plein écran "XCANNES" lettre par lettre | ~2,3s |
| 2 | Hero : *"Votre argent, stable dans 160+ devises"* + badges App Store/Play | immédiat |
| 3 | 5 cartes pilier (carrousel mobile / grille desktop) avec flip 3D | scroll |
| 4 | Section démo wallet interactive | scroll |
| 5 | Slogan *"Votre argent. Partout. Intact."* | scroll |
| 6 | Footer : Contact / Disclaimer / XRPL status | scroll |
| 7 | Widget Support Assistant (bulle flottante) | prompt 20s |

### Plan du site

| Route | Rôle | Header | Footer |
|---|---|---|---|
| `/` | Landing page / vitrine produit | Oui | Oui |
| `/wallet` | Dashboard wallet (XRPL) | Non (bouton retour) | Non |
| `/contact` | Formulaire de contact (reCAPTCHA + Nodemailer) | Non (lien retour) | Non |
| `/disclaimer` | CGU, LLC info, risk disclaimers | Non | Non |
| `/success` | Page post-transaction MoonPay | Oui | Oui |

### Routes API (5)

| Route | Méthode | Rôle |
|---|---|---|
| `/api/contact` | POST | Envoi email via Nodemailer/OVH |
| `/api/moonpay/generate-buy-url` | POST | Proxy vers moonpay-service |
| `/api/moonpay/generate-sell-url` | POST | Proxy vers moonpay-service |
| `/api/moonpay/fiat-currencies` | GET | Proxy liste devises fiat |
| `/api/moonpay/webhook` | POST | Relay webhook MoonPay (raw body) |

### Problèmes identifiés

| # | Sévérité | Problème |
|---|----------|---------|
| **D1** | CRITIQUE | **Pas de bandeau de consentement cookies** — le site pose un cookie persistant `NEXT_LOCALE` (1 an) sans consentement. Non-conforme RGPD. |
| **D2** | CRITIQUE | **Pas de page 404/500 personnalisée** — l'utilisateur qui tape une URL invalide voit la page d'erreur brute Next.js sans branding ni navigation. |
| **D3** | HAUTE | **Badges App Store / Google Play = `href="#"`** — liens morts, impression de produit non fini. |
| **D4** | HAUTE | **Le lien "Mes comptes"** n'apparaît dans le Header que si l'utilisateur est **déjà connecté ET sur la page d'accueil** — un visiteur non connecté ne découvre jamais le wallet. |
| **D5** | MOYENNE | **Contact et Disclaimer sans Header/Footer** — la navigation est incohérente, l'utilisateur perd ses repères. |
| **D6** | MOYENNE | **3 adresses email différentes** : `xcannesdao@gmail.com` (success), `support@xcannes.com` (disclaimer), `contact@xcannes.com` (API Nodemailer). |
| **D7** | MOYENNE | **Sitemap statique** figée à nov 2025, manque `/wallet`, pas de multi-locale. |
| **D8** | MOYENNE | **Disclaimer n'utilise pas SEOHead** — pas d'OG tags, pas de Twitter Card, pas de JSON-LD. |
| **D9** | MOYENNE | **Schema.org `areaServed: "Cannes, France"`** alors que la LLC est à Delaware, USA. |
| **D10** | BASSE | Pas d'indicateur de chargement (progress bar / spinner) entre les pages. |
| **D11** | BASSE | Widget Support Assistant uniquement sur la home. |

---

## 11. Parcours « Connexion Wallet » (web)

### Le flux — Desktop (QR relay)

```
/wallet → WalletConnectScreen → auto POST /challenge → QR affiché
          ↓ (scan avec app mobile)
Mobile scanne → GET /challenge/:id → POST /relay/connect
          ↓ (polling 2s, max 5 min)
Desktop reçoit status "signed" → updateWallet → WalletDashboard
```

### Le flux — Mobile web (redirect)

```
/wallet → redirect vers /wallet-app/?connect={challengeId}
          ↓ (biometric dans PWA)
Retour → polling → sessionStorage → reload page → Dashboard
```

### Diagramme complet

```
DESKTOP                          BACKEND                         MOBILE WALLET
───────                          ───────                         ─────────────
Page /wallet
  └→ WalletConnectScreen
       └→ auto connect()
             │
             ├→ POST /wallet-relay/challenge ────────→ Crée challenge (Map, 5min TTL)
             │                                          ← { challengeId, qrData }
             │
             ├→ Affiche QR (qrData)
             │
             │                                         Scan QR ←── Utilisateur
             │                                         │
             │                                         ├→ GET /relay/challenge/:id
             │                                         │    ← payload
             │                                         │
             │                                         ├→ POST /relay/connect
             │                                         │    { address, publicKey }
             │                                         │    ← { success: true }
             │
             ├→ Poll GET /relay/status/:id ───────→ status: "signed"
             │    (toutes les 2s, max 150)            result: { address }
             │
             ├→ updateWallet(address)
             │    → sessionStorage
             │    → fetchBalance()
             │    → warmFullReplay()
             │
             └→ isConnected = true
                  └→ wallet.jsx affiche WalletDashboard
```

### Gestion de session

| Aspect | Implémentation | Stockage |
|---|---|---|
| **Session client** | Adresse wallet dans `sessionStorage` | Navigateur (session tab) |
| **Session serveur** | `sessionToken` (SHA-256 hash en DB Mongo) | DB `wallet_addresses` |
| **TTL serveur** | `WALLET_SESSION_TTL_MS` = 1 heure | walletHelpers.js |
| **Multi-wallet** | Liste `addresses` dans sessionStorage | Navigateur |
| **Provider** | `localStorage("xcannes_wallet_provider")` | Persistant |

### Problèmes identifiés

| # | Sévérité | Problème |
|---|----------|---------|
| **C1** | CRITIQUE | **Page blanche** quand `isSessionReady = false` (mode non-embedded) — aucun spinner, juste `return null`. |
| **C2** | CRITIQUE | **`alert()` natif** pour toutes les erreurs de connexion — non localisable, UX cassée. |
| **C3** | HAUTE | **Disconnect ne révoque pas la session serveur** — l'entrée MongoDB reste `isActive: true` jusqu'au cleanup (48h). |
| **C4** | HAUTE | **Session token inutilisé** — aucune route wallet (`/balance`, `/statement`, etc.) ne vérifie le `sessionToken`. Toute personne avec une adresse XRPL peut interroger le solde. |
| **C5** | HAUTE | **Pas de "Remember me"** — `sessionStorage` = perdu dès fermeture d'onglet. L'utilisateur doit rescanner le QR à chaque visite. |
| **C6** | MOYENNE | **Polling continue sur challenge 404** — si le challenge est nettoyé côté serveur, le polling continue silencieusement pendant 5 min. |
| **C7** | MOYENNE | **Challenges en mémoire** — un restart PM2 perd tous les challenges en cours. |
| **C8** | BASSE | Mobile web : `window.location.reload()` après connexion au lieu d'un setState smooth. |

---

## 12. Parcours « Conversion / Swap »

### Le flux (ex: USD → EUR)

```
Dashboard → Clic "Convert" → Modal Swap
  → Sélection base (USD) + quote (EUR) + montant (100)
  → Preview en temps réel : "≈ 92.50 EUR, frais 1%"
  → Swipe "Convert"
  → Construction tx RLUSD (paiement du spread 1% au wallet XCANNES)
  → Signature via QR relay → mobile → biometric → sign → submit XRPL
  → "Conversion envoyée" (texte dans modal)
  → Refresh balance (setTimeout 2s)
```

### Calcul de conversion

```
grossRlusd = amountBase × rlusdPerBase
spreadFee  = grossRlusd × 1% (FIXED_FX_FEE_FRACTION = 0.01)
netRlusd   = grossRlusd - spreadFee
amountQuote = netRlusd / rlusdPerQuote
```

### Diagramme complet

```
┌──────────────────────────────────────────────────────────────────┐
│  USER                       FRONTEND                    BACKEND  │
├──────────────────────────────────────────────────────────────────┤
│  Clic "Convert"  ──────►  SwapModal opens                       │
│  Select USD / EUR ─────►  setConvertBaseCurrency/Quote          │
│  Enter amount=100 ─────►  setConvertAmount("100")               │
│                                                                  │
│                       useEffect recalculates:                    │
│                       grossRlusd = 100 × 1 (USD=1:1)            │
│                       spread = 100 × 1% = 1 RLUSD               │
│                       netRlusd = 99                              │
│                       quoteUnits = 99 / rlusdPerEUR              │
│                       ◄──── Display: "≈ 92.50 EUR" + "Fee: $1"  │
│                                                                  │
│  Swipe "Convert"  ─────►  handleDemoConvert()                   │
│                           ├─ Check allocation USD ≥ 100 RLUSD   │
│                           ├─ Build lineStates (débit/crédit)     │
│                           ├─ buildConversionMemo(...)            │
│                           ├─ buildRlusdPaymentTxjson(1 RLUSD)   │
│                           └─ signTransaction(txjson) ──────►     │
│                              QR Modal → mobile → biometric       │
│                              ────────────► XRPL ledger           │
│                                                                  │
│                       ◄── result.signed = true                   │
│                           "Conversion sent" + refresh (2s)       │
└──────────────────────────────────────────────────────────────────┘
```

### Problèmes identifiés

| # | Sévérité | Problème |
|---|----------|---------|
| **S1** | CRITIQUE | **Tous les `alert()` natifs** — erreurs de solde, taux indisponible, montant invalide, signature annulée : tout passe par `alert()` au lieu de `toast`. |
| **S2** | HAUTE | **Pas de tx hash affiché** — après conversion, l'utilisateur ne peut pas vérifier la transaction sur un explorer XRPL. |
| **S3** | HAUTE | **Taux FX = cours de clôture (EOD)** et non taux live. Pas de timestamp affiché. |
| **S4** | HAUTE | **XRP ↔ fiat bloqué** avec message "temporarily unavailable" sans timeline ni alternative. |
| **S5** | MOYENNE | **Pas de confirmation intermédiaire** — le swipe déclenche directement `signTransaction`. |
| **S6** | MOYENNE | **Erreurs 409 riches du backend ignorées** — `rlusdOnChain`, `unallocatedRlusd`, `excessRequestedRlusd` non exploitées côté UI. |
| **S7** | MOYENNE | **Refresh balance par timeout fixe 2-3s** — peut être insuffisant si le ledger est lent. |
| **S8** | MOYENNE | **Pas de bouton "Retry"** dans `WalletRelayQRModal` quand le QR expire. |
| **S9** | MOYENNE | **Incohérence** toast vs alert entre Send (toast) et Convert (alert). |
| **S10** | BASSE | Pas de bouton "MAX" sur le champ montant. |
| **S11** | BASSE | Scanner QR ouvert par défaut en mode Send (friction pour envoi manuel). |
| **S12** | BASSE | Datalist HTML natif pour adresses sauvées — UX pauvre sur mobile. |

---

## 13. Parcours « Achat fiat → crypto » (MoonPay)

### Le flux

```
Dashboard → Clic "Cash" → Onglet "Buy"
  → Formulaire : RLUSD + devise fiat + montant
  → Signature Xaman (walletAuth) → POST /generate-buy-url
  → Widget MoonPay en iframe (KYC + paiement)
  → postMessage: transaction_completed → écran succès 3s → ferme
  → Webhook async → MongoDB (suivi invisible pour l'utilisateur)
```

### Architecture

```
┌─────────────────────┐    ┌───────────────────────┐    ┌─────────────────┐    ┌──────────┐
│  Frontend Next.js   │───▶│  Next.js API Routes   │───▶│  moonpay-service │───▶│ MoonPay  │
│  (Modals + iframes) │    │  (Proxy passthrough)  │    │  (port 3010)    │    │  API     │
└─────────────────────┘    └───────────────────────┘    └─────────────────┘    └──────────┘
```

### Problèmes identifiés

| # | Sévérité | Problème |
|---|----------|---------|
| **M1** | CRITIQUE | **Aucun historique MoonPay visible** — les endpoints API `/transactions` existent mais **aucun composant frontend ne les consomme**. L'utilisateur ne peut pas voir ses achats passés. |
| **M2** | HAUTE | **Pas de notification temps réel** — le `TODO` dans le webhookController confirme l'absence. L'utilisateur ne sait pas quand son achat est complété. |
| **M3** | HAUTE | **Deep-link retour non traité** — `?buy=success` / `?sell=success` dans l'URL de retour ne déclenchent rien sur `/wallet`. |
| **M4** | HAUTE | **Page `/success` orpheline** — elle existe mais la `redirectURL` pointe vers `/wallet?buy=success`. |
| **M5** | MOYENNE | Crypto buy hardcodée à RLUSD — XRP non proposé alors que MoonPay le supporte. |
| **M6** | MOYENNE | **SellUrl construite par `.replace('buy','sell')`** — fragile, devrait être une URL dédiée. |
| **M7** | BASSE | Pas de timeout sur l'iframe MoonPay — peut rester bloquée indéfiniment. |
| **M8** | BASSE | `walletAddressTag` non envoyé pour le sell flow. |

---

## 14. Parcours « App Mobile Wallet »

### Machine d'état — Écrans

```
                    ┌──────────────┐
                    │   Welcome    │  initialRouteName
                    └─────┬──┬─────┘
              ┌───────────┘  └───────────┐
              ▼                          ▼
    ┌─────────────────┐        ┌─────────────────┐
    │  CreateWallet   │        │     Import       │
    │ (auto-execute)  │        │ (4 formats)      │
    └────────┬────────┘        └────────┬─────────┘
    ┌────────▼────────┐                 │
    │     Backup      │                 │
    │ (confirm 4 char)│                 │
    └────────┬────────┘                 │
             ▼                          ▼
    ┌─────────────────────────────────────────┐
    │              Unlock                     │
    │  (biometric + multi-wallet selector)    │
    └────────────────┬────────────────────────┘
                     ▼
    ┌─────────────────────────────────────────┐
    │             Scanner                      │
    │  (camera QR + connect/sign flows)        │
    │  auto-lock: background ou 5 min idle     │
    └────────────────┬────────────────────────┘
                     ▼
    ┌─────────────────────────────────────────┐
    │            Settings                      │
    │  relay URL, wallet list, delete wallet   │
    └─────────────────────────────────────────┘
```

### 4 formats d'import supportés

| Format | Clé | Validation |
|--------|-----|------------|
| Seed classique | `seed` | `isValidSecret()` |
| BIP39 mnemonic | `bip39` | 12 ou 24 mots |
| RFC1751 (Xcannes) | `rfc1751` | 12 mots exactement |
| Secret Numbers (Xaman) | `secret` | 8 groupes de chiffres |

### Flow Connect (web ↔ mobile)

```
Dashboard web                    Mobile app                      Relay server
     │  POST /wallet-relay/challenge                                  │
     │  Affiche QR                   │                               │
     │         ┌──── SCAN QR ────────│                               │
     │         │                     │  GET /challenge/:id           │
     │         │  getSeedFromKeychain│  (trigger Face ID)            │
     │         │  signChallenge()    │                               │
     │         │                     │  POST /wallet-relay/connect   │
     │◄────────────────────────────────────────────────"connected"──│
```

### Flow Sign (transaction depuis le dashboard)

```
Dashboard web                    Mobile app                      Relay server
     │  POST /wallet-relay/challenge                                  │
     │  { type: "sign", txjson }                                     │
     │  Affiche QR                   │                               │
     │         ┌──── SCAN QR ────────│                               │
     │         │  promptBiometric()  │  ←── Face ID #1               │
     │         │  getSeedFromKeychain│  ←── Face ID #2 (keychain)    │
     │         │  signTransaction()  │  validate + sign + verify     │
     │         │                     │  POST /wallet-relay/submit    │
     │         │                     │     → XRPL ledger             │
     │◄────────────────────────────────────────────────"signed"────│
```

### Problèmes identifiés — Bugs

| # | Sévérité | Description |
|---|----------|-------------|
| **A1** | CRITIQUE | **WelcomeScreen ne redirige pas vers Unlock** si un wallet existe. L'utilisateur revenant arrive sur l'écran de premier lancement. |
| **A2** | CRITIQUE | **Auto-lock timer ne se reset jamais** — `resetInactivityTimer` n'est connecté à aucun événement d'interaction. L'app lock après 5 min même si l'utilisateur est actif. |
| **A3** | HAUTE | **Double prompt biométrique au sign** — `promptBiometric()` puis `getSeedFromKeychain()` déclenchent chacun un Face ID consecutivement. |
| **A4** | HAUTE | **Pas de fallback PIN/password** — `allowDeviceCredentials: false`. Si biométrie indisponible, l'app est inutilisable. |
| **A5** | HAUTE | **Mnemonic RFC1751 généré mais jamais affiché** — code mort. Le backup ne montre que le seed brut `sXXX`. |
| **A6** | HAUTE | **Changement de biométrie = wallets perdus** — `BIOMETRY_CURRENT_SET` invalide les clés si l'utilisateur modifie Face ID/Touch ID. Aucun avertissement. |

### Problèmes identifiés — UX

| # | Sévérité | Description |
|---|----------|-------------|
| **A7** | MOYENNE | Backup trop faible — 4 derniers caractères visibles à l'écran, pas de vraie preuve de backup. |
| **A8** | MOYENNE | Auto-unlock trop rapide (500ms) — pas le temps de sélectionner un autre wallet. |
| **A9** | MOYENNE | Signature de challenge non vérifiée côté serveur dans `/connect`. |
| **A10** | BASSE | Pas de moyen de ré-afficher/ré-exporter le seed après la création. |
| **A11** | BASSE | `console.error` supprimé en production — impossible de debugger les crashs. |
| **A12** | BASSE | Dossier `components/` vide — aucun composant réutilisable, styles dupliqués. |
| **A13** | BASSE | Permission caméra refusée → Alert une seule fois, pas de bouton vers Settings système. |

---

## 15. Parcours « Historique / Relevé »

### Le flux

```
Dashboard → Clic sur un token → CurrencyStatement (relevé par devise)
Dashboard → "Consulter relevé global" → GlobalStatement
```

### Problèmes

| # | Sévérité | Problème |
|---|----------|---------|
| **H1** | MOYENNE | Pas de recherche ni filtrage par date dans les relevés. |
| **H2** | MOYENNE | Conversions non distinguées visuellement des paiements normaux. |
| **H3** | BASSE | Pas d'export CSV/PDF. |

---

## 16. Score UX et priorités

### Score par parcours

| Parcours | Score | Forces | Faiblesses |
|----------|-------|--------|------------|
| **Découverte (landing)** | 7/10 | Animation soignée, démo innovante, 47 langues + RTL | Liens morts, pas de RGPD, pas de 404 |
| **Connexion wallet** | 5/10 | QR relay élégant, multi-wallet, PWA embedded | Page blanche, `alert()`, pas de remember me |
| **Conversion/Swap** | 5/10 | Preview temps réel, spread transparent, swipe confirm | `alert()` partout, pas de tx hash, taux EOD |
| **Achat MoonPay** | 4/10 | iframe intégrée, signature wallet, webhook processing | Pas d'historique visible, pas de notif, deep-link mort |
| **App mobile** | 4/10 | Sécurité biométrique, zero-knowledge, multi-format | Bug routing, timer cassé, double Face ID |
| **Historique** | 6/10 | Replay on-chain complet, mémos structurés | Pas de filtrage, pas d'export |
| **Score global** | **5/10** | | |

### Top 10 des actions prioritaires (parcours client)

| # | Priorité | Action | Impact |
|---|----------|--------|--------|
| 1 | **P0** | Corriger le routing WelcomeScreen → Unlock si wallet existe | App mobile inutilisable au retour |
| 2 | **P0** | Corriger le timer auto-lock (connecter aux events touch) | L'app lock après 5 min même si active |
| 3 | **P0** | Remplacer **tous** les `alert()` par des toasts dans le web | UX brisée sur 3 parcours |
| 4 | **P0** | Ajouter un bandeau de consentement cookies (RGPD) | Conformité légale |
| 5 | **P1** | Créer les pages 404/500 personnalisées | Expérience cassée sur URL invalide |
| 6 | **P1** | Afficher le tx hash + lien explorer après conversion/send | Confiance utilisateur |
| 7 | **P1** | Implémenter l'historique MoonPay dans le dashboard | Backend prêt, frontend manquant |
| 8 | **P1** | Traiter le deep-link `?buy=success` / `?sell=success` sur /wallet | Feedback post-achat manquant |
| 9 | **P1** | Supprimer le double prompt biométrique au sign (mobile) | Friction inutile |
| 10 | **P2** | Ajouter un mécanisme "Remember wallet" (localStorage opt-in) | Rétention utilisateur |

---

*Audit réalisé le 2 mars 2026 — Score technique : 6.5/10 · Score UX : 5/10*
