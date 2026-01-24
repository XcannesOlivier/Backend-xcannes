# Backend - Services, data, scripts

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-22

## Services (PM2)

Ports par defaut :
- API REST : `API_PORT=3001` (`services/apiServer.js`)
- WebSocket : `WS_PORT=3002` (`services/websocketEnhanced.js`)
- Market Data API : `MARKET_API_PORT=3003` (`services/marketDataAPI.js`)
- MoonPay service : `MOONPAY_SERVICE_PORT=3010` (`moonpay-service/server.js`)

Workers (sans port) :
- `services/orderbookReader.js` : orderbooks + ticker XRPL
- `services/tradeHistoryReader.js` : trades + bougies XRPL
- `services/pythPriceFeed.js` : Pyth Hermes -> Mongo + Redis
- `services/fawazForexFeed.js` : FX EOD -> Mongo
- `services/newsFeedService.js` : RSS -> Mongo
- `services/xrplPaymentSyncWorker.js` : sync paiements XRPL -> wallet DB

## Stockage

MongoDB (URI `MONGODB_URI`) :
- Market DB `MONGODB_DB_NAME` (defaut `xcannes_dex`) :
  - `mongo_xrpl_trades`, `mongo_xrpl_candles_*`, `orderbooks`
  - `mongo_pyth_prices`, `mongo_pyth_candles_*`
  - `mongo_fawaz_prices_eod`, `news_articles`
- Wallet DB `MONGODB_WALLET_DB_NAME` (defaut `xcannes_wallet`) :
  - `wallet_lines`, `wallet_currency_lines`, `wallet_pending_allocations`
  - `wallet_movements`, `wallet_xrpl_payments`, `wallet_xrpl_sync_state`
  - `wallet_addresses`, `wallet_dex_orders`

Redis (URI `REDIS_URL`) :
- Cache : `orderbook:*`, `ticker:*`, `pyth:price:*`
- Pub/sub : `orderbook:update:*`, `ticker:update:*`, `trade:update:*`, `pyth:price:update`

## Config cle

- `.env` : variables runtime (ports, XRPL, Redis, Mongo, Pyth, Fawaz, XUMM)
- `WALLET_SESSION_TTL_MS` : expiration des sessions wallet (ms, 0 = désactivé).
- `config/settings.json` : paires XRPL actives
- `config/pythFeeds.json` : mapping feeds Pyth (IDs via `PYTH_FEED_*`)
- `ecosystem.config.js` : definition PM2

## Scripts

- `npm run check:env` : verification variables d'environnement (`scripts/checkEnv.js`)
- `npm run validate:config` : validation `config/settings.json` (`scripts/validateConfig.js`)
- `npm run test:smoke` : checks API/WS/feeds (`scripts/smokeTests.js`)
- `scripts/run-local-stack.sh` : stack locale (Redis/Mongo + services) + smoke tests

Data / backfills :
- `scripts/data/backfillXrplTrades.js`
- `scripts/data/backfillPythHistory.js`
- `scripts/data/backfillFawazHistory.js`
- `scripts/data/backfillCandleTimeDate.js`

Monitoring :
- `scripts/monitoring/checkApiHealth.js`
- `scripts/monitoring/checkWebsocketStatus.js`
- `scripts/monitoring/checkDataFeeds.js`
- `scripts/monitoring/checkLedgerPairsRLUSDXCS.js`
