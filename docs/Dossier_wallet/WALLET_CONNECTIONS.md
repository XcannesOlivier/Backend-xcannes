# 📌 Document 6 — Carte des connexions

> **Statut** : note (très détaillé). Point d’entrée : `../../INDEX.md`.
>
> **But** : savoir exactement quels fichiers sont liés entre eux, pour que quand tu touches à un fichier, tu saches immédiatement ce que ça risque de casser.  
> **Analogie** : c'est le tableau électrique de la maison — chaque fil est tracé, chaque disjoncteur identifié.

---

## Comment lire ce document

Pour chaque fichier important, tu trouveras :

- **« Utilise »** = les fichiers dont il a besoin pour fonctionner (ses fournisseurs)
- **« Utilisé par »** = les fichiers qui dépendent de lui (ses clients)

**Règle d'or** : plus un fichier a de clients (« Utilisé par »), plus il faut faire attention quand on le modifie. On les appelle des **fichiers à fort impact**.

---

## Table des matières

1. [Zone Serveur — Vue d'ensemble](#1-zone-serveur--vue-densemble)
2. [Zone Serveur — Connexions détaillées](#2-zone-serveur--connexions-détaillées)
3. [Zone Site web — Vue d'ensemble](#3-zone-site-web--vue-densemble)
4. [Zone Site web — Connexions détaillées](#4-zone-site-web--connexions-détaillées)
5. [Zone Mobile — Connexions](#5-zone-mobile--connexions)
6. [Zone MoonPay — Connexions](#6-zone-moonpay--connexions)
7. [Ponts entre les zones](#7-ponts-entre-les-zones)
8. [Fichiers à fort impact — Classement](#8-fichiers-à-fort-impact--classement)
9. [Guide pratique — « Je veux modifier… »](#9-guide-pratique--je-veux-modifier)

---

## 1. Zone Serveur — Vue d'ensemble

```mermaid
graph TD
  subgraph "Programmes serveur"
    API[apiServer :3001]
    WS[websocketEnhanced :3002]
    MKT[marketDataAPI :3003]
    FAWAZ[fawazForexFeed]
  end

  subgraph "Routes"
    WR[walletRoutes]
    CR[convertRoutes]
    CLR[currencyLinesRoutes]
    AR[activationRoutes]
    XQR[xrplQuoteRoutes]
    XSR[xrplSwapRoutes]
    WRR[walletRelayRouter]
  end

  subgraph "Modules métier"
    WRH[walletReplayHelpers]
    WH[walletHelpers]
    WC[walletConstants]
    WRL[walletRateLimiters]
    WDB[walletDbHelpers]
    WT[walletTrustlines]
  end

  subgraph "Services cœur"
    XC[xrplClient]
    XP[xrplPayments]
    WST[walletStatement]
    WCL[walletCurrencyLines]
    WOR[walletOnchainReplay]
    DQ[xrplDexQuote]
    BK[xrplRlusdXrpBook]
    SE[xrplSwapExecution]
  end

  subgraph "Boîte à outils"
    CUR[currency.js]
    XH[xrplHelpers]
    XMS[xcannesMemoSchemas]
    MM[memoMetrics]
    OP[originPolicy]
    CC[cacheClient]
    MC[mongoClient]
    FEC[fawazExcluded]
    AS[async.js]
  end

  API --> WR & CR & CLR & AR & XQR & XSR & WRR
  API --> XC & CC & OP & WC & AS
  WS --> XC & XH & XP & CC & AS & OP
  MKT --> MC & FEC & OP
  FAWAZ --> MC & FEC

  WR --> CUR & XC & WH
  CR --> WH
  CLR --> WH & CC
  AR --> XMS & XC & WH & CUR
  XQR --> DQ & BK & WH & WC
  XSR --> XC & DQ & BK & SE & WH & WC & WT
  WRR --> CC & WRL

  WH --> WC & WRL & WDB & WRH & XH & CUR
  WRH --> XC & XP & CUR & WCL & WST & WOR & WC & CC

  XC --> AS
  XP --> CUR
  WST --> CUR
  WCL --> CUR
  WOR --> XMS & MM & CUR
  XMS --> CUR
  WDB --> XH
  WRL --> WC
  WT --> WC & CUR
```

> **Comment lire** : les flèches vont de « celui qui appelle » vers « celui qui est appelé ».  
> Exemple : `apiServer` → `walletRoutes` signifie que apiServer charge et utilise walletRoutes.

---

## 2. Zone Serveur — Connexions détaillées

### Boîte à outils (fichiers utilitaires)

| Fichier | Utilise | Utilisé par |
|---------|---------|-------------|
| **currency.js** | *(rien — autonome)* | xrplPayments, walletStatement, walletCurrencyLines, walletOnchainReplay, xcannesMemoSchemas, walletRoutes, activationRoutes, walletConstants, walletHelpers, walletReplayHelpers, moonpayTransactionNormalization |
| **xrplHelpers.js** | *(rien)* | websocketEnhanced, walletDbHelpers, walletHelpers |
| **xcannesMemoSchemas.js** | currency.js | walletOnchainReplay, activationRoutes |
| **memoMetrics.js** | *(rien)* | walletOnchainReplay |
| **originPolicy.js** | *(rien)* | apiServer, websocketEnhanced, marketDataAPI |
| **cacheClient.js** | *(rien)* | apiServer, websocketEnhanced, currencyLinesRoutes, walletRelayRouter, walletReplayHelpers |
| **mongoClient.js** | *(rien)* | marketDataAPI, fawazForexFeed |
| **fawazExcludedCurrencies.js** | *(rien)* | marketDataAPI, fawazForexFeed |
| **async.js** | *(rien)* | apiServer, websocketEnhanced, xrplClient |

### Services cœur

| Fichier | Utilise | Utilisé par |
|---------|---------|-------------|
| **xrplClient.js** | async.js | apiServer, websocketEnhanced, walletRoutes, activationRoutes, walletReplayHelpers |
| **xrplPayments.js** | currency.js | websocketEnhanced, walletReplayHelpers |
| **walletStatement.js** | currency.js | walletReplayHelpers |
| **walletCurrencyLines.js** | currency.js | walletReplayHelpers |
| **walletOnchainReplay.js** | xcannesMemoSchemas, memoMetrics, currency.js | walletReplayHelpers |
| **xrplDexQuote.js** | currency.js | xrplQuoteRoutes, xrplSwapRoutes, xrplRlusdXrpBook, xrplSwapExecution |
| **xrplRlusdXrpBook.js** | xrplClient, currency.js, xrplDexQuote | xrplQuoteRoutes, xrplSwapRoutes |
| **xrplSwapExecution.js** | currency.js, xrplDexQuote | xrplSwapRoutes |

### Routes et modules intermédiaires

| Fichier | Utilise | Utilisé par |
|---------|---------|-------------|
| **walletRoutes.js** | currency.js, xrplClient, walletHelpers | apiServer |
| **convertRoutes.js** | walletHelpers | apiServer |
| **currencyLinesRoutes.js** | walletHelpers, cacheClient | apiServer |
| **activationRoutes.js** | xcannesMemoSchemas, xrplClient, walletHelpers, currency.js | apiServer |
| **xrplQuoteRoutes.js** | walletHelpers, walletConstants, xrplDexQuote, xrplRlusdXrpBook | apiServer |
| **xrplSwapRoutes.js** | walletHelpers, walletConstants, walletTrustlines, xrplClient, xrplDexQuote, xrplRlusdXrpBook, xrplSwapExecution | apiServer |
| **walletRelayRouter.js** | cacheClient, walletRateLimiters | apiServer |
| **walletHelpers.js** | walletConstants, walletRateLimiters, walletDbHelpers, walletReplayHelpers, xrplHelpers, currency.js | walletRoutes, convertRoutes, currencyLinesRoutes, activationRoutes, xrplQuoteRoutes, xrplSwapRoutes |
| **walletReplayHelpers.js** | xrplClient, xrplPayments, currency.js, walletCurrencyLines, walletStatement, walletOnchainReplay, walletConstants, cacheClient | walletHelpers |
| **walletConstants.js** | currency.js | walletHelpers, walletRateLimiters, walletReplayHelpers, apiServer |
| **walletRateLimiters.js** | walletConstants | walletHelpers, walletRelayRouter |
| **walletDbHelpers.js** | xrplHelpers | walletHelpers |
| **walletTrustlines.js** | walletConstants, currency.js | activationRoutes, xrplSwapRoutes |

---

## 3. Zone Site web — Vue d'ensemble

```mermaid
graph TD
  subgraph "Page principale"
    WD[WalletDashboard]
  end

  subgraph "Conteneurs de modales"
    DM[DesktopModals]
    MM[MobileModals]
  end

  subgraph "Composants visuels"
    HDR[Header]
    ACT[ActionRow]
    TKL[TokenList]
    TKR[TokenRow]
    FTR[Footer]
    PPR[PendingPayreqs]
    RB[ReconciliationBanner]
    TO[ToastOverlay]
    PCS[PreferredCurrencySelector]
    SD[SettingsDropdown]
    SUD[SetupDropdown]
    QRS[QRScanner]
  end

  subgraph "Modales"
    SEND[SendModal]
    RECV[ReceiveModal]
    SWAP[SwapModal]
    CASH[CashModal<br/>→ MoonPay + Topper]
    STMT[StatementModals<br/>→ Currency + Global]
    ACTM[ActivationModal]
    ARQM[ActivationRequestModal]
    INFO[InfoModal]
    TPM[ProgressModal]
  end

  subgraph "Hooks métier"
    hSO[useSendOrchestrator]
    hSW[useSwapOrchestrator]
    hCL[useCurrencyLines]
    hTK[useWalletTokens]
    hRU[useRlusdPerUnitRates]
    hPC[usePreferredCurrency]
    hRC[useReconciliation]
    hAC[useWalletActivation]
    hIT[useIncomingToast]
  end

  subgraph "Utilitaires partagés"
    CFG[walletDashboardConfig]
    WMT[walletModalTokens]
    CTX[WalletContext]
    API[xcannesApi]
    WSC[xcannesWebSocket]
    RC[runtimeConfig]
    WSP[walletSpread]
    XRM[xrplMemo]
    XRP[xrpl utils]
    MKC[marketConstants]
  end

  WD --> DM & MM & TPM
  WD --> HDR & ACT & TKL & TKR & PPR & RB & TO
  WD --> CTX & CFG & RC
  WD --> hSO & hSW & hCL & hTK & hRU & hPC & hRC & hAC & hIT

  DM --> SEND & RECV & SWAP & CASH & STMT & ACTM & ARQM & INFO & QRS
  MM --> SEND & RECV & SWAP & CASH & STMT & ACTM & ARQM & INFO & QRS

  hSO --> hSF[useSendForm] & hSA[useSavedAddresses] & hPS[usePayreqStorage] & hPRS[usePaymentRequestScanner] & hST[useSendTransaction]
  hSW --> hSC[useSwapConversion]

  hST --> WSP & XRM
  hSC --> API & WSP & XRM
  hRC --> WSP & XRM
  hAC --> XRP & WSP & XRM
  hRU --> API
  hPC --> API

  SWAP --> WSP & MKC & CFG
  SEND --> CFG & QRS
  RECV --> XRP & CFG
  TKR --> MKC & CFG

  API --> RC
  WSC --> RC
```

---

## 4. Zone Site web — Connexions détaillées

### Fichiers de configuration et contexte

| Fichier | Utilise | Utilisé par |
|---------|---------|-------------|
| **walletDashboardConfig.js** | *(rien)* | **~20+ fichiers** (wallet + statements + hooks + MoonPay + tests/demo) : WalletDashboard, MoonPayBuyModal, MoonPaySellModal, WalletDashboardReceiveModal, WalletDashboardSendModal, WalletDashboardSwapModal, WalletPendingPayreqs, PreferredCurrencySelector, WalletSetupDropdown, useAugmentedCurrencyLines, useTokenDisplayLabels, useUsdTotalLabel, useWalletTokens, useWalletRecentActivityBanner, CurrencyStatement, GlobalStatement, useCurrencyStatementFormatters, movementUtils, + tests/demo |
| **walletModalTokens.js** | *(rien)* | WalletDashboardReceiveModal, WalletDashboardSendModal, WalletDashboardSwapModal |
| **WalletContext.js** | NativeWalletContext, PwaEmbeddedContext | WalletConnectButton, WalletConnectScreen, WalletDashboard, WalletRelayQRModal, WalletSettingsDropdown |
| **runtimeConfig.js** | *(rien)* | WalletDashboard, StatementModals, useWalletCurrencyLines, useWalletIncomingToast, useStatementWalletLabel, useWalletCore, xcannesApi, xcannesWebSocket |
| **xcannesApi.js** | runtimeConfig, lruCache | usePreferredCurrency, useRlusdPerUnitRates, useSwapConversion |
| **xcannesWebSocket.js** | runtimeConfig | useWalletCore |
| **walletStatementCache.js** | *(rien)* | StatementModals, useWalletCore |

### Utilitaires partagés

| Fichier | Utilise | Utilisé par |
|---------|---------|-------------|
| **walletSpread.js** | xrpl utils | SwapModal, useReconciliation, useSendTransaction, useSwapConversion, useWalletActivation |
| **xrplMemo.js** | xcannesMemoSchemas (front) | useReconciliation, useSendTransaction, useSwapConversion, useWalletActivation |
| **xrpl.js** (utils front) | *(rien)* | ReceiveModal, useWalletActivation, walletSpread, useWalletCore |
| **marketConstants.js** | *(rien)* | MoonPayBuyModal, SwapModal, TokenRow, useTokenDisplayLabels, CurrencyStatement, useCurrencyStatementFormatters |
| **statementExport.js** | *(rien)* | CurrencyStatement, GlobalStatement, useStatementDocHash |
| **currencyDescriptions.js** | *(rien)* | TokenRow, CurrencyStatement, GlobalStatement |
| **useModalTransition.js** | *(rien)* | **13 modales et composants** (quasi toutes les modales + QRScanner) |

### Hooks — Orchestrateurs

| Hook | Utilise | Utilisé par |
|------|---------|-------------|
| **useWalletSendOrchestrator** | useSendForm, useSavedAddresses, usePayreqStorage, usePaymentRequestScanner, useSendTransaction | WalletDashboard |
| **useWalletSwapOrchestrator** | useSwapConversion | WalletDashboard |
| **useSwapConversion** | xcannesApi, walletSpread, xrplMemo | useWalletSwapOrchestrator |
| **useSendTransaction** | walletSpread, xrplMemo | useWalletSendOrchestrator |
| **useReconciliation** | xrplMemo, walletSpread | WalletDashboard |
| **useWalletActivation** | xrpl utils, xrplMemo, walletSpread | WalletDashboard |
| **useWalletCurrencyLines** | runtimeConfig | WalletDashboard |
| **usePreferredCurrency** | xcannesApi | WalletDashboard |
| **useRlusdPerUnitRates** | xcannesApi | WalletDashboard |
| **useWalletCore** | runtimeConfig, xcannesWebSocket, walletStatementCache, xrpl utils | WalletContext (fournit les données à tout le dashboard) |

### Composants — Qui utilise quoi

| Composant | Dépend de (local) |
|-----------|-------------------|
| **WalletDashboard** | WalletContext, runtimeConfig, walletDashboardConfig, TransactionProgressModal, 8 sous-composants, DesktopModals, MobileModals, **21 hooks** |
| **WalletDesktopModals** | QRScanner, 10 modales |
| **WalletMobileModals** | QRScanner, SaveAddressPrompt, 10 modales |
| **WalletDashboardSendModal** | TokenAmountInput, SwipeConfirmButton, ModalSelect, QRScanner, walletDashboardConfig, walletModalTokens, qrImage |
| **WalletDashboardSwapModal** | TokenAmountInput, SwipeConfirmButton, ModalSelect, WalletCurrencySelector, walletSpread, marketConstants, walletDashboardConfig, walletModalTokens |
| **WalletDashboardReceiveModal** | SwipeConfirmButton, ModalSelect, xrpl utils, walletDashboardConfig, walletModalTokens |
| **CurrencyStatement** | currencyDescriptions, marketConstants, statementExport, StatementMonthSelect, walletDashboardConfig, statementShared, 4 hooks statement |
| **GlobalStatement** | statementExport, currencyDescriptions, StatementMonthSelect, walletDashboardConfig, statementShared, 2 hooks statement |

---

## 5. Zone Mobile — Connexions

L'app mobile a une architecture très simple : un fichier d'entrée, un navigateur, 7 écrans, 5 services. Les services sont des « feuilles » — ils n'appellent aucun autre fichier local.

```mermaid
graph TD
  APP[App.js] --> NAV[AppNavigator]

  NAV --> WEL[WelcomeScreen]
  NAV --> CRE[CreateWalletScreen]
  NAV --> BAK[BackupScreen]
  NAV --> IMP[ImportScreen]
  NAV --> UNL[UnlockScreen]
  NAV --> SCN[ScannerScreen]
  NAV --> SET[SettingsScreen]

  CRE --> ws[walletService]
  CRE --> ks[keychainService]
  CRE --> bs[biometricService]

  IMP --> ws
  IMP --> ks
  IMP --> bs

  SCN --> ws
  SCN --> ks
  SCN --> rs[relayService]
  SCN --> bs

  SET --> ss[settingsService]
  SET --> ks
  SET --> bs
  SET --> rs

  UNL --> ks
  UNL --> bs
  UNL --> ws
  UNL --> rs
  UNL --> ss
```

### Détail des connexions

| Fichier | Utilise | Utilisé par |
|---------|---------|-------------|
| **App.js** | AppNavigator | *(point d'entrée)* |
| **AppNavigator.js** | 7 écrans | App.js |
| **walletService.js** | *(rien — utilise `xrpl` externe)* | CreateWalletScreen, ImportScreen, ScannerScreen, UnlockScreen |
| **keychainService.js** | *(rien — utilise `react-native-keychain`)* | CreateWalletScreen, ImportScreen, ScannerScreen, SettingsScreen, UnlockScreen |
| **biometricService.js** | *(rien — utilise `react-native-biometrics`)* | CreateWalletScreen, ImportScreen, ScannerScreen, SettingsScreen, UnlockScreen |
| **relayService.js** | *(rien — utilise `fetch` natif)* | ScannerScreen, SettingsScreen, UnlockScreen |
| **settingsService.js** | *(rien — utilise `react-native-keychain`)* | SettingsScreen, UnlockScreen |
| **WelcomeScreen.js** | *(rien)* | AppNavigator |
| **BackupScreen.js** | *(rien — utilise `route.params`)* | AppNavigator |
| **CreateWalletScreen.js** | walletService, keychainService, biometricService | AppNavigator |
| **ImportScreen.js** | walletService, keychainService, biometricService | AppNavigator |
| **ScannerScreen.js** | walletService, keychainService, relayService, biometricService | AppNavigator |
| **UnlockScreen.js** | keychainService, biometricService, walletService, relayService, settingsService | AppNavigator |
| **SettingsScreen.js** | settingsService, keychainService, biometricService, relayService | AppNavigator |

---

## 6. Zone MoonPay — Connexions

```mermaid
graph TD
  SRV[server.js :3010] --> BR[buy.routes]
  SRV --> WHR[webhook.routes]
  SRV --> CFG[moonpay.config]
  SRV --> LOG[logger]
  SRV --> ERR[errorHandler]

  BR --> BC[buyController]
  WHR --> WHC[webhookController]

  BC --> MPC[moonpayClient]
  BC --> MT[moonpayTransaction model]
  BC --> LOG
  BC --> ERR

  WHC --> MPC
  WHC --> MT
  WHC --> WHL[webhookLog model]
  WHC --> NRM[moonpayTransactionNorm.]
  WHC --> LOG
  WHC --> ERR

  MPC --> CFG
  MPC --> LOG
  MPC --> ERR

  LOG --> CFG
  ERR --> LOG

  NRM -.->|pont cross-zone| CUR[utils/currency.js<br/>racine du projet]
```

| Fichier | Utilise | Utilisé par |
|---------|---------|-------------|
| **server.js** | moonpay.config, logger, errorHandler, buy.routes, webhook.routes | *(point d'entrée)* |
| **moonpay.config.js** | *(rien)* | server.js, moonpayClient, logger |
| **buyController.js** | moonpayClient, moonpayTransaction, logger, errorHandler | buy.routes |
| **webhookController.js** | moonpayClient, moonpayTransaction, webhookLog, moonpayTransactionNormalization, logger, errorHandler | webhook.routes |
| **moonpayClient.js** | moonpay.config, logger, errorHandler | buyController, webhookController |
| **logger.js** | moonpay.config | server.js, buyController, webhookController, moonpayClient, webhook.routes, errorHandler |
| **errorHandler.js** | logger | server.js, buyController, webhookController, moonpayClient |
| **moonpayTransactionNormalization.js** | **utils/currency.js** *(racine)* | webhookController |

---

## 7. Ponts entre les zones

Ces fichiers ou mécanismes créent des liens entre les zones. Ce sont des « passages frontières ».

| Pont | De → Vers | Mécanisme | Fichiers concernés |
|------|-----------|-----------|--------------------|
| **API REST** | Site web → Serveur | Appels HTTP vers `:3001` | Frontend : `xcannesApi.js`, `runtimeConfig.js`, `useWalletCurrencyLines`, `useStatementWalletLabel`, `usePreferredCurrency`, `useRlusdPerUnitRates`, `useSwapConversion` → Serveur : `apiServer.js` → routes |
| **WebSocket** | Site web ↔ Serveur | Connexion persistante | Frontend : `xcannesWebSocket.js` → `useWalletCore` ↔ Serveur : `websocketEnhanced.js` |
| **Relay** | Mobile → Serveur → Site web | QR code + API relay | Mobile : `relayService.js`, `ScannerScreen` → Serveur : `walletRelayRouter.js` → Frontend : `WalletContext`, `WalletRelayQRModal` |
| **MoonPay** | Site web → MoonPay service | Appels HTTP vers `:3010` | Frontend : `MoonPayBuyModal`, `MoonPaySellModal` → MoonPay : `server.js` → routes |
| **currency.js partagé** | MoonPay → Racine | Require cross-dossier | `moonpayTransactionNormalization.js` → `utils/currency.js` |
| **Redis Pub/Sub** | Serveur ↔ Serveur | Messages inter-processus | `cacheClient.js` utilisé par apiServer et websocketEnhanced |
| **MongoDB** | Serveur & MoonPay | Base de données commune | Serveur : `mongoClient.js` (DBs configurées via `MONGODB_DB_NAME` / `MONGODB_WALLET_DB_NAME`) / MoonPay : `mongoose` (DB selon `MONGODB_URI`, défaut `test` si aucune DB n’est précisée) |
| **XRPL Mainnet** | Serveur & Mobile | WebSocket blockchain | Serveur : `xrplClient.js` / Mobile : `walletService.js` (via lib `xrpl`) |

---

## 8. Fichiers à fort impact — Classement

Plus un fichier a de dépendants (« Utilisé par »), plus il est risqué à modifier. Voici le classement :

### 🔴 Impact critique (10+ dépendants)

| Fichier | Zone | Nb dépendants | Risque si modifié |
|---------|------|:------------:|-------------------|
| **walletDashboardConfig.js** | Site web | ~20+ | Tout le dashboard, toutes les modales, hooks d'affichage, statements (+ tests/demo) |
| **useModalTransition.js** | Site web | ~25+ | Modales, QR scanner, composants UI (+ demo) |
| **currency.js** | Serveur | ~15+ | Traitement des devises (serveur + MoonPay + tests) |

### 🟠 Impact fort (5-9 dépendants)

| Fichier | Zone | Nb dépendants | Risque si modifié |
|---------|------|:------------:|-------------------|
| **runtimeConfig.js** | Site web | 8 | Toutes les connexions API et WebSocket coupées |
| **cacheClient.js** | Serveur | 5 | Cache Redis : impact sur API, WebSocket, relay, replay |
| **walletSpread.js** | Site web | 5 | Envoi, conversion, réconciliation, activation cassés |
| **WalletContext.js** | Site web | 5 | Plus de session wallet sur tout le site |
| **xrplClient.js** | Serveur | 5 | Plus de communication avec la blockchain |
| **marketConstants.js** | Site web | 6 | Icônes crypto absentes partout |
| **xrplMemo.js** | Site web | 4+hooks | Memos de transaction malformés |
| **xrpl.js** (utils front) | Site web | 4 | Décodage devises et adresses cassé |
| **walletHelpers.js** | Serveur | 4 | Toutes les routes API cassées |
| **keychainService.js** | Mobile | 5 | Impossible de sauver/lire les clés |
| **walletService.js** | Mobile | 4 | Impossible de créer/importer/signer |
| **biometricService.js** | Mobile | 5 | Authentification biométrique hors service |
| **logger.js** | MoonPay | 6 | Plus de logs MoonPay, erreurs en cascade |

### 🟡 Impact modéré (3-4 dépendants)

| Fichier | Zone | Nb dépendants |
|---------|------|:------------:|
| originPolicy.js | Serveur | 3 |
| xrplHelpers.js | Serveur | 3 |
| async.js | Serveur | 3 |
| mongoClient.js | Serveur | 2 |
| walletConstants.js | Serveur | 4 |
| walletRateLimiters.js | Serveur | 2 |
| walletModalTokens.js | Site web | 4 |
| xcannesApi.js | Site web | 3 |
| relayService.js | Mobile | 3 |
| settingsService.js | Mobile | 2 |
| statementExport.js | Site web | 3 |
| currencyDescriptions.js | Site web | 3 |
| moonpay.config.js | MoonPay | 3 |
| errorHandler.js | MoonPay | 4 |

### 🟢 Impact faible (1-2 dépendants)

Les écrans mobiles, les composants visuels simples (Footer, ActionRow, TokenList…), les modèles MongoDB — modifier ces fichiers n'affecte qu'eux-mêmes ou leur parent direct.

---

## 9. Guide pratique — « Je veux modifier… »

### Scénario 1 : Je veux changer le format d'affichage d'un montant

| Étape | Action |
|-------|--------|
| 1 | Ouvre `walletDashboardConfig.js` → fonction `formatAmountWithSymbol` |
| 2 | ⚠️ **17 fichiers** utilisent cette config — teste le dashboard, toutes les modales, les relevés |
| 3 | Côté serveur, l'affichage des montants utilise `currency.js` → `normalizeCurrencyCode` (11 fichiers impactés) |

### Scénario 2 : Je veux ajouter une nouvelle devise

| Étape | Action |
|-------|--------|
| 1 | Ajoute la devise dans `walletDashboardConfig.js` → `WALLET_ACCEPTED_TOKENS` |
| 2 | Ajoute l'icône dans `marketConstants.js` → `CRYPTO_ICONS` |
| 3 | Ajoute la description dans `currencyDescriptions.js` |
| 4 | Si c'est un token XRPL, vérifie `xrpl.js` → `XRPL_KNOWN_ISSUERS` |
| 5 | Si exclue de Fawaz, ajoute dans `fawazExcludedCurrencies.js` |
| 6 | Impactés : TokenRow, SwapModal, modales Buy/Sell, relevés |

### Scénario 3 : Je veux modifier le protocole relay (QR code)

| Étape | Action |
|-------|--------|
| 1 | Mobile : `relayService.js` → fonctions `fetchChallenge`, `submitConnect`, `submitTransaction` |
| 2 | Serveur : `walletRelayRouter.js` → routes `/wallet-relay/*` |
| 3 | Site web : `WalletContext.js` (réception), `WalletRelayQRModal.jsx` (affichage QR) |
| 4 | ⚠️ Les 3 zones doivent rester synchronisées — si tu changes le format du message relay, il faut modifier les 3 en même temps |

### Scénario 4 : Je veux modifier la logique d'envoi d'argent

| Étape | Action |
|-------|--------|
| 1 | Construction de la transaction : `useSendTransaction.js` → utilise `walletSpread.js` + `xrplMemo.js` |
| 2 | Orchestration du formulaire : `useWalletSendOrchestrator.js` → compose 5 hooks |
| 3 | Interface : `WalletDashboardSendModal.jsx` |
| 4 | Serveur (signature relay) : `walletRelayRouter.js` → `ScannerScreen.js` (mobile signe) |
| 5 | Fichiers partagés à ne pas casser : `walletSpread.js` (5 dépendants), `xrplMemo.js` (4 dépendants) |

### Scénario 5 : Je veux modifier le service MoonPay

| Étape | Action |
|-------|--------|
| 1 | Service isolé dans `moonpay-service/` — impact limité au dossier |
| 2 | **Seul pont** : `moonpayTransactionNormalization.js` utilise `utils/currency.js` de la racine |
| 3 | Frontend : `MoonPayBuyModal.jsx` et `MoonPaySellModal.jsx` appellent le service via HTTP |
| 4 | ⚠️ Pas de tests dédiés au service `moonpay-service/` (hors tests de normalisation dans `tests/`) — ajouter des tests avant de modifier |

### Scénario 6 : Je veux toucher à la connexion blockchain (XRPL)

| Étape | Action |
|-------|--------|
| 1 | Serveur : `xrplClient.js` (5 dépendants) — gère la connexion WebSocket au réseau XRPL |
| 2 | Utilise : `async.js` pour les tentatives de reconnexion |
| 3 | Utilisé par : `apiServer`, `websocketEnhanced`, `walletRoutes`, `activationRoutes`, `walletReplayHelpers` |
| 4 | Mobile : `walletService.js` a sa propre connexion XRPL via le package `xrpl` |
| 5 | Les deux sont indépendants — modifier l'un ne casse pas l'autre |

---

## Résumé visuel — Les 3 règles à retenir

1. **🔴 Rouge = attention maximum** : `walletDashboardConfig.js` (17 dépendants), `currency.js` (11), `useModalTransition.js` (13) — ne jamais modifier sans tester largement
2. **🌉 Ponts = synchroniser** : quand tu touches au relay, aux memos, ou aux formats de devise, il faut souvent modifier plusieurs zones en même temps
3. **🟢 Feuilles = sécurité** : les écrans mobiles, les composants visuels simples, les modèles MongoDB — tu peux les modifier sans craindre d'effet domino
