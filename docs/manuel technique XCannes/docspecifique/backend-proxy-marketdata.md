# Proxy Market Data (backend)

## Objectif
- Forwarder les appels /api/v1/* vers la Market Data API.

## Ou la trouver
- Service: services/apiServer.js
- Route: GET /api/v1/*

## Comportement
- Proxy vers MARKET_DATA_BASE_URL (defaut http://127.0.0.1:3003).
- Circuit breaker et retry via variables MARKET_DATA_*.

## Donnees et dependances
- Market Data API.
- Config .env (MARKET_DATA_BASE_URL, MARKET_DATA_*).

## Resultat observable
- Les endpoints /api/v1/* fonctionnent via l'API REST.

## Regles et contraintes
- Ne pas exposer d'erreurs brutes du service en aval.

## Erreurs et messages
- Service indisponible -> message simple.
