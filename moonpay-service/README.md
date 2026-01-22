# `moonpay-service` - Service Express MoonPay (XCannes)

La doc MoonPay (source de verite) est centralisee dans le repo backend :
`docs/40_integrations/moonpay/MOONPAY_INTEGRATION.md`

## Démarrage

```bash
cd moonpay-service
npm install
npm run dev
```

En prod (PM2) :

```bash
pm2 restart moonpay-service
pm2 logs moonpay-service
```

## Endpoints (resume)

- `GET /health`
- `POST /api/buy/generate-url`
- `POST /api/sell/generate-url`
- `GET /api/fiat-currencies`
- `GET /api/transactions/:walletAddress`
- `GET /api/transactions/details/:transactionId`
- `GET /api/transactions/stats/:walletAddress`
- `GET /api/kyc/status/:walletAddress`
- `POST /api/kyc/generate-url`
- `POST /api/kyc/refresh/:walletAddress`
- `GET /api/kyc/history/:walletAddress`
- `POST /api/webhook`
- `GET /api/webhook/logs`
- `POST /api/webhook/retry/:logId`

## Variables d'environnement

Chargees depuis `../.env` (voir la doc ci-dessus).
