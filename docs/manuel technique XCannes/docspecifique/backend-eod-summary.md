# WebSocket eod-summary (backend)

## Objectif
- Diffuser un snapshot agrege de toutes les paires en un seul message.

## Ou la trouver
- Service: services/websocketEnhanced.js
- Spec: docs/90_operations/EOD_SUMMARY_FORMAT.md

## Parcours backend
1. Agreger les tickers depuis le cache (XRPL + Pyth).
2. Construire data.pairs avec les champs requis.
3. Broadcast toutes les 1s sur le canal eod-summary.

## Entrees et sorties
- Entrees: caches Redis ticker/pyth.
- Sorties: message WS { type: "eod-summary", data: { pairs, timestamp, count } }.

## Validation et securite
- Lecture seule.

## Resultat observable
- Un seul abonnement remplace plusieurs subscriptions ticker.

## Regles et contraintes
- data.count doit egaler pairs.length.
- Format BASE_QUOTE pour symbol.

## Erreurs et messages
- Cache vide -> pairs vide ou stale.
