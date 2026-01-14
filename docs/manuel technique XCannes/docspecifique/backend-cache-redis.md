# Cache Redis (backend)

## Objectif
- Accelerer la lecture des donnees de marche et FX.

## Ou la trouver
- Redis via utils/cacheClient.js.
- Utilise par Market Data API et WebSocket.

## Comportement
- Keys: orderbook:*, ticker:*, pyth:price:*.
- Channels: orderbook:update:*, ticker:update:*, trade:update:*, pyth:price:update.

## Resultat observable
- Reponses plus rapides pour API et WS.

## Regles et contraintes
- Cache volatile, fallback MongoDB ou XRPL.

## Erreurs et messages
- Redis indisponible -> fallback vers sources secondaires.
