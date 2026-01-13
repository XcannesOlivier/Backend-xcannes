# Architecture système — backend + services

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-13

## Repos

- Backend/services : repo courant `xcannes-dex` (ce dossier).
- Frontend Next.js : repo séparé dans `Xcannes-/` (voir `Xcannes-/docs/README.md`).

## Process (PM2)

La source de vérité des process est `ecosystem.config.js`.

Ports par défaut :
- REST API (proxy + wallet + XUMM + news) : `API_PORT=3001` (`services/apiServer.js`)
- WebSocket : `WS_PORT=3002` (`services/websocketEnhanced.js`)
- Market Data API (REST marché) : `MARKET_API_PORT=3003` (`services/marketDataAPI.js`)
- MoonPay service : `MOONPAY_SERVICE_PORT=3010` (`moonpay-service/server.js`)
- Frontend : `PORT=2500` (dans le repo `Xcannes-/`)

## Composants backend (résumé)

- `services/apiServer.js` :
  - proxy `/api/v1/*` vers Market Data API (circuit breaker + retries),
  - endpoints XUMM (`/xumm/*`),
  - endpoints wallet (allocations RLUSD, conversions, statements),
  - `GET /news`, `GET /pairs`, `GET /health`.

- `services/marketDataAPI.js` (port 3003) :
  - endpoints marché `/api/v1/*` : markets/ticker/orderbook/trades/klines/depth/indicators + FX.

- `services/websocketEnhanced.js` (port 3002) :
  - abonnements WS : `ticker`, `orderbook`, `trades`, `pyth`, `eod-summary`.
  - source : Redis (pub/sub + cache) + fallback Mongo si besoin.

- Collecteurs :
  - `services/orderbookReader.js` : carnets XRPL + tickers → Mongo + Redis.
  - `services/lightweightTickerService.js` : tickers XRPL légers (optionnel, non lancé par défaut).
  - `services/tradeHistoryReader.js` : trades XRPL + bougies → Mongo + Redis.
  - `services/pythPriceFeed.js` : Pyth Hermes → Mongo + Redis.
  - `services/fawazForexFeed.js` : FX EOD → Mongo.
  - `services/newsFeedService.js` : RSS → Mongo.
  - `services/xrplPaymentSyncWorker.js` : sync paiements XRPL → wallet DB.

## Stockage

- MongoDB : historique trades/candles, snapshots orderbooks, prix Pyth, FX EOD, wallet lines/currency lines.
- Redis : cache (ticker/orderbook/pyth) + pub/sub (diffusion vers WebSocket).

## Docs de référence

- API REST (port 3001) : `docs/20_backend/API_PUBLIC.md`
- Market Data API (port 3003) : `docs/20_backend/MARKET_DATA_API.md`
- WebSocket (port 3002) : `docs/20_backend/WEBSOCKET.md`
- Format `eod-summary` : `docs/90_operations/EOD_SUMMARY_FORMAT.md`
