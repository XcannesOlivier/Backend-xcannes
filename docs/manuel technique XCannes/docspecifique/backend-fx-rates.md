# FX rates (Pyth + EOD)

## Objectif
- Fournir des taux FX temps reel (Pyth) et des taux EOD de secours.

## Ou la trouver
- Service Pyth: services/pythPriceFeed.js
- Service FX EOD: services/fawazForexFeed.js
- Endpoints: /api/v1/fx/currencies, /api/v1/fx/eod

## Parcours backend
1. Pyth poll Hermes -> normalisation -> cache Redis.
2. FX EOD update periodique -> MongoDB.
3. Market Data API expose les taux.

## Entrees et sorties
- Entrees: symboles Pyth, base/quote FX.
- Sorties: taux, timestamp, historique EOD.

## Donnees et dependances
- Redis (cache Pyth).
- MongoDB (EOD et historiques).
- Pyth Hermes, currency API EOD.

## Validation et securite
- Lecture seule.

## Resultat observable
- Taux temps reel disponibles.
- Fallback EOD si Pyth indisponible.

## Regles et contraintes
- Transparence du taux et du timestamp.

## Erreurs et messages
- Flux externe indisponible -> fallback EOD.
