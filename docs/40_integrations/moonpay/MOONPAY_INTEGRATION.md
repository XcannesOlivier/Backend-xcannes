# MoonPay - Integration XCannes

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-22

## Objectif

MoonPay est utilise dans XCannes comme **on-ramp / off-ramp** :
- **Buy** : acheter des cryptos (ex: XRP) avec une carte/fiat via le widget MoonPay, livraison **directement** sur l'adresse XRPL de l'utilisateur (wallet XUMM).
- **Sell** : vendre des cryptos via le widget MoonPay (selon disponibilite pays/devise).
- **Non-custodial** : XCannes ne detient pas les fonds.

## Architecture (réelle)

```
Frontend Next.js (repo Xcannes-)
  └─ API routes proxy : /api/moonpay/*
       └─ moonpay-service (Express) : http://localhost:3010
            ├─ /api/buy/*, /api/sell/*, /api/transactions/*
            ├─ /api/kyc/*
            └─ /api/webhook
                 ├─ MoonPay API (sandbox/prod)
                 └─ MongoDB (transactions, logs webhooks, KYC cache)
```

## Implémentation côté frontend (repo `Xcannes-`)

- Proxies Next.js (server-side) : `Xcannes-/src/pages/api/moonpay/*`
  - `POST /api/moonpay/generate-buy-url` → `moonpay-service /api/buy/generate-url`
  - `POST /api/moonpay/generate-sell-url` → `moonpay-service /api/sell/generate-url`
  - `GET /api/moonpay/transactions?walletAddress=...` → `moonpay-service /api/transactions/:walletAddress`
  - `POST /api/moonpay/webhook` → `moonpay-service /api/webhook` (forward raw body + headers signature)
  - `POST /api/moonpay/kyc-status` (body: `walletAddress`) + `POST /api/moonpay/generate-kyc-url` (exposés, non utilisés par l’UI actuellement)
- UI wallet :
  - `Xcannes-/src/components/wallet/modals/MoonPayBuyModal.jsx`
  - `Xcannes-/src/components/wallet/modals/MoonPaySellModal.jsx`
  - Entrée : `Xcannes-/src/components/wallet/modals/WalletDashboardCashModal.jsx`

## Implémentation côté backend (service `moonpay-service/`)

- Point d’entrée : `moonpay-service/server.js`
- Routes :
  - `GET /health`
  - `POST /api/buy/generate-url` (XUMM auth)
  - `POST /api/sell/generate-url` (XUMM auth)
  - `GET /api/fiat-currencies`
  - `GET /api/transactions/:walletAddress` (XUMM auth)
  - `GET /api/transactions/details/:transactionId`
  - `GET /api/transactions/stats/:walletAddress` (XUMM auth)
  - `GET /api/kyc/status/:walletAddress`
  - `POST /api/kyc/generate-url`
  - `POST /api/kyc/refresh/:walletAddress`
  - `GET /api/kyc/history/:walletAddress`
  - `POST /api/webhook` (+ endpoints admin: `GET /api/webhook/logs`, `POST /api/webhook/retry/:logId`)

## Configuration (variables d’environnement)

### Backend (repo `xcannes-dex`, fichier `.env`)

Requis pour `moonpay-service/` :

```bash
MOONPAY_SERVICE_PORT=3010
MOONPAY_SERVICE_HOST=localhost

MOONPAY_API_KEY=pk_test_...
MOONPAY_SECRET_KEY=sk_test_...
MOONPAY_ENVIRONMENT=sandbox # sandbox | production
MOONPAY_WEBHOOK_SECRET=...

# Utilise par moonpay-service (mongoose) : DB par defaut dans l'URI
MONGODB_URI=mongodb://localhost:27017/xcannes
# Recommandation: pointer vers la DB wallet si vous voulez regrouper les données "utilisateur".

# Utilise pour les redirects widget / CORS
NEXT_PUBLIC_APP_URL=http://localhost:2500
LOG_LEVEL=info
```

### Frontend (repo `Xcannes-`, fichier `.env.local`)

```bash
# URL interne vers moonpay-service (server-side)
MOONPAY_SERVICE_URL=http://localhost:3010
```

## Webhooks MoonPay (prod / sandbox)

- Côté MoonPay Dashboard : configurer l’URL webhook vers le frontend (public), ex. `https://<frontend>/api/moonpay/webhook`.
- Le proxy Next.js forward le body brut vers `moonpay-service`, qui vérifie la signature (header `moonpay-signature` / `x-moonpay-signature`) et stocke les logs.

En dev, prévoir un tunnel public (ex: ngrok) si tu veux tester les webhooks.

## Liens

- MoonPay docs : https://docs.moonpay.com/
- Dashboard : https://www.moonpay.com/dashboard
