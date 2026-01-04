# Market Data API (port 3003) — `services/marketDataAPI.js`

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-04

Base URL : `http://<host>:3003` (ou `MARKET_API_PORT`).

## Endpoints

- `GET /api/v1/markets`
- `GET /api/v1/markets/all`
- `GET /api/v1/ticker?pair=XCS_XRP`
- `GET /api/v1/orderbook?pair=XCS_XRP&limit=20`
- `GET /api/v1/trades?pair=XCS_XRP&limit=50`
- `GET /api/v1/klines?pair=XCS_XRP&interval=1h&limit=100`
- `GET /api/v1/depth?pair=XCS_XRP`
- `GET /api/v1/indicators?pair=XCS_XRP&indicators=sma20,ema12,rsi`
- `GET /api/v1/klines/history?pair=XCS_XRP&interval=1h&limit=1000`
- `GET /api/v1/trades/history?pair=XCS_XRP&limit=1000`
- `GET /api/v1/stats/mongodb`
- `GET /api/v1/fx/currencies`
- `GET /api/v1/fx/eod?base=EUR&quote=USD&limit=365`

Notes :
- Le format de paire interne est généralement `BASE_COUNTER` (ex: `XCS_XRP`).
- Certaines paires externes (Pyth/FX) utilisent aussi `BASE_QUOTE` côté symbol.

