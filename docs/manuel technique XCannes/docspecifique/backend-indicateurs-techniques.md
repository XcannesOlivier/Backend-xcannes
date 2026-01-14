# Indicateurs techniques (backend)

## Objectif
- Exposer les indicateurs techniques pour les graphiques.

## Ou la trouver
- Service: services/marketDataAPI.js
- Endpoint: GET /api/v1/indicators?pair=BASE_COUNTER&indicators=...

## Indicateurs supportes
- SMA
- EMA
- RSI
- MACD
- BB (Bollinger Bands)
- VWAP

## Parcours backend
1. Charger l'historique (trades/klines) depuis MongoDB.
2. Calculer les indicateurs demandes.
3. Retourner les series dans la reponse JSON.

## Entrees et sorties
- Entrees: pair, indicators (liste separee par virgules).
- Sorties: valeurs par indicateur.

## Donnees et dependances
- MongoDB historiques XRPL/Pyth.

## Validation et securite
- Lecture seule.

## Resultat observable
- Indicateurs affichables dans le chart DEX.

## Regles et contraintes
- Format de paire: BASE_COUNTER (ex: XCS_XRP).
- Donnees insuffisantes -> indicateur partiel ou vide.

## Erreurs et messages
- Indicateur inconnu -> message simple.
- Pair invalide -> reponse 4xx.
