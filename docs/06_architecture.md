# XCANNES - Architecture

## Vue d ensemble
- Web app Next.js dans `Xcannes-/` (site public, wallet, dex, markets, pay).
- Backend Node dans `services/` (API, WebSocket, market data, workers XRPL).
- Service MoonPay separe dans `moonpay-service/`.
- Orchestration PM2 via `ecosystem.config.js`.

## Services backend (roles)
- `services/tickerReader.js`: lit `book_offers` XRPL pour les paires, calcule best bid/ask, publie en cache.
- `services/tradeHistoryReader.js`: subscribe books/transactions XRPL, enregistre trades + bougies Mongo, publie updates.
- `services/apiServer.js`: API REST wallet/Xumm/DEX/statement, generation de signatures.
- `services/websocketEnhanced.js`: WebSocket temps reel (tickers, trades, feeds externes).
- `services/marketDataAPI.js`: API marches (tickers, candles, trades, sparkline).
- `services/pythPriceFeed.js`: collecte Pyth, stocke en cache + Mongo, publie mises a jour.
- `services/fawazForexFeed.js`: fallback FX EOD, stocke en Mongo.
- `services/xrplPaymentSyncWorker.js`: synchronise paiements XRPL + events wallet vers Mongo.

## Donnees et sources de verite
- XRPL nodes: soldes, transactions, orderbooks, trades.
- Pyth (priorite) et Fawaz (fallback) pour FX/commodities.
- MongoDB: trades, bougies, events wallet, paiements XRPL.
- Redis: cache + pub/sub (ticker, prix, temps reel).
- Config metier: `config/settings.json` (paires), `config/pythFeeds.json` (feeds), `.env` (ports/clefs).

## Ports par defaut
- API 3001
- WS 3002
- Market API 3003
- MoonPay 3010
- Frontend 2500

## Dependances externes
- XRPL nodes, Xumm/Xaman.
- Pyth + Fawaz.
- MoonPay.
