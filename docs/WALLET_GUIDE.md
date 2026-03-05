# XCANNES Wallet — Guide complet du projet

> Document généré le 5 mars 2026 — Analyse exhaustive de ~106 fichiers, ~25 000 lignes de code.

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
7. **Activation wallet** — Réserve de 10 XRP pour activer un nouveau wallet XRPL + trustline RLUSD.
8. **Relevés (Statements)** — Historique mensuel par devise, avec export print/CSV.
9. **MoonPay Buy/Sell** — Achat/vente de crypto via le widget MoonPay.
10. **Auto-lock sécuritaire** — Déconnexion auto quand l'onglet est caché ou après 5 min d'inactivité.

### Comment les parties interagissent

```
┌─────────────────────────────────────────────────────────────┐
│                    _app.jsx (Next.js)                       │
│  ┌─────────────┐ ┌──────────────┐ ┌───────────────────┐     │
│  │NativeWallet │ │PwaEmbedded   │ │ XcannesWS         │     │
│  │Provider     │ │Provider      │ │ Provider          │     │
│  └──────┬──────┘ └──────┬───────┘ └───────────────────┘     │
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
| `Xcannes-/src/pages/wallet.jsx` | 171 | Point d'entrée Next.js. Gère le mode embedded, l'auto-lock (visibilité + inactivité), et le routing connecté/déconnecté. | ✅ Essentiel | Bien écrit. Propre. Un commentaire obsolète (L97). |

### 2.2 Contextes

| Fichier | Lignes | Rôle | Nécessaire ? | Qualité |
|---|---|---|---|---|
| `Xcannes-/src/context/WalletContext.js` | 138 | Interface unifiée `useWallet()`. Switch automatique entre native et pwa. Mémoïze les valeurs pour éviter les re-renders. | ✅ Essentiel | Bien écrit. 3 exports morts (`activeProvider`, `switchProvider`, `providers`). |
| `Xcannes-/src/context/NativeWalletContext.js` | 552 | Provider pour le mode relay (desktop QR → mobile signe). Gère connect, disconnect, signTransaction via HTTP polling sur `/wallet-relay/*`. Balance via `/wallet/balance`. Multi-wallet via localStorage. | ✅ Essentiel | Bien écrit. 1 fonction morte `generateQRDataUrl`. |
| `Xcannes-/src/context/PwaEmbeddedContext.js` | 469 | Provider pour le mode PWA iframe. Communication par `postMessage` avec le parent. Même interface que NativeWallet. | ✅ Essentiel | Propre. |
| `Xcannes-/src/context/XcannesWSContext.js` | 75 | Provider WebSocket. Connecte le singleton `wsClient` au mount. | ⚠️ Questionnable | Le hook `useXcannesWS()` a **0 consommateurs**. Les contextes wallet importent `wsClient` directement. Le provider sert uniquement à initialiser la connexion WS au boot. |

### 2.3 Composants principaux

| Fichier | Lignes | Rôle | Nécessaire ? | Qualité |
|---|---|---|---|---|
| `WalletDashboard.jsx` | 698 | Hub central. Orchestre les 25 hooks, distribue les props à Header/Footer/TokenList/Modals. | ✅ Essentiel | ✅ Nettoyé — prop `variant` + système `layout` supprimés (layouts DEX morts). 1 import mort (`xcannesApi`), 8 destructurations mortes de `useWalletLabel`. |
| `WalletConnectScreen.jsx` | 349 | Écran pré-connexion avec bouton QR "Connecter mon wallet". | ✅ Essentiel | Propre. |
| `WalletConnectButton.jsx` | 142 | Bouton de connexion réutilisable sur d'autres pages. | ✅ Essentiel | Propre. |
| `WalletRelayQRModal.jsx` | 198 | Modal QR global monté dans `_app.jsx`. Se déclenche quand `qrModalData` est non-null. | ✅ Essentiel | Propre. |
| `walletDashboardConfig.js` | 155 | Constantes (tokens acceptés, ordre devises), helpers de formatage (symboles, drapeaux). | ✅ Essentiel | ✅ Nettoyé — 3 layouts morts (`dex-desktop`, `dex-mobile`, `default`) + `resolveWalletLayout()` supprimés. Ne reste que `WALLET_LAYOUT` (constante `full`). |

### 2.4 Sous-composants UI

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `QRScanner.jsx` | 638 | Scanner QR via caméra (html5-qrcode). Supporte scan fichier image. | Propre |
| `WalletSetupDropdown.jsx` | 367 | Menu setup (trustlines, activation). | Propre |
| `WalletDashboardHeader.jsx` | 304 | Header avec solde XRP/RLUSD, indicateur connexion XRPL, label wallet. | ✅ Nettoyé — prop `layout` supprimée, classes et branchement `showBrandTitle` inlinés. |
| `WalletDashboardTokenRow.jsx` | 235 | Ligne de token (icône, solde, action). | 1 prop morte (`onInstallTrustline`) |
| `WalletSettingsDropdown.jsx` | 232 | Menu settings. | **7 props mortes + 23 lignes `{false && …}`** |
| `WalletDashboardFooter.jsx` | 31 | Footer branding XCANNES. | ✅ Nettoyé — 11 props mortes + `showInfoButton` + lien "Open full wallet" + `withHardNavFallback` (94 lignes) supprimés. 170→31 lignes. |
| `WalletToastOverlay.jsx` | 168 | Système de toasts + confirmations. | Propre |
| `WalletDashboardActionRow.jsx` | 119 | Barre d'actions (Send/Receive/Swap/Cash). | ✅ Nettoyé — prop `layout` supprimée, `actionRowClass` inliné. |
| `WalletPendingPayreqs.jsx` | 107 | Badge + liste des payment requests en attente. | Propre |
| `WalletDashboardSaveAddressPrompt.jsx` | 90 | Prompt pour sauvegarder une adresse après envoi. | Propre |
| `WalletDashboardTokenList.jsx` | 60 | Liste scrollable de tokens. | ✅ Nettoyé — prop `layout` supprimée, `tokenListClass` inliné. |

### 2.5 Modals (13 fichiers, ~6 600 lignes)

| Modal | Lignes | Rôle | Dead code notable |
|---|---|---|---|
| **SendModal** | 883 | Envoi de paiement XRPL. Modes Direct/PayReq, support FX conditionnel. Gère les payment requests. | Propre |
| **ReceiveModal** | 822 | QR code pour recevoir. Onglets Address/PaymentRequest. | Propre |
| **MoonPaySellModal** | 806 | Vente crypto via widget MoonPay iframe. | Propre |
| **MoonPayBuyModal** | 734 | Achat crypto via widget MoonPay iframe. | Propre |
| **SwapModal** | 680 | Conversion FX (EUR→GBP, etc.) avec preview du spread 1%. | Propre |
| **StatementModals** | 521 | Relevé mensuel par devise + relevé global. Fetch paginé. | ✅ Nettoyé — props `isFullPageView` + `statementVariant` supprimées (hardcodées). |
| **AdjustModal** | 515 | Réallocation RLUSD entre lignes de devises. | 3 props mortes |
| **PayreqModal** | 414 | Gestion des payment requests reçues. | Propre — `removePayreq` retirée (callback jamais câblée au JSX ; à ré-ajouter si bouton "supprimer payreq" implémenté) |
| **ActivationModal** | 308 | Activation de wallet (envoi 10 XRP + trustline RLUSD). | 3 props mortes |
| **InfoModal** | 283 | Informations du wallet (adresse, réserves, trustlines). | Propre |
| **CashModal** | 225 | Wrapper vers MoonPay Buy/Sell. | 3 props mortes + 1 variable morte (`cashNote`) |
| **ActivationRequestModal** | 214 | Demande d'activation à un tiers. | 4 props mortes |
| **RlusdSetupModal** | 165 | Installation de la trustline RLUSD. | Propre |

### 2.6 Hooks wallet (25 fichiers, ~4 850 lignes)

| Hook | Lignes | Ce qu'il fait | Dead code ? |
|---|---|---|---|
| **useWalletModalProps** | 581 | Orchestre les props de TOUS les modals. Centralise open/close, données, callbacks. | ✅ Nettoyé — params `isFullPageView` + `statementVariant` supprimés (hardcodés `true` / `"full"`). |
| **useSwapConversion** | 497 | Logique de conversion FX : calcul spread, appel API fx/rate, construction tx XRPL avec memos. | Propre |
| **useSendTransaction** | 498 | Logique d'envoi : paiement direct XRP/RLUSD, paiement FX (avec spread), détection MoonPay sell, memos. | Propre |
| **useWalletNavigation** | 407 | Handlers pour naviguer entre les vues/modals. | 1 handler mort + code commenté "label required" |
| **usePaymentRequestScanner** | 360 | Scanner QR pour lire des payment requests. | Propre |
| **useWalletSendOrchestrator** | 294 | Orchestre le flux d'envoi : formulaire → scanner → sauvegarde → payreqs. | Propre |
| **useWalletActivation** | 234 | Activation wallet + installation trustline RLUSD. | Propre |
| **useWalletLabel** | 228 | Lecture/écriture du label wallet via API. Toast header. | **7 retours morts** + 1 state zombi |
| **useWalletCurrencyLines** | 126 | Fetch currency lines + upsert. | ✅ Nettoyé — retour mort `convertAllocation` supprimé (~60 lignes) + paramètre mort `signTransaction` supprimé (signature + appelant). Ne retourne que `lines`, `summary`, `loading`, `error`, `refresh`, `upsertCurrencyLine`. |
| **useTokenDisplayLabels** | 172 | Calcule les labels d'affichage pour chaque token. | Propre |
| **useWalletTokens** | 160 | Enrichit les tokens avec balances, calcule options de swap. | Propre |
| **usePayreqStorage** | 140 | Persistence payment requests en localStorage. | 1 retour mort (`clearAllPayreqs`) — conservé volontairement, à câbler quand le bouton "vider toutes les payreqs" sera implémenté (voir C5). |
| **useUsdTotalLabel** | 134 | Calcule le total USD en agrégeant via taux FX. | ✅ Nettoyé — 3 retours morts supprimés (`totalUsd`, `totalUsdLabel`, `fallbackTotalLabel`). Variables internes conservées (utilisées pour calculer `totalLabel`). Ne retourne que `usdRates` + `totalLabel`. |
| **useAugmentedCurrencyLines** | 131 | Enrichit currency lines avec allocations, détecte déficits. | Propre |
| **useWalletSwapOrchestrator** | 128 | Orchestre le flux swap : formulaire → preview → conversion. | Propre |
| **useWalletIncomingToast** | 116 | Polling `/wallet/statement` toutes les 12s pour détecter paiements entrants. | Propre |
| **useRlusdPerUnitRates** | 104 | Fetch taux "1 EUR = X RLUSD" via API Fawaz. Cache par devise. | ✅ Nettoyé — retour mort `loading` supprimé (state interne conservé). |
| **useDesktopInlineFlags** | 89 | Détermine quels modals afficher inline vs overlay sur desktop. | Propre |
| **useWalletToast** | 85 | Système de toast/confirm (queue + timing). | Propre |
| **useSavedAddresses** | 71 | CRUD adresses sauvegardées en localStorage. | 1 retour mort (`deleteAddress`) — conservé volontairement, à câbler quand le bouton "supprimer adresse" sera implémenté (voir C4). |
| **useWalletMeta** | 66 | Rendu du meta-block wallet pour les modals. | Propre |
| **useCurrencyLinesActions** | 54 | Handler pour upsert une currency line (POST → API). | Propre |
| **useXrplConnectionIndicator** | 45 | Indicateur visuel connexion XRPL (point vert/orange/rouge). | Propre |
| **useSendForm** | 34 | États du formulaire d'envoi. | Propre |
| **useCurrencyLinesForm** | 22 | États du formulaire de currency line. | Propre |

### 2.7 Statements (8 fichiers)

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `CurrencyStatement.jsx` | 992 | Relevé par devise. Transactions, soldes, export print. | ✅ Nettoyé — 3 props mortes supprimées + `handleExportCsv` mort supprimé + `currentDisplayPeriod` mort supprimé + 2 imports orphelins + 3 layouts morts supprimés de `STATEMENT_LAYOUTS` + `isMobileDate` simplifié + variant default changé en `"full"`. |
| `GlobalStatement.jsx` | 745 | Relevé tous comptes confondus. | ✅ Nettoyé — 5 props mortes supprimées + `handleExportCsv` + `currentDisplayPeriod` + 2 imports orphelins + 3 layouts morts supprimés de `STATEMENT_LAYOUTS` interne + variant default changé en `"full"`. |
| `statementShared.js` | 362 | Constantes et helpers partagés. | ✅ Nettoyé — `buildMonthKeyUtc` dé-exporté + 3 layouts morts supprimés de `STATEMENT_LAYOUTS` (`dex-desktop`, `dex-mobile`, `default`). |
| `useCurrencyStatementData.js` | 267 | Fetch + transform données statement. | ✅ Nettoyé — 16 retours morts supprimés + bloc stats mort supprimé (~50 lignes). Ne retourne que 7 propriétés. |
| `useCurrencyStatementFormatters.js` | 281 | Formatage des montants, labels, icônes. | ✅ Nettoyé — paramètre mort `normalizedCurrency` supprimé (hook + appelant). |
| `StatementMonthSelect.jsx` | 101 | Sélecteur de mois. | Propre |
| `useStatementWalletLabel.js` | 53 | Label wallet pour les statements. | Propre |
| `useStatementDocHash.js` | 29 | Hash SHA-256 du document pour l'intégrité. | ✅ Nettoyé — import mort `useMemo` supprimé. |

### 2.8 Utilitaires front (16 fichiers)

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `xcannesMemoSchemas.js` | 552 | Schémas memos XCANNES. Validation. | ✅ Nettoyé — `getXcannesMemoSchema` supprimée + doublon `'RLUSD'` dans Set corrigé. |
| `xcannesWebSocket.js` | 495 | Singleton WebSocket client. Reconnexion auto, pub/sub. | Propre |
| `xcannesApi.js` | 237 | Singleton API REST avec retry, timeout, cache LRU. | Propre |
| `currencyDescriptions.js` | 214 | Descriptions textuelles des devises. | Propre |
| `xrplMemo.js` | 124 | Construction memos XRPL (hex encode, validation). | ✅ Nettoyé — 4 fonctions mortes supprimées (`decodeHexToUtf8`, `decodeHexToUtf8Detailed`, `decodeMemoFieldHex`, `isXcannesMemo`). -47 lignes. |
| `statementExport.js` | 116 | Export CSV, impression, hash SHA-256. | Propre |
| `relayChallenge.js` | 94 | Parse QR codes relay. Forward vers PWA. | Propre |
| `qrImage.js` | 86 | Normalisation image QR (resize, canvas). | Propre |
| `walletSpread.js` | 75 | Calcul spread FX (1% fixe), construction tx RLUSD. | ✅ Nettoyé — 2 exports morts dé-exportés (`XCANNES_SPREAD_WALLET_ADDRESS`, `normalizeXrplIouValue`) — restent internes. |
| `marketConstants.js` | 9 | Icônes crypto. | ✅ Nettoyé — `POPULAR_PAIRS` + `CURRENCY_FLAGS` (doublon mort de `statementShared.js`) supprimées. -61 lignes. |
| `runtimeConfig.js` | 68 | Résolution URLs API/WS (auto-detect protocole, port). | ✅ Nettoyé — `isProd` + `runtimeEnv` (mort par transitivité) supprimées. -2 lignes. |
| `walletStatementCache.js` | 59 | Cache localStorage pour statements. | ✅ Nettoyé — `clearStatementCache` supprimée. -8 lignes. |
| `useModalTransition.js` | 63 | Hook animation entrée/sortie modals. | Propre |
| `lruCache.js` | 54 | LRU cache en mémoire. | Propre |
| `bodyScrollLock.js` | 52 | Lock/unlock scroll body pour les modals. | Propre |
| `xrpl.js` | 35 | Encode/decode codes devises XRPL. Issuers connus. | ✅ Nettoyé — `pairToBackendFormat` supprimée. -1 ligne. |

### 2.9 Backend services + routes

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `apiServer.js` | 435 | Serveur Express principal (:3001). Monte routes wallet, relay, convert, currency-lines. | Propre |
| `walletRoutes.js` | 191 | Routes `/wallet/*`. | ✅ Nettoyé — 5 routes mortes supprimées (`POST /session/connect`, `POST /session/disconnect`, `GET /memo-schemas`, `GET /onchain/replay`, `GET /xrpl/payments`) + 15 imports orphelins nettoyés. Ne reste que 3 routes vivantes : `/balance`, `/label`, `/statement`. |
| `walletHelpers.js` | 1081 | Helpers partagés : payload builders, rate limiters, DB helpers. | ✅ Nettoyé — 9 fonctions mortes supprimées (`createSessionToken`, `hashSessionToken`, `matchSessionToken`, `normalizeSessionTokenValue`, `extractWalletAddressFromRequest`, `setWalletActiveState`, `fetchRlusdOnChainBalance`, `fetchAccountLinesStatus`, `hasTrustline`) + 2 constantes mortes (`MOONPAY_TAG_XRP`, `WALLET_SESSION_TTL_MS`) + 4 imports morts (`crypto`, `XCANNES_MEMO_TYPE/FORMAT/SCHEMAS`) + 32 exports réduits à 19. |
| `walletRelayRouter.js` | 473 | Routes relay QR : challenge CRUD, connect, submit/submit-blob. | Propre |
| `convertRoutes.js` | ~50 | Route `POST /wallet/convert`. | Propre |
| `currencyLinesRoutes.js` | ~60 | Routes `GET/POST /wallet/currency-lines`. | Propre |
| `xrplClient.js` | 261 | Client XRPL (connexion, pool, requêtes par serveur, retry). | ✅ Nettoyé — `disconnectXRPL` + `xrplRequest` + toute l'infra de queuing orpheline supprimées (`executeRequestWithRateLimit`, `drainQueue`, `enqueueRequest`, 5 variables d'état, 3 constantes). Ne reste que `connectXRPL` + `xrplRequestOnServer` (pool). -129 lignes. |
| `websocketEnhanced.js` | 499 | Serveur WebSocket (:3002). Channels, pub/sub, XRPL subscriptions. | ✅ Nettoyé — `broadcastToAll` supprimée (vestige d'avant le système de channels ciblés par adresse). |
| `walletOnchainReplay.js` | 778 | Replay on-chain des transactions XRPL. | ✅ Nettoyé — 2 fonctions mortes supprimées (`resolveXcannesMemoType`, `findXcannesMemoByType`) + 1 import orphelin (`inferXcannesMemoType`). |
| `walletStatement.js` | 147 | Construction du relevé (movements, balances, mois). | ✅ Nettoyé — 2 variables mortes `kind` supprimées (dans `movementDeltaForCurrency` et `buildCurrencyStatement`). |
| `walletCurrencyLines.js` | 59 | Extraction balance RLUSD + summary currency lines. | ✅ Nettoyé — `currencyCodeToHex40` supprimée (0 consommateurs). Ne reste que `extractRlusdBalanceFromAccountLines` + `computeCurrencyLineSummary`. |
| `xrplPayments.js` | 131 | Soumission de transactions signées au XRPL. | ✅ Nettoyé — ré-export `decodeXrplCurrencyHex` supprimé. `walletHelpers.js` importe désormais directement depuis `utils/currency`. |

### 2.10 Backend utils

| Fichier | Lignes | Rôle | Dead code ? |
|---|---|---|---|
| `utils/xcannesMemoSchemas.js` | 553 | Copie backend des schémas memo. | ✅ Nettoyé — `buildMoonpayMemo` + `getXcannesMemoSchema` supprimées. **Réserve :** 5 builders (`buildWalletLabelMemo`, `buildCurrencyLineMemo`, `buildConversionMemo`, `buildPayreqMemo`, `buildAllocationAdjustMemo`) non importés par les services backend mais utilisés par `tests/xcannesMemoSchemas.test.js` — à conserver. |
| `utils/cacheClient.js` | 151 | Client Redis (pub/sub, cache). | ✅ Nettoyé — `setJSON` + `getJSON` supprimées, ainsi que toute l'infra mémoire associée (`memoryStore`, `memoryExpiry`, cleanup, `DEFAULT_TTL_SECONDS`). Ne reste que `publish` + `createSubscriber`. |
| `utils/mongoClient.js` | 180 | Client MongoDB singleton. | Propre |
| `utils/xrplHelpers.js` | 19 | Validation adresse XRPL. | ✅ Nettoyé — `calculatePrice` + `parseAmount` supprimées. Ne reste que `isValidXrplAddress`. |
| `utils/currency.js` | 40 | Décodage hex XRPL → code 3 lettres. | Propre |
| `utils/memoMetrics.js` | 52 | Métriques memos (comptage, catégorisation). | Propre |
| `utils/originPolicy.js` | 71 | CORS policy. | Propre |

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
│   ├── fawazForexFeed.js         # Feed taux Forex
│   ├── xrplClient.js             # Client XRPL
│   ├── xrplPayments.js           # Soumission transactions
│   ├── walletCurrencyLines.js    # Logique currency lines
│   ├── walletOnchainReplay.js    # Replay historique on-chain
│   ├── walletStatement.js        # Construction relevés
│   ├── routes/
│   │   ├── walletRoutes.js       # Routes /wallet/*
│   │   ├── walletHelpers.js      # Helpers partagés (1081 lignes)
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
│   └── originPolicy.js           # CORS
│
├── moonpay-service/              # Service MoonPay dédié :3010
│
├── Xcannes-/                     # Frontend Next.js :2500
│   ├── src/
│   │   ├── pages/
│   │   │   ├── wallet.jsx        # Page wallet
│   │   │   └── api/moonpay/      # API routes MoonPay
│   │   ├── context/              # 4 contextes React
│   │   ├── components/wallet/    # 50+ composants wallet
│   │   │   ├── hooks/            # 25 hooks spécialisés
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

1. Un wallet XRPL vide a besoin de 10 XRP de réserve
2. L'ActivationModal propose 3 options : MoonPay, envoi depuis un autre wallet, demande à un tiers
3. Une fois 10 XRP reçus, la trustline RLUSD est automatiquement installée

#### Relevés

1. L'utilisateur ouvre le statement d'une devise ou global
2. Les transactions sont fetchées depuis `/wallet/statement` avec pagination
3. Export en impression ou CSV

---

## 5. Problèmes et incohérences

### 5.1 Code mort — Résumé global (~165 éléments)

| Catégorie | Nombre |
|---|---|
| Props mortes dans les composants/modals | **66** |
| Valeurs retournées mortes dans les hooks | **36** |
| Fonctions/variables internes mortes | **~25** |
| Exports backend morts / inutiles | **~25** |
| Routes backend sans consommateur | **5** |
| Fichier potentiellement entièrement mort | **1** (XcannesWSContext) |

### 5.2 Code dupliqué

1. **`xcannesMemoSchemas.js`** existe en **deux copies** : `utils/` (backend) et `Xcannes-/src/utils/` (frontend). Les builders memo sont exportés des deux côtés mais seul le front les utilise.
2. **`STATEMENT_LAYOUTS`** est défini dans `statementShared.js` ET dans `GlobalStatement.jsx` avec des valeurs différentes (max-widths plus larges pour Global). ✅ Nettoyé — les 3 layouts morts (`dex-desktop`, `dex-mobile`, `default`) supprimés des deux copies. Ne restent que `full` + `inline-desktop`.
3. ~~**`CURRENCY_FLAGS`** existe dans `marketConstants.js` (mort) et `statementShared.js` (vivant).~~ — ✅ Corrigé — copie morte supprimée de `marketConstants.js`.

### 5.3 Bugs possibles

1. **`isFxConversion()`** dans `walletSpread.js` : La condition `return b !== "RLUSD" || q !== "RLUSD"` est toujours vraie à ce point (puisque les cas XRP et RLUSD sont déjà filtrés). La logique fonctionne correctement par accident grâce au guard précoce, mais l'expression finale est trompeuse.

2. ~~**Doublon `'RLUSD'`** dans l'initialisation du Set (`xcannesMemoSchemas.js` L24)~~ — ✅ Corrigé.

3. **`walletStatement.js`** : La variable `kind` est calculée mais jamais lue — indique possiblement une condition manquante dans la logique de movement delta.

### 5.4 Fonctions incomplètes

1. **Système "wallet label required"** — Commenté dans `useWalletNavigation` et `useWalletLabel`. Le code est prêt mais désactivé : *"Label requirement disabled — will be re-enabled later"*. Les 7 exports morts de `useWalletLabel` sont des vestiges de ce feature.

2. **`handleExportCsv`** — Défini dans CurrencyStatement et GlobalStatement (~100 lignes de code) mais aucun bouton CSV dans le UI. Le feature a été retiré de l'interface mais pas du code.

3. **Routes session** (`POST /session/connect` et `/session/disconnect`) — Le code backend existe avec gestion de tokens de session, mais le frontend ne les appelle jamais. Le système de sessions backend semble avoir été abandonné au profit de la gestion locale (localStorage + relay).

### 5.5 Problèmes de sécurité

1. **Pas de risque sur les clés privées** — bien conçu. Le seed ne quitte jamais le mobile/PWA. Seuls des tx_blob signés transitent.

2. **Challenges relay en mémoire** — Les challenges sont stockés en RAM (pas en DB), avec un TTL. En cas de restart du serveur, tous les challenges actifs sont perdus. C'est acceptable pour un système non-custodial, mais pourrait poser problème en haute disponibilité.

3. **Rate limiters** — Présents sur toutes les routes, bien configurés.

4. **CORS** — Géré via `originPolicy.js`, strictement configuré.

---

## 6. Plan pour finaliser le wallet

### Phase A — Nettoyage immédiat (1-2 jours)

| # | Action | Impact |
|---|---|---|
| A1 | Supprimer les ~66 props mortes dans les modals/composants | Lisibilité |
| A2 | Nettoyer `useWalletLabel` (supprimer les 7 exports morts + state zombi) | Lisibilité + perf |
| A3 | Nettoyer `WalletDashboard.jsx` (import mort + 8 destructurations mortes) | Lisibilité |
| A4 | Supprimer le bloc `{false && …}` dans `WalletSettingsDropdown` | Code mort |
| A5 | ✅ Fait — Suppression complète du système de layouts DEX morts : 3 layouts (`dex-desktop`, `dex-mobile`, `default`) + `resolveWalletLayout()` + prop `variant` + `isFullPageView` + `showOpenFullWallet` + `withHardNavFallback` (94L) + `isFullPage`/`statementVariant` propagés dans 12 fichiers. | -250+ lignes |
| A6 | ✅ Fait — 4 fonctions mortes supprimées de `xrplMemo.js` | -47 lignes |
| A7 | ✅ Fait — `POPULAR_PAIRS` + `CURRENCY_FLAGS` supprimées de `marketConstants.js` | -61 lignes |
| A8 | ✅ Fait — `handleExportCsv` supprimé de GlobalStatement (-58 lignes) et CurrencyStatement (-66 lignes). | -124 lignes |
| A9 | ✅ Fait — 16 retours morts supprimés de `useCurrencyStatementData` (24 → 7 propriétés) | -50 lignes |

### Phase B — Refactoring structurel (3-5 jours)

| # | Action | Impact |
|---|---|---|
| B1 | Décider du sort de `XcannesWSContext` — supprimer ou centraliser | Architecture |
| B2 | Fusionner les 2 copies de `xcannesMemoSchemas.js` | Maintien |
| B3 | Supprimer les 5 routes backend mortes ou les documenter | Clarté |
| B4 | Découper `walletHelpers.js` (1081L) en modules thématiques | Maintien |
| B5 | Supprimer les 3 props fantômes (`isPreviewMode`, `isWalletActivated`, `hasRlusdTrustline`) à la source dans `useWalletModalProps` | -40 props |
| B6 | ✅ Fait — 2 exports internes dé-exportés dans `walletSpread.js` | Clarté |

### Phase C — Features à finaliser (1-2 semaines)

| # | Action | Impact |
|---|---|---|
| C1 | Décider : activer le système "wallet label required" ou le supprimer définitivement | Feature complete |
| C2 | Décider : rétablir le bouton export CSV dans les statements ou supprimer le code | Feature complete |
| C3 | Décider : activer les routes session backend ou confirmer le mode stateless | Architecture |
| C4 | Implémenter `deleteAddress` dans l'UI des adresses sauvegardées | UX |
| C5 | Implémenter `clearAllPayreqs` dans l'UI | UX |
| C6 | Ajouter le bouton Déconnecter dans `WalletSettingsDropdown` | UX |

### Phase D — Optimisations (continu)

| # | Action | Impact |
|---|---|---|
| D1 | ✅ Fait — 9 stats mortes supprimées de `useCurrencyStatementData` (bloc entier supprimé) | Perf |
| D2 | Remplacer `getFxSource` vestigial par une constante `"FAWAZ"` | Clarté |
| D3 | ✅ Fait — 32 exports nettoyés dans `walletHelpers.js` (19 restants) | Maintien |

---

## 7. Nettoyage du code

### Fichiers à supprimer

| Fichier | Raison |
|---|---|
| `XcannesWSContext.js` | 0 consommateurs (à confirmer le rôle d'init WS) |

### Fichiers à fusionner

| Source | Cible | Raison |
|---|---|---|
| `utils/xcannesMemoSchemas.js` (backend) | Garder une seule copie, importer côté front via un alias | Doublon parfait |

### Fichiers à découper

| Fichier | Proposition |
|---|---|
| `walletHelpers.js` (1081L) | → `walletReplayHelpers.js` (~400L), `walletStatementHelpers.js` (~300L), `walletConstants.js` (~100L), `walletRateLimiters.js` (~100L). Sessions supprimées — plus besoin de `walletSession.js`. |

### Props à retirer en masse (pattern transversal)

Retirer `isPreviewMode`, `isWalletActivated`, `hasRlusdTrustline` du spread dans `useWalletModalProps.js` → supprime automatiquement ~40 props mortes dans les 10 modals en aval.

### Structure propre proposée

```
components/wallet/
├── WalletDashboard.jsx          # Hub (nettoyé)
├── WalletConnectScreen.jsx      # OK
├── WalletConnectButton.jsx      # OK
├── WalletRelayQRModal.jsx       # OK
├── walletDashboardConfig.js     # Nettoyer isFullPage
├── hooks/                       # 25 hooks (nettoyer useWalletLabel)
├── components/                  # 11 UI (nettoyer Footer, Settings)
├── modals/                      # 13 modals (retirer props mortes)
├── statements/                  # 8 statements (retirer handleExportCsv)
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

- **Auto-lock** : le wallet se déconnecte automatiquement si vous changez d'onglet ou après 5 min d'inactivité
- **Aucune clé privée en ligne** : votre seed est stocké uniquement sur votre téléphone, protégé par Face ID ou PIN
- **Le serveur ne peut RIEN signer** : il ne fait que relayer des transactions déjà signées par votre téléphone
- **Sessions éphémères** : chaque connexion crée un challenge unique avec une durée de vie limitée
