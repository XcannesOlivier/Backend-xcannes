# Backend — Services (AS‑IS)

> **Status:** AS‑IS (source de vérité)  
> **Last Reviewed:** 2026-01-13

Ce document décrit les services “runtime” du repo `xcannes-dex` (process PM2) et leurs responsabilités.

## Vue rapide (process / ports)

- API REST (port `API_PORT`, défaut 3001) : `services/apiServer.js`
- WebSocket (port `WS_PORT`, défaut 3002) : `services/websocketEnhanced.js`
- Market Data API (port `MARKET_API_PORT`, défaut 3003) : `services/marketDataAPI.js`
- Collecte orderbooks/ticker (pas de port) : `services/orderbookReader.js`
- Tickers légers (optionnel/expérimental) : `services/lightweightTickerService.js` (non lancé par défaut)
- Collecte trades + bougies (pas de port) : `services/tradeHistoryReader.js`
- Feeds Pyth (pas de port) : `services/pythPriceFeed.js`
- Feeds FX EOD (pas de port) : `services/fawazForexFeed.js`
- News RSS (pas de port) : `services/newsFeedService.js`
- Sync XRPL payments → wallet DB (pas de port) : `services/xrplPaymentSyncWorker.js`
- MoonPay (port `MOONPAY_SERVICE_PORT`, défaut 3010) : `moonpay-service/server.js` (doc : `docs/40_integrations/moonpay/MOONPAY_INTEGRATION.md`)

## Détails par service

### `services/apiServer.js` (API REST / “façade”)

- Rôle : endpoints publics (health/pairs/news), intégration XUMM, endpoints wallet, et proxy `/api/v1/*` vers la Market Data API.
- Dépendances : Redis (cache), MongoDB (wallet/markets selon endpoints), XRPL (certaines opérations wallet), XUMM.
- Port : `API_PORT`.

### `services/marketDataAPI.js` (Market Data API)

- Rôle : API HTTP orientée marché (`/api/v1/*`) : ticker, orderbook, trades, klines/candles, historiques Mongo, endpoints FX EOD.
- Dépendances : Redis (lecture cache), MongoDB (historiques), fallback XRPL si cache/historique absent.
- Port : `MARKET_API_PORT` (alias supporté : `MARKET_DATA_PORT`).

### `services/websocketEnhanced.js` (WebSocket)

- Rôle : diffusion live (ticker/orderbook/trades/pyth) via Redis pub/sub + cache local.
- Dépendances : Redis (subscribe + cache), MongoDB (bootstrap/historique), services lecteurs (orderbook/trades/pyth).
- Port : `WS_PORT`.

### `services/orderbookReader.js` (orderbooks + ticker)

- Rôle : boucle de collecte orderbooks XRPL pour toutes les paires actives, persistance snapshots, mise à jour cache Redis, publication events pour le WS.
- Entrées : XRPL WS (multi-endpoints), `config/settings.json` (paires).
- Sorties : MongoDB `orderbooks` + Redis (`orderbook:*`, `ticker:*` + channels d’update).

### `services/lightweightTickerService.js` (tickers légers)

- Rôle : met à jour des tickers XRPL via dernier trade + top spread (limit=1).
- Dépendances : XRPL, MongoDB (dernier trade), Redis (cache + pub/sub).
- Statut : optionnel/expérimental (non lancé par défaut dans `ecosystem.config.js`).

### `services/tradeHistoryReader.js` (trades + candles)

- Rôle : collecte trades XRPL (par book), persistance trades, génération bougies “streaming”, publication Redis.
- Entrées : XRPL WS (subscriptions), `config/settings.json`.
- Sorties : MongoDB `mongo_xrpl_trades`, `mongo_xrpl_candles_*` + Redis channels `trade:update:*`.

### `services/pythPriceFeed.js` (Pyth Hermes)

- Rôle : poll Pyth Hermes, normalisation des flux actifs, cache Redis + historique Mongo, publication live.
- Entrées : Hermes (`PYTH_HERMES_URL`), mapping `config/pythFeeds.json` + env `PYTH_FEED_*`.
- Sorties : MongoDB `mongo_pyth_prices`, `mongo_pyth_candles_*` + Redis (`pyth:price:*`, channel `PYTH_REDIS_CHANNEL`).

### `services/fawazForexFeed.js` (FX EOD)

- Rôle : récupère et upsert les taux FX (EOD) pour un grand ensemble de devises, stockés en Mongo.
- Entrées : `@fawazahmed0/currency-api` (ou fallback), timer (interval env).
- Sorties : MongoDB `mongo_fawaz_prices_eod` (utilisé par Market Data API `/api/v1/fx/*`).

### `services/newsFeedService.js` (RSS)

- Rôle : collecte périodique de flux RSS, dédoublonnage, stockage d’articles récents avec TTL.
- Entrées : RSS publics, timer (30min).
- Sorties : MongoDB `news_articles` (TTL 3 jours), endpoint API REST `/news`.

### `services/xrplPaymentSyncWorker.js` (wallet sync)

- Rôle : synchronise l'historique de paiements XRPL pour les wallets actifs et maintient un état de sync par adresse.
- Dépendances : MongoDB wallet (`wallet_xrpl_payments`, `wallet_xrpl_sync_state`, `wallet_addresses`), XRPL.
