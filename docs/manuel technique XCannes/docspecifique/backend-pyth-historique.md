# Pyth historique et bougies (backend)

## Objectif
- Construire les bougies Pyth a partir des flux live.
- Remplir l'historique via backfill si besoin.

## Ou la trouver
- Service: services/pythPriceFeed.js (updateCandles)
- Script: scripts/data/backfillPythHistory.js
- Config: config/pythFeeds.json (pythSymbol)

## Parcours backend
1. Chaque prix Pyth met a jour les bougies (upsert).
2. Bougies calculees par timeframe.
3. Backfill optionnel via l'API benchmarks Pyth.

## Timeframes
- 1m, 5m, 15m, 1h, 4h, 1d

## Donnees et dependances
- MongoDB: mongo_pyth_candles_1m|5m|15m|1h|4h|1d.
- API Pyth Benchmarks pour backfill.

## Validation et securite
- Lecture seule cote client.

## Resultat observable
- Historique Pyth utilisable par /api/v1/klines et le chart DEX.

## Regles et contraintes
- Mapping symboles via pythFeeds.json.
- Backfill respecte les limites de rate.

## Erreurs et messages
- Donnees insuffisantes -> bougies vides.
- Backfill HTTP error -> log et retry.
