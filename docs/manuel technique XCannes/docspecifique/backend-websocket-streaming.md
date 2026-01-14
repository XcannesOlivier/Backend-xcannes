# WebSocket temps reel (backend)

## Objectif
- Diffuser les flux live (ticker, orderbook, trades, pyth, eod-summary).

## Ou la trouver
- Service: services/websocketEnhanced.js
- Port: WS_PORT (defaut 3002)

## Abonnements
- subscribe: { "type": "subscribe", "channel": "ticker", "pair": "XCS_XRP" }
- unsubscribe: { "type": "unsubscribe", "channel": "ticker", "pair": "XCS_XRP" }
- ping: { "type": "ping" }

## Canaux
- ticker
- orderbook
- trades
- pyth
- eod-summary

## Parcours backend
1. Connexion client -> handshake "connected".
2. Abonnement a un canal.
3. Diffusion via Redis pub/sub + cache.

## Entrees et sorties
- Entrees: channel, pair ou symbol.
- Sorties: messages type ticker/orderbook/trades/pyth/eod-summary.

## Donnees et dependances
- Redis (pub/sub + cache).
- MongoDB pour bootstrap.
- Readers (orderbook, trades, pyth).

## Validation et securite
- Lecture seule.

## Resultat observable
- Flux live en temps reel pour l'UI DEX.

## Regles et contraintes
- Utiliser les canaux exposes au handshake.

## Erreurs et messages
- WebSocket ferme -> reconnexion cote client.
