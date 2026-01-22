# XCANNES - Produit (etat actuel)

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-22

## Objectif

XCANNES propose une UX type "app bancaire" au-dessus de XRPL :
- connexion wallet via XUMM/Xaman (non-custodial),
- allocations RLUSD par devise (off-chain),
- lecture des marches XRPL + flux externes (Pyth, FX EOD),
- API REST + WebSocket pour alimenter le frontend.

## Perimetre (repo `xcannes-dex`)

- Services backend XRPL + market data + wallet.
- Service MoonPay isole (`moonpay-service/`).
- Frontend Next.js dans `Xcannes-/` (repo separe).

## Ce qui est implemente

### Wallet
- Connexion XUMM/Xaman (QR + deeplink) : `/xumm/connect`, `/xumm/sign`, `/xumm/check`.
- Lecture soldes XRPL : `/xumm/balance`.
- Allocations RLUSD par devise (off-chain) : `/wallet/currency-lines`.
- Conversion d'allocations : `/wallet/convert`, `/wallet/convert/quote`.
- Statements : `/wallet/statement`.
- Sync paiements XRPL : `/wallet/xrpl/payments` + worker `services/xrplPaymentSyncWorker.js`.
- Lignes "legacy" : `/wallet/lines` (tracking applicatif, pas de TrustSet XRPL).
- Ordres DEX (market) : `/dex/orders/*` (preview, create, confirm, cancel).

### DEX / Market data
- Collecte XRPL orderbooks + tickers : `services/orderbookReader.js`.
- Collecte trades + bougies : `services/tradeHistoryReader.js`.
- API Market Data (3003) : `/api/v1/*` (ticker, orderbook, trades, klines, indicators, FX).
- WebSocket (3002) : `ticker`, `orderbook`, `trades`, `pyth`, `eod-summary`.

### Sources externes
- Pyth (temps reel via Hermes) : `services/pythPriceFeed.js`.
- FX EOD (Fawaz) : `services/fawazForexFeed.js`.
- News RSS : `services/newsFeedService.js` + endpoint `/news`.

### Integrations
- MoonPay (on-ramp/off-ramp) via `moonpay-service/`.
- Stripe : retire (non utilise).

## Ce que le projet n'est pas

- Pas de custody : aucune cle privee cote XCANNES.
- Pas d'activation automatique de trustlines XRPL.
- Le frontend n'est pas dans ce repo (voir `Xcannes-/`).

## Config cle

- Paires XRPL : `config/settings.json`.
- Feeds Pyth : `config/pythFeeds.json`.
- Environnement : `.env`.
