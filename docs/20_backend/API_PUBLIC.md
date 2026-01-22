# API REST (port 3001) — `services/apiServer.js`

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-04

Base URL (dev/prod) : dépend de `API_PORT` (par défaut `3001`).

## Endpoints “généraux”

- `GET /health`
- `GET /pairs` (paires XRPL depuis `config/settings.json`)
- `GET /news?country=...&limit=...` (fallback `locale`)

## Proxy Market Data

- `GET /api/v1/*` est proxy vers `MARKET_DATA_BASE_URL` (par défaut `http://127.0.0.1:3003`).
  - Circuit breaker + retry : variables `MARKET_DATA_*` dans `.env`.

Voir aussi `docs/20_backend/MARKET_DATA_API.md`.

## XUMM

- `POST /xumm/connect` `{ returnUrl? }` → crée un payload “SignIn”.
- `GET /xumm/check?uuid=...` → statut (signed/expired + wallet).
- `POST /xumm/sign` `{ txjson, userToken? }` → crée un payload de signature.
- `GET /xumm/balance?address=r...` → `account_info` + `account_lines`.

## Wallet (allocations RLUSD / currency lines)

Ces endpoints manipulent des allocations **off-chain** (Mongo) et tentent de vérifier la cohérence vs RLUSD on-chain.
Les mutations exigent une signature Xumm/Xaman valide (`xummUuid`) liée à l'`address`.

- `GET /wallet/currency-lines?address=r...`
- `POST /wallet/session/connect` `{ address }`
- `POST /wallet/session/disconnect` `{ address }`
- `POST /wallet/currency-lines`
- `DELETE /wallet/currency-lines`
- `POST /wallet/convert`
- `GET /wallet/convert/quote?...`
- `GET /wallet/statement?...`
- `GET /wallet/xrpl/payments?address=r...&days=365` (optionnel: `currencyCode`, `direction`, `limit`, `cursor`, `since`)
 - `POST /wallet/pending-allocations/activate`

## Wallet (lignes UX “legacy”)

- `GET /wallet/lines?address=r...`
- `POST /wallet/lines`
- `DELETE /wallet/lines`

## Rate limits

Rate limiting mémoire configurable par variables :
- `RATE_LIMIT_*_WINDOW_MS`
- `RATE_LIMIT_*_MAX`
