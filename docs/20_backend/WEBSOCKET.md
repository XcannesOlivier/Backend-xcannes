# WebSocket (port 3002) — `services/websocketEnhanced.js`

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-04

URL : `ws://<host>:3002` (ou `WS_PORT`).

## Handshake

À la connexion, le serveur envoie un message `type: "connected"` avec les canaux disponibles.

## Abonnements

### Subscribe

Format :
```json
{ "type": "subscribe", "channel": "ticker", "pair": "XCS_XRP" }
```

Canaux :
- `ticker` : XRPL + marchés externes (selon config).
- `orderbook` : XRPL uniquement.
- `trades` : XRPL uniquement.
- `pyth` : flux externes (symboles Pyth), selon `config/pythFeeds.json`.
- `eod-summary` : flux agrégé (pas de `pair` requis).

### Unsubscribe
```json
{ "type": "unsubscribe", "channel": "ticker", "pair": "XCS_XRP" }
```

### Ping/Pong
```json
{ "type": "ping" }
```

## Messages serveur

Types fréquents :
- `ticker` `{ type, channel: "ticker:PAIR", data }`
- `orderbook` `{ type, channel: "orderbook:PAIR", data }`
- `trades` `{ type, channel: "trades:PAIR", data: { symbol, trades } }`
- `pyth` `{ type, channel: "pyth:SYMBOL", data }`
- `eod-summary` `{ type: "eod-summary", data: { pairs: [...] } }`

Spécification `eod-summary` : `docs/90_operations/EOD_SUMMARY_FORMAT.md`.

