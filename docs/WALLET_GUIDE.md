# XCANNES Wallet — Guide complet du projet

> Document généré le 6 mars 2026 — Analyse exhaustive de 112 fichiers, ~28 500 lignes de code.

---

## Table des matières

1. [Compréhension globale](#1-compréhension-globale)
2. [Explication du code](#2-explication-du-code)
3. [Architecture du projet](#3-architecture-du-projet)
4. [Ce que le wallet est censé faire](#4-ce-que-le-wallet-est-censé-faire)
5. [Problèmes et incohérences](#5-problèmes-et-incohérences)
6. [Plan pour finaliser le wallet](#6-plan-pour-finaliser-le-wallet)
7. [Nettoyage du code](#7-nettoyage-du-code)
8. [Guide utilisateur simple](#8-guide-utilisateur-simple)

---

## 1. Compréhension globale

### Objectif

XCANNES est un **wallet XRPL non-custodial** intégré à un DEX (Decentralized Exchange). Il permet de gérer des actifs sur le ledger XRP — principalement du **XRP natif** et du **RLUSD** (stablecoin Ripple) — tout en offrant un système de **lignes de devises** (currency lines) qui permet de voir et manipuler ses RLUSD comme des devises fiat (EUR, GBP, JPY, etc.) grâce à un mécanisme d'allocation interne.

### Fonctionnalités principales

1. **Connexion wallet via QR relay** — Le desktop affiche un QR code, le mobile (PWA ou app native) le scanne, signe localement. Aucune clé privée ne transite par le serveur.
2. **Mode PWA embarqué** — Le wallet est aussi une PWA qui tourne dans un iframe. La communication se fait par `postMessage` au lieu du relay QR.
3. **Balance & tokens** — Affichage XRP + RLUSD + lignes de devises allouées.
4. **Envoi / Réception** — Paiements XRPL avec support QR, payment requests (payreqs), et adresses sauvegardées.
5. **Swap / Conversion** — Conversions FX simulées entre devises (via un spread fixe de 1%).
6. **Lignes de devises** — Allocation de RLUSD en devises fiat virtuelles (EUR, GBP...) avec taux Fawaz Forex.
7. **Activation wallet** — Réserve de 1 XRP pour activer un nouveau wallet XRPL + trustline RLUSD (option bundle 1.40 XRP).
8. **Relevés (Statements)** — Historique mensuel par devise, avec export print.
9. **MoonPay Buy/Sell** — Achat/vente de crypto via le widget MoonPay.
10. **Auto-lock sécuritaire** — Déconnexion auto quand l'onglet est caché ou après 5 min d'inactivité.

### Comment les parties interagissent

```
┌─────────────────────────────────────────────────────────────┐
│                    _app.jsx (Next.js)                       │
│  ┌─────────────┐ ┌──────────────┐                           │
│  │NativeWallet │ │PwaEmbedded   │  + wsClient.connect()     │
│  │Provider     │ │Provider      │    (useEffect au boot)    │
│  └──────┬──────┘ └──────┬───────┘                           │
│         └───────┬───────┘                                   │
│         ┌───────┴───────┐                                   │
│         │WalletProvider │  ← interface unifiée useWallet()  │
│         │Switch         │                                   │
│         └───────┬───────┘                                   │
│                 ▼                                           │
│       wallet.jsx (page)                                     │
│         ├── WalletConnectScreen  (si pas connecté)          │
│         └── WalletDashboard      (si connecté)              │
│               ├── Header / Footer / ActionRow               │
│               ├── TokenList + TokenRow                      │
│               ├── DesktopModals / MobileModals              │
│               │     ├── SendModal                           │
│               │     ├── ReceiveModal                        │
│               │     ├── SwapModal                           │
│               │     ├── CashModal (MoonPay)                 │
│               │     ├── AdjustModal                         │
│               │     ├── StatementModals                     │
│               │     └── ... (13 modals au total)            │
│               └── 25 hooks spécialisés                      │
└─────────────────────────────────────────────────────────────┘
          │                          │
          ▼                          ▼
┌──────────────────┐     ┌─────────────────────┐
│ Backend API :3001│     │ WebSocket :3002     │
│  /wallet/*       │     │ Temps réel          │
│  /wallet-relay/* │     │ (prix, transactions)│
│  /api/v1/fx/*    │     └─────────────────────┘
│  /health         │
│  /pairs          │     ┌─────────────────────┐
└──────────────────┘     │ Market Data :3003   │
          │              │ Orderbooks, trades  │
          ▼              └─────────────────────┘
┌──────────────────┐     ┌─────────────────────┐
│ XRPL Mainnet     │     │ Fawaz Forex Feed    │
│ (xrpl npm)       │     │ Taux de change EOD  │
└──────────────────┘     └─────────────────────┘
          │              ┌─────────────────────┐
          ▼              │ MoonPay Service:3010│
┌──────────────────┐     │ Buy/Sell crypto     │
│ MongoDB          │     └─────────────────────┘
│ Redis            │
└──────────────────┘
```

### Flux général (ouverture → utilisation)

1. L'utilisateur ouvre `xcannes.com/wallet`
2. `wallet.jsx` vérifie `isSessionReady` → affiche un loader si besoin
3. Si pas connecté → affiche `WalletConnectScreen` avec QR code
4. L'utilisateur scanne le QR avec l'app mobile → le relay `/wallet-relay/challenge` est créé
5. Le mobile signe localement → soumet le blob signé via `/wallet-relay/submit-blob`
6. Le desktop reçoit la confirmation par polling → `isConnected = true`
7. `WalletDashboard` se monte → charge balance, currency lines, tokens
8. L'utilisateur interagit via les boutons Send/Receive/Swap/Cash
9. À chaque transaction, un challenge relay est créé → QR → signature mobile → soumission
10. Si l'onglet est caché ou 5 min d'inactivité → `disconnect()` automatique

---

## 2. Explication du code

### 2.1 Page d'entrée

| Fichier | Lignes | Rôle | Nécessaire ? | Qualité |
|---|---|---|---|---|
| `Xcannes-/src/pages/wallet.jsx` | 170 | Point d'entrée Next.js. Gère le mode embedded, l'auto-lock (visibilité + inactivité), et le routing connecté/déconnecté. | ✅ Essentiel | Bien écrit. Propre. |

### 2.2 Contextes

| Fichier | Lignes | Rôle | Nécessaire ? | Qualité |
|---|---|---|---|---|
| `Xcannes-/src/context/WalletContext.js` | 118 | Interface unifiée `useWallet()`. Switch automatique entre native et pwa. Mémoïze les valeurs pour éviter les re-renders. Nettoyé le 6 mars 2026 (M6). | ✅ Essentiel | ✅ Propre |
| `Xcannes-/src/context/NativeWalletContext.js` | 544 | Provider pour le mode relay (desktop QR → mobile signe). Gère connect, disconnect, signTransaction via HTTP polling sur `/wallet-relay/*`. Balance via `/wallet/balance`. Multi-wallet via sessionStorage. | ✅ Essentiel | Bien écrit. Propre. |
| `Xcannes-/src/context/PwaEmbeddedContext.js` | 469 | Provider pour le mode PWA iframe. Communication par `postMessage` avec le parent. Même interface que NativeWallet. | ✅ Essentiel | Propre. |

### 2.3 Composants principaux

| Fichier | Lignes | Rôle | Nécessaire ? | Qualité |
|---|---|---|---|---|
| `WalletDashboard.jsx` | 684 | Hub central. Orchestre les 25 hooks, distribue les props à Header/Footer/TokenList/Modals. Accepte les props: `showDesktopStatement`, `qrSizingVariant`, `showMobileHomeLink`, `allowBackgroundScrollOnMobile` (contrôle le body scroll lock sur mobile). | ✅ Essentiel | Propre |
| `WalletConnectScreen.jsx` | 349 | Écran pré-connexion avec bouton QR "Connecter mon wallet". | ✅ Essentiel | Propre |
| `WalletConnectButton.jsx` | 142 | Bouton de connexion réutilisable sur d'autres pages. | ✅ Essentiel | Propre |
| `WalletRelayQRModal.jsx` | 198 | Modal QR global monté dans `_app.jsx`. Se déclenche quand `qrModalData` est non-null. | ✅ Essentiel | Propre |
| `walletDashboardConfig.js` | 155 | Constantes (tokens acceptés, ordre devises), helpers de formatage (symboles, drapeaux). | ✅ Essentiel | Propre |

### 2.4 Sous-composants UI

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `QRScanner.jsx` | 638 | Scanner QR via caméra (html5-qrcode). Supporte scan fichier image. | Propre |
| `WalletSetupDropdown.jsx` | 367 | Menu setup (trustlines, activation). | Propre |
| `WalletDashboardHeader.jsx` | 296 | Header avec solde XRP/RLUSD, indicateur connexion XRPL, label wallet. | Propre |
| `WalletDashboardTokenRow.jsx` | 234 | Ligne de token (icône, solde, action). | Propre |
| `WalletSettingsDropdown.jsx` | 197 | Menu settings. | Propre |
| `WalletDashboardFooter.jsx` | 31 | Footer branding XCANNES. | Propre |
| `WalletToastOverlay.jsx` | 168 | Système de toasts + confirmations. | Propre |
| `WalletDashboardActionRow.jsx` | 119 | Barre d'actions (Send/Receive/Swap/Cash). | Propre |
| `WalletPendingPayreqs.jsx` | 107 | Badge + liste des payment requests en attente. | Propre |
| `WalletDashboardSaveAddressPrompt.jsx` | 90 | Prompt pour sauvegarder une adresse après envoi. | Propre |
| `WalletDashboardTokenList.jsx` | 60 | Liste scrollable de tokens. | Propre |

### 2.5 Modals (13 fichiers, ~6 600 lignes)

| Modal | Lignes | Rôle | Dead code notable |
|---|---|---|---|
| **SendModal** | 883 | Envoi de paiement XRPL. Modes Direct/PayReq, support FX conditionnel. Gère les payment requests. | Propre |
| **ReceiveModal** | 822 | QR code pour recevoir. Onglets Address/PaymentRequest. | Propre |
| **MoonPaySellModal** | 806 | Vente crypto via widget MoonPay iframe. | Propre |
| **MoonPayBuyModal** | 734 | Achat crypto via widget MoonPay iframe. | Propre |
| **SwapModal** | 680 | Conversion FX (EUR→GBP, etc.) avec preview du spread 1%. | Propre |
| **StatementModals** | 521 | Relevé mensuel par devise + relevé global. Fetch paginé. | Propre |
| **AdjustModal** | 514 | Réallocation RLUSD entre lignes de devises. |  Propre  |
| **PayreqModal** | 414 | Gestion des payment requests reçues. | Propre |
| **ActivationModal** | 305 | Activation de wallet (envoi 1 XRP + trustline RLUSD, option bundle 1.40 XRP). | Propre |
| **InfoModal** | 283 | Informations du wallet (adresse, réserves, trustlines). | Propre |
| **CashModal** | 212 | Wrapper vers MoonPay Buy/Sell. | Propre |
| **ActivationRequestModal** | 210 | Demande d'activation à un tiers. | Propre |
| **RlusdSetupModal** | 165 | Installation de la trustline RLUSD. | Propre |

### 2.6 Hooks wallet (26 fichiers, ~4 900 lignes)

| Hook | Lignes | Ce qu'il fait | Dead code ? |
|---|---|---|---|
| **useWalletModalProps** | 572 | Orchestre les props de TOUS les modals. Centralise open/close, données, callbacks. | Propre |
| **useSwapConversion** | 497 | Logique de conversion FX : calcul spread, appel API fx/rate, construction tx XRPL avec memos. | Propre |
| **useSendTransaction** | 498 | Logique d'envoi : paiement direct XRP/RLUSD, paiement FX (avec spread), détection MoonPay sell, memos. | Propre |
| **useWalletNavigation** | 396 | Handlers pour naviguer entre les vues/modals. | Propre |
| **usePaymentRequestScanner** | 360 | Scanner QR pour lire des payment requests. | Propre |
| **useWalletSendOrchestrator** | 294 | Orchestre le flux d'envoi : formulaire → scanner → sauvegarde → payreqs. | Propre |
| **useWalletActivation** | 234 | Activation wallet + installation trustline RLUSD. | Propre |
| **useWalletLabel** | 85 | Lecture du label wallet via API. Toast header. Nettoyé le 6 mars 2026 (H2+H4). | ✅ Propre |
| **useWalletCurrencyLines** | 127 | Fetch currency lines + upsert. | Propre |
| **useTokenDisplayLabels** | 172 | Calcule les labels d'affichage pour chaque token. | Propre |
| **useWalletTokens** | 160 | Enrichit les tokens avec balances, calcule options de swap. | Propre |
| **usePayreqStorage** | 129 | Persistence payment requests en localStorage. |  Propre |
| **useUsdTotalLabel** | 126 | Calcule le total USD en agrégeant via taux FX. Nettoyé le 6 mars 2026 (H5). | ✅ Propre |
| **useAugmentedCurrencyLines** | 131 | Enrichit currency lines avec allocations, détecte déficits. | Propre |
| **useWalletSwapOrchestrator** | 128 | Orchestre le flux swap : formulaire → preview → conversion. | Propre |
| **useWalletIncomingToast** | 116 | Polling `/wallet/statement` toutes les 12s pour détecter paiements entrants. | Propre |
| **useRlusdPerUnitRates** | 99 | Fetch taux "1 EUR = X RLUSD" via API Fawaz. Cache par devise. Nettoyé le 6 mars 2026 (H3). | ✅ Propre |
| **useDesktopInlineFlags** | 89 | Détermine quels modals afficher inline vs overlay sur desktop. | Propre |
| **useWalletToast** | 85 | Système de toast/confirm (queue + timing). | Propre |
| **useSavedAddresses** | 60 | CRUD adresses sauvegardées en localStorage. | Propre  |
| **useWalletMeta** | 66 | Rendu du meta-block wallet pour les modals. | Propre |
| **useCurrencyLinesActions** | 54 | Handler pour upsert une currency line (POST → API). | Propre |
| **useXrplConnectionIndicator** | 45 | Indicateur visuel connexion XRPL (point vert/orange/rouge). | Propre |
| **useSendForm** | 34 | États du formulaire d'envoi. | Propre |
| **useCurrencyLinesForm** | 22 | États du formulaire de currency line. | Propre |
| **useIsDesktop** | 44 | Media query responsive (min-width: 768px). SSR-safe. Utilisé par ReceiveModal + SwapModal. | ✅ Propre |

### 2.7 Statements (8 fichiers)

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `CurrencyStatement.jsx` | 992 | Relevé par devise. Transactions, soldes, export print. | Propre |
| `GlobalStatement.jsx` | 745 | Relevé tous comptes confondus. | Propre |
| `statementShared.js` | 362 | Constantes et helpers partagés. | Propre |
| `useCurrencyStatementData.js` | 267 | Fetch + transform données statement. | Propre |
| `useCurrencyStatementFormatters.js` | 281 | Formatage des montants, labels, icônes. | Propre |
| `StatementMonthSelect.jsx` | 101 | Sélecteur de mois. | Propre |
| `useStatementWalletLabel.js` | 53 | Label wallet pour les statements. | Propre |
| `useStatementDocHash.js` | 29 | Hash SHA-256 du document pour l'intégrité. | Propre |

### 2.8 Utilitaires front (16 fichiers)

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `xcannesMemoSchemas.js` | 552 | Schémas memos XCANNES. Validation. | Propre |
| `xcannesWebSocket.js` | 495 | Singleton WebSocket client. Reconnexion auto, pub/sub. | Propre |
| `xcannesApi.js` | 237 | Singleton API REST avec retry, timeout, cache LRU. | Propre |
| `currencyDescriptions.js` | 214 | Descriptions textuelles des devises. | Propre |
| `xrplMemo.js` | 124 | Construction memos XRPL (hex encode, validation). | Propre |
| `statementExport.js` | 80 | Impression, hash SHA-256. | Propre |
| `relayChallenge.js` | 94 | Parse QR codes relay. Forward vers PWA. | Propre |
| `qrImage.js` | 86 | Normalisation image QR (resize, canvas). | Propre |
| `walletSpread.js` | 75 | Calcul spread FX (1% fixe), construction tx RLUSD. | Propre |
| `marketConstants.js` | 9 | Icônes crypto. | Propre |
| `runtimeConfig.js` | 68 | Résolution URLs API/WS (auto-detect protocole, port). | Propre |
| `walletStatementCache.js` | 59 | Cache localStorage pour statements. | Propre |
| `useModalTransition.js` | 63 | Hook animation entrée/sortie modals. | Propre |
| `lruCache.js` | 54 | LRU cache en mémoire. | Propre |
| `bodyScrollLock.js` | 52 | Lock/unlock scroll body pour les modals. | Propre |
| `deviceDetect.js` | 24 | Détection device mobile via UA. Source unique pour `isMobileDevice()`. Créé le 7 mars 2026. | ✅ Propre |
| `xrpl.js` | 35 | Encode/decode codes devises XRPL. Issuers connus. | Propre |

### 2.9 Backend services + routes

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `apiServer.js` | 435 | Serveur Express principal (:3001). Monte routes wallet, relay, convert, currency-lines. | Propre |
| `walletRoutes.js` | 191 | Routes `/wallet/*` : `/balance`, `/label`, `/statement`. | Propre |
| `walletHelpers.js` | 117 | Hub central ré-exportant les sous-modules (`walletReplayHelpers.js`, etc.). Refactoré le 6 mars 2026 (M1). | ✅ Propre |
| `walletRelayRouter.js` | 472 | Routes relay QR : challenge CRUD, connect, submit/submit-blob. Nettoyé le 6 mars 2026 (M5). | ✅ Propre |
| `convertRoutes.js` | ~50 | Route `POST /wallet/convert`. | Propre |
| `currencyLinesRoutes.js` | ~60 | Routes `GET/POST /wallet/currency-lines`. | Propre |
| `xrplClient.js` | 261 | Client XRPL : `connectXRPL` + `xrplRequestOnServer` (pool). | Propre |
| `websocketEnhanced.js` | 499 | Serveur WebSocket (:3002). Channels, pub/sub, XRPL subscriptions. | Propre |
| `walletOnchainReplay.js` | 778 | Replay on-chain des transactions XRPL. | Propre |
| `walletStatement.js` | 147 | Construction du relevé (movements, balances, mois). | Propre |
| `walletCurrencyLines.js` | 59 | Extraction balance RLUSD + summary currency lines. | Propre |
| `xrplPayments.js` | 131 | Soumission de transactions signées au XRPL. | Propre |
| `marketDataHelpers.js` | 50 | Helpers pour résoudre les paires de trading (`findPair`, `resolveSymbol`). | Propre |

### 2.10 Backend utils

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `utils/xcannesMemoSchemas.js` | 553 | Copie backend des schémas memo. 5 builders utilisés par les tests. | Propre |
| `utils/cacheClient.js` | 151 | Client Redis : `publish` + `createSubscriber`. | Propre |
| `utils/mongoClient.js` | 180 | Client MongoDB singleton. | Propre |
| `utils/xrplHelpers.js` | 19 | Validation adresse XRPL (`isValidXrplAddress`). | Propre |
| `utils/currency.js` | 40 | Décodage hex XRPL → code 3 lettres. | Propre |
| `utils/memoMetrics.js` | 52 | Métriques memos (comptage, catégorisation). | Propre |
| `utils/originPolicy.js` | 71 | CORS policy. | Propre |
| `utils/fawazExcludedCurrencies.js` | 20 | Liste des devises retirées/exclues du feed Fawaz Forex. | Propre |
| `utils/marketHelpers.js` | 41 | Normalisation timestamps + détection données périmées (`buildStaleMeta`). | Propre |

### 2.11 API routes Next.js (MoonPay)

| Fichier | Rôle | Propre ? |
|---|---|---|
| `pages/api/moonpay/generate-buy-url.js` | Génère l'URL signée MoonPay pour l'achat | ✅ |
| `pages/api/moonpay/generate-sell-url.js` | Génère l'URL signée MoonPay pour la vente | ✅ |
| `pages/api/moonpay/fiat-currencies.js` | Liste les devises fiat MoonPay | ✅ |
| `pages/api/moonpay/webhook.js` | Webhook MoonPay (notification de transaction) | ✅ |

---

## 3. Architecture du projet

### Structure des dossiers

```
xcannes-dex/
├── config/settings.json          # Paires de trading et config
├── ecosystem.config.js           # PM2 — 6 services en production
│
├── services/                     # Backend Node.js/Express
│   ├── apiServer.js              # Serveur principal :3001
│   ├── websocketEnhanced.js      # WebSocket :3002
│   ├── marketDataAPI.js          # Market Data :3003
│   ├── marketDataHelpers.js      # Helpers paires de trading
│   ├── fawazForexFeed.js         # Feed taux Forex
│   ├── xrplClient.js             # Client XRPL
│   ├── xrplPayments.js           # Soumission transactions
│   ├── walletCurrencyLines.js    # Logique currency lines
│   ├── walletOnchainReplay.js    # Replay historique on-chain
│   ├── walletStatement.js        # Construction relevés
│   ├── routes/
│   │   ├── walletRoutes.js       # Routes /wallet/*
│   │   ├── walletHelpers.js      # Hub central ré-exportant les sous-modules
│   │   ├── walletReplayHelpers.js # Replay helpers (~400L)
│   │   ├── walletDbHelpers.js    # DB helpers (MongoDB)
│   │   ├── walletRateLimiters.js # Rate limiters
│   │   ├── walletConstants.js    # Constantes
│   │   ├── convertRoutes.js      # Route /wallet/convert
│   │   └── currencyLinesRoutes.js# Routes /wallet/currency-lines
│   └── walletRelay/
│       └── walletRelayRouter.js  # Routes /wallet-relay/*
│
├── utils/                        # Utils backend partagés
│   ├── cacheClient.js            # Redis
│   ├── mongoClient.js            # MongoDB
│   ├── currency.js               # Décodage devises XRPL
│   ├── xrplHelpers.js            # Validation adresses
│   ├── xcannesMemoSchemas.js     # Schémas memo (copie backend)
│   ├── memoMetrics.js            # Métriques memos
│   ├── originPolicy.js           # CORS
│   ├── fawazExcludedCurrencies.js # Devises exclues du feed Fawaz
│   └── marketHelpers.js          # Helpers timestamps/stale
│
├── moonpay-service/              # Service MoonPay dédié :3010
│
├── Xcannes-/                     # Frontend Next.js :2500
│   ├── src/
│   │   ├── pages/
│   │   │   ├── wallet.jsx        # Page wallet
│   │   │   └── api/moonpay/      # API routes MoonPay
│   │   ├── context/              # 3 contextes React
│   │   ├── components/wallet/    # 50+ composants wallet
│   │   │   ├── hooks/            # 26 hooks spécialisés
│   │   │   ├── components/       # 11 sous-composants
│   │   │   ├── modals/           # 13 modals
│   │   │   ├── statements/       # 8 fichiers statements
│   │   │   ├── desktop/          # Wrapper desktop
│   │   │   └── mobile/           # Wrapper mobile
│   │   ├── utils/                # Utils front (12 fichiers)
│   │   └── lib/                  # Libs API/WS/config (4 fichiers)
│   └── public/                   # Assets, locales, images
│
└── xcannes-wallet-native/        # App React Native (séparée)
```

### Services en production (PM2)

| Service | Port | Script | Rôle |
|---|---|---|---|
| `xcannes-api` | 3001 | `services/apiServer.js` | Serveur REST principal |
| `xcannes-websocket` | 3002 | `services/websocketEnhanced.js` | WebSocket temps réel |
| `xcannes-market-data` | 3003 | `services/marketDataAPI.js` | Données de marché |
| `xcannes-fawaz-forex` | — | `services/fawazForexFeed.js` | Taux de change Fawaz |
| `moonpay-service` | 3010 | `moonpay-service/server.js` | Intégration MoonPay |
| `xcannes-frontend` | 2500 | `Xcannes-/npm start` | Frontend Next.js |

### Dépendances principales

| Dépendance | Rôle |
|---|---|
| **Next.js 14** | Framework React SSG/SSR |
| **xrpl 4.x** | Client XRPL officiel (backend) |
| **Express 5** | Serveur API REST |
| **MongoDB 7** | Persistence (adresses, sessions, transactions) |
| **Redis 5** | Cache + pub/sub temps réel |
| **ws** | Serveur WebSocket natif |
| **html5-qrcode** | Scanner QR caméra |
| **qrcode.react** | Génération QR côté client |
| **Tailwind CSS 3** | Styling |
| **next-i18next** | Internationalisation (20+ langues) |
| **MoonPay** | Achat/vente crypto par carte bancaire |

---

## 4. Ce que le wallet est censé faire

### Flux utilisateur complets

#### Connexion (mode relay)

1. Le desktop crée un challenge via `POST /wallet-relay/challenge`
2. Un QR code s'affiche avec l'UUID du challenge
3. L'utilisateur scanne avec l'app XCANNES Wallet (React Native)
4. L'app mobile extrait l'UUID, appelle `POST /wallet-relay/connect` avec l'adresse wallet
5. Le desktop poll `GET /wallet-relay/status/:id` jusqu'au statut "connected"
6. Le wallet est connecté — l'adresse est stockée, la balance est fetchée

#### Connexion (mode PWA)

1. La page wallet est chargée dans un iframe de la PWA avec `?embedded=pwa`
2. Le `PwaEmbeddedContext` écoute les messages `postMessage` du parent
3. La PWA envoie l'adresse wallet après unlock (Face ID / PIN)
4. Connexion instantanée — pas de QR

#### Envoi de paiement

1. L'utilisateur clique "Send" → SendModal s'ouvre
2. Il choisit un token (XRP, RLUSD, ou une currency line)
3. Il entre une adresse et un montant (ou scanne un payment request)
4. Pour un envoi direct XRP/RLUSD : la transaction XRPL est construite
5. Pour un envoi FX (ex: 100 EUR) : conversion via le spread 1%, construction de la tx RLUSD avec memos XCANNES
6. Un challenge relay est créé → QR affiché → le mobile signe → tx soumise au XRPL

#### Réception

1. L'adresse wallet est affichée en QR
2. Un payment request peut être créé avec montant + devise + memo
3. Le payment request est encodé en QR et peut être partagé

#### Swap / Conversion FX

1. L'utilisateur choisit base et quote (ex: EUR → GBP)
2. Les taux sont fetchés depuis l'API Fawaz
3. Le spread de 1% est ajouté
4. La transaction est simulée puis signée via relay

#### Lignes de devises (Currency Lines)

1. L'utilisateur alloue X RLUSD à une devise (ex: "500 EUR")
2. La ligne apparaît dans le wallet comme un solde en EUR
3. La valeur USD de la ligne fluctue avec le taux de change
4. Les ajustements se font via l'AdjustModal avec des memos on-chain

#### Activation

1. Un wallet XRPL vide a besoin de 1 XRP de réserve (option bundle à 1.40 XRP incluant la trustline RLUSD)
2. L'ActivationModal propose 3 options : MoonPay, envoi depuis un autre wallet, demande à un tiers
3. Une fois le montant reçu, la trustline RLUSD est automatiquement installée

#### Relevés

1. L'utilisateur ouvre le statement d'une devise ou global
2. Les transactions sont fetchées depuis `/wallet/statement` avec pagination
3. Export en impression

---



### 5 sécurité

1. **Pas de risque sur les clés privées** — bien conçu. Le seed ne quitte jamais le mobile/PWA. Seuls des tx_blob signés transitent.

2. **Challenges relay en mémoire** — Les challenges sont stockés en RAM (pas en DB), avec un TTL. En cas de restart du serveur, tous les challenges actifs sont perdus. C'est acceptable pour un système non-custodial, mais pourrait poser problème en haute disponibilité.

3. **Rate limiters** — Présents sur toutes les routes, bien configurés.

4. **CORS** — Géré via `originPolicy.js`, strictement configuré.

---






### Structure actuelle

```
components/wallet/
├── WalletDashboard.jsx          # Hub
├── WalletConnectScreen.jsx      # OK
├── WalletConnectButton.jsx      # OK
├── WalletRelayQRModal.jsx       # OK
├── walletDashboardConfig.js     # OK
├── hooks/                       # 26 hooks 
├── components/                  # 11 UI
├── modals/                      # 13 modals
├── statements/                  # 8 statements
├── desktop/                     # OK
└── mobile/                      # OK
```

---

## 8. Guide utilisateur simple

### Comment installer

1. **Prérequis** : Node.js 18+, MongoDB, Redis
2. Cloner le repo :
   ```bash
   git clone <repo>
   ```
3. Installer les dépendances :
   ```bash
   cd xcannes-dex && npm install
   cd Xcannes- && npm install
   cd ../moonpay-service && npm install
   ```
4. Configurer les variables d'environnement (`.env` avec les clés API, URLs MongoDB/Redis, clés MoonPay)
5. Lancer tous les services :
   ```bash
   pm2 start ecosystem.config.js
   ```
   - API backend sur le port 3001
   - WebSocket sur le port 3002
   - Market Data sur le port 3003
   - Fawaz Forex (taux de change)
   - MoonPay sur le port 3010
   - Frontend Next.js sur le port 2500
6. Ouvrir `http://votre-serveur:2500/wallet`

### Comment créer/connecter un wallet

1. Ouvrir la page **Wallet** sur votre navigateur desktop
2. L'écran de connexion s'affiche avec un bouton **"Connecter mon wallet"**
3. Cliquer → un **QR code** apparaît
4. Sur votre téléphone, ouvrir l'app **XCANNES Wallet**
5. Scanner le QR code avec l'app
6. Le téléphone confirme la connexion → le desktop affiche votre wallet
7. **Votre clé privée ne quitte JAMAIS votre téléphone** — seule l'adresse publique est partagée

**En mode PWA :** Le wallet se connecte automatiquement après le déverrouillage Face ID / PIN — pas besoin de QR.

### Comment envoyer

1. Cliquer sur le bouton **"Envoyer"** (icône flèche vers le haut)
2. Choisir le token à envoyer (XRP, RLUSD, ou une devise comme EUR)
3. Entrer l'adresse du destinataire (ou scanner un QR / payment request)
4. Entrer le montant
5. Cliquer **"Envoyer"** → un QR code s'affiche
6. Scanner avec votre téléphone pour **signer la transaction**
7. La transaction est soumise au réseau XRPL → confirmation en quelques secondes

### Comment recevoir

1. Cliquer sur le bouton **"Recevoir"**
2. Votre adresse wallet s'affiche en QR code
3. L'expéditeur scanne votre QR pour envoyer
4. **Option avancée** : créer un "Payment Request" avec un montant précis et un memo

### Comment sécuriser le wallet

- **Auto-lock** : le wallet se déconnecté automatiquement si vous changez d'onglet ou après 5 min d'inactivité
- **Aucune clé privée en ligne** : votre seed est stocké uniquement sur votre téléphone, protégé par Face ID ou PIN
- **Le serveur ne peut RIEN signer** : il ne fait que relayer des transactions déjà signées par votre téléphone
- **Sessions éphémères** : chaque connexion crée un challenge unique avec une durée de vie limitée

---

## 9. Audit Wallet — Code mort, dupliqué et illogique

> Audit réalisé le 7 mars 2026 — ~7 100 lignes analysées dans 24 fichiers (frontend + backend).

### 9.1 Code mort

#### 9.1.1 — ~~Hook `useIsDesktop` jamais importé~~ ❌ ERREUR D'AUDIT
`Xcannes-/src/components/wallet/hooks/useIsDesktop.js` — **Faux positif**. Le hook est importé par `WalletDashboardReceiveModal.jsx` et `WalletDashboardSwapModal.jsx` (import relatif `../hooks/useIsDesktop`). Le grep initial n'avait pas capté ces imports. Fichier supprimé par erreur le 7 mars 2026, recréé immédiatement. **Le hook est actif et nécessaire.**

#### 9.1.2 — 7 re-exports morts dans `walletHelpers.js`
`services/routes/walletHelpers.js` re-exporte des symboles que **personne n'importe via ce module** :

| Re-export mort | Raison |
|---|---|
| `resolveIntEnv` | Importé directement depuis `walletConstants` par les consommateurs |
| `resolveTtlEnv` | Utilisé seulement en interne dans `walletConstants` |
| `WALLET_ADDRESSES_COLLECTION` | Importé directement depuis `walletConstants` |
| `WALLET_ADDRESSES_INACTIVE_TTL_MS` | Idem |
| `createRateLimiter` | Utilisé seulement dans `walletRateLimiters.js` |
| `buildStatementMonths` | Utilisé seulement dans `walletReplayHelpers.js` |
| `collectExternalCurrencyMovements` | Idem |

#### 9.1.3 — `TOKEN_ICONS` : entrées inatteignables
Dans `walletDashboardConfig.js`, les entrées `BTC`, `ETH`, `USDT`, `USDC` de `TOKEN_ICONS` ne seront **jamais atteintes** car `WALLET_ACCEPTED_TOKENS` ne contient que `"RLUSD"` et le filtre `isAcceptedOnChainToken` exclut tout autre token.

---

### 9.2 Code dupliqué

#### 9.2.1 — **CRITIQUE** : `walletDashboardConfig.js` ≈ `demoWalletDashboardConfig.js`
Ces deux fichiers sont des **copies quasi-identiques** (~128 vs ~155 lignes) :

| Élément dupliqué | Wallet réel | Démo |
|---|---|---|
| `CURRENCY_FLAG_OVERRIDES` | ✅ identique | ✅ identique |
| `USD_STABLECOINS` | ✅ identique | ✅ identique |
| `CURRENCY_LINE_ORDER` | ✅ identique (nommé différemment) | ✅ identique |
| `CURRENCY_SYMBOL_OVERRIDES` | ✅ identique | ✅ identique |
| `getDisplayCurrencyCode()` | ✅ identique | ✅ identique |
| `getCurrencySymbol()` | ✅ identique | ✅ identique (exportée dans demo, privée dans wallet) |
| `formatAmountWithSymbol()` | ✅ identique | ✅ identique |
| `countryCodeToFlag()` | ✅ identique | ✅ identique |
| `getCurrencyFlag()` | ✅ identique | ✅ identique |

**Solution** : Extraire un module partagé `walletConfigShared.js` et importer dans les deux.

#### 9.2.2 — **CRITIQUE** : `walletSpread.js` ≈ `demoWalletSpread.js`
`Xcannes-/src/utils/walletSpread.js` et `demo-wallet/utils/demoWalletSpread.js` partagent `computeSpreadQuote` et `isFxConversion` copiés-collés, **avec une divergence dangereuse** (voir §9.3.1).

#### 9.2.3 — ~~Détection mobile : 3 implémentations~~ ✅ RÉSOLU
Factorisé le 7 mars 2026 :
- Créé `utils/deviceDetect.js` avec `isMobileDevice()` (source unique)
- `NativeWalletContext.js` → importe depuis `deviceDetect.js` (inline supprimé)
- `WalletConnectScreen.jsx` → `useIsMobile()` délègue à `isMobileDevice()` (dupliqué supprimé)
- `useIsDesktop.js` → supprimé (dead code, voir §9.1.1)

#### 9.2.4 — `normalizeCurrencyCode` : 2 versions incompatibles
| Fichier | Comportement |
|---|---|
| `utils/currency.js` | `trim().toUpperCase()` — pas de décodage hex |
| `walletHelpers.js` | Détecte les codes hex 40 chars et les décode |

Le frontend utilise la version simple, le backend la version hex-aware. Un code hex passé côté frontend ne sera **pas décodé**.

---

### 9.3 Code illogique / incohérent

#### 9.3.1 — **BUG** : `isFxConversion` divergente dans la démo
Dans `walletSpread.js` (réel) :
```js
if (b === "XRP" || b === "RLUSD" || q === "XRP" || q === "RLUSD") return false;
```
Dans `demoWalletSpread.js` (démo) : **cette ligne est absente**. Résultat : la démo applique un spread FX de 1% sur des conversions `XRP→RLUSD` qui ne devraient **pas** être considérées FX.

#### 9.3.2 — `touchWalletAddressIfAuthenticated` : nom trompeur
`walletDbHelpers.js` :
```js
async function touchWalletAddressIfAuthenticated(req, walletDb, address) {
  await touchWalletAddress(walletDb, address);  // req jamais utilisé
  return true;                                   // toujours true
}
```
Le paramètre `req` est accepté mais **ignoré**. Aucune vérification d'authentification. Le nom donne une **fausse impression de sécurité**.

#### 9.3.3 — `requireWalletOwner` ne vérifie pas la propriété
`walletDbHelpers.js` vérifie seulement que l'adresse commence par `r` et fait 25+ chars. **Aucune preuve de propriété** (signature, session, token). Le nom de la fonction est mensonger.

#### 9.3.4 — `eslint-disable` multiples dans `NativeWalletContext.js`
3 `eslint-disable-next-line react-hooks/exhaustive-deps` sur `connect` et `signTransaction`. Les dépendances sont stables, mais le pattern cache un risque de stale closure si le code évolue.

#### 9.3.5 — Scroll lock conditionnel complexe et fragile
`WalletDashboard.jsx` — La logique `shouldLockBodyScroll` enchaîne 8 conditions booléennes avec des exceptions imbriquées. Toute nouvelle modale devra y ajouter manuellement son cas.

#### 9.3.6 — `displayTokens` inclut uniquement XRP manuellement
`WalletDashboard.jsx` :
```js
const displayTokens = useMemo(
  () => [{ key: "XRP", currency: "XRP", issuer: "Native", value: xrpAmount }],
  [xrpAmount],
);
```
Le tableau `baseTokens` (RLUSD filtré) n'est **jamais ajouté** à `displayTokens`. Si un autre token est ajouté à `WALLET_ACCEPTED_TOKENS`, il ne sera pas affiché.

---

### 9.4 Tableau récapitulatif

| # | Type | Sévérité | Fichier | Description |
|---|---|---|---|---|
| 1 | ~~**Mort**~~ | ~~Faible~~ | ~~`useIsDesktop.js`~~ | ❌ Faux positif — utilisé par ReceiveModal + SwapModal |
| 2 | **Mort** | Faible | `walletHelpers.js` | 7 re-exports inutilisés |
| 3 | **Mort** | Faible | `walletDashboardConfig.js` | Entrées TOKEN_ICONS inatteignables |
| 4 | **Dupliqué** | Haute | `walletDashboardConfig` ↔ `demoWalletDashboardConfig` | ~120 lignes copiées |
| 5 | **Dupliqué** | Haute | `walletSpread` ↔ `demoWalletSpread` | Spread calculé en double + divergence |
| 6 | ~~**Dupliqué**~~ | ~~Moyenne~~ | ~~`isMobileDevice` ↔ `useIsMobile`~~ | ✅ Factorisé dans `deviceDetect.js` le 7 mars 2026 |
| 7 | **Dupliqué** | Haute | `normalizeCurrencyCode` ×2 | Versions incompatibles frontend/backend |
| 8 | **Bug** | **Haute** | `demoWalletSpread.js` | FX spread appliqué sur XRP/RLUSD |
| 9 | **Illogique** | Moyenne | `touchWalletAddressIfAuthenticated` | Nom mensonger, pas d'auth |
| 10 | **Illogique** | Moyenne | `requireWalletOwner` | Pas de vérification de propriété |
| 11 | **Illogique** | Faible | `WalletDashboard.jsx` | `displayTokens` hardcodé XRP seul |
| 12 | **Illogique** | Faible | `WalletDashboard.jsx` | Scroll lock à 8 conditions |













