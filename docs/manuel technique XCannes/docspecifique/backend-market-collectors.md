# Collecte XRPL (orderbook, trades, candles)

## Objectif
- Collecter les orderbooks, tickers, trades et bougies XRPL.

## Ou la trouver
- orderbookReader: services/orderbookReader.js
- tradeHistoryReader: services/tradeHistoryReader.js
- lightweightTickerService (optionnel): services/lightweightTickerService.js

## Parcours backend
1. Lecture des paires actives depuis config/settings.json.
2. Souscriptions XRPL WS.
3. Ecriture MongoDB + cache Redis.
4. Publication pour WebSocket.

## Entrees et sorties
- Entrees: paires XRPL, endpoints XRPL.
- Sorties: snapshots orderbook, trades, candles, tickers.

## Donnees et dependances
- MongoDB: orderbooks, mongo_xrpl_trades, mongo_xrpl_candles_*.
- Redis: orderbook:*, ticker:* + channels update.

## Validation et securite
- Process internes (pas d'exposition directe).

## Resultat observable
- Donnees de marche disponibles pour API/WS.

## Regles et contraintes
- Respecter la liste de paires actives.

## Erreurs et messages
- XRPL instable -> retry et fallback.
