# MoonPay service (backend)

## Objectif
- Generer des URLs buy/sell et traiter les webhooks MoonPay.

## Ou la trouver
- Service: moonpay-service/server.js
- Port: MOONPAY_SERVICE_PORT (defaut 3010)

## Endpoints
- GET /health
- POST /api/buy/generate-url
- POST /api/sell/generate-url
- GET /api/transactions/:walletAddress
- GET /api/transactions/details/:transactionId
- GET /api/transactions/stats/:walletAddress
- GET /api/kyc/status/:walletAddress
- POST /api/kyc/generate-url
- POST /api/kyc/refresh/:walletAddress
- GET /api/kyc/history/:walletAddress
- POST /api/webhook

## Parcours backend
1. Frontend appelle /api/moonpay/* (proxy Next.js).
2. Service genere une URL signee MoonPay.
3. Webhook MoonPay recu, signature verifiee.
4. Logs et transactions stockes en MongoDB.

## Entrees et sorties
- Entrees: walletAddress, currency, amount, webhook payload.
- Sorties: URL de widget, status, transactions.

## Donnees et dependances
- MongoDB (transactions, logs, KYC cache).
- MoonPay API (sandbox/prod).

## Validation et securite
- Verification signature webhook.
- Non-custodial: fonds livres sur l'adresse utilisateur.

## Resultat observable
- URL buy/sell generee.
- Historique MoonPay consultable.

## Regles et contraintes
- Respecter l'environnement (sandbox/prod).
- Ne pas exposer les cles secretes.

## Erreurs et messages
- Signature invalide -> rejet webhook.
- API MoonPay indisponible -> message simple.
