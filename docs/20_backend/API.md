# Backend APIs - REST + Market Data + WebSocket

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-22

## Base URLs

- API REST (facade) : `http://<host>:3001` (`API_PORT`)
- Market Data API : `http://<host>:3003` (`MARKET_API_PORT`, alias `MARKET_DATA_PORT`)
- WebSocket : `ws://<host>:3002` (`WS_PORT`)

## API REST (3001) - `services/apiServer.js`

General :
- `GET /health`
- `GET /pairs`
- `GET /news?country=...&limit=...`

Proxy Market Data :
- `GET /api/v1/*` proxifie vers `MARKET_DATA_BASE_URL`.

XUMM / Xaman :
- `POST /xumm/connect` `{ returnUrl?, action?, ticket? }`
- `GET /xumm/check?uuid=...`
- `GET /xumm/resolve?ticket=...`
- `POST /xumm/sign` `{ txjson, userToken?, returnUrl?, action? }`
- `GET /xumm/balance?address=r...`
  - Pour `wallet/session/connect`, utiliser `action=wallet:session:connect`.

Wallet (allocations RLUSD / currency lines) :
- `POST /wallet/session/connect` `{ address, xummUuid }` (signature XUMM requise, retourne `sessionToken`)
- `POST /wallet/session/disconnect` `{ address, sessionToken }`
- `GET /wallet/currency-lines?address=r...`
- `POST /wallet/currency-lines`
- `DELETE /wallet/currency-lines`
- `POST /wallet/convert`
- `GET /wallet/convert/quote?...`
- `GET /wallet/statement?...`
- `GET /wallet/xrpl/payments?address=r...&days=365`
- `GET /wallet/pending-allocations?address=r...`
- `POST /wallet/pending-allocations/activate`

Wallet (legacy lines) :
- `GET /wallet/lines?address=r...`
- `POST /wallet/lines`
- `DELETE /wallet/lines`

DEX orders (market) :
- `POST /dex/orders/preview`
- `POST /dex/orders`
- `POST /dex/orders/confirm`
- `POST /dex/orders/cancel`
- `POST /dex/orders/cancel/confirm`
- `GET /dex/orders?address=r...&pair=...&status=...&limit=...&cursor=...`

## Market Data API (3003) - `services/marketDataAPI.js`

- `GET /api/v1/markets`
- `GET /api/v1/markets/all`
- `GET /api/v1/ticker?pair=XRP_RLUSD`
- `GET /api/v1/orderbook?pair=XRP_RLUSD&limit=20`
- `GET /api/v1/trades?pair=XRP_RLUSD&limit=50`
- `GET /api/v1/klines?pair=XRP_RLUSD&interval=1h&limit=100`
- `GET /api/v1/depth?pair=XRP_RLUSD`
- `GET /api/v1/indicators?pair=XRP_RLUSD&indicators=sma20,ema12,rsi`
- `GET /api/v1/klines/history?pair=XRP_RLUSD&interval=1h&limit=1000`
- `GET /api/v1/trades/history?pair=XRP_RLUSD&limit=1000`
- `GET /api/v1/stats/mongodb`
- `GET /api/v1/fx/currencies`
- `GET /api/v1/fx/eod?base=EUR&quote=USD&limit=365`

Notes :
- Format de paire interne : `BASE_COUNTER` (ex: `XRP_RLUSD`).
- Certaines paires externes (Pyth/FX) utilisent `BASE_QUOTE` cote symbol.
- `pair` ou `symbol` sont acceptes en query.
- Les sessions wallet expirent côté serveur via `WALLET_SESSION_TTL_MS` (0 = pas d'expiration).

## WebSocket (3002) - `services/websocketEnhanced.js`

Handshake :
- Message `type: "connected"` avec `availableChannels`, `totalPairs`, `externalMarkets`.

Subscribe :
```json
{ "type": "subscribe", "channel": "ticker", "pair": "XRP_RLUSD" }
```

Unsubscribe :
```json
{ "type": "unsubscribe", "channel": "ticker", "pair": "XRP_RLUSD" }
```

Ping :
```json
{ "type": "ping" }
```

System messages :
- `subscribed` / `unsubscribed`
- `error`
- `heartbeat` (toutes les 30s)
- `pong`
- `stream_status` (si `WS_ENABLE_XRPL_BACKUP=true`)

Channels :
- `ticker` (XRPL + externes)
- `orderbook` (XRPL)
- `trades` (XRPL)
- `pyth` (externes)
- `eod-summary` (flux agrege, pas de pair)

## WebSocket - format `eod-summary`

Message :
```json
{
  "type": "eod-summary",
  "channel": "eod-summary",
  "data": {
    "pairs": [ /* Array<Pair> */ ],
    "timestamp": 1734048123456,
    "count": 49
  }
}
```

Structure `Pair` :
- `symbol` (ex: `EUR_USD`, `XRP_RLUSD`)
- `lastPrice`, `bidPrice`, `askPrice`
- `change24h`, `changePercent24h`
- `high24h`, `low24h`, `volume24h`
- `sparkline24h` (array)
- `timestamp`
- `source` (`pyth`, `xrpl`, `lightweight-ticker`, `cache`)

Notes :
- `count` doit egaler `pairs.length`.
- Pour Pyth, `bidPrice` et `askPrice` sont egaux a `lastPrice` et les stats 24h sont a zero.
