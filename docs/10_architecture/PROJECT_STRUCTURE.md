# Structure du Projet Xcannes DEX

> **Status:** ARCHIVED  
> **Last Reviewed:** 2026-01-13  
> **Superseded By:** `docs/10_architecture/SYSTEM_OVERVIEW.md`  
> **Note:** snapshot généré, peut être obsolète.

*Généré le 13/12/2025 18:20:25*

## Arborescence Complète

```
xcannes-dex
├── 📁 archives
├── 📁 config
│   ├── 📄 pythFeeds.json
│   ├── 📄 settings.example.json
│   └── 📄 settings.json
├── 📁 docs
│   └── 📄 EOD_SUMMARY_FORMAT.md
├── 📁 scripts
│   ├── 📁 data
│   │   ├── 📄 backfillFawazHistory.js
│   │   ├── 📄 backfillPythHistory.js
│   │   ├── 📄 backfillXrplTrades.js
│   │   └── 📄 testBackfillXrpUsd.js
│   ├── 📁 maintenance
│   ├── 📁 monitoring
│   ├── 📄 checkEnv.js
│   ├── 📄 generateProjectStructure.js
│   ├── 📄 smokeTests.js
│   └── 📄 validateConfig.js
├── 📁 services
│   ├── 📄 apiServer.js
│   ├── 📄 fawazForexFeed.js
│   ├── 📄 lightweightTickerService.js
│   ├── 📄 marketDataAPI.js
│   ├── 📄 marketDataHelpers.js
│   ├── 📄 newsFeedService.js
│   ├── 📄 orderbookReader.js
│   ├── 📄 pythFeeds.js
│   ├── 📄 pythPriceFeed.js
│   ├── 📄 tradeHistoryReader.js
│   ├── 📄 websocketEnhanced.js
│   └── 📄 xrplClient.js
├── 📁 tests
├── 📁 utils
│   ├── 📄 cacheClient.js
│   ├── 📄 candlestickGenerator.js
│   ├── 📄 currency.js
│   ├── 📄 mongoClient.js
│   ├── 📄 technicalIndicators.js
│   ├── 📄 tradeTracker.js
│   └── 📄 xrplHelpers.js
├── 📁 Xcannes-
│   ├── 📁 components
│   │   ├── 📁 componentsGlobal
│   │   │   ├── 📁 hooks
│   │   │   │   └── 📄 useWalletLines.js
│   │   │   ├── 📄 FooterPro.jsx
│   │   │   ├── 📄 Header.jsx
│   │   │   ├── 📄 LanguageSwitcher.jsx
│   │   │   ├── 📄 SEOHead.jsx
│   │   │   ├── 📄 SetupPanel.jsx
│   │   │   ├── 📄 TokenAmountInput.jsx
│   │   │   ├── 📄 WalletDashboard.jsx
│   │   │   └── 📄 WSStatus.jsx
│   │   ├── 📁 dex
│   │   │   ├── 📁 ExchangeSections
│   │   │   │   ├── 📁 components
│   │   │   │   │   ├── 📄 ExchangeHeader.jsx
│   │   │   │   │   ├── 📄 PairsListMobile.jsx
│   │   │   │   │   ├── 📄 PairsTableDesktop.jsx
│   │   │   │   │   └── 📄 SearchAndAddBar.jsx
│   │   │   │   ├── 📁 hooks
│   │   │   │   │   ├── 📄 useEodBasePairs.js
│   │   │   │   │   ├── 📄 useEodData.js
│   │   │   │   │   ├── 📄 useEodWsSubscription.js
│   │   │   │   │   └── 📄 useFlashStates.js
│   │   │   │   ├── 📄 constants.js
│   │   │   │   ├── 📄 currencyHelpers.js
│   │   │   │   ├── 📄 displayHelpers.js
│   │   │   │   ├── 📄 ExchangeSection.jsx
│   │   │   │   ├── 📄 sparklineHelpers.js
│   │   │   │   ├── 📄 useCustomPairs.js
│   │   │   │   ├── 📄 useFawazData.js
│   │   │   │   ├── 📄 usePythData.js
│   │   │   │   └── 📄 useXrplData.js
│   │   │   ├── 📁 hooks
│   │   │   │   ├── 📄 useExternalPriceWS.js
│   │   │   │   └── 📄 useTrade.js
│   │   │   ├── 📁 XrplCandleChart
│   │   │   │   ├── 📁 components
│   │   │   │   │   ├── 📄 ChartCanvas.jsx
│   │   │   │   │   ├── 📄 ChartFooter.jsx
│   │   │   │   │   ├── 📄 ChartHeader.jsx
│   │   │   │   │   ├── 📄 FxPairSelector.jsx
│   │   │   │   │   └── 📄 IndicatorsToolbar.jsx
│   │   │   │   ├── 📁 hooks
│   │   │   │   │   ├── 📄 fxEod.js
│   │   │   │   │   ├── 📄 timeframes.js
│   │   │   │   │   ├── 📄 useCurrentCandle.js
│   │   │   │   │   ├── 📄 useLiveTickerData.js
│   │   │   │   │   └── 📄 useMarketData.js
│   │   │   │   ├── 📄 checkChart.cjs
│   │   │   │   ├── 📄 index.jsx
│   │   │   │   ├── 📄 indicators.js
│   │   │   │   ├── 📄 README.md
│   │   │   │   └── 📄 XrplCandleChartRaw.jsx
│   │   │   ├── 📄 DexSidebar.jsx
│   │   │   ├── 📄 InfoFeesPanel.jsx
│   │   │   ├── 📄 MobileTradingTabs.jsx
│   │   │   ├── 📄 NewsFeed.jsx
│   │   │   ├── 📄 OrderbookSidebar.jsx
│   │   │   ├── 📄 TradingLayoutV1A.jsx
│   │   │   ├── 📄 TradingPanel.jsx
│   │   │   └── 📄 WalletSummary.jsx
│   │   ├── 📁 home
│   │   │   ├── 📄 BuyXCSSection.jsx
│   │   │   ├── 📄 FAQSection.jsx
│   │   │   ├── 📄 RoadmapDistributionSection.jsx
│   │   │   ├── 📄 TokenomicsSimplified.jsx
│   │   │   ├── 📄 TrustlineBlock.jsx
│   │   │   ├── 📄 WhyXcannesSection.jsx
│   │   │   └── 📄 XummSecuritySection.jsx
│   │   ├── 📁 marketGlobal
│   │   │   ├── 📄 PriceTicker.jsx
│   │   │   └── 📄 SparklineMini.jsx
│   │   ├── 📁 xumm
│   │   │   ├── 📄 XummConnectButton.jsx
│   │   │   └── 📄 XummQRModal.jsx
│   │   ├── 📄 ChartFooter.jsx
│   │   └── 📄 FxPairSelector.jsx
│   ├── 📁 context
│   │   ├── 📄 XcannesWSContext.js
│   │   └── 📄 XummContext.js
│   ├── 📁 hooks
│   ├── 📁 lib
│   │   ├── 📄 runtimeConfig.js
│   │   ├── 📄 winstonLogger.js
│   │   ├── 📄 xcannesApi.js
│   │   └── 📄 xcannesWebSocket.js
│   ├── 📁 pages
│   │   ├── 📁 api
│   │   │   └── 📄 contact.js
│   │   ├── 📄 _app.jsx
│   │   ├── 📄 _document.js
│   │   ├── 📄 cancel.js
│   │   ├── 📄 contact.jsx
│   │   ├── 📄 dex.jsx
│   │   ├── 📄 disclaimer.jsx
│   │   ├── 📄 index.jsx
│   │   ├── 📄 success.js
│   │   ├── 📄 wallet.jsx
│   │   └── 📄 whitepaper.jsx
│   ├── 📁 public
│   │   ├── 📁 images
│   │   │   ├── 📄 adn.png
│   │   │   ├── 📄 applepay.png
│   │   │   ├── 📄 balance.png
│   │   │   ├── 📄 earthxrpl.png
│   │   │   ├── 📄 mastercard.png
│   │   │   ├── 📄 visa.png
│   │   │   ├── 📄 xrpl.png
│   │   │   ├── 📄 xumm.jpg
│   │   │   └── 📄 Xumm.jpg
│   │   ├── 📁 locales
│   │   │   ├── 📁 ar
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-AE
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-BH
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-DZ
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-EG
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-IQ
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-JO
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-KW
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-LB
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-LY
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-MA
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-MR
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-OM
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-PS
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-QA
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-SD
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-SY
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-TN
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ar-YE
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 bn-BD
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 da-DK
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 de
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 el-GR
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 en
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 es
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 fi-FI
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 fr
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 hi
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 is-IS
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 it
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ja
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ko
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 lb
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 nl
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 no-NO
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 pl-PL
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 pt
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 rm-CH
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ru-RU
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 sv-SE
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 sw-KE
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 th-TH
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 tr-TR
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 ur-PK
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 vi-VN
│   │   │   │   └── 📄 common.json
│   │   │   ├── 📁 wuu
│   │   │   │   └── 📄 common.json
│   │   │   └── 📁 zh
│   │   │       └── 📄 common.json
│   │   ├── 📁 symbols
│   │   │   └── 📄 xcannes.png
│   │   ├── 📄 robots.txt
│   │   └── 📄 sitemap.xml
│   ├── 📁 scripts
│   ├── 📁 styles
│   │   ├── 📄 animations.css
│   │   └── 📄 globals.css
│   ├── 📁 utils
│   │   ├── 📄 marketStats.js
│   │   ├── 📄 marketStructure.js
│   │   └── 📄 xrpl.js
│   ├── 📄 next-i18next.config.js
│   ├── 📄 next.config.js
│   ├── 📄 package-lock.json
│   ├── 📄 package.json
│   ├── 📄 postcss.config.js
│   └── 📄 tailwind.config.js
├── 📄 ecosystem.config.js
├── 📄 package-lock.json
├── 📄 package.json
├── 📄 PROJECT_STRUCTURE.md
└── 📄 project_structure.txt
```

