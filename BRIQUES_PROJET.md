# Liste des briques a separer (analyse du repo)

Ce document liste les briques identifiees a partir du code et de l'arborescence.
Chaque brique peut devenir un doc autonome pour clarifier role, interfaces et dependances.

## 1) Execution et orchestration
- Process manager PM2: definition des services et variables d'environnement.
  - Source: `ecosystem.config.js`

## 2) Services backend (XRPL + data)
- Ingestion ticker XRPL (orderbook temps reel).
  - Source: `services/tickerReader.js`
- Historique des trades XRPL.
  - Source: `services/tradeHistoryReader.js`
- API HTTP principale (exposition des donnees et endpoints).
  - Source: `services/apiServer.js`
- WebSocket temps reel (push marche, trades, etc.).
  - Source: `services/websocketEnhanced.js`
- API donnees de marche (market data).
  - Source: `services/marketDataAPI.js`
- Sync paiements XRPL (worker / polling).
  - Source: `services/xrplPaymentSyncWorker.js`
- Client XRPL + helpers paiements.
  - Sources: `services/xrplClient.js`, `services/xrplPayments.js`
- Infos wallet (lines/statement).
  - Sources: `services/walletCurrencyLines.js`, `services/walletStatement.js`

## 3) Feeds externes (prix)
- Pyth price feed.
  - Source: `services/pythPriceFeed.js`
- Forex feed (Fawaz).
  - Source: `services/fawazForexFeed.js`

## 4) Data, cache et calculs
- MongoDB client et acces data.
  - Source: `utils/mongoClient.js`
- Redis cache client.
  - Source: `utils/cacheClient.js`
- Calculs marche: chandeliers, stats, spreads.
  - Sources: `utils/candlestickGenerator.js`, `utils/tradeTracker.js`

## 5) Configuration et environnements
- Configs JSON et settings.
  - Sources: `config/settings.json`, `config/pythFeeds.json`
- Env et validation.
  - Sources: `.env`, `.env.example`, `scripts/checkEnv.js`, `scripts/validateConfig.js`

## 6) MoonPay service (micro-service separe)
- Service Node/Express pour MoonPay.
  - Sources: `moonpay-service/server.js`, `moonpay-service/routes/`, `moonpay-service/controllers/`, `moonpay-service/services/`

## 7) Frontend (Next.js)
- Pages publiques et routes.
  - Sources: `Xcannes-/src/pages/`
- DEX UI (charts, panels, layout).
  - Sources: `Xcannes-/src/components/dex/`
- Wallet UI (dashboard, statements, modals, hooks).
  - Sources: `Xcannes-/src/components/wallet/`
- Xumm UI (connexion, QR, contexte).
  - Sources: `Xcannes-/src/components/xumm/`, `Xcannes-/src/context/XummContext.js`
- Market global widgets (ticker, sparkline).
  - Sources: `Xcannes-/src/components/marketGlobal/`
- Home et layout commun.
  - Sources: `Xcannes-/src/components/home/`, `Xcannes-/src/components/layout/`, `Xcannes-/src/components/ui/`

## 8) Frontend data access
- Client API REST et WebSocket.
  - Sources: `Xcannes-/src/lib/xcannesApi.js`, `Xcannes-/src/lib/xcannesWebSocket.js`
- Helpers XRPL cote frontend.
  - Sources: `Xcannes-/src/utils/xrpl.js`, `Xcannes-/src/utils/xrplMemo.js`

## 9) Scripts, tests, observabilite
- Smoke tests et scripts utilitaires.
  - Sources: `scripts/`, `scripts/smokeTests.js`
- Monitoring/logs PM2.
  - Source: `logs/`
- Tests Node (placeholder).
  - Source: `tests/`

---

## Prochaine etape (si tu veux)
- Transformer chaque brique en doc autonome: role, flux, dependances, contrats d'API, erreurs, tests.
- Prioriser l'ordre de documentation (par ex: backend core -> frontend -> integrations).
