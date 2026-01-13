# Backend — Données (MongoDB + Redis) (AS‑IS)

> **Status:** AS‑IS (source de vérité)  
> **Last Reviewed:** 2026-01-13

## MongoDB

Le backend utilise un **serveur MongoDB** (URI `MONGODB_URI`) et 2 bases logiques :
- **Market DB** : `MONGODB_DB_NAME` (défaut `xcannes_dex`)
- **Wallet DB** : `MONGODB_WALLET_DB_NAME` (défaut `xcannes_wallet`)

La plupart des indexes sont créés au démarrage par `utils/mongoClient.js`.

### Market DB — principales collections

- `mongo_xrpl_trades` : historique trades XRPL (TTL ~ 90 jours).
- `mongo_xrpl_candles_1m|5m|15m|1h|4h|1d` : bougies XRPL (TTL gradué selon timeframe).
- `orderbooks` : snapshots orderbooks XRPL (TTL via `ORDERBOOK_HISTORY_TTL_SECONDS`).
- `mongo_pyth_prices` : prix Pyth bruts (TTL 7 jours).
- `mongo_pyth_candles_1m|5m|15m|1h|4h|1d` : bougies Pyth (TTL gradué).
- `mongo_fawaz_prices_eod` : séries FX EOD (TTL 2 ans, basé sur `timestamp`).
- `news_articles` : articles RSS (TTL 3 jours, index unique `url`) — géré par `services/newsFeedService.js`.

### Wallet DB — principales collections

- `wallet_lines` : “lignes UX” (ex: locked XCS) par adresse et currencyCode.
- `wallet_currency_lines` : allocations RLUSD par devise (source de vérité UX, invariant vs solde RLUSD on-chain).
- `wallet_movements` : ledger de mouvements (statement) alimenté par les endpoints wallet.
- `wallet_xrpl_payments` : paiements XRPL synchronisés par adresse.
- `wallet_xrpl_sync_state` : état de synchronisation (dernier curseur/updatedAt) par adresse.
- `wallet_addresses` : suivi d’activité des adresses (lastSeenAt).

### MoonPay (mongoose)

Le service `moonpay-service/` utilise **mongoose** avec `MONGODB_URI` (et se connecte à la DB par défaut dans l’URI).
Recommandation : utiliser une URI avec DB wallet par défaut (ex: `mongodb://localhost:27017/xcannes_wallet`), afin de regrouper les données “utilisateur”.

## Redis

Redis est utilisé pour :
- cache de lecture (ex: orderbook/ticker) pour API/WS
- pub/sub (events orderbook/ticker/trades/pyth) pour le WebSocket

Conventions (simplifiées) :
- Keys cache : `orderbook:*`, `ticker:*`, `pyth:price:*`
- Channels : `orderbook:update:*`, `ticker:update:*`, `trade:update:*`, `pyth:price:update` (cf. `services/websocketEnhanced.js`)
