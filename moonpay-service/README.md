# 🌙 `moonpay-service` — Service Express MoonPay (XCannes)

La doc “AS‑IS” MoonPay est centralisée dans le repo backend :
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

## Endpoints (résumé)

- `GET /health`
- `POST /api/buy/generate-url`
- `POST /api/sell/generate-url`
- `GET /api/transactions/:walletAddress`
- `POST /api/webhook`

## Variables d’environnement

Chargées depuis `../.env` (voir la doc AS‑IS ci‑dessus).
