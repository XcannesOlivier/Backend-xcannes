# Market Data API (HTTP)

## Objectif
- Fournir les donnees de marche via HTTP pour le DEX et les integrations.

## Ou la trouver
- Service: services/marketDataAPI.js
- Port: MARKET_API_PORT (defaut 3003)

## Endpoints
- GET /api/v1/markets
- GET /api/v1/markets/all
- GET /api/v1/ticker?pair=BASE_COUNTER
- GET /api/v1/orderbook?pair=BASE_COUNTER&limit=...
- GET /api/v1/trades?pair=BASE_COUNTER&limit=...
- GET /api/v1/klines?pair=...&interval=...&limit=...
- GET /api/v1/depth?pair=...
- GET /api/v1/indicators?pair=...&indicators=sma20,ema12,rsi
- GET /api/v1/klines/history?pair=...&interval=...&limit=...
- GET /api/v1/trades/history?pair=...&limit=...
- GET /api/v1/stats/mongodb
- GET /api/v1/fx/currencies
- GET /api/v1/fx/eod?base=EUR&quote=USD&limit=...

## Parcours backend
1. Lecture cache Redis si disponible.
2. Fallback MongoDB (historiques).
3. Fallback XRPL si besoin.
4. Reponse JSON.

## Entrees et sorties
- Entrees: pair, interval, limit, indicators.
- Sorties: donnees de marche (ticker, orderbook, trades, klines).

## Donnees et dependances
- Redis (cache).
- MongoDB (historiques).
- XRPL (fallback live).
- Pyth et FX EOD pour certaines paires.

## Validation et securite
- Lecture seule.

## Resultat observable
- Donnees de marche disponibles pour le front et le WS.

## Regles et contraintes
- Format de paire interne: BASE_COUNTER (ex: XCS_XRP).
- Transparence des taux, pas de conversion implicite.

## Erreurs et messages
- Donnees indisponibles -> message simple.