## Statistiques

- **Fichiers**: 192
- **Dossiers**: 84

## Types de Fichiers

| Extension | Nombre |
|-----------|--------|
| .js       |     68 |
| .json     |     54 |
| .jsx      |     48 |
| .png      |      8 |
| .md       |      4 |
| .mjs      |      3 |
| .jpg      |      2 |
| .txt      |      2 |
| .css      |      2 |
| .xml      |      1 |

## Description

Ce projet contient :

### 🔧 Backend (racine)
- **services/** - Services API, websockets, clients XRPL, flux de données
  - `apiServer.js` - Serveur API principal
  - `websocketEnhanced.js` - Serveur WebSocket
  - `xrplClient.js` - Client pour le réseau XRPL
  - `pythPriceFeed.js` - Flux de prix Pyth
  - `fawazForexFeed.js` - Flux Forex
- **utils/** - Utilitaires partagés
  - `mongoClient.js` - Client MongoDB
  - `cacheClient.js` - Gestion du cache
  - `technicalIndicators.js` - Indicateurs techniques
  - `candlestickGenerator.js` - Génération de chandeliers
- **scripts/** - Scripts de maintenance
  - `data/` - Scripts de backfill de données
  - `maintenance/` - Maintenance système
  - `monitoring/` - Monitoring
- **config/** - Fichiers de configuration
- **tests/** - Tests unitaires et d'intégration

### 🎨 Frontend (Xcannes-/)
Application **Next.js** avec React

- **pages/** - Pages Next.js
  - `index.jsx` - Page d'accueil
  - `dex.jsx` - Page DEX
  - `wallet.jsx` - Page portefeuille
  - `api/` - Routes API
- **components/** - Composants React
  - `dex/` - Composants DEX (trading, orderbook, graphiques)
  - `home/` - Composants page d'accueil
  - `componentsGlobal/` - Composants partagés
  - `marketGlobal/` - Composants marché
  - `xumm/` - Intégration Xumm wallet
- **context/** - Contextes React
  - `XcannesWSContext.js` - WebSocket context
  - `XummContext.js` - Xumm wallet context
- **public/locales/** - Traductions (40+ langues)
- **styles/** - Fichiers CSS
- **lib/** - Bibliothèques utilitaires

### 📦 Technologies Principales
- **Backend**: Node.js, Express, WebSocket, MongoDB, Redis
- **Frontend**: Next.js, React, TailwindCSS
- **Blockchain**: XRPL (XRP Ledger)
- **Data Feeds**: Pyth Network, Forex APIs
- **i18n**: next-i18next (support multilingue)
