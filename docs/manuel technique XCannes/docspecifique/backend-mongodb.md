# MongoDB (backend)

## Objectif
- Centraliser les donnees marche et wallet.
- Garantir la persistence des historiques et releves.

## Ou la trouver
- Doc source: docs/20_backend/DATABASE.md
- Clients: utils/mongoClient.js

## Bases logiques
- Market DB: MONGODB_DB_NAME (defaut xcannes_dex)
- Wallet DB: MONGODB_WALLET_DB_NAME (defaut xcannes_wallet)

## Collections principales (market)
- mongo_xrpl_trades
- mongo_xrpl_candles_1m|5m|15m|1h|4h|1d
- orderbooks
- mongo_pyth_prices
- mongo_pyth_candles_1m|5m|15m|1h|4h|1d
- mongo_fawaz_prices_eod
- news_articles

## Collections principales (wallet)
- wallet_lines
- wallet_currency_lines
- wallet_movements
- wallet_xrpl_payments
- wallet_xrpl_sync_state
- wallet_addresses

## TTL et retention
- trades XRPL: TTL ~ 90 jours
- pyth prices: TTL 7 jours
- news_articles: TTL 3 jours
- orderbooks: TTL via ORDERBOOK_HISTORY_TTL_SECONDS
- fawaz EOD: TTL 2 ans

## MoonPay
- moonpay-service utilise MONGODB_URI (mongoose)
- Recommandation: pointer vers la DB wallet pour centraliser les donnees utilisateur

## Resultat observable
- Historiques disponibles pour API/WS.
- Releves coherents par devise et global.

## Regles et contraintes
- Indices crees au demarrage via utils/mongoClient.js.
- Historique immuable (pas de modification retroactive).

## Erreurs et messages
- MongoDB indisponible -> degradation des features historiques.
